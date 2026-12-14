"""Serialize native OpenVINO CPU predictions on validation RGB images."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import openvino as ov

from openvino_detector import OpenVINODetector


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True, help="Export directory or OpenVINO XML")
    parser.add_argument("--images", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--confidence", type=float, default=0.25)
    parser.add_argument("--iou", type=float, default=0.5)
    args = parser.parse_args()
    if not args.images.is_dir():
        raise FileNotFoundError(f"Validation images not found: {args.images}")
    image_paths = sorted(args.images.glob("*.png"))
    if len(image_paths) != 20:
        raise ValueError(f"Expected 20 validation images, found {len(image_paths)}")
    detector = OpenVINODetector(args.model, performance_hint="LATENCY")
    images = {path.name: detector.predict(path, args.confidence, args.iou) for path in image_paths}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({"engine": "openvino-cpu", "openvino_version": ov.__version__, "input_shape": detector.input_shape, "output_shape": detector.output_shape, "actual_devices": detector.actual_devices, "confidence_threshold": args.confidence, "iou_threshold": args.iou, "images": images}, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
