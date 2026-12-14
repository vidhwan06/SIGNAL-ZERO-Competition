# OpenVINO runtime feasibility benchmark

`benchmarks/openvino_smoke.py` builds a seeded, synthetic FP32 MLP (16 → 32 → 16 → 1) and benchmarks it explicitly on the OpenVINO CPU device. This is a runtime feasibility test only: its deterministic random weights are **not trained** and it is not a gameplay model.

The script checks an OpenVINO prediction against an equivalent NumPy forward pass (`rtol=1e-5`, `atol=1e-6`) and exits with an assertion failure if they disagree. It reports construction and compilation time, first post-warm-up inference latency, warm latency statistics and sequential throughput. Inputs are prepared outside the timed inference loops. The first inference number is measured after the specified 50 warm-up calls, so it measures a single-call latency rather than cold-start latency.

## Reproduce on Windows PowerShell

From the repository root, using the existing `.venv-openvino` environment:

```powershell
& .\.venv-openvino\Scripts\python.exe -m pip install -r .\ai\requirements.txt
& .\.venv-openvino\Scripts\python.exe .\ai\benchmarks\openvino_smoke.py
```

The benchmark uses batch size one, 50 warm-up iterations, 1,000 measured iterations and fixed seeds. It prints runtime versions, CPU and actual compiled execution device; no benchmark results are predetermined. CPU compilation is requested directly; AUTO and GPU are not used.
