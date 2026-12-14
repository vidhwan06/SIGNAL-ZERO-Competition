"""Evaluate one selected YOLO checkpoint on validation and held-out test data."""

from __future__ import annotations

import argparse
import json
import math
import tempfile
import time
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

from validate_dataset import DatasetAudit, validate_dataset, write_runtime_yaml
from offline import local_checkpoint, offline_execution, sha256


REPO_ROOT = Path(__file__).resolve().parents[2]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=REPO_ROOT / "data/aura-pilot/dataset.yaml")
    parser.add_argument("--weights", type=Path, required=True, help="Selected best.pt checkpoint")
    parser.add_argument("--output-dir", type=Path, default=REPO_ROOT / "runs/aura-vision/evaluation")
    parser.add_argument("--training-summary", type=Path, help="Optional training_summary.json")
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=4)
    parser.add_argument("--workers", type=int, default=0)
    parser.add_argument("--conf", type=float, default=0.25, help="Threshold for per-image counts/previews")
    parser.add_argument("--match-iou", type=float, default=0.5, help="IoU threshold for raw TP/FP/FN counts")
    parser.add_argument("--split", choices=("validation", "test", "both"), default="validation")
    parser.add_argument("--confirm-checkpoint-selected", action="store_true", help="Required before touching held-out test metrics")
    args = parser.parse_args()
    if min(args.imgsz, args.batch) <= 0 or args.workers < 0 or not 0 <= args.conf <= 1 or not 0 < args.match_iou <= 1:
        parser.error("imgsz/batch must be positive; workers non-negative; thresholds must be in range")
    if args.split in ("test", "both") and not args.confirm_checkpoint_selected:
        parser.error("Held-out test requires --confirm-checkpoint-selected; select/freeze weights using validation only")
    return args


def box_iou(a: list[float], b: list[float]) -> float:
    left, top = max(a[0], b[0]), max(a[1], b[1])
    right, bottom = min(a[2], b[2]), min(a[3], b[3])
    intersection = max(0.0, right - left) * max(0.0, bottom - top)
    area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
    area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
    union = area_a + area_b - intersection
    return intersection / union if union > 0 else 0.0


def normalized_to_pixels(box: tuple[float, float, float, float], width: int, height: int) -> list[float]:
    cx, cy, box_width, box_height = box
    return [(cx - box_width / 2) * width, (cy - box_height / 2) * height,
            (cx + box_width / 2) * width, (cy + box_height / 2) * height]


def match_predictions(ground_truth: list[list[float]], predictions: list[dict[str, Any]], iou_threshold: float) -> tuple[list[dict[str, Any]], list[int]]:
    unmatched = set(range(len(ground_truth)))
    evaluated = []
    for prediction in sorted(predictions, key=lambda item: item["confidence"], reverse=True):
        candidates = [(box_iou(prediction["xyxy"], ground_truth[index]), index) for index in unmatched]
        best_iou, best_index = max(candidates, default=(0.0, -1))
        if best_iou >= iou_threshold:
            unmatched.remove(best_index)
            evaluated.append({**prediction, "matched_ground_truth": best_index, "iou": best_iou, "outcome": "true_positive"})
        else:
            evaluated.append({**prediction, "matched_ground_truth": None, "iou": best_iou, "outcome": "false_positive"})
    return evaluated, sorted(unmatched)


def _draw_preview(image_path: Path, ground_truth: list[list[float]], predictions: list[dict[str, Any]], output: Path) -> None:
    with Image.open(image_path) as source:
        image = source.convert("RGB")
    draw = ImageDraw.Draw(image)
    for index, box in enumerate(ground_truth):
        coords = tuple(round(value) for value in box)
        draw.rectangle(coords, outline=(30, 220, 70), width=3)
        draw.text((coords[0] + 2, max(0, coords[1] - 12)), f"GT {index}", fill=(30, 220, 70))
    for prediction in predictions:
        coords = tuple(round(value) for value in prediction["xyxy"])
        draw.rectangle(coords, outline=(255, 55, 45), width=3)
        draw.text((coords[0] + 2, max(0, coords[1] - 12)), f"{prediction['confidence']:.2f}", fill=(255, 55, 45))
    output.parent.mkdir(parents=True, exist_ok=True)
    image.save(output)


def _metric(value: Any) -> float | None:
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if math.isfinite(result) else None


