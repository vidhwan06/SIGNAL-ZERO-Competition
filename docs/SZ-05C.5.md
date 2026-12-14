# SZ-05C.5 — Representative AURA Vision OpenVINO export

**FP32 export, runtime compatibility and detection parity passed.** At eight CPU threads and batch one, OpenVINO reduced median inference latency from **53.262 ms to 24.553 ms (2.17× faster)**. Median processing time for already-decoded RGB frames fell from **60.533 ms to 31.098 ms (1.95× faster)**. Recommend a separately authorized production integration check using the verified IR. Production promotion remains pending.

## Export and artifact integrity

The operator accepted [SZ-05C.4](SZ-05C.4.md) and authorized export of the validation-selected checkpoint. The candidate checkpoint SHA-256 was **7fb2605ec917b6f46497ea32e1b5c588713d43f4aaa43bca2e93b9dfee1f4f9d**. The [selection record](../runs/aura-vision/sz05c1-checkpoint-selection.json) SHA-256 was **e704fb03aecdaa0a36b2cb82d0bf1e83ea51b3ffaca0fd3e338f393b5b6e25bc**. Its paths and bound checkpoint and manifest identities matched read-back.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| [best.xml](../runs/aura-vision-openvino/sz05c5-representative-fp32/best.xml) | 318,135 | da9dc10ad21c8c66ef4c77ead94eb242407d67c2621ea2e12baf1e64387cde64 |
| [best.bin](../runs/aura-vision-openvino/sz05c5-representative-fp32/best.bin) | 10,430,488 | e536d78dd3312270abfd939b35d0628c8ce34ee694febb55b62fc550c1ddf1e0 |
| [model_metadata.json](../runs/aura-vision-openvino/sz05c5-representative-fp32/model_metadata.json) | 2,122 | cc3d6b9d7800b6c1873b9cdbbc41ba039054e69ce5e54d7ce44f59cd826fb546 |
| [metadata.yaml](../runs/aura-vision-openvino/sz05c5-representative-fp32/metadata.yaml) | 379 | 95e2531c4900ec505a0b15e77850a4b8549e286d6104320be2c5fcd29160c1c4 |

The existing exporter staged and published the IR in a [fresh run directory](../runs/aura-vision-openvino/sz05c5-representative-fp32/). The verified XML/BIN total is 10,748,623 bytes. The [SHA-256 manifest](../runs/aura-vision-openvino/sz05c5-representative-fp32/SHA256SUMS.json) covers the bundle and the comparison script. Bundle hashes and sizes were rechecked after benchmarking.

The IR has one static FP32 input **[1,3,640,640]** and one raw FP32 output **[1,5,8400]** in batch/channel/candidate order. The last output channel is the score for class 0, **building**. NMS runs outside the graph. Target-runtime graph inspection found 523 FP32 floating operation outputs and no other floating type. The 181 floating constants are FP32. The remaining constants are 33 I64 and six I32. Export explicitly requested CPU, static batch one, half false, INT8 false and embedded NMS false. The target runtime loaded the IR, compiled it on CPU and ran zero-input inference. The unchanged native inference CLI also returned two building detections on validation original **f108-a0**, including a box clipped to the 1280-pixel right edge.

The pre-export, post-export and post-benchmark audits verified all **765 dataset files (553,381,592 bytes)**, **150 ordered split identities**, **13 preparation hashes**, the candidate and pilot checkpoints, and approved manifest SHA-256 **f23fa8050a1e8aa1eec4d753ad8e4d5f98ed35a9f7b362b8491870ffb0770706**. The verifier parsed BOM-aware JSON directly in Python. The standalone post-benchmark dataset validator passed for 150 images and 135 annotations. The test split was read for integrity only. Model inference used validation images, approved parity fixtures and the synthetic zero-input smoke test.

## Runtime and detection parity

| Component | Verified runtime |
| --- | --- |
| Host | Windows, 13th Gen Intel Core i7-13650HX, confirmed CPU execution |
| Conversion and PyTorch baseline | .venv-openvino-convert, Python 3.11.9, OpenVINO 2024.6.0-17404-4c0f47d2335-releases/2024/6, PyTorch 2.5.1+cpu, Ultralytics 8.3.0, NumPy 1.26.4 |
| OpenVINO inference | .venv-openvino, Python 3.11.9, OpenVINO 2026.5.1-23908-ab249a03430-releases/2026/5.1, NumPy 2.4.6, confirmed f32 benchmark precision hint |
| Preprocessing | Pillow 10.4.0 in both environments, RGB, bilinear letterbox, centered fill 114, FP32 NCHW divided by 255 |

