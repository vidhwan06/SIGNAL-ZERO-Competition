"""Validate the authored AURA Vision YOLO dataset before training or evaluation."""

from __future__ import annotations

import argparse
import json
import math
import shutil
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml
from PIL import Image

from representative_dataset import FORMAT as REPRESENTATIVE_FORMAT, SPLITS as REPRESENTATIVE_SPLITS, validate_representative


EXPECTED_SPLITS = {"train": 70, "validation": 20, "test": 10}
EXPECTED_SIZE = (640, 640)


@dataclass
class DatasetAudit:
    yaml_path: Path
    root: Path
    ultralytics_data: dict[str, Any]
    images: dict[str, list[Path]]
    labels: dict[Path, list[tuple[float, float, float, float]]]
    counts: dict[str, int]
    empty_annotations: dict[str, int]


def _load_names(value: Any) -> list[str]:
    if isinstance(value, list):
        return [str(item) for item in value]
    if isinstance(value, dict):
        try:
            return [str(value[index] if index in value else value[str(index)]) for index in range(len(value))]
        except (KeyError, TypeError):
            return []
    return []


def _parse_label(path: Path) -> list[tuple[float, float, float, float]]:
    result = []
    text = path.read_text(encoding="utf-8")
    for line_number, line in enumerate(text.splitlines(), start=1):
        if not line.strip():
            continue
        parts = line.split()
        if len(parts) != 5:
            raise ValueError(f"{path}:{line_number}: expected class_id cx cy width height")
        try:
            class_id = int(parts[0])
            x, y, width, height = (float(value) for value in parts[1:])
        except ValueError as error:
            raise ValueError(f"{path}:{line_number}: non-numeric YOLO label") from error
        if class_id != 0 or not all(math.isfinite(value) for value in (x, y, width, height)):
            raise ValueError(f"{path}:{line_number}: expected finite class-0 coordinates")
        if not (0 <= x <= 1 and 0 <= y <= 1 and 0 < width <= 1 and 0 < height <= 1):
            raise ValueError(f"{path}:{line_number}: coordinates are outside the normalized range")
        if x - width / 2 < -1e-6 or x + width / 2 > 1 + 1e-6 or y - height / 2 < -1e-6 or y + height / 2 > 1 + 1e-6:
            raise ValueError(f"{path}:{line_number}: box extends outside the image")
        result.append((x, y, width, height))
    return result


