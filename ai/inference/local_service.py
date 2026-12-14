"""Local-only persistent HTTP wrapper for the frozen OpenVINO detector."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, UnidentifiedImageError

MAX_BODY_BYTES = 12 * 1024 * 1024
MAX_PIXELS = 20_000_000
ALLOWED_ORIGINS = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
}


class Service:
    def __init__(self, detector, model_identity: str):
        self.detector = detector
        self.model_identity = model_identity
        self.ready = detector is not None
        self.startup_error = None
        self.busy = threading.Lock()


def handler_for(service: Service):
    class Handler(BaseHTTPRequestHandler):
        server_version = "SignalZeroInference/1"

        def send_json(self, status, data, cors=False):
            body = json.dumps(data).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            if cors or self.origin_allowed():
                self.send_header("Vary", "Origin")
            if cors or (self.headers.get("Origin") in ALLOWED_ORIGINS):
                self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin"))
            self.end_headers()
            self.wfile.write(body)

        def origin_allowed(self):
            origin = self.headers.get("Origin")
            return origin is None or origin in ALLOWED_ORIGINS

        def do_OPTIONS(self):
            if not self.origin_allowed():
                return self.send_json(403, {"error": "origin_not_allowed"})
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin"))
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Vary", "Origin")
            self.end_headers()

        def do_GET(self):
            if not self.origin_allowed():
                return self.send_json(403, {"error": "origin_not_allowed"})
            if urlparse(self.path).path != "/health":
                return self.send_json(404, {"error": "not_found"})
            self.send_json(200 if service.ready else 503, {
                "ready": service.ready, "model": service.model_identity,
                "execution_devices": getattr(service.detector, "actual_devices", []) if service.detector else [],
                **({"error": service.startup_error} if service.startup_error else {}),
            })

        def do_POST(self):
            if not self.origin_allowed():
                return self.send_json(403, {"error": "origin_not_allowed"})
            if urlparse(self.path).path != "/detect":
                return self.send_json(404, {"error": "not_found"})
            if not service.ready:
                return self.send_json(503, {"error": "model_not_ready"})
            content_type = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
            if content_type not in ("image/png", "image/jpeg"):
                return self.send_json(415, {"error": "content_type_must_be_png_or_jpeg"})
            try:
                size = int(self.headers.get("Content-Length", ""))
            except ValueError:
                return self.send_json(400, {"error": "invalid_content_length"})
            if size <= 0:
                return self.send_json(400, {"error": "empty_body"})
            if size > MAX_BODY_BYTES:
                return self.send_json(413, {"error": "request_too_large"})
            if not service.busy.acquire(blocking=False):
                return self.send_json(429, {"error": "inference_busy"})
            started = time.perf_counter()
            try:
                raw = self.rfile.read(size)
                if len(raw) != size:
                    return self.send_json(400, {"error": "incomplete_body"})
                try:
                    with Image.open(io.BytesIO(raw)) as image:
                        if image.format not in ("PNG", "JPEG"):
                            return self.send_json(400, {"error": "image_format_mismatch"})
                        width, height = image.size
                        if width <= 0 or height <= 0 or width * height > MAX_PIXELS:
                            return self.send_json(413, {"error": "image_dimensions_exceeded"})
                        image.load()
                        rgb = image.convert("RGB")
                except (UnidentifiedImageError, OSError, ValueError):
                    return self.send_json(400, {"error": "malformed_image"})
                infer_started = time.perf_counter()
                detections = service.detector.predict(rgb)
                inference_ms = (time.perf_counter() - infer_started) * 1000
                response = {"width": width, "height": height, "detections": [
                    {"class_name": d["class_name"], "confidence": d["confidence"], "bbox_xyxy": d["bbox_xyxy"]}
                    for d in detections], "inference_latency_ms": inference_ms,
                    "processing_latency_ms": (time.perf_counter() - started) * 1000,
                    "execution_devices": service.detector.actual_devices}
                return self.send_json(200, response, cors=True)
            except Exception:
                return self.send_json(500, {"error": "inference_failed"})
            finally:
                service.busy.release()

        def log_message(self, *_args):
            pass

    return Handler


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", help="Model directory or IR XML. Defaults to the approved local bundle.")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if args.model:
        model_path = str(Path(args.model).resolve())
    else:
        config = json.loads(Path(__file__).with_name("model_bundles.json").read_text(encoding="utf-8"))
        bundle = config[config["default"]]
        directory = Path(__file__).resolve().parents[2] / bundle["directory"]
        for name, expected in bundle["sha256"].items():
            path = directory / name
            if not path.is_file():
                parser.error(f"Selected AURA Vision bundle is missing {path}. See docs/SZ-05C.7.md.")
            with path.open("rb") as source:
                if hashlib.file_digest(source, "sha256").hexdigest() != expected:
                    parser.error(f"Selected AURA Vision bundle has a SHA-256 mismatch: {path}")
        model_path = str(directory)
    try:
        from openvino_detector import OpenVINODetector
        service = Service(OpenVINODetector(model_path), model_path)
        print(f"Loaded AURA Vision model: {service.model_identity} ({', '.join(service.detector.actual_devices)})", flush=True)
    except Exception as exc:
        service = Service(None, model_path)
        service.startup_error = f"{type(exc).__name__}: {exc}"
        print(f"OpenVINO startup failed: {service.startup_error}", flush=True)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler_for(service))
    print(f"Listening on http://127.0.0.1:{args.port} (ready={service.ready})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
