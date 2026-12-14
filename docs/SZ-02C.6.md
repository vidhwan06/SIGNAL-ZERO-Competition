# SZ-02C.6 — AURA Vision OpenVINO conversion and verification

## Scope and verification status

Implemented a conversion script, a standalone OpenVINO Runtime CPU inference module, validation-image parity tooling, a synchronous CPU benchmark, and focused postprocessing/preprocessing tests. The trained checkpoint is not modified. The operator has now executed the clean conversion, cross-runtime verification, actual image inference, focused unit tests, prediction parity, and CPU benchmark. The verified results below supersede the earlier pending status in this document.

| Acceptance item | Verified result |
| --- | --- |
| Clean OpenVINO export | Passed |
| Conversion runtime | OpenVINO 2024.6.0 |
| Inference runtime | OpenVINO 2026.5.1 |
| Execution device | Intel Core i7-13650HX CPU |
| Model | YOLO11n, FP32, static 640×640, batch 1 |
| Model artifact size | 10,748,623 bytes (`best.xml` 318,135 + `best.bin` 10,430,488) |
| Checkpoint SHA-256 | Recorded in `model_metadata.json` |
| Cross-runtime verification | Passed (IR load, CPU compile, zero-input inference) |
| Actual image inference | Passed |
| Focused unit tests | 17/17 passed |
| Validation images | 20 |
| Raw TP / FP / FN | 29 / 0 / 0 |
| PyTorch/OpenVINO matched detections | 29 |
| Unmatched detections | 0 |
| Mean bounding-box IoU | 0.9999996588076301 |
| Maximum confidence difference | 0.0000017881393432617188 |
| Compilation time | 203.46 ms |
| Mean inference latency | 16.71 ms |
| P95 inference latency | 22.84 ms |
| Mean end-to-end latency | 24.89 ms |
| P95 end-to-end latency | 30.27 ms |
| Benchmark workload | 20 warmups, 200 timed iterations |

The source baseline is the accepted `runs/aura-vision/pilot-seed-422/weights/best.pt` checkpoint, Ultralytics 8.3.0, PyTorch 2.5.1+cpu. The separate evaluation JSON records the supplied synthetic-only metrics. Existing `.venv-openvino` remains untouched by conversion setup.

### Synthetic validation versus real-world accuracy

These metrics come from the 20-image **synthetic** validation split of the stylized AURA pilot game dataset. They establish that the OpenVINO IR reproduces the PyTorch checkpoint's detections on that split (conversion equivalence), and that both runtimes' raw detections agree with the synthetic labels. They do **not** measure real-world building, disaster, flood, damage, or emergency detection accuracy, and no real imagery was evaluated. Do not present these numbers as real-world model performance.

### Live gameplay integration

Live gameplay integration remains **pending**. This milestone verifies offline conversion and per-image inference only. No in-game capture path, browser/game-runtime wiring, live frame feed, or end-to-end gameplay acceptance has been implemented or tested.

## Conversion method and dependencies

`export_openvino.py` uses the pinned Ultralytics 8.3.0 `YOLO.export(format="openvino")` exporter. The initial export attempt exposed an API removal: Ultralytics 8.3.0 invokes `ov.runtime.save_model()`, which is absent in OpenVINO 2026.5.1. The isolated conversion environment is therefore pinned to the compatible candidate **OpenVINO 2024.6.0**, while `.venv-openvino` remains at **2026.5.1**. The exporter checks the normalized semantic version (so wheel build suffixes are accepted) before conversion. The pinned exporter uses the OpenVINO PyTorch frontend; it requires OpenVINO >=2024 and torch >=2.1. Conversion explicitly sets static 1×3×640×640, batch 1, CPU, FP32 (`half=False`, `int8=False`), `dynamic=False`, and `nms=False` for external postprocessing. It reopens the generated IR and checks actual input/raw-output ports before copying the XML/BIN and writing metadata. No ONNX intermediate, quantization, third-party source patch, or `openvino-dev` package is used.

Conversion is isolated in a new `.venv-openvino-convert`, not the verified runtime environment. `ai/inference/requirements-export.txt` pins exporter-side OpenVINO to 2024.6.0; `ai/training/requirements-training.txt` supplies the existing pinned Ultralytics/PyTorch CPU stack. The inference environment needs Pillow 10.4.0 for RGB image decoding/letterboxing; its OpenVINO 2026.5.1 and NumPy pins remain unchanged.

The export writes `model_metadata.json` beside the IR with checkpoint SHA-256, versions, conversion settings, names, actual input/output port names/shapes/types, detected output axis layout, constant element types, and artifact sizes. Metadata distinguishes the **actual conversion OpenVINO version** from the **target/verified inference runtime version**. It starts with inference verification pending; the cross-runtime check marks it passed only after `.venv-openvino` loads the IR, compiles for CPU, and completes a zero-input smoke inference. In the accepted run, the check marked verification, IR load, CPU compile, and zero-input inference all as passed. The expected YOLO11 single-class raw output is a batch-one rank-3 tensor with five fields per candidate (`cx, cy, w, h, building_score`); the inference module checks the exported contract and fails clearly if it differs instead of silently assuming an incompatible layout.

