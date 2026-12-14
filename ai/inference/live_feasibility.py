"""Review captured live gameplay RGB frames with the existing OpenVINO CPU detector."""

from __future__ import annotations

import argparse
import html
import json
import os
from collections import Counter
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

from openvino_detector import OpenVINODetector


IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
CATEGORIES = ("negative", "single", "multiple", "challenging")


def category_of(path: Path) -> str:
    prefix = path.stem.split("-", 1)[0].lower()
    return prefix if prefix in CATEGORIES else "uncategorized"


def annotate(image: Image.Image, detections: list[dict]) -> Image.Image:
    annotated = ImageOps.exif_transpose(image).convert("RGB")
    draw = ImageDraw.Draw(annotated)
    font = ImageFont.load_default()
    stroke = max(2, round(min(annotated.size) / 320))
    for detection in detections:
        x1, y1, x2, y2 = (int(round(value)) for value in detection["bbox_xyxy"])
        label = f'{detection.get("class_name") or detection["class_id"]} {detection["confidence"]:.3f}'
        draw.rectangle([x1, y1, x2, y2], outline=(220, 40, 30), width=stroke)
        text_box = draw.textbbox((x1, y1), label, font=font)
        text_width, text_height = text_box[2] - text_box[0], text_box[3] - text_box[1]
        text_y = max(0, y1 - text_height - 5)
        draw.rectangle([x1, text_y, x1 + text_width + 6, text_y + text_height + 4], fill=(220, 40, 30))
        draw.text((x1 + 3, text_y + 2), label, fill=(255, 255, 255), font=font)
    return annotated


def relative_url(path: Path, base: Path) -> str:
    return os.path.relpath(path, base).replace("\\", "/")


def write_index(output_dir: Path, rows: list[dict], report_path: Path) -> None:
    cards = []
    for row in rows:
        image = html.escape(row["original_url"])
        annotated = html.escape(row["annotated_url"])
        name = html.escape(row["image"])
        category = html.escape(row["category"])
        detections = row["detections"]
        if detections:
            detail = "<br>".join(
                f'{html.escape(str(detection.get("class_name") or detection["class_id"]))} '
                f'{detection["confidence"]:.3f} '
                f'[{", ".join(f"{value:.1f}" for value in detection["bbox_xyxy"])}]'
                for detection in detections
            )
        else:
            detail = "No detections at the configured threshold"
        cards.append(
            f'<article><h2>{name} <small>{category}</small></h2>'
            f'<div class="pair"><figure><img src="{image}" alt="captured {name}"><figcaption>captured RGB</figcaption></figure>'
            f'<figure><img src="{annotated}" alt="annotated {name}"><figcaption>predictions</figcaption></figure></div>'
            f'<p>{len(detections)} detection(s)</p><p class="detail">{detail}</p></article>'
        )
    document = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>SZ-02C.7A live feasibility review</title>
<style>
body{{margin:0;padding:24px;background:#111b18;color:#f5f2e9;font:14px/1.5 Arial,sans-serif}}
h1{{font-size:22px;margin:0 0 8px}}p.lead{{max-width:900px;color:#d8d4c3}}
article{{margin:24px 0;padding:16px;background:#1b2a26;border:1px solid #d8c38b}}
h2{{font-size:15px;margin:0 0 12px}}h2 small{{color:#e3cb91;margin-left:8px}}
.pair{{display:grid;grid-template-columns:1fr 1fr;gap:12px}}figure{{margin:0}}img{{width:100%;display:block;background:#000}}
figcaption,.detail{{color:#c9c5b7;font-size:12px}}@media(max-width:720px){{.pair{{grid-template-columns:1fr}}}}
</style></head><body>
<h1>SZ-02C.7A live gameplay feasibility review</h1>
<p class="lead">Predictions below come only from the captured rendered RGB pixels. No ground-truth boxes, scene metadata, object identifiers or category labels were supplied to the detector. This is a feasibility review, not an accuracy benchmark.</p>
<p>Report: <code>{html.escape(report_path.name)}</code></p>
{''.join(cards)}
</body></html>
"""
    (output_dir / "index.html").write_text(document, encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True, help="OpenVINO IR directory or XML")
    parser.add_argument("--images", type=Path, default=Path("runs/aura-vision-openvino/live-feasibility"), help="Directory of captured gameplay RGB images")
    parser.add_argument("--output", type=Path, default=None, help="Review output directory (default: <images>/review)")
    parser.add_argument("--confidence", type=float, default=0.25)
    parser.add_argument("--iou", type=float, default=0.5)
    parser.add_argument("--minimum", type=int, default=8, help="Fail instead of reporting if fewer images are present")
    args = parser.parse_args()

    images_dir = args.images.expanduser().resolve()
    output_dir = (args.output or images_dir / "review").expanduser().resolve()
    if not images_dir.is_dir():
        raise FileNotFoundError(f"Captured image directory not found: {images_dir}")
    if not 0 <= args.confidence <= 1 or not 0 <= args.iou <= 1:
        raise ValueError("Confidence and IoU thresholds must be between 0 and 1")
    if args.minimum < 1:
        raise ValueError("Minimum image count must be positive")

    images = sorted(path for path in images_dir.iterdir() if path.is_file() and path.suffix.lower() in IMAGE_SUFFIXES and not path.stem.lower().endswith("-annotated"))
    if len(images) < args.minimum:
        print(f"Need at least {args.minimum} captured RGB frames in {images_dir}; found {len(images)}. Capture more frames first.")
        return 1

    output_dir.mkdir(parents=True, exist_ok=True)
    detector = OpenVINODetector(args.model)
    rows, category_counts = [], Counter()
    total_detections = 0
    for image_path in images:
        with Image.open(image_path) as opened:
            image = opened.convert("RGB")
        detections = detector.predict(image, confidence_threshold=args.confidence, iou_threshold=args.iou)
        annotated_path = output_dir / f"{image_path.stem}-annotated.png"
        annotate(image, detections).save(annotated_path)
        category = category_of(image_path)
        category_counts[category] += 1
        total_detections += len(detections)
        rows.append({
            "image": image_path.name,
            "category": category,
            "width": image.width,
            "height": image.height,
            "detection_count": len(detections),
            "detections": detections,
            "annotated": annotated_path.name,
            "original_url": relative_url(image_path, output_dir),
            "annotated_url": relative_url(annotated_path, output_dir),
        })

    report = {
        "status": "complete",
        "model": str(Path(args.model).expanduser().resolve()),
        "execution_devices": detector.actual_devices,
        "confidence_threshold": args.confidence,
        "iou_threshold": args.iou,
        "images_directory": str(images_dir),
        "review_directory": str(output_dir),
        "total_images": len(rows),
        "images_with_detections": sum(1 for row in rows if row["detection_count"]),
        "total_detections": total_detections,
        "category_image_counts": dict(sorted(category_counts.items())),
        "note": "Predictions use captured rendered RGB pixels only; no labels, scene metadata, object identifiers or ground-truth coordinates were detector inputs. These are feasibility observations, not accuracy metrics.",
        "images": rows,
    }
    report_path = output_dir / "report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    write_index(output_dir, rows, report_path)
    print(json.dumps({key: report[key] for key in ("total_images", "images_with_detections", "total_detections", "category_image_counts")}, indent=2))
    print(f"Review written to: {output_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
