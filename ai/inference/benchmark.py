"""Synchronous batch-one OpenVINO CPU benchmark on validation RGB images."""

from __future__ import annotations

import argparse
import json
import statistics
import time
from pathlib import Path

import openvino as ov

from openvino_detector import OpenVINODetector, decode_yolo_output, preprocess_rgb, restore_boxes


REPO_ROOT = Path(__file__).resolve().parents[2]


def summarize(values: list[float]) -> dict[str, float]:
    ordered = sorted(values)
    p95_index = min(len(ordered) - 1, int(0.95 * len(ordered)))
    return {"min_ms": ordered[0], "mean_ms": statistics.fmean(ordered), "median_ms": statistics.median(ordered),
            "p95_ms": ordered[p95_index], "max_ms": ordered[-1]}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, default=REPO_ROOT / "runs/aura-vision-openvino/pilot-seed-422")
    parser.add_argument("--images", type=Path, default=REPO_ROOT / "data/aura-pilot/images/validation")
    parser.add_argument("--output", type=Path, default=REPO_ROOT / "runs/aura-vision-openvino/benchmark.json")
    parser.add_argument("--warmup", type=int, default=20)
    parser.add_argument("--iterations", type=int, default=200)
    parser.add_argument("--confidence", type=float, default=0.25)
    parser.add_argument("--iou", type=float, default=0.5)
    args = parser.parse_args()
    if args.warmup < 20 or args.iterations < 200:
        parser.error("Benchmark requires at least 20 warmups and 200 measured iterations")
    image_paths = sorted(args.images.glob("*.png"))
    if len(image_paths) < 20:
        raise ValueError(f"Expected at least 20 validation images, found {len(image_paths)}")
    detector = OpenVINODetector(args.model, performance_hint="LATENCY")

    first_tensor, _ = preprocess_rgb(image_paths[0], detector.input_height, detector.input_width)
    first_start = time.perf_counter_ns()
    detector._run_compiled(first_tensor)
    first_inference_ms = (time.perf_counter_ns() - first_start) / 1_000_000

    prepared = [preprocess_rgb(path, detector.input_height, detector.input_width) for path in image_paths[:20]]
    for index in range(args.warmup):
        detector._run_compiled(prepared[index % len(prepared)][0])

    inference_times, preprocessing_times, postprocessing_times, end_to_end_times = [], [], [], []
    for index in range(args.iterations):
        image = image_paths[index % len(image_paths)]
        start = time.perf_counter_ns()
        tensor, transform = preprocess_rgb(image, detector.input_height, detector.input_width)
        after_preprocess = time.perf_counter_ns()
        raw = detector._run_compiled(tensor)
        after_inference = time.perf_counter_ns()
        decoded = decode_yolo_output(raw, len(detector.class_names), args.confidence, args.iou)
        restore_boxes(decoded, transform)
        end = time.perf_counter_ns()
        preprocessing_times.append((after_preprocess - start) / 1_000_000)
        inference_times.append((after_inference - after_preprocess) / 1_000_000)
        postprocessing_times.append((end - after_inference) / 1_000_000)
        end_to_end_times.append((end - start) / 1_000_000)

    report = {
        "model": str(detector.xml_path),
        "openvino_version": ov.__version__,
        "compiled_devices": detector.actual_devices,
        "model_precision": detector.metadata.get("precision", {"input": detector.input_type, "output": detector.output_type, "constants": detector.metadata.get("constant_element_type_counts", {})}),
        "input_shape": detector.input_shape,
        "output_shape": detector.output_shape,
        "batch_size": 1,
        "synchronous": True,
        "performance_hint": "LATENCY",
        "validation_images": len(image_paths),
        "warmup_iterations": args.warmup,
        "measured_iterations": args.iterations,
        "confidence_threshold": args.confidence,
        "nms_iou_threshold": args.iou,
        "compile_time_ms": detector.compile_time_ms,
        "first_inference_before_warmup_ms": first_inference_ms,
        "inference_latency": summarize(inference_times),
        "preprocessing_latency": summarize(preprocessing_times),
        "postprocessing_latency": summarize(postprocessing_times),
        "end_to_end_latency": summarize(end_to_end_times),
        "note": "Single-process CPU latency benchmark; no PyTorch speedup claim is made.",
    }
    output = args.output.expanduser().resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"OpenVINO CPU benchmark report: {output}")
    print(json.dumps({key: report[key] for key in ("compiled_devices", "compile_time_ms", "first_inference_before_warmup_ms", "inference_latency", "preprocessing_latency", "postprocessing_latency", "end_to_end_latency")}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
