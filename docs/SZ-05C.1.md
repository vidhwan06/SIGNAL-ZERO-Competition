# SZ-05C.1 — Dataset approval and YOLO training preparation

## Continuation results — 2026-12-13

**Fresh dataset validation and hash freeze verified. Stop at the training authorization gate.** Resumed after the operator's approval and hardware pause, on `feature/astra-cinematic-rebuild` at `152e1e47b16b47a52d6fe1009dd9b4a435eaad2f`, with the existing SZ-05B/C working tree. SZ-05B.2 and SZ-05B.3 describe earlier capture stages. The completed recovery and its top-level approval establish the continuation point. The historical verification sections below and the original approval JSON retain their original session records.

| Check | Fresh result |
| --- | --- |
| Python training, preparation, recovery, validation and runtime YAML tests | 27 passed in 3.040 s with `.venv-yolo`. All 10 training Python files parsed. |
| Full TypeScript/JavaScript regressions | 310 passed across 19 files in 10.29 s with one Vitest worker. |
| Type checking and production build | `tsc -b` and `npm run build` passed. Vite emitted a 1,195.04 kB JS chunk and its standard size advisory. |
| Git and capture-script checks | Tracked and staged whitespace checks passed, untracked files had no whitespace diagnostics, and the pilot runner and both capture clients passed `node --check`. Git emitted LF/CRLF advisories. |
| Approved recovery dataset | 150 matching image/label pairs, 135 valid boxes, sole class 0 `building`, 110 positive and 40 negative images. Train/validation/test 105/25/20, with 30/5/5 negatives. The validator recomputed letterboxes, labels, hashes, all seven coverage gates, and all 11,175 accepted pairs. Zero exact or near duplicates and zero session leakage under the defined checks. |
| Approval and capture evidence | The approval record agrees with the manifest, provenance, recovery snapshots and final execution report. The 548 preserved recovery hashes, all 1,447 original-run files and 116 protected files verified. The manual review remains the operator's recorded decision. |
| Offline runtime | Python 3.11.9, PyTorch 2.5.1+cpu, torchvision 0.20.1+cpu, Ultralytics 8.3.0. CUDA unavailable. Local Arial and the trusted local YOLO11n detection checkpoint resolved under the offline guard. Ultralytics accepted temporary copies of 105 train and 25 validation image/label pairs with test absent. Verified eight PyTorch intra-op threads with the documented environment settings and the installed optimizer/schedule defaults used by the approved configuration. |

Vitest initially hit a sandbox `spawn EPERM`. Its authorized rerun and the build passed. During offline preflight, Ultralytics attempted to write its user-level settings and persistent cache and the sandbox denied those writes. Model loading, font resolution and staged dataset validation succeeded. The freeze writer emitted all three JSON files before a PowerShell summary-formatting error. Read-back verified the published inventories and the exact PowerShell path order without overwriting any file.

The freeze lives at `runs/aura-vision/sz05c1-approval-freeze`. It binds 765 dataset files (553,381,592 bytes), 150 ordered split identities and 13 preparation inputs. The verified SHA-256 values are:

| File | SHA-256 |
| --- | --- |
| Approved `manifest.json` | `f23fa8050a1e8aa1eec4d753ad8e4d5f98ed35a9f7b362b8491870ffb0770706` |
| `provenance.json` | `a783cfa93d8c789e5a9910f81477d1d652d8702a598930ac6b970ca62cec3cf6` |
| `execution.json` | `ca5360b625274d37aeef99418f275364d7dcd6752d52b62dde07f2ae5b071daa` |
| `dataset.yaml` | `b8bc3fe66b54384e6af57b40436fd6bc2d22138504135e59aea1f47d51c3bff2` |
| `source-manifest.json` | `fda3f53af8737a3680d106457d21c9009353e1ca424fca6f3da1a8c123adb0c4` |
| `recovery-plan.json` | `905cc59d63cf09696fa3511c0355cac0a87e63ea4338abdb151bc2e98f38c716` |
| `dataset-files.json` | `7aff2b21974d5ea306148379e4373ba15ef30a078f70dac3e851f8c14cbd80cc` |
| `split-identities.json` | `4c559d7ec22a30a2d1b722cdfe14e2aca1d89323bcf321b9c82af744e01925be` |
| `preparation-hashes.json` | `53d1e650afac8466743c33cccec88c8a721f64ffb300abaaec220fda92eb4435` |
| Local pretrained `yolo11n.pt` | `0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1` |
| Historical pilot `best.pt` | `1ee87a937a3ad60e6bc3f151edc2bab161f0d94a3ef5da91a48470f7c2bd8e3a` |
| `SZ-05C.1-approval.json` | `68661cbf3c6d74a59b7ba675ab9a15224441dfbdb0908d8ab553fc9d9d7420fd` |