## Incomplete-export diagnosis and repair

The actual `best.xml` was inspected. Its input is FP32 `[1,3,640,640]`; the final `Result_5458` output is FP32 `[1,5,8400]`. That output port has no tensor `names` attribute. The adjacent Ultralytics `metadata.yaml` identifies 8.3.0, detection, batch 1, 640×640, and class 0 `building`. The IR shows FP32 convolution/weight constants and I64 indexing constants; searches found no FP16/BF16 element types.

**Root cause:** `export_openvino.py` copied the XML/BIN into the public destination before building `model_metadata.json`, and then unconditionally called `port.get_any_name()` for every port. The unnamed Result port in the actual XML makes that metadata comprehension the failure point: OpenVINO can raise when `get_any_name()` has no name to return. The reported traceback is not available, so the exact exception text cannot be confirmed, but the code and artifact contract match this failure. The previous ordering allowed copied IR files to remain when metadata generation aborted.

The repair assigns a stable `input_N`/`output_N` name when a port has no names and stages all files in a temporary directory. It validates the complete metadata and both artifacts before atomically publishing the final directory. Existing destinations are never overwritten. Tests cover unnamed-port fallback, missing metadata, and checkpoint-provenance mismatch.

The pre-repair IR cannot safely be given a complete metadata record: its XML/YAML establish the port/config details above, but contain no source checkpoint SHA-256 or conversion OpenVINO version. `training_summary.json` names the best checkpoint but also contains no checkpoint hash, so conversion-to-checkpoint provenance cannot be verified. No recovery metadata was fabricated. The incomplete artifacts were retained for inspection, and the verified clean export was produced separately in `runs/aura-vision-openvino/pilot-seed-422-clean` from the known checkpoint.

### Failed-export artifact inspection

The existing target directory contains `best.xml` (318,135 bytes), `best.bin` (10,430,488 bytes), and `metadata.yaml` (379 bytes), but no `model_metadata.json`. It is retained untouched as a historical failed-export artifact. The accepted clean export instead lives in `runs/aura-vision-openvino/pilot-seed-422-clean`, which contains `best.xml`, `best.bin`, `metadata.yaml`, and a complete `model_metadata.json`. Nothing was deleted. Cleanup of the old directory is optional; if it is ever performed, inspect it first and preview the exact removal:

```powershell
Get-ChildItem .\runs\aura-vision-openvino\pilot-seed-422 -Force
Remove-Item -LiteralPath .\runs\aura-vision-openvino\pilot-seed-422 -Recurse -WhatIf
```

Only after confirming that exact directory is disposable export output, rerun the `Remove-Item` command without `-WhatIf`. Never remove `best.pt` or `last.pt`; cleanup is optional because the clean export uses a different destination.

## Native runtime

`ai/inference/openvino_detector.py` has no Ultralytics or PyTorch import. It reads the XML/BIN and metadata, validates the single static input/output and class mapping, and explicitly compiles for `CPU` with `PERFORMANCE_HINT=LATENCY` and one stream. Inputs are RGB paths, PIL images, or uint8 RGB HWC arrays; preprocessing letterboxes with value 114, converts to normalized FP32 NCHW, and tracks scale/padding. It decodes the actual IR output orientation and class count, applies confidence filtering and class-aware NMS, removes padding/scaling, clips to source bounds, and returns structured class/confidence/xyxy detections. It does not read labels or scene metadata.

For the 640×640 validation images, letterboxing is a no-resize/no-pad transform, matching the Ultralytics baseline's image geometry. For other aspect ratios, Pillow bilinear resize is used; Ultralytics' OpenCV interpolation can differ slightly, so parity thresholds should be interpreted on the required validation images and any non-square parity run should be inspected.

## Parity and benchmark

`parity.py` launches two separate Python processes using `.venv-yolo` and `.venv-openvino`; only RGB validation images are fed to each detector. A separate comparator reads YOLO labels after predictions have been serialized. It records per-image counts, greedy matched/unmatched boxes at IoU≥0.95, box IoU/confidence deltas, detection-count differences, and raw TP/FP/FN against ground truth at IoU 0.5. It exits nonzero when suggested parity thresholds fail, while saving detailed output so deviations are inspectable.

The accepted run matched all **29** detections with **0** unmatched boxes, a mean bounding-box IoU of **0.9999996588076301**, and a maximum absolute confidence difference of **0.0000017881393432617188**, well inside the configured thresholds. Both runtimes produced raw **TP 29 / FP 0 / FN 0** on the 20 synthetic validation images.

