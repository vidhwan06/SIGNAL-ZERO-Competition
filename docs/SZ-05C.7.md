# SZ-05C.7 — AURA Vision model promotion and AI milestone closure

**The approved representative FP32 OpenVINO bundle is the default local AURA Vision model.** The operator accepted all 14 browser checks. The original pilot remains available through **-PilotVision**. Default and rollback startup passed on Intel CPU. This closes the current AI development milestone for final operator review.

## Operator browser acceptance

These results come from the operator’s acceptance of [SZ-05C.6](SZ-05C.6.md).

| # | Browser check | Result |
| ---: | --- | --- |
| 1 | Game launches without errors | Pass |
| 2 | AURA Vision service connects | Pass |
| 3 | Visible buildings are detected correctly | Pass |
| 4 | Bounding boxes align correctly | Pass |
| 5 | Empty terrain produces no false detections | Pass |
| 6 | Expanded capture view works | Pass |
| 7 | Captured frames and detections remain paired during movement | Pass |
| 8 | Camera rotation preserves alignment | Pass |
| 9 | Repeated scans update captured frames | Pass |
| 10 | Restart during pending inference clears stale detections | Pass |
| 11 | Gameplay remains responsive | Pass |
| 12 | No HUD or drone control regressions | Pass |
| 13 | No significant stuttering or freezing | Pass |
| 14 | No unexpected browser console errors | Pass |

## Default startup and rollback

The launcher and standalone service default select the representative bundle in [model_bundles.json](../ai/inference/model_bundles.json). The launcher verifies the selected XML, BIN and both metadata files before building or starting either process. A missing file or hash mismatch identifies the affected file. Startup confirms health, the specific model path and CPU execution before reporting success. The promoted IR retains FP32 [1,3,640,640] input, FP32 [1,5,8400] output, one building class and external NMS.

| Approved default artifact | Verified SHA-256 |
| --- | --- |
| best.xml | da9dc10ad21c8c66ef4c77ead94eb242407d67c2621ea2e12baf1e64387cde64 |
| best.bin | e536d78dd3312270abfd939b35d0628c8ce34ee694febb55b62fc550c1ddf1e0 |

The pilot BIN separately verified as **f01f80769d1634b6f5b3ef3cc1e27a11333dd164cfb8094169d5b133caf342be**. The two XML files have identical hashes, so the BIN and metadata hashes identify the selected bundle alongside its reported path.

With the existing runtime and Node dependencies installed, launch from the workspace root.

~~~powershell
.\scripts\start-signal-zero.ps1
Invoke-RestMethod 'http://127.0.0.1:8765/health'
~~~

Open **http://127.0.0.1:4173/?runtime=local**. Roll back by stopping the local launcher processes and selecting the original pilot explicitly.

~~~powershell
.\scripts\stop-signal-zero.ps1
.\scripts\start-signal-zero.ps1 -PilotVision
Invoke-RestMethod 'http://127.0.0.1:8765/health'
~~~

Drop **-PilotVision** on the next launch to return to the representative default. The prior **-RepresentativeVision** and **-SkipInstall** arguments are still accepted for existing local commands. Startup always uses installed dependencies and runs the production build.

## Local provisioning and portability

Both model locations are explicitly Git-ignored. Neither the representative nor the pilot package is shipped by a clone.

| Use | Required location relative to workspace root |
| --- | --- |
| Representative default | runs/aura-vision-openvino/sz05c5-representative-fp32 |
| Pilot rollback | distribution/aura-vision-openvino/pilot-seed-422-clean |

Each selected directory requires its exact approved **best.xml**, **best.bin**, **model_metadata.json** and **metadata.yaml**. Place those four files at the specified path using an existing authorized local copy. Compare all digests against [model_bundles.json](../ai/inference/model_bundles.json). The representative path does not require the training dataset, PyTorch checkpoint, parity evidence or conversion environment. External transfer and publishing remain gated by licensing review.

