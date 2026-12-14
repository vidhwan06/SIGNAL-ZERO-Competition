"""Bounded current-frame parity with identical saved RGB/FP32/NCHW tensors.

Run in the existing OpenVINO environment; PyTorch runs in its existing environment.
No exports, training, installs, downloads, production changes, or ground truth input.
"""
from __future__ import annotations

import argparse
from dataclasses import asdict
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import time

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
NAMES = ["spawn", "low-flight", "high-recon", "settlement", "relay", "roof", "west",
         "kelagur-low", "west-high", "bank", "river", "woodland"]


def digest(path):
    return sha256(Path(path).read_bytes()).hexdigest()


def compare_boxes(left, right, min_iou=.99, max_confidence_difference=.01):
    from parity import iou
    available = set(range(len(right)))
    matches, unmatched = [], []
    for index, item in sorted(enumerate(left), key=lambda pair: pair[1]["confidence"], reverse=True):
        overlaps = [(iou(item["bbox_xyxy"], right[j]["bbox_xyxy"]), j) for j in available
                    if item["class_id"] == right[j]["class_id"]]
        overlap, best = max(overlaps, default=(0., -1))
        if overlap < min_iou:
            unmatched.append(index)
            continue
        available.remove(best)
        matches.append({"left": index, "right": best, "iou": overlap,
                        "confidence_difference": abs(item["confidence"] - right[best]["confidence"])})
    return {"pass": not unmatched and not available and all(m["confidence_difference"] <= max_confidence_difference for m in matches),
            "matches": matches, "unmatched_left": unmatched, "unmatched_right": sorted(available)}


def score_distribution(raw):
    values = raw[0, 4, :]
    return {"max": float(values.max()), "quantiles_50_90_99": np.quantile(values, [.5, .9, .99]).tolist(),
            "candidate_counts": {str(t): int((values >= t).sum()) for t in [.01, .05, .1, .25, .5]}}


