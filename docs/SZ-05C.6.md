# SZ-05C.6 — Representative AURA Vision runtime integration

**Integration baseline.** Automated service and browser checks passed, and rollback loaded the original pilot. [SZ-05C.7](SZ-05C.7.md) records the subsequent 14/14 operator acceptance, default promotion and current rollback command.

## Configuration and identity

During SZ-05C.6, **-RepresentativeVision** opted into the verified SZ-05C.5 run while the pilot was still the default. The launcher verified the service-reported model path and CPU device and tracked the actual Vite preview process so shutdown released its loopback listener.

| Approved representative file | Verified SHA-256 |
| --- | --- |
| best.xml | da9dc10ad21c8c66ef4c77ead94eb242407d67c2621ea2e12baf1e64387cde64 |
| best.bin | e536d78dd3312270abfd939b35d0628c8ce34ee694febb55b62fc550c1ddf1e0 |

The service reported **ready**, the absolute **runs/aura-vision-openvino/sz05c5-representative-fp32** path, and **CPU**. The existing .venv-aura environment reported Python 3.11.9, OpenVINO 2026.5.1, Pillow 10.4.0, NumPy 2.4.6 and Intel Core i7-13650HX. The service loaded the [verified FP32 bundle](SZ-05C.5.md) with its existing loader. RGB letterboxing to [1,3,640,640], building class mapping, confidence 0.25, external class-aware NMS IoU 0.50 and source-coordinate restoration use the existing detector. Inference requests, gameplay capture and snapshot rendering use the existing app code.

The launcher and this report are the tracked-file changes for this phase. Local QA evidence is under [sz05c6-runtime-qa](../runs/aura-vision-openvino/sz05c6-runtime-qa/). Neither model bundle was replaced.

## Executed verification

| Area | Evidence |
| --- | --- |
| Live service and CORS | Health returned 200 and the expected model and device. Production-preview CORS preflight returned 204. A positive widescreen validation fixture returned two bounded 1280×720 building boxes, including one clipped at x=1280. A negative fixture returned zero boxes. |
| Invalid input and concurrency | Malformed PNG and empty bodies returned 400. An unsupported content type returned 415. A second request during one held request returned 429, and a later valid detection succeeded. |
| Capture and alignment | Headless Edge drove two actual gameplay scans through the production preview. Each produced a 1280×720 snapshot and one detection. The SVG view box matched the natural image size, the image and SVG client rectangles coincided, and rendered rectangle attributes matched service coordinates. |
| Drone movement and camera yaw | The test moved the drone from x=-5.00 to x=3.56 and applied yaw using gameplay inputs. The previous snapshot URL, image dimensions and detection rectangle stayed identical as the live view changed. The next successful scan displayed a new frame and box. |
| Timeout and single flight | The browser probe held one detection request in the browser. The real application abort signal fired after 20,000.9 ms. Repeated scan input during the hold produced one detection request in total. The prior snapshot cleared and a later real scan succeeded. |
| Service unavailable | With the candidate process stopped and the preview still listening, Edge attempted a real gameplay detection, displayed Service unavailable, and kept the mission active. |
| Stale responses and restart | Existing client regression tests passed for lifecycle invalidation before inference, rejection of a late result, and protection of a new pending scan from an old response. Restart during a pending request remains on the manual browser checklist. |
| Rollback | Stopped the candidate, started the launcher with -SkipInstall and without -RepresentativeVision, and checked /health for the original pilot distribution path and CPU. Then stopped the pilot and preview, verified both ports closed, and restored the pre-existing local process record. |
| Regressions and build | 28 Python inference/service tests and 310 TypeScript tests across 19 files passed. TypeScript via tsc -b and the Vite production build passed during both launches. Vite reported its bundle-size advisory. |