For another Intel Windows x64 machine, provision Python 3.11 x64, Node.js/npm, the pinned inference wheels and a populated npm cache for the lockfile. The verified host used Python 3.11.9 and Node.js 24.11.1. From the repository root, set the two paths below to previously provisioned local caches if the required runtime and Node dependencies are missing.

~~~powershell
$wheelhouse = 'D:\approved-cache\python-wheels'
$npmCache = 'D:\approved-cache\npm'
py -3.11 -m venv .venv-aura
& .\.venv-aura\Scripts\python.exe -m pip install --no-index --find-links $wheelhouse -r .\ai\requirements.txt
npm ci --offline --no-audit --no-fund --cache $npmCache
~~~

The wheelhouse must contain the Windows x64 wheels for OpenVINO 2026.5.1, NumPy 2.4.6 and Pillow 10.4.0 plus their resolved dependencies. A fresh machine and cache contents were not exercised in this phase. The existing setup script prepares the Python environment separately from model acquisition.

## Executed verification

| Check | Result |
| --- | --- |
| Bundle identities | All four pinned files in each bundle matched. Missing-file and hash-mismatch startup failures were reproduced with isolated fixtures before build or service launch. |
| Default Windows launcher | Representative path, CPU and ready health. Preview returned HTTP 200. |
| Explicit pilot rollback | Pilot path, CPU and ready health. Preview returned HTTP 200. |
| Standalone Python service without --model | Representative path, CPU and ready health. |
| Python inference regressions | **28 passed** in 3.174 s. |
| TypeScript regressions | **310 passed** in 19 files in 9.51 s. |
| Type checking and production build | tsc -b and Vite passed in both launcher modes. Vite emitted its existing chunk-size advisory. |
| Whitespace | git diff --check passed. Git reported line-ending advisories. |

The operator’s live session already occupied ports 4173 and 8765. The launcher checks ran on isolated ports 14173 and 18765 with separate build output and a separate process record. The direct Python default check used port 18766. The tests closed their listeners and verified the original session and process record were intact. [Local startup evidence](../runs/aura-vision-openvino/sz05c7-promotion-qa/startup.json)

Measured execution took **10.534 s** for the default launcher and build, **10.220 s** for the pilot launcher and build, **1.259 s** for direct service startup, and **0.207 s** for the missing and invalid bundle checks. These measured startup stages total **22.221 s**. Regression runtimes are reported separately above.

## Consolidated AI evidence for the competition

| Area | Recorded evidence |
| --- | --- |
| Representative dataset | **150 approved images**, split 105 training, 25 validation and 20 held-out. [Dataset freeze](SZ-05C.1.md) |
| Training | YOLO11n on Intel CPU, **42 completed epochs**, best checkpoint at **epoch 22**, **789.710 s** training. [Training audit](SZ-05C.2.md) |
| Held-out performance | **17/18 building annotations detected**, **zero false positives**, **100% fixed precision**, **94.44% fixed recall** and **94.51% mAP50** on 20 frames. [Held-out evaluation](SZ-05C.4.md) |
| OpenVINO performance | **2.17×** median inference speedup and **1.95×** median RGB-to-detections speedup, compared with PyTorch on the same Intel CPU inputs at eight threads and batch one. Peak process working set fell from **584.7 MiB to 343.1 MiB**, a **41.3%** reduction. [Export benchmark](SZ-05C.5.md) |
| Numerical and detection parity | Count parity on **63/63 inputs**, **55/55 matched detections** and minimum matched IoU **0.999997**. [Parity verification](SZ-05C.5.md#runtime-and-detection-parity) |
| Gameplay acceptance | **14/14 operator browser checks passed**. [Acceptance record](#operator-browser-acceptance) |

The held-out set has five negative frames, three distant objects and limited settlement diversity. The candidate missed one heavily occluded distant building. The isolated speedups measure detector workloads and provide no gameplay FPS estimate. Competition hardware and tooling eligibility, pretrained weights and capture-device questions, and licensing for the runtime, weights and reused assets remain unresolved. The model and assets remain local pending that review. [Competition requirements](research/01_Competition_Requirements.md)