Both backends used identical hashed input tensors on all 63 cases. Each 1280×720 validation original yielded exactly the same tensor as its preletterboxed 640×640 validation counterpart. All 13 [approved SZ-05B.1 fixtures](SZ-05B.1.md#widescreen-parity--operator-verified) matched their saved RGB and tensor identities. The existing decoder used production confidence **0.25**, class-aware NMS IoU **0.50** and max detections **300**. The parity gate requires same-class matches at IoU ≥0.99, confidence difference ≤0.01, zero unmatched detections and at least one widescreen match. The production decoder also passed parity against independent Ultralytics NMS on all 63 PyTorch outputs.

| Input group | Images with count agreement | PyTorch / OpenVINO boxes | Same-class matches |
| --- | ---: | ---: | ---: |
| Preletterboxed validation | 25/25 | 22 / 22 | 22 |
| Validation originals | 25/25 | 22 / 22 | 22 |
| Prior parity fixtures | 13/13 | 11 / 11 | 11 |
| All inputs | 63/63 | 55 / 55 | 55 |
| Widescreen subset | 37/37 | 33 / 33 | 33 |
| Negative validation views | 10/10 | 0 / 0 | 0 |

The 10 negative views represent five distinct frames in two input forms. The 63 inputs and 55 matches include paired observations. Across matched detections, minimum IoU was **0.999997005**, mean IoU **0.999999292**, maximum confidence difference **3.010 × 10⁻⁶**, and maximum coordinate difference **0.0001221 source pixels**. Across all raw candidates, maximum and mean absolute coordinate differences were **0.005188 px** and **0.00002998 px** in model space. Maximum and mean absolute raw score differences were **3.010 × 10⁻⁶** and **1.188 × 10⁻⁹**. Both backends had zero unmatched detections.

An independent inverse transform projected square-space boxes back to the originals with scale 0.5, zero left padding, 140 px top padding and source clipping. On the 25 original/square pairs it matched all 22 restored detections exactly within each runtime. [Input inventory](../runs/aura-vision-openvino/sz05c5-representative-fp32/evidence/inputs.json) · [Per-image parity and restoration](../runs/aura-vision-openvino/sz05c5-representative-fp32/evidence/parity.json)

## Measured CPU performance

Separate worker processes ran sequentially on the same host. Each cycled through the same 25 original widescreen validation frames in the same order, with batch one and synchronous calls. Each worker ran **25 warmups and 200 timed calls per pass**, separately for inference-only and end-to-end. PyTorch used fused FP32 inference, eight intra-op threads and one inter-op thread. OpenVINO used a verified FP32 precision hint, eight inference threads and one latency stream. OMP and MKL thread environment settings were eight.

Inference-only starts with an in-memory prepared tensor and ends when the raw array is returned. End-to-end starts with an in-memory decoded RGB array and includes preprocessing, model inference, decoding, NMS and coordinate restoration. The timed passes exclude disk reads, PNG decoding, startup and compilation, capture, HTTP, rendering and overlay work. Throughput divides the call count by each timed loop’s wall time. P95 uses the existing benchmark helper’s sorted sample at zero-based index 190 for 200 calls.

| Measurement | PyTorch | OpenVINO |
| --- | ---: | ---: |
| Inference-only median | 53.262 ms | 24.553 ms |
| Inference-only mean | 53.873 ms | 24.693 ms |
| Inference-only p95 | 57.877 ms | 26.805 ms |
| Inference-only maximum | 72.916 ms | 28.996 ms |
| Inference-only throughput | 18.56 images/s | 40.49 images/s |
| End-to-end median | 60.533 ms | 31.098 ms |
| End-to-end mean | 60.727 ms | 31.236 ms |
| End-to-end p95 | 63.574 ms | 32.920 ms |
| End-to-end maximum | 68.387 ms | 34.422 ms |
| End-to-end throughput | 16.47 images/s | 32.01 images/s |
| Post-benchmark working set | 574.1 MiB | 332.6 MiB |
| Peak process working set | 584.7 MiB | 343.1 MiB |

OpenVINO was **2.17× faster by inference-only median** and **1.95× faster by end-to-end median**. The corresponding mean ratios were 2.18× and 1.94×. Loading and fusing PyTorch took 88.8 ms. OpenVINO compilation took 185.0 ms. The Windows process working-set measurements include runtime libraries, prepared tensors, decoded RGB and retained parity outputs. Actual gameplay latency, frame rate and contention with rendering remain unmeasured for this candidate. [PyTorch settings and samples](../runs/aura-vision-openvino/sz05c5-representative-fp32/evidence/pytorch.json) · [OpenVINO settings and samples](../runs/aura-vision-openvino/sz05c5-representative-fp32/evidence/openvino.json)

## Executed commands and regression results

These are the effective commands for the completed run, shown with their recorded destination. The orchestration used temporary Ultralytics and Matplotlib configuration paths, the installed local Arial, and the existing Python offline guard around export and the PyTorch worker. The [comparison script](../runs/aura-vision-openvino/sz05c5-representative-fp32/compare_runtimes.py) fixes the input plan and the batch-one benchmark configuration. The converter and runtime reused the installed dependencies.

~~~powershell
$env:OMP_NUM_THREADS = '8'
$env:MKL_NUM_THREADS = '8'
$env:YOLO_OFFLINE = 'true'
$env:YOLO_AUTOINSTALL = 'false'
$env:WANDB_MODE = 'disabled'
$env:COMET_MODE = 'DISABLED'
$candidate = 'runs/aura-vision/sz05c1-yolo11n-cpu-seed20261213/weights/best.pt'
$bundle = 'runs/aura-vision-openvino/sz05c5-representative-fp32'
$convert = '.\.venv-openvino-convert\Scripts\python.exe'
$runtime = '.\.venv-openvino\Scripts\python.exe'
$training = '.\.venv-yolo\Scripts\python.exe'
$guardedExport = @'
import runpy, sys
sys.path.insert(0, "ai/training")
from offline import offline_execution
with offline_execution():
    import torch
    torch.set_num_threads(8)
    torch.set_num_interop_threads(1)
    sys.argv = ["ai/inference/export_openvino.py", *sys.argv[1:]]
    runpy.run_path(sys.argv[0], run_name="__main__")
'@
& $convert -B -c $guardedExport --checkpoint $candidate --output-dir $bundle --imgsz 640
& $runtime -B ai/inference/verify_runtime_compatibility.py --model $bundle
& $runtime -B "$bundle/compare_runtimes.py" prepare
& $convert -B "$bundle/compare_runtimes.py" pytorch
& $runtime -B "$bundle/compare_runtimes.py" openvino
& $runtime -B "$bundle/compare_runtimes.py" compare
& $runtime -B -m unittest discover -s ai/inference -p 'test_*.py' -v
& $training -B ai/training/validate_dataset.py --data runs/aura-vision/sz05b3-recovery-20261213-204707-254/dataset.yaml
& $runtime -B ai/inference/infer.py --model $bundle --image runs/aura-vision/sz05b3-recovery-20261213-204707-254/originals/validation/f108-a0.png
~~~

All **28 Python inference regression tests passed in 3.190 s**, covering export atomicity and versions, local HTTP service behavior, preprocessing, decoding and parity. The export and cross-runtime verification sequence took **17.303 s**. Parity, both benchmark workers, regression tests, and post-benchmark integrity checks took **68.059 s**. The native CLI command took **2.496 s**. The successful command sequences totaled **87.858 s**, excluding discovery and reporting. Token usage was unavailable.

## Production integration authorization gate

Use this verified IR as the candidate in the next authorized integration phase. Validate the existing loopback service and captured-frame overlays with the frozen pilot still available, and measure gameplay latency and responsiveness on the target host before deciding whether to promote. The held-out accuracy numbers remain those in [SZ-05C.4](SZ-05C.4.md). Conversion parity leaves the documented distant recall limitation and limited settlement diversity unresolved.

Competition eligibility remains unresolved for the i7-13650HX/Core Ultra guidance, RTX 4050 browser capture, pretrained weights and remote tooling. Release licensing remains open for Ultralytics’ AGPL-3.0 terms, the weights, runtime redistribution notices and reused assets including vegetation. The production model and gameplay, HUD, drone and cinematic code were outside the write targets. [Competition requirements](research/01_Competition_Requirements.md) · [Existing packaging and licensing gates](SZ-02C.8.md)