At 22:07 IST, Windows reported **7.12 GiB RAM available** of 15.63 GiB total, with **100.91 GiB free on C:** (temporary storage) and **78.72 GiB free on D:** (output storage). The OS reported 20 logical processors. CIM access was denied, so the CPU model and physical core count come from the operator's verified preflight. Disk exceeds the documented reserve. RAM remains below the preferred 8 GiB free and actual batch-8 peak remains unmeasured. Recheck headroom immediately before an authorized launch and keep the approved settings in section C. The existing competition and licensing questions below remain open.

Budget **30–90 minutes** for a full CPU run. The historical 271.098 s for 20 epochs is a measurement on the smaller pilot. Scaling by training image count gives roughly **34 minutes** for 100 epochs at equal throughput. No current training timing or memory probe was executed. Training, evaluation and capture remain deferred. Only this continuation record and the three freeze files were added or updated for the handoff. The production build refreshed ignored `dist/` output.

## Status and authorization boundary — 2026-12-13

**Operator dataset approval recorded; training prepared, NOT launched or authorized.**
Branch `feature/astra-cinematic-rebuild`, HEAD `152e1e4` confirmed using
`git status --short --branch` and `git log -1 --oneline`. Existing uncommitted
SZ-05B work and the operator's asset-inspection script were retained.

No training, model evaluation/inference, download, dependency installation,
OpenVINO export, production gameplay/inference edit, commit or push occurred.
Fresh validator and Python regression execution were **blocked by configuration
policy before execution**. Existing capture evidence is not a new agent pass.
Resolve the verification gates below before requesting training authorization.

## A. Explicit operator approval and frozen identity

The operator explicitly stated:

> The operator has completed manual visual review of all 150 accepted dataset
> images and confirmed all seven manual acceptance checks passed.

This is human approval supplied in the task, **not automated visual inspection**.
No reviewer identity, exact review timestamp or individually itemized seven-check
results were supplied; none are invented. Machine-readable record:
`docs/SZ-05C.1-approval.json`.

Approved root: `runs/aura-vision/sz05b3-recovery-20261213-204707-254`.
The supported mechanism is its **top-level** `manifest.json.manualReview`, now
`approved-by-operator`. Only that field was edited in the dataset. Per-frame and
nested capture-provenance `manualReview=pending`, original metadata and the review
HTML's historical PENDING wording are deliberately retained as capture-time
evidence; they do not supersede this subsequent approval. Do not regenerate the
review UI or rewrite the preserved 137 records. The recovery validator had an
inconsistent pending-only check; it now accepts the same two states as the shared
validator, without bypassing any integrity, duplicate, budget or coverage checks.
Writers still only publish **pending**, never automatic approval.

### Recorded technical evidence

From existing `execution.json`, `manifest.json`, `provenance.json`, and the
operator's acceptance:

| Item | Recorded result |
| --- | --- |
| Dataset format / annotation policy | `sz05b2-representative-v1` / `projected-triangles-amodal-v2` |
| Capture checkpoint | `152e1e47b16b47a52d6fe1009dd9b4a435eaad2f` (with recorded uncommitted pipeline diff/hashes) |
| Seed / class | `20261213` / class 0 `building` |
| Completion / independent validator | `complete` / `passed` in existing execution evidence |
| Images / building boxes | 150 / 135 |
| Positive / negative images | 110 / 40 |
| Train / validation / test | 105 / 25 / 20 images; positives/negatives 75/30, 20/5, 15/5 |
| Coverage | Seven gates true; house boxes 43/48/44; near/medium/distant 83/30/22 |
| Additional coverage | 19 clipped objects, 127 sampled partially externally occluded objects, 25 multiple-building frames, 18 chase frames |
| Accepted duplicates | Zero near pairs, zero exact cross-split pairs; 11,175 accepted pairs audited |
| Recovery | 13 missing slots recovered in 14 attempts; 155.377 s execution |
| Cumulative ceilings | 381/600 attempts; 1418.846/1800 s; 1,719,395,077/2,147,483,648 bytes |
| Preservation in capture report | Original pilot, protected files and bounds unchanged |
| Rendering evidence | 18/18 embedded images, six models; no recorded CSP/WebGL/fallback events |

Original read-only source:
`runs/aura-vision/sz05b2-pilot-20261213-200514-589`.
Recovery slots: `25,33,39,51,59,72,78,83,107,117,120,132,138`.
Historical manifests, executions and provenance were not rewritten to reflect
later approval or newer code.

### Hashes and split identities

