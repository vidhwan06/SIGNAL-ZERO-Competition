"""Serialize CPU PyTorch predictions on validation RGB images for parity comparison."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import ultralytics
from ultralytics import YOLO


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", type=Path, required=True)
    parser.add_argument("--images", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--confidence", type=float, default=0.25)
    parser.add_argument("--iou", type=float, default=0.5)
    args = parser.parse_args()
    if not args.checkpoint.is_file() or not args.images.is_dir():
        raise FileNotFoundError("Checkpoint or validation image directory is missing")
    image_paths = sorted(args.images.glob("*.png"))
    if len(image_paths) != 20:
        raise ValueError(f"Expected 20 validation images, found {len(image_paths)}")

    model = YOLO(str(args.checkpoint), task="detect")
    names = {str(index): str(name) for index, name in model.names.items()}
    results = model.predict(source=[str(path) for path in image_paths], imgsz=640, batch=1, device="cpu",
                            conf=args.confidence, iou=args.iou, max_det=300, save=False, verbose=False)
    if len(results) != len(image_paths):
        raise RuntimeError("Ultralytics prediction result count differs from input image count")
    images = {}
    for image_path, result in zip(image_paths, results):
        if Path(result.path).resolve() != image_path.resolve():
            raise RuntimeError(f"Prediction ordering mismatch: {result.path} != {image_path}")
        detections = []
        if result.boxes is not None:
            for box, confidence, class_id in zip(result.boxes.xyxy.cpu().tolist(), result.boxes.conf.cpu().tolist(), result.boxes.cls.cpu().tolist()):
                index = int(class_id)
                detections.append({"class_id": index, "class_name": names[str(index)], "confidence": float(confidence), "bbox_xyxy": [float(value) for value in box]})
        images[image_path.name] = detections
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({"engine": "pytorch-cpu", "ultralytics_version": ultralytics.__version__, "input_size": [1, 3, 640, 640], "confidence_threshold": args.confidence, "iou_threshold": args.iou, "images": images}, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