def torch_worker(folder, checkpoint):
    # The worker deliberately does not import OpenVINO or the production decoder.
    import cv2
    import torch
    import ultralytics
    from ultralytics import YOLO
    from ultralytics.data.augment import LetterBox
    from ultralytics.utils.ops import non_max_suppression

    if not checkpoint.is_file():
        raise FileNotFoundError(checkpoint)
    model = YOLO(str(checkpoint), task="detect").model.cpu().float().eval()
    model.fuse(verbose=False)
    plan = json.loads((folder / "inputs.json").read_text())
    report = {"torch": torch.__version__, "ultralytics": ultralytics.__version__, "images": {}}
    with torch.inference_mode():
        for entry in plan:
            name = entry["name"]
            saved = folder / (name + "-input.npy")
            if digest(saved) != entry["tensor_file_sha256"]:
                raise ValueError("Shared tensor integrity failure")
            tensor = np.load(saved, allow_pickle=False)
            with Image.open(entry["image"]) as image:
                rgb = np.array(image.convert("RGB"))
            # Explicit full-square OpenCV reference, no minimum-rectangle auto padding.
            cv_rgb = LetterBox((640, 640), auto=False, stride=32)(image=rgb)
            cv_tensor = np.ascontiguousarray(cv_rgb.transpose(2, 0, 1)[None], dtype=np.float32) / np.float32(255.)
            np.save(folder / (name + "-opencv-input.npy"), cv_tensor, allow_pickle=False)
            item = {"tensor_file_sha256": digest(saved), "rgb_sha256": sha256(rgb.tobytes()).hexdigest(),
                    "opencv_version": cv2.__version__, "normalization": "RGB FP32 NCHW /255",
                    "opencv_auto_false_shape": list(cv_tensor.shape),
                    "native_pytorch_auto_shape": list(LetterBox((640, 640), auto=True, stride=32)(image=rgb).shape)}
            for suffix, value in [("pytorch", tensor), ("opencv-pytorch", cv_tensor)]:
                prediction = model(torch.from_numpy(value))
                raw = (prediction[0] if isinstance(prediction, tuple) else prediction).cpu().numpy()
                if raw.shape != (1, 5, 8400) or not np.isfinite(raw).all():
                    raise ValueError(f"Unexpected PyTorch output {raw.shape}")
                np.save(folder / f"{name}-{suffix}.npy", raw, allow_pickle=False)
                boxes = non_max_suppression(torch.from_numpy(raw.copy()), conf_thres=.25, iou_thres=.5, nc=1, max_det=300)[0].tolist()
                item[suffix + "_ultralytics_nms"] = [{"class_id": int(b[5]), "confidence": b[4], "bbox_xyxy": b[:4]} for b in boxes]
            report["images"][name] = item
    (folder / "pytorch.json").write_text(json.dumps(report, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "runs/aura-vision/sz05b1-parity")
    parser.add_argument("--images", type=Path, default=ROOT / "runs/aura-vision/astra-settlements-20261213/pass10")
    parser.add_argument("--checkpoint", type=Path, default=ROOT / "runs/aura-vision/pilot-seed-422/weights/best.pt")
    parser.add_argument("--model", type=Path, default=ROOT / "distribution/aura-vision-openvino/pilot-seed-422-clean")
    parser.add_argument("--pytorch-python", type=Path, default=ROOT / ".venv-yolo/Scripts/python.exe")
    parser.add_argument("--worker", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.worker:
        torch_worker(args.output_dir.resolve(), args.checkpoint.resolve())
        return 0

    from openvino_detector import OpenVINODetector, preprocess_rgb, decode_yolo_output, restore_boxes
    started = time.perf_counter()
    folder = args.output_dir.resolve()
    if folder.exists():
        raise FileExistsError(f"Refusing to overwrite diagnostic evidence: {folder}")
    paths = [(name, args.images / (name + ".png")) for name in NAMES]
    paths.append(("square-control-0076", ROOT / "data/aura-pilot/images/validation/image-0076.png"))
    for _, path in paths:
        if not path.is_file():
            raise FileNotFoundError(path)
    if not args.pytorch_python.is_file() or not args.checkpoint.is_file():
        raise FileNotFoundError("Existing PyTorch environment/checkpoint required; downloads are forbidden")
    metadata = json.loads((args.model / "model_metadata.json").read_text())
    checkpoint_hash = digest(args.checkpoint)
    if checkpoint_hash != metadata["source_checkpoint_sha256"]:
        raise ValueError("Frozen IR does not match the selected checkpoint provenance")
    manifest = json.loads((args.model / "SHA256SUMS.json").read_text(encoding="utf-8-sig"))
    for item in manifest["files"]:
        if digest(args.model / item["file"]) != item["sha256"]:
            raise ValueError("Frozen model manifest mismatch")
    folder.mkdir(parents=True)
    entries, transforms = [], {}
    for name, path in paths:
        tensor, transform = preprocess_rgb(path)
        np.save(folder / (name + "-input.npy"), tensor, allow_pickle=False)
        with Image.open(path) as image:
            rgb_hash = sha256(np.array(image.convert("RGB")).tobytes()).hexdigest()
        entries.append({"name": name, "image": str(path.resolve()), "image_sha256": digest(path),
                        "rgb_sha256": rgb_hash, "tensor_file_sha256": digest(folder / (name + "-input.npy")),
                        "transform": asdict(transform)})
        transforms[name] = transform
    (folder / "inputs.json").write_text(json.dumps(entries, indent=2))
    subprocess.run([str(args.pytorch_python.resolve()), "-B", str(Path(__file__).resolve()), "--worker",
                    "--output-dir", str(folder), "--checkpoint", str(args.checkpoint.resolve())], check=True)
    pytorch = json.loads((folder / "pytorch.json").read_text())
    detector = OpenVINODetector(args.model)

    def detections(raw, transform):
        return restore_boxes(decode_yolo_output(raw, 1, .25, .5), transform)

    results = []
    for entry in entries:
        name, transform = entry["name"], transforms[entry["name"]]
        worker = pytorch["images"][name]
        if worker["tensor_file_sha256"] != entry["tensor_file_sha256"] or worker["rgb_sha256"] != entry["rgb_sha256"]:
            raise ValueError("PyTorch/OpenVINO input RGB/tensor mismatch")
        tensor = np.load(folder / (name + "-input.npy"), allow_pickle=False)
        pt = np.load(folder / (name + "-pytorch.npy"), allow_pickle=False)
        ov = detector.infer_raw(tensor)
        np.save(folder / (name + "-openvino.npy"), ov, allow_pickle=False)
        if ov.shape != pt.shape or not np.isfinite(ov).all():
            raise ValueError("Raw tensor output contract failure")
        cv_tensor = np.load(folder / (name + "-opencv-input.npy"), allow_pickle=False)
        cv_pt = np.load(folder / (name + "-opencv-pytorch.npy"), allow_pickle=False)
        pt_boxes, ov_boxes = detections(pt, transform), detections(ov, transform)
        native_nms = restore_boxes(worker["pytorch_ultralytics_nms"], transform)
        conversion = compare_boxes(pt_boxes, ov_boxes)
        nms = compare_boxes(pt_boxes, native_nms)
        confidence_error = float(np.abs(pt[:, 4:] - ov[:, 4:]).max())
        results.append({"name": name, "transform": entry["transform"], "identical_tensor_sha256": entry["tensor_file_sha256"],
                        "raw_output_shape": list(pt.shape), "raw_coordinate_max_abs_error": float(np.abs(pt[:, :4] - ov[:, :4]).max()),
                        "raw_confidence_max_abs_error": confidence_error,
                        "pytorch_scores": score_distribution(pt), "openvino_scores": score_distribution(ov),
                        "pytorch_detections": pt_boxes, "openvino_detections": ov_boxes,
                        "conversion": conversion, "independent_ultralytics_nms": nms,
                        "conversion_pass": conversion["pass"] and nms["pass"] and confidence_error <= .01,
                        "preprocessing_only": {"tensor_max_abs_difference": float(np.abs(tensor - cv_tensor).max()),
                                               "tensor_mean_abs_difference": float(np.abs(tensor - cv_tensor).mean()),
                                               "raw_score_max_abs_difference": float(np.abs(pt[:, 4:] - cv_pt[:, 4:]).max()),
                                               "pillow_vs_opencv_detections": compare_boxes(pt_boxes, detections(cv_pt, transform)),
                                               "opencv_pytorch_scores": score_distribution(cv_pt),
                                               "native_pytorch_auto_shape": worker["native_pytorch_auto_shape"]}})
    # All-empty comparisons cannot constitute a detection parity pass.
    matched = [m for result in results for m in result["conversion"]["matches"]]
    widescreen_matches = [m for result in results if not result["name"].startswith("square-control-") for m in result["conversion"]["matches"]]
    passed = all(result["conversion_pass"] for result in results) and bool(widescreen_matches)
    report = {"status": "pass" if passed else "deviations", "image_count": len(results), "matched_detections": len(matched),
              "widescreen_matched_detections": len(widescreen_matches),
              "min_matched_iou": min((m["iou"] for m in matched), default=None),
              "max_matched_confidence_difference": max((m["confidence_difference"] for m in matched), default=None),
              "thresholds": {"production_confidence": .25, "nms_iou": .5, "parity_iou": .99, "confidence_difference": .01},
              "checkpoint_sha256": checkpoint_hash, "model_manifest": manifest, "torch": pytorch["torch"],
              "execution_devices": detector.actual_devices, "elapsed_seconds": time.perf_counter() - started,
              "note": "Same saved Pillow RGB tensor for conversion parity. OpenCV experiment is preprocessing-only, not conversion failure. No accuracy or latency benchmark claim.",
              "images": results}
    (folder / "report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps({key: value for key, value in report.items() if key not in ("images", "model_manifest")}, indent=2))
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