`benchmark.py` uses the first 20 validation RGB images, synchronous batch-one CPU inference, 20 warmups and at least 200 timed iterations. It separately reports compilation, first inference before warmup, inference-only, preprocessing, postprocessing, and end-to-end latency, along with actual compiled device and recorded model precision. The verified run recorded **203.46 ms** compilation, **16.71 ms** mean and **22.84 ms** P95 inference latency, and **24.89 ms** mean / **30.27 ms** P95 end-to-end latency on the Intel Core i7-13650HX CPU. This is not compared against the older Ultralytics evaluation timings; no speedup claim is made.

## Exact PowerShell commands

From the repository root, create an exporter environment without changing either existing environment:

```powershell
py -3.11 -m venv .venv-openvino-convert
& .\.venv-openvino-convert\Scripts\python.exe -m pip install --upgrade pip==24.3.1
& .\.venv-openvino-convert\Scripts\python.exe -m pip install -r .\ai\training\requirements-training.txt
& .\.venv-openvino-convert\Scripts\python.exe -m pip install -r .\ai\inference\requirements-export.txt
& .\.venv-openvino-convert\Scripts\python.exe -c "import openvino as ov, ultralytics; print('OpenVINO', ov.__version__, 'Ultralytics', ultralytics.__version__)"
```

For the existing converter environment only, repair its OpenVINO package to the pinned candidate without changing Ultralytics/PyTorch or the inference environment:

```powershell
& .\.venv-openvino-convert\Scripts\python.exe -m pip install --force-reinstall -r .\ai\inference\requirements-export.txt
& .\.venv-openvino-convert\Scripts\python.exe -c "import openvino as ov; print(ov.__version__)"
```

Export the checkpoint (this performs conversion but does not redownload the `.pt` checkpoint):

```powershell
& .\.venv-openvino-convert\Scripts\python.exe .\ai\inference\export_openvino.py `
  --checkpoint .\runs\aura-vision\pilot-seed-422\weights\best.pt `
  --output-dir .\runs\aura-vision-openvino\pilot-seed-422-clean
```

After export, verify the older IR with the newer inference runtime. This is the acceptance step for cross-version IR compatibility:

```powershell
& .\.venv-openvino\Scripts\python.exe .\ai\inference\verify_runtime_compatibility.py `
  --model .\runs\aura-vision-openvino\pilot-seed-422-clean
```

The verification script checks the runtime version, reads the XML/BIN, compares actual ports to metadata, compiles specifically on CPU, runs one zero-input inference, and only then updates `model_metadata.json` with the actual inference runtime version and passed checks. A failure leaves verification pending. The operator corrected the final reporting typo in `verify_runtime_compatibility.py`; this affected only the printed report text, not the verification logic, and the accepted pass reflects the corrected script.

Install only the image reader into the existing runtime environment; do not reinstall or upgrade OpenVINO/NumPy. The verified environment uses **Pillow 10.4.0**, now recorded in `ai/requirements.txt`:

```powershell
& .\.venv-openvino\Scripts\python.exe -m pip install Pillow==10.4.0
```

Run a single RGB image:

```powershell
& .\.venv-openvino\Scripts\python.exe .\ai\inference\infer.py `
  --model .\runs\aura-vision-openvino\pilot-seed-422-clean `
  --image .\data\aura-pilot\images\validation\image-0070.png
```

Run focused preprocessing/decoder tests:

```powershell
& .\.venv-openvino\Scripts\python.exe -m unittest discover -s .\ai\inference -p "test_*.py"
```

Run parity on the 20 validation images. The caller can be the training environment; the script invokes each environment separately:

```powershell
& .\.venv-yolo\Scripts\python.exe .\ai\inference\parity.py `
  --checkpoint .\runs\aura-vision\pilot-seed-422\weights\best.pt `
  --model-dir .\runs\aura-vision-openvino\pilot-seed-422-clean
```

Run the CPU benchmark in the OpenVINO environment:

```powershell
& .\.venv-openvino\Scripts\python.exe .\ai\inference\benchmark.py `
  --model .\runs\aura-vision-openvino\pilot-seed-422-clean `
  --images .\data\aura-pilot\images\validation `
  --warmup 20 --iterations 200
```

Artifacts and reports are under ignored `runs/aura-vision-openvino/`; do not commit the generated IR or benchmark/prediction files.

## Licensing and limits

The exported checkpoint inherits Ultralytics YOLO11n licensing: AGPL-3.0 for the open-source offering, with an Enterprise license available. Review [Ultralytics licensing](https://www.ultralytics.com/license) before redistribution/deployment. The model was trained on a tiny synthetic game dataset. The verified validation parity and CPU performance establish only conversion equivalence and synthetic-scene feasibility—not real-world disaster, flood, damage, or emergency detection capability. Live gameplay integration is still pending.