def object_strata(frame: dict[str, Any], gt_index: int) -> list[str]:
    """Measured model-space size and source annotation flags; not pose names."""
    box = frame["labels"][gt_index]["yolo"]
    short = min(box[2], box[3]) * 640
    tags = ["near" if short >= 40 else "medium" if short >= 16 else "distant"]
    source = frame["training"]["labels"][gt_index]
    if source["box"].get("clipped"):
        tags.append("clipped")
    if source["visibleSamples"] > 0 and source["occludedSamples"] > 0:
        tags.append("occluded")
    return tags


def evaluate_split(model: Any, audit: DatasetAudit, data_yaml: Path, split: str, args: argparse.Namespace, output_dir: Path) -> dict[str, Any]:
    yolo_split = "val" if split == "validation" else "test"
    start = time.perf_counter()
    validation = model.val(data=str(data_yaml), split=yolo_split, imgsz=args.imgsz, batch=args.batch,
                           device="cpu", workers=args.workers, conf=0.001, iou=0.6,
                           plots=False, project=str(output_dir / "ultralytics"), name=split, exist_ok=True)
    validation_seconds = time.perf_counter() - start
    box_metrics = validation.box
    metric_values = {
        "precision": _metric(box_metrics.mp),
        "recall": _metric(box_metrics.mr),
        "map50": _metric(box_metrics.map50),
        "map50_95": _metric(box_metrics.map),
    }

    image_paths = audit.images[split]
    results = model.predict(source=[str(path) for path in image_paths], imgsz=args.imgsz, batch=args.batch,
                            device="cpu", workers=args.workers, conf=args.conf, iou=0.6,
                            verbose=False, save=False, stream=False)
    if len(results) != len(image_paths):
        raise RuntimeError(f"Prediction count mismatch for {split}: {len(results)} results for {len(image_paths)} images")

    per_image = []
    aggregate = {"ground_truth": 0, "predictions": 0, "true_positives": 0, "false_positives": 0, "missed_buildings": 0}
    negative_images_with_fp = []
    missed_buildings = []
    manifest = json.loads((audit.root / "manifest.json").read_text(encoding="utf-8"))
    representative = manifest.get("format") == "sz05b2-representative-v1"
    frames = {frame["image"]: frame for frame in manifest["frames"]}
    strata = {tag: {"ground_truth": 0, "true_positives": 0, "missed_buildings": 0}
              for tag in ("near", "medium", "distant", "occluded", "clipped")}
    previews_dir = output_dir / "previews" / split
    for image_path, result in zip(image_paths, results):
        if Path(result.path).resolve() != image_path.resolve():
            raise RuntimeError(f"Prediction/image order mismatch: {result.path} != {image_path}")
        with Image.open(image_path) as image:
            width, height = image.size
        ground_truth = [normalized_to_pixels(box, width, height) for box in audit.labels[image_path]]
        predictions = []
        if result.boxes is not None:
            xyxy = result.boxes.xyxy.cpu().tolist()
            confidences = result.boxes.conf.cpu().tolist()
            class_ids = result.boxes.cls.cpu().tolist()
            for coordinates, confidence, class_id in zip(xyxy, confidences, class_ids):
                if int(class_id) == 0:
                    predictions.append({"class": "building", "confidence": float(confidence), "xyxy": [float(v) for v in coordinates]})
        evaluated_predictions, unmatched = match_predictions(ground_truth, predictions, args.match_iou)
        if representative:
            frame = frames[image_path.relative_to(audit.root).as_posix()]
            for gt_index in range(len(ground_truth)):
                for tag in object_strata(frame, gt_index):
                    strata[tag]["ground_truth"] += 1
                    strata[tag]["missed_buildings" if gt_index in unmatched else "true_positives"] += 1
        true_positives = sum(item["outcome"] == "true_positive" for item in evaluated_predictions)
        false_positives = len(evaluated_predictions) - true_positives
        for gt_index in unmatched:
            missed_buildings.append({"split": split, "image": image_path.name, "ground_truth_index": gt_index, "xyxy": ground_truth[gt_index]})
        negative_fp = len(ground_truth) == 0 and false_positives > 0
        if negative_fp:
            negative_images_with_fp.append({"split": split, "image": image_path.name, "false_positive_count": false_positives})
        item = {
            "image": image_path.relative_to(audit.root).as_posix(),
            "ground_truth_count": len(ground_truth),
            "prediction_count": len(evaluated_predictions),
            "true_positives": true_positives,
            "false_positives": false_positives,
            "missed_buildings": len(unmatched),
            "negative_image": not ground_truth,
            "false_positive_on_negative": negative_fp,
            "ground_truth_xyxy_pixels": ground_truth,
            "predictions": evaluated_predictions,
        }
        per_image.append(item)
        aggregate["ground_truth"] += len(ground_truth)
        aggregate["predictions"] += len(evaluated_predictions)
        aggregate["true_positives"] += true_positives
        aggregate["false_positives"] += false_positives
        aggregate["missed_buildings"] += len(unmatched)
        _draw_preview(image_path, ground_truth, evaluated_predictions, previews_dir / image_path.name)

    aggregate["negative_images"] = sum(item["negative_image"] for item in per_image)
    aggregate["negative_images_with_false_positives"] = len(negative_images_with_fp)
    aggregate["false_positives_on_negative_images"] = sum(item["false_positives"] for item in per_image if item["negative_image"])
    aggregate["negative_image_fp_rate"] = (len(negative_images_with_fp) / aggregate["negative_images"]
                                           if aggregate["negative_images"] else None)
    aggregate["raw_precision_at_conf_threshold"] = aggregate["true_positives"] / max(1, aggregate["predictions"])
    aggregate["raw_recall_at_conf_threshold"] = aggregate["true_positives"] / max(1, aggregate["ground_truth"])
    predictions_file = output_dir / "per-image" / f"{split}.json"
    predictions_file.parent.mkdir(parents=True, exist_ok=True)
    predictions_file.write_text(json.dumps(per_image, indent=2), encoding="utf-8")
    for values in strata.values():
        values["recall"] = values["true_positives"] / values["ground_truth"] if values["ground_truth"] else None
    return {
        "split": split,
        "image_count": len(image_paths),
        "metrics": metric_values,
        "raw_counts": aggregate,
        "object_strata_at_conf_threshold": strata if representative else None,
        "strata_policy": "Object recall/TP/FN only; overlapping occluded/clipped tags. AP and precision are whole-split metrics, not attributed to GT strata.",
        "negative_images_with_false_positives": negative_images_with_fp,
        "missed_buildings": missed_buildings,
        "per_image_predictions": str(predictions_file),
        "annotated_previews": str(previews_dir),
        "ultralytics_validation_seconds": validation_seconds,
    }


