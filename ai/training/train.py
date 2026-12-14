"""Train the bounded CPU-only AURA Vision YOLO11n detector, using local weights."""

from __future__ import annotations

import argparse
import json
import random
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from validate_dataset import validate_dataset, write_runtime_yaml
from offline import local_checkpoint, offline_execution, require_yolo11n, sha256


REPO_ROOT = Path(__file__).resolve().parents[2]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=REPO_ROOT / "data/aura-pilot/dataset.yaml")
    parser.add_argument("--model", default="yolo11n.pt", help="Ultralytics model/weights source")
    parser.add_argument("--project", type=Path, default=REPO_ROOT / "runs/aura-vision")
    parser.add_argument("--name", default="pilot-seed-42")
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--batch", type=int, default=4)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--patience", type=int, default=5)
    parser.add_argument("--workers", type=int, default=0)
    parser.add_argument("--fliplr", type=float, default=0.5)
    parser.add_argument("--flipud", type=float, default=0.0)
    parser.add_argument("--degrees", type=float, default=0.0)
    parser.add_argument("--translate", type=float, default=0.05)
    parser.add_argument("--scale", type=float, default=0.10)
    parser.add_argument("--shear", type=float, default=0.0)
    parser.add_argument("--perspective", type=float, default=0.0)
    parser.add_argument("--hsv-h", type=float, default=0.015)
    parser.add_argument("--hsv-s", type=float, default=0.20)
    parser.add_argument("--hsv-v", type=float, default=0.15)
    parser.add_argument("--mosaic", type=float, default=0.0)
    parser.add_argument("--mixup", type=float, default=0.0)
    parser.add_argument("--copy-paste", type=float, default=0.0)
    parser.add_argument("--erasing", type=float, default=0.0)
    args = parser.parse_args()
    if min(args.epochs, args.batch, args.imgsz) <= 0 or args.patience < 0 or args.workers < 0:
        parser.error("epochs, batch and imgsz must be positive; patience/workers cannot be negative")
    if args.epochs > 100:
        parser.error("Bounded training is limited to at most 100 epochs")
    if not 0 <= args.fliplr <= 1 or not 0 <= args.mosaic <= 1 or not 0 <= args.mixup <= 1:
        parser.error("fliplr, mosaic and mixup must be between 0 and 1")
    return args


def run() -> int:
    args = parse_args()
    weights = local_checkpoint(args.model)
    audit = validate_dataset(args.data)
    manifest = json.loads((audit.root / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("format") == "sz05b2-representative-v1" and manifest.get("manualReview") != "approved-by-operator":
        raise ValueError("Representative dataset requires explicit operator approval before training")
    requested_run = args.project.expanduser().resolve() / args.name
    if requested_run.exists():
        raise FileExistsError(f"Use a fresh training output directory: {requested_run}")
    source_hashes = {"manifest_sha256": sha256(audit.root / "manifest.json"),
                     "pretrained_sha256": sha256(weights)}

    # Do not construct a model until the complete dataset audit passes.
    import torch
    import ultralytics
    from ultralytics import YOLO

    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    print(f"Validated dataset at {audit.root}: {audit.counts}")
    print(f"Training YOLO11n on CPU; pretrained source: {args.model}")
    setup_start = time.perf_counter()
    model = YOLO(str(weights))
    require_yolo11n(model)
    model_load_seconds = time.perf_counter() - setup_start

    with tempfile.TemporaryDirectory(prefix="signal-zero-yolo-") as runtime_dir:
        runtime_yaml = write_runtime_yaml(audit, Path(runtime_dir) / "dataset.yaml", isolate=True, include_test=False)
        train_start = time.perf_counter()
        model.train(
            data=str(runtime_yaml),
            epochs=args.epochs,
            batch=args.batch,
            imgsz=args.imgsz,
            seed=args.seed,
            patience=args.patience,
            workers=args.workers,
            device="cpu",
            optimizer="AdamW",
            lr0=0.002,
            momentum=0.9,
            weight_decay=0.0005,
            warmup_bias_lr=0.0,
            cache=False,
            rect=False,
            multi_scale=False,
            resume=False,
            fliplr=args.fliplr,
            flipud=args.flipud,
            degrees=args.degrees,
            translate=args.translate,
            scale=args.scale,
            shear=args.shear,
            perspective=args.perspective,
            hsv_h=args.hsv_h,
            hsv_s=args.hsv_s,
            hsv_v=args.hsv_v,
            mosaic=args.mosaic,
            mixup=args.mixup,
            copy_paste=args.copy_paste,
            erasing=args.erasing,
            close_mosaic=0,
            amp=False,
            deterministic=True,
            plots=True,
            val=True,
            project=str(args.project),
            name=args.name,
            exist_ok=False,
        )
    training_seconds = time.perf_counter() - train_start
    trainer = model.trainer
    run_dir = Path(trainer.save_dir).resolve()
    best_weights = Path(trainer.best).resolve()
    summary = {
        "status": "complete",
        "created_utc": datetime.now(timezone.utc).isoformat(),
        "dataset_yaml": str(audit.yaml_path),
        "dataset_counts": audit.counts,
        "model": "YOLO11n",
        "pretrained_weights": args.model,
        "weights_source": "Existing trusted local checkpoint only; downloads disabled.",
        "source_integrity": source_hashes,
        "best_checkpoint_sha256": sha256(best_weights),
        "training_entrypoint_sha256": sha256(Path(__file__)),
        "support_source_sha256": {name: sha256(Path(__file__).with_name(name)) for name in
                                  ("offline.py", "validate_dataset.py", "representative_dataset.py", "recover_representative.py")},
        "resolved_arguments_sha256": sha256(run_dir / "args.yaml"),
        "python_version": sys.version,
        "torch_threads": torch.get_num_threads(),
        "checkpoint_selection": "Validation fitness only; test absent from runtime training YAML",
        "ultralytics_version": ultralytics.__version__,
        "torch_version": torch.__version__,
        "device": "cpu",
        "seed": args.seed,
        "configuration": vars(args) | {"data": str(args.data), "project": str(args.project)},
        "model_load_seconds": model_load_seconds,
        "training_duration_seconds": training_seconds,
        "best_checkpoint": str(best_weights),
        "run_directory": str(run_dir),
        "test_split_used_during_training": False,
    }
    (run_dir / "training_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Training complete: {training_seconds:.1f}s CPU training time")
    print(f"Best checkpoint: {best_weights}")
    print(f"Training summary: {run_dir / 'training_summary.json'}")
    return 0


def main() -> int:
    with offline_execution():
        return run()


if __name__ == "__main__":
    raise SystemExit(main())