- Recorded `source-manifest.json` SHA-256:
  `fda3f53af8737a3680d106457d21c9009353e1ca424fca6f3da1a8c123adb0c4`.
- Recorded `recovery-plan.json` SHA-256:
  `905cc59d63cf09696fa3511c0355cac0a87e63ea4338abdb151bc2e98f38c716`.
- Every accepted frame already records encoded original/model/label SHA-256,
  decoded model RGB SHA-256 and original RGB fingerprint. Recovery provenance
  retains 548 hashes for the 137 preserved image/original/label/metadata sets.
  `source-integrity.json` inventories the entire original run. These are existing
  recorded values, not newly recomputed hashes.
- Authoritative membership: `manifest.frames[*]` fields `id,index,sceneGroup,
  session,split,image,annotation`. Session is
  `sz05b2-representative-v1-20261213-route-NN`; every session contains five slots
  `index = route + 30*k`, `k=0..4`.

| Split | Positive routes | Negative routes |
| --- | --- | --- |
| Train | 00–14 | 22–27 |
| Validation | 15–18 | 28 |
| Test | 19–21 | 29 |

The existing validator recomputes session identities, hashes, transformed labels,
pixel-exact letterboxing, coverage and every accepted duplicate pair. No slots
are moved, labels corrected, images recompressed, or quarantine used for training.
All images, labels and original metadata were left untouched by this preparation.
Fresh independent byte verification is pending policy resolution. The newly
approved manifest and local pretrained-weight digest must be measured and saved
by the freeze commands below; no unmeasured digest is represented as verified.
This is a logical freeze, not a new filesystem ACL or claim of immutable storage.

## B. Existing infrastructure and installed compatibility

Reuse `ai/training/train.py`, `evaluate.py`, `validate_dataset.py`, and their
existing representative/recovery helpers. No parallel training framework was
created. `offline.py` is a small shared process guard, not a trainer.

| Finding | Evidence |
| --- | --- |
| Existing local pretrained source | Repository-root `yolo11n.pt` exists; use this, not a URL, architecture YAML or model alias with download fallback |
| Previous completed pilot | `runs/aura-vision/pilot-seed-422/weights/best.pt`; `pilot-seed-42` also exists but is not the completed run cited by evaluation |
| Previous training | 20 epochs maximum, batch 4, 640, patience 5, seed 42, CPU, workers 0; 271.098 s reported |
| Previous evaluation | `runs/aura-vision/evaluation-seed-42/metrics.json`, legacy `data/aura-pilot` (70/20/10), **not** the approved representative dataset |
| Python environment | `.venv-yolo/pyvenv.cfg`: Python 3.11.9, isolated system-site-packages=false |
| Installed package metadata | PyTorch `2.5.1+cpu`, torchvision `0.20.1+cpu`, Ultralytics `8.3.0`; consistent with existing requirements and pilot summary |
| CPU baseline | Prior operator documentation identifies Intel Core i7-13650HX, 16 GB system RAM; current hardware/available memory not remeasured |
| Production preprocessing | `ai/inference/openvino_detector.py::preprocess_rgb`: RGB, Pillow bilinear, centered fill 114, FP32 NCHW /255 |

Metadata inspection is not proof that imports currently succeed. Runtime version,
thread count and hardware commands below remain required. Other virtual
environments are not substituted or modified. Do not install the requirements
file: it includes external package-index URLs and this phase permits no downloads.

Previous pilot metrics (fractions, not percentages):

| Legacy split | Precision | Recall | mAP50 | mAP50-95 | Raw TP/FP/FN at confidence .25 |
| --- | ---: | ---: | ---: | ---: | --- |
| Validation, n=20 | .996735 | 1.000000 | .995000 | .650889 | 29/0/0 |
| Test, n=10 | 1.000000 | .992993 | .995000 | .687605 | 12/1/0 |

Negative images with false positives: 0/4 validation, 0/2 test. Curve-derived
precision/recall differ from raw counts at a fixed confidence. These historical
metrics do not establish current aerial gameplay performance or improvement.
SZ-05B.1 documents current-scene misses/parity diagnostics, not a new mAP baseline.
Recorded pilot checkpoint SHA-256:
`1ee87a937a3ad60e6bc3f151edc2bab161f0d94a3ef5da91a48470f7c2bd8e3a`.

### Minimal preparation changes

- Recovery approval-state compatibility; explicit representative-dataset approval
  required before training; existing local `.pt` only; maximum 100 epochs; refuse
  an existing requested training output.
- Shared runtime YAML can stage independent temporary images/labels. Both entry
  points use it so Ultralytics label caches never enter the frozen dataset;
  `cache=False` alone would not prevent these cache writes. Training runtime YAML
  and staged files omit the test split entirely. Dataset integrity audits read
  all splits, but do not infer test predictions or use test metrics for selection.
