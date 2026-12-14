"""Run separate PyTorch/OpenVINO processes and compare 20 validation images."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any


REPO_ROOT = Path(__file__).resolve().parents[2]


def iou(a: list[float], b: list[float]) -> float:
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    intersection = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
    area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
    union = area_a + area_b - intersection
    return intersection / union if union else 0.0


def read_ground_truth(image_dir: Path, label_dir: Path) -> dict[str, list[list[float]]]:
    result = {}
    for image in sorted(image_dir.glob("*.png")):
        label = label_dir / f"{image.stem}.txt"
        if not label.is_file():
            raise FileNotFoundError(f"Missing validation annotation: {label}")
        boxes = []
        for row in label.read_text(encoding="utf-8").splitlines():
            if not row.strip():
                continue
            class_id, cx, cy, width, height = row.split()
            if int(class_id) != 0:
                raise ValueError(f"Unexpected class in {label}")
            cx, cy, width, height = map(float, (cx, cy, width, height))
            boxes.append([(cx - width / 2) * 640, (cy - height / 2) * 640,
                          (cx + width / 2) * 640, (cy + height / 2) * 640])
        result[image.name] = boxes
    return result


def raw_counts(predictions: list[dict[str, Any]], ground_truth: list[list[float]], threshold: float) -> dict[str, int]:
    available = set(range(len(ground_truth)))
    true_positives = 0
    for prediction in sorted(predictions, key=lambda item: item["confidence"], reverse=True):
        overlaps = [(iou(prediction["bbox_xyxy"], ground_truth[index]), index) for index in available]
        best_iou, best_index = max(overlaps, default=(0.0, -1))
        if best_iou >= threshold:
            available.remove(best_index)
            true_positives += 1
    return {"tp": true_positives, "fp": len(predictions) - true_positives, "fn": len(available), "ground_truth": len(ground_truth), "predictions": len(predictions)}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", type=Path, default=REPO_ROOT / "runs/aura-vision/pilot-seed-422/weights/best.pt")
    parser.add_argument("--model-dir", type=Path, default=REPO_ROOT / "runs/aura-vision-openvino/pilot-seed-422")
    parser.add_argument("--data", type=Path, default=REPO_ROOT / "data/aura-pilot")
    parser.add_argument("--output-dir", type=Path, default=REPO_ROOT / "runs/aura-vision-openvino/parity")
    parser.add_argument("--pytorch-python", type=Path, default=REPO_ROOT / ".venv-yolo/Scripts/python.exe")
    parser.add_argument("--openvino-python", type=Path, default=REPO_ROOT / ".venv-openvino/Scripts/python.exe")
    parser.add_argument("--confidence", type=float, default=0.25)
    parser.add_argument("--iou", type=float, default=0.5)
    parser.add_argument("--parity-iou", type=float, default=0.95)
    parser.add_argument("--max-confidence-difference", type=float, default=0.01)
    args = parser.parse_args()
    for python in (args.pytorch_python, args.openvino_python):
        if not python.is_file():
            raise FileNotFoundError(f"Environment Python not found: {python}")
    if not args.checkpoint.is_file() or not args.model_dir.is_dir():
        raise FileNotFoundError("Checkpoint or OpenVINO model directory is missing")
    image_dir = args.data / "images" / "validation"
    label_dir = args.data / "labels" / "validation"
    image_paths = sorted(image_dir.glob("*.png"))
    if len(image_paths) != 20:
        raise ValueError(f"Expected 20 validation images, found {len(image_paths)}")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    pytorch_file = args.output_dir / "pytorch_predictions.json"
    openvino_file = args.output_dir / "openvino_predictions.json"
    common = ["--images", str(image_dir), "--confidence", str(args.confidence), "--iou", str(args.iou)]
    subprocess.run([str(args.pytorch_python), str(Path(__file__).with_name("pytorch_predictions.py")), "--checkpoint", str(args.checkpoint), *common, "--output", str(pytorch_file)], check=True)
    subprocess.run([str(args.openvino_python), str(Path(__file__).with_name("openvino_predictions.py")), "--model", str(args.model_dir), *common, "--output", str(openvino_file)], check=True)

    pytorch = json.loads(pytorch_file.read_text(encoding="utf-8"))["images"]
    openvino = json.loads(openvino_file.read_text(encoding="utf-8"))["images"]
    ground_truth = read_ground_truth(image_dir, label_dir)
    if set(pytorch) != set(openvino) or set(pytorch) != set(ground_truth):
        raise RuntimeError("Prediction output image sets do not match each other and the validation set")

    image_reports = []
    count_difference_images = []
    matched_ious, confidence_differences = [], []
    raw = {"pytorch": {"tp": 0, "fp": 0, "fn": 0}, "openvino": {"tp": 0, "fp": 0, "fn": 0}}
    for image_name in sorted(ground_truth):
        pt_detections, ov_detections = pytorch[image_name], openvino[image_name]
        unmatched_pt = set(range(len(pt_detections)))
        matches = []
        for ov_index, ov_detection in sorted(enumerate(ov_detections), key=lambda pair: pair[1]["confidence"], reverse=True):
            candidates = [(iou(ov_detection["bbox_xyxy"], pt_detections[index]["bbox_xyxy"]), index)
                          for index in unmatched_pt if ov_detection["class_id"] == pt_detections[index]["class_id"]]
            overlap, pt_index = max(candidates, default=(0.0, -1))
            if overlap >= args.parity_iou:
                unmatched_pt.remove(pt_index)
                confidence_delta = abs(ov_detection["confidence"] - pt_detections[pt_index]["confidence"])
                matched_ious.append(overlap)
                confidence_differences.append(confidence_delta)
                matches.append({"pytorch_index": pt_index, "openvino_index": ov_index, "iou": overlap, "confidence_difference": confidence_delta})
        unmatched_ov = sorted(set(range(len(ov_detections))) - {item["openvino_index"] for item in matches})
        count_delta = len(ov_detections) - len(pt_detections)
        if count_delta:
            count_difference_images.append({"image": image_name, "pytorch_count": len(pt_detections), "openvino_count": len(ov_detections), "delta": count_delta})
        image_reports.append({"image": image_name, "pytorch_count": len(pt_detections), "openvino_count": len(ov_detections), "count_delta": count_delta,
                              "matched": matches, "unmatched_pytorch": sorted(unmatched_pt), "unmatched_openvino": unmatched_ov})
        for engine, detections in (("pytorch", pt_detections), ("openvino", ov_detections)):
            counts = raw_counts(detections, ground_truth[image_name], args.iou)
            for key in ("tp", "fp", "fn"):
                raw[engine][key] += counts[key]

    report = {
        "status": "pass" if not count_difference_images and not any(item["unmatched_pytorch"] or item["unmatched_openvino"] for item in image_reports)
                  and all(value >= args.parity_iou for value in matched_ious)
                  and all(value <= args.max_confidence_difference for value in confidence_differences) else "deviations",
        "validation_image_count": len(ground_truth),
        "thresholds": {"confidence": args.confidence, "nms_iou": args.iou, "parity_box_iou": args.parity_iou, "max_absolute_confidence_difference": args.max_confidence_difference},
        "detection_count_difference_images": count_difference_images,
        "matched_detection_count": len(matched_ious),
        "unmatched_pytorch_count": sum(len(item["unmatched_pytorch"]) for item in image_reports),
        "unmatched_openvino_count": sum(len(item["unmatched_openvino"]) for item in image_reports),
        "bbox_iou": {"min": min(matched_ious) if matched_ious else None, "mean": sum(matched_ious) / len(matched_ious) if matched_ious else None},
        "absolute_confidence_difference": {"max": max(confidence_differences) if confidence_differences else None, "mean": sum(confidence_differences) / len(confidence_differences) if confidence_differences else None},
        "raw_counts_at_iou_threshold": raw,
        "per_image": image_reports,
        "prediction_files": {"pytorch": str(pytorch_file), "openvino": str(openvino_file)},
    }
    report_path = args.output_dir / "parity_report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Parity {report['status']}: report saved to {report_path}")
    return 0 if report["status"] == "pass" else 1


if __name__ == "__main__":
    raise SystemExit(main())