def validate_dataset(data_yaml: Path | str, *, manifest_override=None) -> DatasetAudit:
    yaml_path = Path(data_yaml).expanduser().resolve()
    if not yaml_path.is_file():
        raise FileNotFoundError(f"Dataset YAML not found: {yaml_path}")
    config = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    if not isinstance(config, dict):
        raise ValueError("Dataset YAML root must be a mapping")

    root_value = Path(str(config.get("path", "."))).expanduser()
    root = (root_value if root_value.is_absolute() else yaml_path.parent / root_value).resolve()
    if _load_names(config.get("names")) != ["building"]:
        raise ValueError("Dataset YAML must define exactly class 0: building")

    image_dirs: dict[str, Path] = {}
    for split, yaml_key in (("train", "train"), ("validation", "val"), ("test", "test")):
        split_value = config.get(yaml_key)
        if not isinstance(split_value, str):
            raise ValueError(f"Dataset YAML field {yaml_key!r} must be a single directory path")
        split_path = Path(split_value).expanduser()
        image_dir = (split_path if split_path.is_absolute() else root / split_path).resolve()
        if not image_dir.is_relative_to(root):
            raise ValueError(f"{yaml_key} image path escapes dataset root: {image_dir}")
        if not image_dir.is_dir():
            raise FileNotFoundError(f"Missing {split} image directory: {image_dir}")
        if image_dir.name != split:
            raise ValueError(f"Expected image folder images/{split}, got {image_dir}")
        image_dirs[split] = image_dir

    names = _load_names(config["names"])
    if config.get("nc", 1) != 1:
        raise ValueError("Only one building class is supported")
    manifest_path = root / "manifest.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Dataset manifest not found: {manifest_path}")
    manifest = manifest_override if manifest_override is not None else json.loads(manifest_path.read_text(encoding="utf-8"))
    representative = manifest.get("format") == REPRESENTATIVE_FORMAT
    expected_splits = REPRESENTATIVE_SPLITS if representative else EXPECTED_SPLITS
    expected_count = 150 if representative else 100
    if manifest.get("status") != "complete" or manifest.get("requestedImageCount") != expected_count or manifest.get("completedImageCount") != expected_count:
        raise ValueError(f"Expected a complete {expected_count}-image pilot manifest")
    if manifest.get("classNames") != names or manifest.get("resolution") != {"width": 640, "height": 640}:
        raise ValueError("Manifest class names or 640x640 resolution do not match the pilot")
    manifest_frames = manifest.get("frames")
    if not isinstance(manifest_frames, list) or len(manifest_frames) != expected_count:
        raise ValueError(f"Manifest must contain exactly {expected_count} frame records")

    images: dict[str, list[Path]] = {}
    labels: dict[Path, list[tuple[float, float, float, float]]] = {}
    counts: dict[str, int] = {}
    empty_counts: dict[str, int] = {}
    seen_groups: dict[int, str] = {}
    manifest_by_image: dict[str, dict[str, Any]] = {}
    for frame in manifest_frames:
        if frame.get("annotationStatus") == "ambiguous":
            raise ValueError("Ambiguous frame in accepted dataset")
        if frame.get("annotationPolicy") and frame.get("annotationStatus") != ("positive" if frame.get("visibleBuildingCount") else "negative"):
            raise ValueError("Missing/inconsistent annotation status")
        image_rel, label_rel, split = frame.get("image"), frame.get("annotation"), frame.get("split")
        if not all(isinstance(value, str) for value in (image_rel, label_rel, split)):
            raise ValueError("Manifest frame is missing image, annotation, or split path")
        if image_rel in manifest_by_image:
            raise ValueError(f"Duplicate manifest image path: {image_rel}")
        manifest_by_image[image_rel] = frame
        expected_label = image_rel.replace("images/", "labels/", 1).rsplit(".", 1)[0] + ".txt"
        if split not in expected_splits or image_rel != f"images/{split}/{Path(image_rel).name}" or label_rel != expected_label:
            raise ValueError(f"Manifest image/label split or filename mismatch: {image_rel}")
        group = frame.get("sceneGroup")
        if not isinstance(group, int):
            raise ValueError(f"Invalid sceneGroup in manifest: {image_rel}")
        if group in seen_groups and seen_groups[group] != split:
            raise ValueError(f"Scene group {group} crosses dataset splits")
        seen_groups[group] = split

    for split, image_dir in image_dirs.items():
        image_paths = sorted(path for path in image_dir.iterdir() if path.is_file())
        if any(path.suffix.lower() != ".png" for path in image_paths):
            raise ValueError(f"Only PNG images are supported in {image_dir}")
        if len(image_paths) != expected_splits[split]:
            raise ValueError(f"Expected {expected_splits[split]} {split} images, found {len(image_paths)}")
        label_dir = root / "labels" / split
        if not label_dir.is_dir():
            raise FileNotFoundError(f"Missing {split} label directory: {label_dir}")
        label_paths = {path.stem: path for path in label_dir.glob("*.txt")}
        if len(label_paths) != expected_splits[split]:
            raise ValueError(f"Expected {expected_splits[split]} {split} label files, found {len(label_paths)}")
        split_images = []
        empty_counts[split] = 0
        for image_path in image_paths:
            label_path = label_paths.get(image_path.stem)
            if label_path is None:
                raise FileNotFoundError(f"Missing annotation for {image_path}")
            image_rel = image_path.relative_to(root).as_posix()
            frame = manifest_by_image.get(image_rel)
            if frame is None or frame.get("annotation") != label_path.relative_to(root).as_posix():
                raise ValueError(f"Image/label pair is absent or mismatched in manifest: {image_rel}")
            with Image.open(image_path) as image:
                image.verify()
            with Image.open(image_path) as image:
                if image.size != EXPECTED_SIZE or image.mode not in ("RGB", "RGBA"):
                    raise ValueError(f"Expected 640x640 RGB/RGBA PNG, got {image.size} {image.mode}: {image_path}")
            boxes = _parse_label(label_path)
            if frame.get("visibleBuildingCount") != len(boxes) or len(frame.get("labels", [])) != len(boxes):
                raise ValueError(f"Annotation count does not match manifest: {label_path}")
            manifest_boxes = [record.get("yolo") for record in frame.get("labels", [])]
            for box, expected in zip(boxes, manifest_boxes):
                if not isinstance(expected, list) or len(expected) != 4 or any(abs(value - float(want)) > 1.1e-6 for value, want in zip(box, expected)):
                    raise ValueError(f"Annotation values do not match manifest ground truth: {label_path}")
            if not boxes:
                empty_counts[split] += 1
            labels[image_path] = boxes
            split_images.append(image_path)
        if set(label_paths) != {path.stem for path in image_paths}:
            raise ValueError(f"Orphan label file found in {label_dir}")
        images[split] = split_images
        counts[split] = len(split_images)

    if set(manifest_by_image) != {path.relative_to(root).as_posix() for paths in images.values() for path in paths}:
        raise ValueError("Manifest and filesystem image lists differ")
    if representative:
        validate_representative(root, manifest)
    resolved_data = {
        "path": str(root),
        "train": str(image_dirs["train"]),
        "val": str(image_dirs["validation"]),
        "test": str(image_dirs["test"]),
        "names": {0: "building"},
        "nc": 1,
    }
    return DatasetAudit(yaml_path, root, resolved_data, images, labels, counts, empty_counts)