- Offline guard wraps the first Ultralytics import and model operations: disables
  dependency autoinstall, online checks and service integrations; denies Python
  socket connection/DNS/datagram operations. No site-packages edits. Missing
  weights/dependencies/fonts are blockers, not permission to fetch replacements.
- Evaluation defaults to **validation only**. `--split test` or `both` requires
  `--confirm-checkpoint-selected`; fresh output directories only. This deliberate
  CLI safety change replaces the former unconditional validation+test behavior.
- Evaluation adds measured object-size and annotation-flag recall/TP/FN plus
  negative-image FP counts/rate. Existing whole-split precision/recall/mAP remain.
  Training/evaluation summaries record checkpoint and manifest hashes; training
  also records source hashes, Python/runtime versions and resolved `args.yaml`
  digest. Dataset manifest + freeze inventory bind exact split membership.

## C. Exact recommended training configuration

| Setting | Recommendation |
| --- | --- |
| Architecture / initialization | YOLO11n detection, one building class; trusted existing root `yolo11n.pt`; no pilot fine-tuning/resume |
| Input / epochs / patience | 640 / maximum 100 / 20 |
| Batch / workers / seed | 8 / 0 (Windows) / 20261213 |
| Device / arithmetic | Intel CPU only, FP32, AMP false, deterministic true |
| Optimizer | Explicit AdamW, lr0 .002, momentum/beta1 .9, weight decay .0005, warmup bias LR 0 |
| Other optimization defaults | Ultralytics 8.3.0: lrf .01, warmup 3 epochs, nbs 64, box/cls/dfl gains 7.5/.5/1.5; linear schedule, no resume/freeze |
| Spatial augmentation | fliplr .5; flipud 0; degrees 0; translate .05; scale .10; shear/perspective 0 |
| Color augmentation | hsv_h .015, hsv_s .20, hsv_v .15 |
| Disabled | mosaic, mixup, copy-paste, erasing, close_mosaic all 0; rect false, multi_scale false, image cache false |
| Selection / outputs | val true, validation fitness only, best.pt + last.pt, plots true, fresh separate output, exist_ok false |

Explicit AdamW matches the installed `optimizer=auto` one-class, short-run choice
(.002, .9) without its iteration-dependent switch; warmup bias LR is fixed to the
auto AdamW value 0. Default classification `auto_augment=randaugment` is not a
detection augmentation path. Full effective arguments are retained in args.yaml.

These are modest aerial-gameplay augmentations: no upside-down views, large
rotations, mosaics or arbitrary occluders; distant 8–16 px objects remain fragile.
Geometric augmentation legitimately transforms padding/boxes in memory; it does
not rewrite frozen labels. Batch 8 compatibility is **not empirically confirmed**.
If memory is insufficient, stop and obtain approval for a separate batch-4 run;
do not silently auto-batch or change configuration mid-run.

### Letterbox and leakage policy

Approved `images/` are already RGB 640×640: original 1280×720 → bilinear 640×360,
pad top/bottom 140 with 114. Labels have already been transformed to that square.
Feed these images directly to Ultralytics. Do **not** run `preprocess_rgb`, recrop
the content rectangle, use `originals/` with model-space labels, or letterbox
again in a wrapper. Ultralytics' square-to-640 LetterBox is identity before
training augmentation; evaluation of these equal-sized squares also adds no
second padding. Native production inference continues to preprocess raw camera
frames once; no inference threshold or preprocessing source was changed.

Only training routes update parameters; only validation routes select epochs and
configuration. Freeze checkpoint hashes before a single final test evaluation
of each fixed comparator. Never tune confidence, NMS, epochs, augmentations or
model choice against test results. Session separation and exact/near-duplicate
checks prevent the defined within-dataset leakage, not shared-world semantics:
all splits depict the same three houses/layout. Independence from historical
pilot training images is not newly established. Any claim of genuinely unseen
buildings/worlds requires a separately acquired holdout and separate authorization.

## Verification and freeze commands — NO TRAINING

Run in an authorized PowerShell terminal, with existing local files only. These
commands have **not** been executed successfully by this agent. Preserve any
failure; do not bypass execution policy or substitute another interpreter.