def run() -> int:
    args = parse_args()
    weights = local_checkpoint(args.weights)
    audit = validate_dataset(args.data)

    import ultralytics
    from ultralytics import YOLO

    output_dir = args.output_dir.expanduser().resolve()
    output_dir.mkdir(parents=True, exist_ok=False)
    model = YOLO(str(weights))
    with tempfile.TemporaryDirectory(prefix="signal-zero-yolo-eval-") as runtime_dir:
        runtime_yaml = write_runtime_yaml(audit, Path(runtime_dir) / "dataset.yaml", isolate=True,
                                          include_test=args.split != "validation")
        splits = ("validation", "test") if args.split == "both" else (args.split,)
        results = {split: evaluate_split(model, audit, runtime_yaml, split, args, output_dir) for split in splits}

    summary_path = args.training_summary
    if summary_path is None:
        candidate = weights.parent.parent / "training_summary.json"
        summary_path = candidate if candidate.is_file() else None
    training_summary = json.loads(summary_path.read_text(encoding="utf-8")) if summary_path and summary_path.is_file() else None
    report = {
        "status": "complete",
        "weights": str(weights),
        "weights_sha256": sha256(weights),
        "manifest_sha256": sha256(audit.root / "manifest.json"),
        "evaluation_entrypoint_sha256": sha256(Path(__file__)),
        "checkpoint_selection_confirmed": args.confirm_checkpoint_selected,
        "dataset_yaml": str(audit.yaml_path),
        "dataset_counts": audit.counts,
        "ultralytics_version": ultralytics.__version__,
        "torch_version": __import__("torch").__version__,
        "device": "cpu",
        "prediction_confidence_threshold": args.conf,
        "raw_count_iou_threshold": args.match_iou,
        "training_duration_seconds": training_summary.get("training_duration_seconds") if training_summary else None,
        "training_summary": str(summary_path) if summary_path and summary_path.is_file() else None,
        "test_split_policy": "Held-out test is evaluated once after checkpoint selection; do not tune against these metrics.",
        "results": results,
    }
    report_path = output_dir / "metrics.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Evaluation complete ({', '.join(results)}). Report: {report_path}")
    print("Raw TP/FP/missed counts are included per split and per image; interpret small held-out samples cautiously.")
    return 0


def main() -> int:
    with offline_execution():
        return run()


if __name__ == "__main__":
    raise SystemExit(main())