The first launcher attempt hit a sandbox esbuild spawn denial before starting either service. The authorized rerun succeeded. Process shutdown for the unavailable and rollback check also used approved execution outside the sandbox. [Live service samples](../runs/aura-vision-openvino/sz05c6-runtime-qa/service.json) · [Browser probe](../runs/aura-vision-openvino/sz05c6-runtime-qa/browser.json) · [Real disconnected-service probe](../runs/aura-vision-openvino/sz05c6-runtime-qa/browser-unavailable.json) · [Before movement](../runs/aura-vision-openvino/sz05c6-runtime-qa/browser-scan-before-movement.png) · [After movement](../runs/aura-vision-openvino/sz05c6-runtime-qa/browser-scan-after-movement.png)

## Runtime latency

Five warmups preceded 25 sequential live POSTs alternating the positive and negative validation originals. The client measurement starts before connecting and ends after reading the response body. Service processing includes receiving and decoding the image plus the detector call. The service field named inference_latency_ms measures detector.predict, which includes preprocessing, OpenVINO inference, postprocessing and coordinate restoration.

| Live service metric | Median | Mean | P95 | Max |
| --- | ---: | ---: | ---: | ---: |
| Loopback client round trip | 61.84 ms | 62.55 ms | 79.43 ms | 79.46 ms |
| Service processing | 43.47 ms | 44.22 ms | 46.07 ms | 58.92 ms |
| Detector call | 23.59 ms | 23.94 ms | 26.04 ms | 26.51 ms |

The two headless browser scans took approximately **2,121 ms** and **187 ms** from the observed F key to an expanded, decoded snapshot with matching SVG geometry after two animation frames. The probe auto-expanded the snapshot. These two observations include capture and UI scheduling. The browser POST-to-response-header times were **64.6 ms** and **55.1 ms**. The same requests reported detector times of **36.52 ms** and **28.50 ms**. These measurements are separate from the isolated model benchmark and provide no gameplay frame-rate estimate.

The successful candidate launch and production build took **10.85 s**, the live service probe **2.28 s**, the gameplay browser probe **30.62 s**, and the unavailable-browser and rollback sequence **19.47 s**. Those four command sequences totaled **63.21 s**. Python and TypeScript suites separately reported **3.206 s** and **9.66 s**. The timings exclude discovery, approval waiting, the blocked attempt and reporting.

## Operator startup and rollback

From the workspace root, launch the representative model and check the reported path and CPU device.

~~~powershell
.\scripts\start-signal-zero.ps1
Invoke-RestMethod 'http://127.0.0.1:8765/health'
~~~

Open **http://127.0.0.1:4173/?runtime=local**. Roll back by stopping the candidate and launching the unchanged pilot using the installed dependencies.

~~~powershell
.\scripts\stop-signal-zero.ps1
.\scripts\start-signal-zero.ps1 -PilotVision
Invoke-RestMethod 'http://127.0.0.1:8765/health'
~~~

### Manual browser acceptance

- [ ] Confirm the representative model and CPU in health, then begin and launch an operation.
- [ ] Use **F** at a visible building and at an empty view. Check that the scan state, detected class, count and response time appear, and that mission distress still follows the gameplay scan.
- [ ] Expand **Review captured frame**. Check box placement on a widescreen frame, then move and yaw the drone and check that the old snapshot and its boxes remain paired. Scan again and confirm the snapshot updates.
- [ ] Repeat scan input with a request pending. Check that detection requests stay single-flight. Restart the mission while a request is pending and confirm that a late result cannot repopulate the cleared snapshot.
- [ ] Stop the service during gameplay and verify the unavailable state. Relaunch the representative model and verify a subsequent scan succeeds. Exercise rollback and confirm the pilot path in health.

The held-out results were not rerun. The small settlement sample and distant-building limitations still apply. Competition eligibility for the host, browser rendering hardware, pretrained weights and tooling, and distribution licensing for the runtime, weights and reused assets remain unresolved. See [the acceptance record](SZ-05C.7.md#operator-browser-acceptance) for the checklist outcome.