```powershell
Set-Location '<source-workspace>'
$ErrorActionPreference = 'Stop'
$python = (Resolve-Path '.\.venv-yolo\Scripts\python.exe').Path
$dataset = (Resolve-Path '.\runs\aura-vision\sz05b3-recovery-20261213-204707-254').Path
$data = Join-Path $dataset 'dataset.yaml'
$env:YOLO_OFFLINE = 'true'
$env:YOLO_AUTOINSTALL = 'false'
$env:WANDB_MODE = 'disabled'
$env:COMET_MODE = 'DISABLED'
$env:PYTHONDONTWRITEBYTECODE = '1'
git status --short --branch
if ($LASTEXITCODE -ne 0) { throw 'Git status failed' }
if ((git branch --show-current) -ne 'feature/astra-cinematic-rebuild') { throw 'Wrong branch' }
if ((git log -1 --format=%H) -ne '152e1e47b16b47a52d6fe1009dd9b4a435eaad2f') { throw 'Wrong HEAD' }
Get-CimInstance Win32_Processor | Select-Object Name,Manufacturer,NumberOfCores,NumberOfLogicalProcessors
Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,TotalVisibleMemorySize,FreePhysicalMemory
Get-PSDrive D | Select-Object Name,Used,Free
& $python -B -c "import sys,torch; import importlib.metadata as m; print(sys.version); print({p:m.version(p) for p in ('torch','torchvision','ultralytics','numpy','Pillow','PyYAML')}); print('threads',torch.get_num_threads(),'interop',torch.get_num_interop_threads()); print(torch.__config__.show())"
if ($LASTEXITCODE -ne 0) { throw 'Runtime compatibility check failed' }
& $python -B -m unittest discover -s ai/training -p 'test_*.py'
if ($LASTEXITCODE -ne 0) { throw 'Training/helper regressions failed' }
& $python -B -c "import ast,pathlib; files=list(pathlib.Path('ai/training').glob('*.py')); [ast.parse(p.read_text(encoding='utf-8'),filename=str(p)) for p in files]; print('AST syntax OK:',len(files))"
if ($LASTEXITCODE -ne 0) { throw 'Python static syntax check failed' }
& $python -B ai/training/validate_dataset.py --data $data
if ($LASTEXITCODE -ne 0) { throw 'Approved dataset validation failed' }
git diff --check
if ($LASTEXITCODE -ne 0) { throw 'Tracked whitespace check failed' }

# Local offline preflight: load existing weights only, no training/predictions.
@'
import sys
sys.path.insert(0, 'ai/training')
from offline import offline_execution, local_checkpoint, require_yolo11n
with offline_execution():
    import torch, ultralytics
    print(torch.__version__, ultralytics.__version__)
    weights = local_checkpoint('yolo11n.pt')
    model = ultralytics.YOLO(str(weights))
    require_yolo11n(model)
    print(weights, model.task, model.model.yaml)
'@ | & $python -B -
if ($LASTEXITCODE -ne 0) { throw 'Offline/font/weights preflight failed; do not download anything' }

# Freeze outside BOTH datasets, once. Never overwrite this baseline on a rerun.
$freeze = '.\runs\aura-vision\sz05c1-approval-freeze'
if (Test-Path $freeze) { throw 'Freeze already exists: verify it; do not overwrite/rebaseline' }
New-Item -ItemType Directory -Path $freeze | Out-Null
$manifest = Get-Content (Join-Path $dataset 'manifest.json') -Raw | ConvertFrom-Json
if ($manifest.manualReview -ne 'approved-by-operator') { throw 'Approval missing' }
$execution = Get-Content (Join-Path $dataset 'execution.json') -Raw | ConvertFrom-Json
if ($execution.status -ne 'complete' -or $execution.validator -ne 'passed') { throw 'Completion evidence missing' }
# Recheck ALL original-run bytes against capture's existing baseline.
$sourceHashes = Get-Content (Join-Path $dataset 'source-integrity.json') -Raw | ConvertFrom-Json
foreach ($entry in $sourceHashes.PSObject.Properties) {
    if ((Get-FileHash -LiteralPath $entry.Name -Algorithm SHA256).Hash.ToLowerInvariant() -ne $entry.Value) { throw "Original source changed: $($entry.Name)" }
}
# Recheck protected runtime/assets/model bytes, not historical pipeline hashes.
foreach ($entry in $manifest.provenance.protectedHashes.PSObject.Properties) {
    if ((Get-FileHash -LiteralPath $entry.Name -Algorithm SHA256).Hash.ToLowerInvariant() -ne $entry.Value) { throw "Protected file changed: $($entry.Name)" }
}
$inventory = @(Get-ChildItem -LiteralPath $dataset -Recurse -File | Sort-Object FullName | ForEach-Object {
    [ordered]@{ path = $_.FullName.Substring($dataset.Length + 1).Replace('\','/'); bytes = $_.Length; sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant() }
})
$inventory | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $freeze 'dataset-files.json') -Encoding UTF8
$manifest.frames | Sort-Object index | Select-Object id,index,sceneGroup,session,split,image,annotation,originalSha256,imageSha256,labelSha256 | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $freeze 'split-identities.json') -Encoding UTF8
$baseline = @('yolo11n.pt','runs/aura-vision/pilot-seed-422/weights/best.pt','docs/SZ-05C.1-approval.json')
$baseline += @(Get-ChildItem ai/training -Filter '*.py' -File | ForEach-Object { $_.FullName })
$baseline | ForEach-Object { Get-FileHash -LiteralPath $_ -Algorithm SHA256 } | Select-Object Path,Hash | ConvertTo-Json | Set-Content (Join-Path $freeze 'preparation-hashes.json') -Encoding UTF8
if ((Get-FileHash 'runs/aura-vision/pilot-seed-422/weights/best.pt').Hash.ToLowerInvariant() -ne '1ee87a937a3ad60e6bc3f151edc2bab161f0d94a3ef5da91a48470f7c2bd8e3a') { throw 'Pilot checkpoint identity mismatch' }
Get-FileHash (Join-Path $dataset 'manifest.json'),(Join-Path $dataset 'provenance.json'),(Join-Path $dataset 'execution.json'),(Join-Path $freeze 'dataset-files.json'),'yolo11n.pt' -Algorithm SHA256 | Format-Table -AutoSize
```

