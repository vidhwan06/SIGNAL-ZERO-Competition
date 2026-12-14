# SZ-02C.5 — AURA Vision pilot training/evaluation

## Status

Implemented a reproducible Windows/Python pipeline under `ai/training/`. **Training and evaluation were not launched**: no pretrained weights were downloaded, no training environment was created, and no accuracy/performance results are claimed. The existing `.venv-openvino` was not touched. Runtime verification is pending because shell execution is blocked in this environment.

The scripts validate the 100-image dataset before training/evaluation: YAML paths and one-class schema, manifest, exact 70/20/10 counts, matching image/label names, decodable 640×640 RGB/RGBA PNGs, valid normalized class-0 YOLO boxes, empty negative labels, manifest box/count agreement, and scene-group split isolation. The validator writes a temporary YAML with absolute paths outside the dataset; both Ultralytics calls receive that YAML **path string**, so execution is independent of the caller's working directory and compatible with Ultralytics 8.3.0. `train.py` imports Ultralytics only after validation succeeds.

## Pinned environment and model licensing

- Use **Python 3.11** in a new root `.venv-yolo` environment, separate from `.venv-openvino`.
- `ai/training/requirements-training.txt` pins Ultralytics **8.3.0**, PyTorch **2.5.1+cpu**, torchvision **0.20.1+cpu**, NumPy **1.26.4**, and direct training/data dependencies. The PyTorch CPU wheel index is specified in the requirements file. It does not update or install into the verified OpenVINO environment.
- The default model is **YOLO11n detection** from `yolo11n.pt`, the official Ultralytics pretrained asset, obtained from the Ultralytics GitHub release assets when training first runs and the file is not already present. Training was not run, so no weight file was downloaded here.
- Ultralytics code and pretrained model licensing is **AGPL-3.0**, with an Enterprise license offered by Ultralytics. Review the terms for the exact package/weights and intended distribution before shipping or integrating. Sources: [Ultralytics licensing](https://www.ultralytics.com/license), [Ultralytics repository](https://github.com/ultralytics/ultralytics), [official assets](https://github.com/ultralytics/assets/releases).

## Training defaults

`ai/training/train.py` selects `device="cpu"` explicitly and sets seed 42, 20 epochs, batch 4, 640 image size, patience 5, and workers 0. Horizontal flip is enabled at 0.5; vertical flips, rotation, shear, perspective, mosaic, mixup, copy-paste, and erasing are off by default. Translation/scale and HSV changes are modest. The primary settings and augmentation strengths are CLI-adjustable; CPU device selection stays fixed.

Runs and checkpoints are written under ignored `runs/aura-vision/`; `training_summary.json` records the actual training duration and selected `best.pt` path. No test split is used during training.

## Evaluation

`ai/training/evaluate.py` requires an existing local checkpoint and evaluates it on validation, then separately on the held-out test split. It does not select/tune checkpoints; choose `best.pt` using validation results first, then evaluate test once. `metrics.json` contains Ultralytics precision, recall, mAP50 and mAP50–95, split sizes, raw TP/FP/FN/ground-truth/prediction counts at the configured confidence/IoU thresholds, negative-image false positives, missed boxes, and the training duration when `training_summary.json` is found. Per-image predictions are in `per-image/{validation,test}.json`; GT/prediction overlays are in `previews/{validation,test}/`.

The test split has only 10 images. Always report its raw counts and treat aggregate metrics as highly uncertain. These results concern recognition in this synthetic, stylized game only—not real-world disaster imagery, flood detection, damage assessment, or emergency recognition.

## Exact PowerShell setup and execution

From the repository root:

```powershell
py -3.11 -m venv .venv-yolo
& .\.venv-yolo\Scripts\python.exe -m pip install --upgrade pip==24.3.1
& .\.venv-yolo\Scripts\python.exe -m pip install -r .\ai\training\requirements-training.txt
& .\.venv-yolo\Scripts\python.exe .\ai\training\validate_dataset.py --data .\data\aura-pilot\dataset.yaml
```

The first training run may download `yolo11n.pt` from the official Ultralytics assets. It can take a while on CPU; the implementation intentionally does not start it automatically:

```powershell
& .\.venv-yolo\Scripts\python.exe .\ai\training\train.py `
  --data .\data\aura-pilot\dataset.yaml `
  --model yolo11n.pt `
  --epochs 20 --batch 4 --imgsz 640 --seed 42 --patience 5 --workers 0 `
  --project .\runs\aura-vision --name pilot-seed-42
```

After training, use the `best.pt` path printed by `train.py` (normally `runs\aura-vision\pilot-seed-42\weights\best.pt`):

```powershell
& .\.venv-yolo\Scripts\python.exe .\ai\training\evaluate.py `
  --data .\data\aura-pilot\dataset.yaml `
  --weights .\runs\aura-vision\pilot-seed-42\weights\best.pt `
  --output-dir .\runs\aura-vision\evaluation-seed-42
```

To alter settings, pass the supported options shown by `train.py --help` or `evaluate.py --help`. Outputs, the new environment, the pilot dataset, and downloaded/trained weights are ignored by Git. Do not copy weights into the OpenVINO environment or convert them in this milestone.

After setup, run the focused runtime-YAML regression with:

```powershell
& .\.venv-yolo\Scripts\python.exe -m unittest discover -s .\ai\training -p "test_*.py"
```

## Verification

Dataset structure was inspected in the repository: `dataset.yaml` points to `images/train`, `images/validation`, and `images/test`; the manifest declares 100 640×640 examples and a one-class `building` task. Automated dataset validation, Python syntax/import checks, training, and evaluation remain unverified because shell commands were denied by environment policy. Run the PowerShell validation command above first; do not report model metrics until the training and evaluation commands have actually completed.
