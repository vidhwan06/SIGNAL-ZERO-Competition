"""Synthetic OpenVINO CPU feasibility benchmark; not a trained gameplay model."""

from __future__ import annotations

import platform
import statistics
import time

import numpy as np
import openvino as ov
from openvino import opset13 as ops


INPUT_SIZE = 16
HIDDEN_1 = 32
HIDDEN_2 = 16
OUTPUT_SIZE = 1
SEED = 20260218
WARMUP_ITERATIONS = 50
MEASURED_ITERATIONS = 1000
RTOL = 1e-5
ATOL = 1e-6


def build_model():
    """Build the deterministic 16 -> 32 -> 16 -> 1 FP32 network."""
    rng = np.random.default_rng(SEED)
    dimensions = (INPUT_SIZE, HIDDEN_1, HIDDEN_2, OUTPUT_SIZE)
    weights = [
        (rng.standard_normal((left, right)) * np.sqrt(2.0 / left)).astype(np.float32)
        for left, right in zip(dimensions[:-1], dimensions[1:])
    ]
    biases = [np.zeros((1, width), dtype=np.float32) for width in dimensions[1:]]

    start = time.perf_counter()
    features = ops.parameter([1, INPUT_SIZE], np.float32, name="features")
    value = features
    for index, (weight, bias) in enumerate(zip(weights, biases)):
        value = ops.matmul(value, ops.constant(weight), False, False)
        value = ops.add(value, ops.constant(bias))
        if index < 2:
            value = ops.relu(value)
    model = ov.Model([value], [features], "synthetic_feasibility_mlp")
    return model, weights, biases, time.perf_counter() - start


def numpy_forward(features: np.ndarray, weights: list[np.ndarray], biases: list[np.ndarray]) -> np.ndarray:
    value = features
    for index, (weight, bias) in enumerate(zip(weights, biases)):
        value = value @ weight + bias
        if index < 2:
            value = np.maximum(value, 0)
    return value


def main() -> None:
    model, weights, biases, construction_seconds = build_model()
    core = ov.Core()
    compile_start = time.perf_counter()
    compiled = core.compile_model(model, "CPU")
    compile_seconds = time.perf_counter() - compile_start
    infer = compiled.create_infer_request()
    output_port = compiled.output(0)

    # Prepare and validate outside all timed inference intervals.
    rng = np.random.default_rng(SEED + 1)
    sample = rng.standard_normal((1, INPUT_SIZE)).astype(np.float32)
    reference = numpy_forward(sample, weights, biases)
    actual = infer.infer({compiled.input(0): sample})[output_port].copy()
    difference = np.abs(actual - reference)
    max_difference = float(np.max(difference))
    if not np.allclose(actual, reference, rtol=RTOL, atol=ATOL):
        raise AssertionError(
            f"Numerical correctness FAILED: max_abs_difference={max_difference:.9g}, "
            f"rtol={RTOL}, atol={ATOL}"
        )

    # Create all inputs before timing; no printing or random generation in these loops.
    inputs = [rng.standard_normal((1, INPUT_SIZE)).astype(np.float32) for _ in range(MEASURED_ITERATIONS)]
    for _ in range(WARMUP_ITERATIONS):
        infer.infer({compiled.input(0): sample})

    first_start = time.perf_counter_ns()
    infer.infer({compiled.input(0): sample})
    first_latency_ms = (time.perf_counter_ns() - first_start) / 1e6

    latencies_ms = []
    for item in inputs:
        start = time.perf_counter_ns()
        infer.infer({compiled.input(0): item})
        latencies_ms.append((time.perf_counter_ns() - start) / 1e6)

    ordered = sorted(latencies_ms)
    p95 = ordered[int(np.ceil(0.95 * len(ordered))) - 1]
    total_seconds = sum(latencies_ms) / 1000.0
    execution_devices = compiled.get_property("EXECUTION_DEVICES")
    device_name = core.get_property("CPU", "FULL_DEVICE_NAME")

    print("OpenVINO synthetic runtime feasibility benchmark (not trained gameplay model)")
    print(f"Python: {platform.python_version()}")
    print(f"OpenVINO: {ov.__version__}")
    print(f"NumPy: {np.__version__}")
    print(f"CPU device name: {device_name}")
    print(f"Execution device(s): {execution_devices}")
    print(f"Model dimensions: {INPUT_SIZE} -> {HIDDEN_1} -> {HIDDEN_2} -> {OUTPUT_SIZE}; FP32")
    print(f"Configuration: batch=1, warm-up={WARMUP_ITERATIONS}, measured={MEASURED_ITERATIONS}, seed={SEED}")
    print(f"Model construction: {construction_seconds * 1000:.3f} ms")
    print(f"CPU compilation: {compile_seconds * 1000:.3f} ms")
    print(f"First inference latency (after warm-up): {first_latency_ms:.3f} ms")
    print(f"Warm inference latency mean: {statistics.mean(latencies_ms):.3f} ms")
    print(f"Warm inference latency median: {statistics.median(latencies_ms):.3f} ms")
    print(f"Warm inference latency p95: {p95:.3f} ms")
    print(f"Warm inference latency maximum: {max(latencies_ms):.3f} ms")
    print(f"Sequential throughput: {MEASURED_ITERATIONS / total_seconds:.2f} inferences/s")
    print(f"NumPy comparison: PASS (max absolute difference={max_difference:.9g}; rtol={RTOL}, atol={ATOL})")


if __name__ == "__main__":
    main()