If local `Arial.ttf` is missing, stop: Ultralytics 8.3.0 checks/downloads this font
even when plots are disabled. No font download or automatic repair is authorized.
Resolve with an already-installed local font and operator approval, then repeat
the preflight. The process guard prevents a network fallback. Inspect actual
runtime versions against 3.11.9 / 2.5.1+cpu / 8.3.0; any mismatch needs review.
Retain terminal output as verification evidence outside the dataset. A failed
partial freeze must be investigated, not silently replaced.

### Verify the freeze before and after every later operation

Use the `$dataset` and `$python` setup above in the same terminal:

```powershell
$freeze = '.\runs\aura-vision\sz05c1-approval-freeze'
$inventory = @(Get-Content (Join-Path $freeze 'dataset-files.json') -Raw | ConvertFrom-Json)
if (@(Get-ChildItem -LiteralPath $dataset -Recurse -File).Count -ne $inventory.Count) { throw 'Frozen dataset file set changed' }
foreach ($entry in $inventory) {
    $file = Join-Path $dataset $entry.path
    if ((Get-Item -LiteralPath $file).Length -ne $entry.bytes -or (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne $entry.sha256) { throw "Frozen bytes changed: $file" }
}
foreach ($entry in (Get-Content (Join-Path $freeze 'preparation-hashes.json') -Raw | ConvertFrom-Json)) {
    if ((Get-FileHash -LiteralPath $entry.Path -Algorithm SHA256).Hash -ne $entry.Hash) { throw "Prepared source/weights changed: $($entry.Path)" }
}
& $python -B ai/training/validate_dataset.py --data $data
if ($LASTEXITCODE -ne 0) { throw 'Dataset integrity failed' }
```

## Deferred training command — ONLY after separate operator authorization

Do not run as part of SZ-05C.1. Require the verification/freeze gates above, an
eligible Intel Windows CPU, offline preflight and adequate free memory/storage.
Use the same PowerShell setup, verify the freeze, then:

```powershell
$env:OMP_NUM_THREADS = '8'
$env:MKL_NUM_THREADS = '8'
$runName = 'sz05c1-yolo11n-cpu-seed20261213'
$run = Join-Path 'runs\aura-vision' $runName
if (Test-Path $run) { throw 'Training destination exists; preserve it and request a new run name' }
& $python -B ai/training/train.py `
  --data $data --model '.\yolo11n.pt' `
  --project 'runs\aura-vision' --name $runName `
  --imgsz 640 --epochs 100 --patience 20 --batch 8 --seed 20261213 --workers 0 `
  --fliplr 0.5 --flipud 0 --degrees 0 --translate 0.05 --scale 0.10 `
  --shear 0 --perspective 0 --hsv-h 0.015 --hsv-s 0.20 --hsv-v 0.15 `
  --mosaic 0 --mixup 0 --copy-paste 0 --erasing 0
if ($LASTEXITCODE -ne 0) { throw 'Training failed: retain artifacts, do not automatically resume/retry' }
Get-Content (Join-Path $run 'training_summary.json')
Get-FileHash (Join-Path $run 'weights\best.pt'),(Join-Path $run 'weights\last.pt'),(Join-Path $run 'args.yaml') -Algorithm SHA256
# Rerun the freeze-verification block above after training.
```

