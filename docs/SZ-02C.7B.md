# SZ-02C.7B — Persistent local OpenVINO inference service

## Status

SZ-02C.7B operator runtime acceptance passed. The service was ready on CPU; the positive gameplay frame returned one building at confidence `0.7311041355133057`, matching offline inference coordinates exactly, with 64.50 ms inference and 90.04 ms processing. A negative frame returned zero detections with 54.14 ms inference and 64.59 ms processing. Sequential requests succeeded without restarting the service. Production CORS preflight was later verified and the `http://localhost:4173` origin explicitly added. These are individual request observations, not a sustained benchmark.

## Architecture and contract

`ai/inference/local_service.py` uses Python's standard-library `ThreadingHTTPServer`, bound only to `127.0.0.1`. It loads `OpenVINODetector` once at startup and keeps it resident. A nonblocking lock permits one inference at a time; concurrent requests receive HTTP 429 (`inference_busy`). Model startup errors leave the HTTP server running with `/health` returning 503 and a diagnostic.

- `GET /health`: `ready`, resolved model identity, and compiled `execution_devices`.
- `POST /detect`: raw PNG or JPEG bytes, `Content-Type: image/png` or `image/jpeg`.
- Success response: `{width,height,detections:[{class_name,confidence,bbox_xyxy:[x1,y1,x2,y2]}],inference_latency_ms,processing_latency_ms,execution_devices}`. Boxes are clipped to source pixel coordinates by the existing detector.
- Errors are JSON with stable `error` codes. Body limit is 12 MiB; decoded image limit is 20 million pixels. Malformed image data yields 400; excessive body or dimensions yields 413.

No image files are written. Image bytes exist only in request memory for decoding/inference. Origins are restricted to `http://localhost:5173`, `http://localhost:4173`, and `http://127.0.0.1:5173` (or absent for non-browser clients); these exact origins receive matching CORS headers for preflight and POST responses. Unauthorized origins are rejected before request body parsing. This is a local development boundary, not authentication or a production security perimeter. Do not expose/forward the port.

## Startup and operator test (PowerShell, repository root)

Start the persistent service in one terminal:

```powershell
& .\.venv-openvino\Scripts\python.exe .\ai\inference\local_service.py --model .\runs\aura-vision-openvino\pilot-seed-422-clean --port 8765
```

In a second terminal, select the existing captured gameplay PNG and query health, then submit the image:

```powershell
$image = (Resolve-Path .\runs\aura-vision-openvino\live-feasibility\single-01.png).Path
Invoke-RestMethod http://127.0.0.1:8765/health
Invoke-RestMethod -Uri http://127.0.0.1:8765/detect -Method Post -ContentType 'image/png' -InFile $image | ConvertTo-Json -Depth 8
```

## Tests and acceptance checklist

Focused mocked HTTP tests:

```powershell
& .\.venv-openvino\Scripts\python.exe -m unittest discover -s .\ai\inference -p 'test_local_service.py' -v
```

- [ ] Startup reports ready and CPU in `/health`.
- [ ] Existing captured gameplay PNG returns source dimensions, predictions, original-pixel boxes, timings, and execution devices.
- [ ] Mocked tests pass for health, valid inference, malformed image, oversized request, forbidden origin, busy response, and inference exception.
- [ ] Confirm service is listening only on loopback and no image artifacts are created.
- [ ] Confirm startup/model failures are diagnosable and reported as not ready.

## Changed files

- `ai/inference/local_service.py` — local persistent HTTP service.
- `ai/inference/test_local_service.py` — focused HTTP unit tests with mocked detector.
- `docs/SZ-02C.7A.md` — actual manual feasibility observations and conditional acceptance.
- `docs/SZ-02C.7B.md` — implementation, contract, security boundary, commands, acceptance checklist.

No model artifacts, requirements, frontend, mission mechanics, or CSS changed. Operator acceptance remains outstanding until the commands above run on the target runtime.