def write_runtime_yaml(audit: DatasetAudit, output_path: Path | str, *, isolate: bool = False, include_test: bool = True) -> Path:
    """Write a throwaway Ultralytics YAML with absolute paths, outside the dataset."""
    path = Path(output_path).expanduser().resolve()
    config = dict(audit.ultralytics_data)
    if not include_test:
        config.pop("test", None)
    if isolate:
        # Ultralytics writes labels/*.cache even with cache=False. Independent
        # temporary copies keep those writes away from the approved dataset.
        runtime_root = path.parent / "dataset"
        if runtime_root.is_relative_to(audit.root) or audit.root.is_relative_to(runtime_root):
            raise ValueError("Runtime copies must be outside the approved dataset")
        runtime_root.mkdir(parents=True, exist_ok=False)
        config["path"] = str(runtime_root)
        for split, key in (("train", "train"), ("validation", "val"), ("test", "test")):
            if key not in config:
                continue
            image_dir = runtime_root / "images" / split
            label_dir = runtime_root / "labels" / split
            image_dir.mkdir(parents=True)
            label_dir.mkdir(parents=True)
            for image in audit.images[split]:
                shutil.copyfile(image, image_dir / image.name)
                shutil.copyfile(audit.root / "labels" / split / f"{image.stem}.txt", label_dir / f"{image.stem}.txt")
            config[key] = str(image_dir)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(yaml.safe_dump(config, sort_keys=False), encoding="utf-8")
    return path


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data/aura-pilot/dataset.yaml"), help="YOLO dataset YAML")
    args = parser.parse_args()
    try:
        audit = validate_dataset(args.data)
    except Exception as error:  # validation errors should produce a readable CLI failure
        print(f"Dataset validation FAILED: {error}", file=sys.stderr)
        return 1
    total = sum(audit.counts.values())
    print(f"Dataset validation passed: {total} images, {sum(map(len, audit.labels.values()))} building boxes")
    for split in ("train", "validation", "test"):
        print(f"  {split}: {audit.counts[split]} images, {audit.empty_annotations[split]} negatives")
    print(f"Dataset root: {audit.root}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