The entry point hardcodes CPU; CUDA/DirectML/NPU are not selected. Existing
pretrained model initialization is required, but additional weights cannot be
downloaded. Check actual `training_summary.json.run_directory`; no production
checkpoint is promoted/copied or threshold changed by this command.

## D. Evaluation preparation and commands

All commands below are **deferred**, not executed here. Use CPU, imgsz 640, batch
8, workers 0 for both models. Existing evaluator uses confidence .001/NMS IoU .6
for mAP curves; fixed-confidence diagnostics use confidence .25, NMS IoU .6,
greedy one-to-one match IoU .5. These are offline evaluation settings, **not** a
change to production confidence .25/NMS IoU .5. Do not interpret raw counts as
Ultralytics best-curve precision/recall.

### Validation comparison — no test metrics

```powershell
$run = 'runs\aura-vision\sz05c1-yolo11n-cpu-seed20261213'
$candidate = Join-Path $run 'weights\best.pt'
$pilot = 'runs\aura-vision\pilot-seed-422\weights\best.pt'
& $python -B ai/training/evaluate.py --data $data --weights $pilot --split validation --output-dir 'runs\aura-vision\sz05c1-pilot-validation' --imgsz 640 --batch 8 --workers 0 --conf 0.25 --match-iou 0.5
if ($LASTEXITCODE -ne 0) { throw 'Pilot validation comparison failed' }
& $python -B ai/training/evaluate.py --data $data --weights $candidate --split validation --output-dir 'runs\aura-vision\sz05c1-candidate-validation' --imgsz 640 --batch 8 --workers 0 --conf 0.25 --match-iou 0.5
if ($LASTEXITCODE -ne 0) { throw 'Candidate validation failed' }
Get-Content 'runs\aura-vision\sz05c1-pilot-validation\metrics.json'
Get-Content 'runs\aura-vision\sz05c1-candidate-validation\metrics.json'
```

Compare precision, recall, mAP50, mAP50-95 and per-image predictions on this
**same** approved validation set; historical legacy numbers are context only.
Inspect false positives on all five negative validation images and missed GTs.
Size bins use measured GT short side in 640-space: distant [8,16), medium [16,40),
near >=40. Occlusion uses visible>0 AND occluded>0 source samples; clipped uses
the source annotation flag, not guessed proximity to the padded image edge.
Object-stratum TP/FN/recall are reported at .25/.5, with null for empty strata;
occlusion/clipping overlap size bins and each other. They are **not** per-stratum
AP/precision: unmatched predictions have no reliable GT occlusion/distance label.
Global AP/precision plus stratum recall and per-image FP analysis avoid fabricating
such attribution. Preserve counts and previews, not just aggregate scores.

Engineering objectives: improve current-scene/distant and occluded recall without
regressing medium/near localization or increasing negative FPs relative to the
fixed pilot at the same thresholds. They are **not official hackathon criteria**,
guarantees or permission to tune on test. Five negatives per held-out split and
only 20 test frames make FP rate and mAP uncertain; report denominators and zero
FPs as a sample observation, not proof of zero real-world error.

### Freeze selection, then one independent held-out test evaluation

After validation-only selection, record the candidate and comparator hashes in
a separate record before viewing any test metric. No automatic checkpoint
selection based on test is implemented or allowed:

```powershell
$selection = 'runs\aura-vision\sz05c1-checkpoint-selection.json'
if (Test-Path $selection) { throw 'Selection already frozen; do not overwrite it' }
[ordered]@{
  selectedUtc = (Get-Date).ToUniversalTime().ToString('o')
  policy = 'Candidate best.pt selected solely by validation fitness; pilot fixed comparator; no test tuning'
  candidate = (Resolve-Path $candidate).Path
  candidateSha256 = (Get-FileHash $candidate -Algorithm SHA256).Hash
  pilot = (Resolve-Path $pilot).Path
  pilotSha256 = (Get-FileHash $pilot -Algorithm SHA256).Hash
  manifestSha256 = (Get-FileHash (Join-Path $dataset 'manifest.json') -Algorithm SHA256).Hash
} | ConvertTo-Json | Set-Content $selection -Encoding UTF8
$locked = Get-Content $selection -Raw | ConvertFrom-Json
if ((Get-FileHash $candidate).Hash -ne $locked.candidateSha256 -or (Get-FileHash $pilot).Hash -ne $locked.pilotSha256 -or (Get-FileHash (Join-Path $dataset 'manifest.json')).Hash -ne $locked.manifestSha256) { throw 'Selected identity changed' }
& $python -B ai/training/evaluate.py --data $data --weights $candidate --split test --confirm-checkpoint-selected --output-dir 'runs\aura-vision\sz05c1-candidate-test-final' --imgsz 640 --batch 8 --workers 0 --conf 0.25 --match-iou 0.5
if ($LASTEXITCODE -ne 0) { throw 'Final candidate test failed; investigate, do not tune/retry automatically' }
& $python -B ai/training/evaluate.py --data $data --weights $pilot --split test --confirm-checkpoint-selected --output-dir 'runs\aura-vision\sz05c1-pilot-test-final' --imgsz 640 --batch 8 --workers 0 --conf 0.25 --match-iou 0.5
if ($LASTEXITCODE -ne 0) { throw 'Fixed pilot final test failed' }
# Rerun freeze verification; archive both metrics.json/per-image/previews outputs.
```

