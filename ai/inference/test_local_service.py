import io
import json
import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer

from PIL import Image

from local_service import Service, handler_for, MAX_BODY_BYTES


class FakeDetector:
    actual_devices = ["CPU"]
    def predict(self, image):
        if getattr(self, "fail", False):
            raise RuntimeError("mock failure")
        if getattr(self, "block", False):
            self.started.set()
            self.release.wait(2)
        return [{"class_name": "building", "confidence": .8, "bbox_xyxy": [1, 2, 10, 20]}]


class HttpServiceTests(unittest.TestCase):
    def setUp(self):
        self.detector = FakeDetector()
        self.service = Service(self.detector, "mock-model")
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), handler_for(self.service))
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.port = self.server.server_address[1]

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def request(self, method, path, body=None, headers=None):
        conn = HTTPConnection("127.0.0.1", self.port)
        conn.request(method, path, body=body, headers=headers or {})
        response = conn.getresponse()
        result = response.status, json.loads(response.read())
        conn.close()
        return result

    def request_headers(self, method, path, body=None, headers=None):
        conn = HTTPConnection("127.0.0.1", self.port)
        conn.request(method, path, body=body, headers=headers or {})
        response = conn.getresponse()
        result = response.status, dict(response.getheaders()), response.read()
        conn.close()
        return result

    def png(self):
        out = io.BytesIO()
        Image.new("RGB", (12, 8)).save(out, "PNG")
        return out.getvalue()

    def test_health_and_valid_detection(self):
        status, health = self.request("GET", "/health")
        self.assertEqual(status, 200)
        self.assertEqual(health["execution_devices"], ["CPU"])
        status, result = self.request("POST", "/detect", self.png(), {"Content-Type": "image/png"})
        self.assertEqual(status, 200)
        self.assertEqual((result["width"], result["height"]), (12, 8))
        self.assertEqual(result["detections"][0]["class_name"], "building")
        self.assertGreaterEqual(result["inference_latency_ms"], 0)

    def test_bad_image_and_content_type(self):
        self.assertEqual(self.request("POST", "/detect", b"bad", {"Content-Type": "image/png"})[0], 400)
        self.assertEqual(self.request("POST", "/detect", b"x", {"Content-Type": "text/plain"})[0], 415)

    def test_size_and_origin_restrictions(self):
        self.assertEqual(self.request("POST", "/detect", headers={"Content-Type": "image/png", "Content-Length": str(MAX_BODY_BYTES + 1)})[0], 413)
        status, _ = self.request("POST", "/detect", self.png(), {"Content-Type": "image/png", "Origin": "https://evil.invalid"})
        self.assertEqual(status, 403)

    def test_development_and_production_origins_receive_cors_headers(self):
        for origin in ("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173"):
            status, headers, _ = self.request_headers("OPTIONS", "/detect", headers={"Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"})
            self.assertEqual(status, 204)
            self.assertEqual(headers["Access-Control-Allow-Origin"], origin)
            self.assertIn("POST", headers["Access-Control-Allow-Methods"])
            self.assertIn("Content-Type", headers["Access-Control-Allow-Headers"])
            status, headers, _ = self.request_headers("GET", "/health", headers={"Origin": origin})
            self.assertEqual(status, 200)
            self.assertEqual(headers["Access-Control-Allow-Origin"], origin)
            status, headers, _ = self.request_headers("POST", "/detect", self.png(), {"Origin": origin, "Content-Type": "image/png"})
            self.assertEqual(status, 200)
            self.assertEqual(headers["Access-Control-Allow-Origin"], origin)

    def test_unauthorized_preflight_is_rejected(self):
        status, headers, body = self.request_headers("OPTIONS", "/detect", headers={"Origin": "https://evil.invalid"})
        self.assertEqual(status, 403)
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertIn(b"origin_not_allowed", body)

    def test_busy_and_inference_failure(self):
        self.service.busy.acquire()
        try:
            self.assertEqual(self.request("POST", "/detect", self.png(), {"Content-Type": "image/png"})[0], 429)
        finally:
            self.service.busy.release()
        self.detector.fail = True
        self.assertEqual(self.request("POST", "/detect", self.png(), {"Content-Type": "image/png"})[0], 500)


if __name__ == "__main__":
    unittest.main()
