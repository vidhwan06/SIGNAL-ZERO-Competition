"""Run one image through the native OpenVINO CPU detector."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from openvino_detector import OpenVINODetector


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True, help="OpenVINO IR directory or XML")
    parser.add_argument("--image", type=Path, required=True, help="RGB image path")
    parser.add_argument("--confidence", type=float, default=0.25)
    parser.add_argument("--iou", type=float, default=0.5)
    args = parser.parse_args()
    detector = OpenVINODetector(args.model)
    detections = detector.predict(args.image, confidence_threshold=args.confidence, iou_threshold=args.iou)
    print(json.dumps({"image": str(args.image.resolve()), "device": detector.actual_devices, "detections": detections}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