This is an independent held-out evaluation pass after selection, not an
independent human evaluator or a new-world dataset. If test results disappoint,
report them honestly; further test-driven development needs a new untouched
holdout and separate authorization. Do not rerun into these directories.

## Estimated CPU duration and resource needs

Assume the previously documented i7-13650HX/16 GB Windows laptop, plugged in,
eight CPU threads, no competing heavy workloads, local SSD and the pinned CPU
environment. Historical pilot: 271.098 s / 20 epochs = 13.55 s/epoch on 70 train
images, batch 4. A simple image-count projection at equal throughput is
`13.55 * 105/70 = 20.33 s/epoch`, about **34 minutes for 100 epochs**, before
additional audit/copy/evaluation overhead. Batch 8 changes throughput/memory;
thermal throttling and workload contention can dominate. Budget **30–90 minutes**
for a full authorized run, not a measured promise. Early stopping may shorten it;
patience 20 does not guarantee an early stop. Re-estimate from first 3–5 epochs
only after authorization; no timing probe was launched in this phase.

Planning envelope, not measured peak: **4–8 GiB training-process RAM**, preferably
at least 8 GiB available on a 16 GiB machine; pagefile enabled. Batch-8 FP32 input
alone is ~37.5 MiB; activations/gradients/optimizer/runtime dominate the rest.
Reserve **3 GiB free** across the temporary volume and output volume for staged
data, caches, plots and best/last checkpoints (plus all existing datasets);
temporary accepted-image copies are smaller than the 553 MB complete recovery
tree, which includes originals/review. No all-images RAM cache; no training VRAM
required. Review actual free memory/disk before authorization. No guaranteed
wall-clock/RAM ceiling beyond configured epoch/batch bounds is claimed.

## Hardware compliance and remaining blockers

`docs/research/01_Competition_Requirements.md` records Intel-powered Windows
development/testing/demo and unresolved older-i7/Core-Ultra eligibility,
discrete-GPU/cloud/pretrained/tooling permissions. `docs/SZ-02C.6.md` and
`docs/SZ-02C.8.md` record earlier local Intel CPU evidence, not current compliance
certification. Use Intel CPU training conservatively; no documented organizer
permission for another training device was found. Capture telemetry explicitly
names an NVIDIA RTX 4050 browser-rendering adapter: **CPU-only training does not
retroactively resolve that separate rendering-hardware rules question**. Obtain
organizer clarification; do not conceal or relabel it. No OpenVINO/NPU use is
claimed for this training preparation.

Remaining gates:

1. Authorized execution of Python regressions, AST check, dataset validator after
   approval, runtime/font/hardware checks and fresh freeze hashes. Metadata and
   previous capture results are insufficient to claim these new checks passed.
2. Confirm Intel host eligibility, pretrained/model/tooling permissions and
   existing asset license caveats (vegetation provenance remains pending in
   captured provenance). Ultralytics metadata identifies AGPL-3.0; review release
   obligations separately. No rules/licensing clearance is invented.
3. Confirm batch-8 memory headroom, free temporary/output storage and availability
   without concurrent heavy work. No training dry run or memory benchmark occurred.
4. Obtain **separate explicit operator training authorization**. Later validation
   selection/test evaluation are deferred as described above; no improved model
   performance is claimed now.

### Verification actually performed in this session

| Check | Result |
| --- | --- |
| Branch / HEAD | Confirmed expected branch / `152e1e4` |
| Existing artifacts / installed package metadata | Read using file tools; findings above |
| Existing validator command | Policy-blocked before execution; not a pass |
| Python dataset/training/helper regression suite | Policy-blocked before execution; not a pass |
| Python AST/runtime/font/hardware commands | Supplied, not executed |
| `git diff --check` | Passed for tracked changes; LF/CRLF advisory only; new files reviewed separately |
| New tests | Authored for approval/integrity compatibility, isolated split copies, local weights, network guard, test-selection gate, size/flag strata and one-to-one matching; execution pending |
| Training / evaluation / download / export / commit / push | Not performed |

**STOP: await operator authorization. Do not launch training from this handoff.**
