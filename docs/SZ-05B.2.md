# SZ-05B.2 — Representative AURA Vision pilot pipeline

> **Latest status — SZ-05B.2R:** Capture-only CSP repair and bounded smoke mode implemented. Focused JavaScript tests and TypeScript pass. Python tests and the one requested smoke launch were blocked by harness policy before execution. **The 150-image pilot is not yet cleared for execution.** See the recovery findings below; the original implementation-phase record follows them.

## SZ-05B.2R — Capture recovery findings (2026-12-13)

### Baseline and preservation

Recovery verified `feature/astra-cinematic-rebuild` and `152e1e4` with `git status --short --branch` and `git log -1 --oneline`. The failed run's provenance records full HEAD `152e1e47b16b47a52d6fe1009dd9b4a435eaad2f`.

**Preserved without edits:** `runs/aura-vision/sz05b2-pilot-20261213-152202-975`, all eight existing implementation files, and the additional pre-existing operator file `scripts/inspect-environment-assets.mjs`. Relevant implementation files were amended in place, not replaced or duplicated. No production/environment/asset/model/dependency files were changed. A read-only hash-snapshot command was policy-blocked; independent before/after filesystem hash verification is therefore not claimed. No tool wrote to the failed directory.

### Failure evidence and root cause

Inspected the failed `execution.json`, `provenance.json`, `browser.log`, output directory, existing runner/client, accepted diagnostic, Vite config, GLTFLoader, ImageBitmapLoader, vegetation readiness and CaptureBridge.

Observed failed-run facts:

- Status incomplete; **0 accepted**, no exported positive/negative/quarantined images; attempt counter **1**.
- **18** `THREE.GLTFLoader: Couldn't load texture blob:http://127.0.0.1:5188/...` errors; **0 WebGL errors**; RTX 4050 / ANGLE D3D11.
- Failure stack points to `errors()` **before `api.render`**. The old client incremented its attempt counter before that guard: the “one attempt” was an entered slot, not a successfully rendered/exported frame.
- Bounds and protected-file hashes were unchanged in the failed run's report.
- Browser stderr contains two Chromium task-manager `fallback_task_provider.cc` messages, not texture-decode or WebGL evidence. They are not the application's environment-fallback mechanism.

**Source-level root cause: capture-only CSP blocks the embedded-texture fetch path.** The runner set `connect-src 'self'` while permitting `blob:` only in `img-src`/`default-src`. In the installed Three.js version:

1. `GLTFLoader.js:2570–2599` selects `ImageBitmapLoader` for the reported modern Edge/Chromium browser.
2. `GLTFLoader.js:3271–3282` wraps each embedded image bufferView in a Blob and creates an object URL.
3. `ImageBitmapLoader.js:87–93` uses **`fetch(blobURL)` then `createImageBitmap`**. Fetch is governed by **`connect-src`**, not `img-src`; the explicit `connect-src` overrides `default-src`. Permitting blob image elements alone does not authorize this operation.
4. `GLTFLoader.js:3313–3321` revokes the URL only **after successful decode**. There is no evidence of an early-revocation race; extending URL lifetimes or delaying capture is not the justified fix.
5. GLTFLoader logs the error and its texture-cache catch returns `null` (`3240–3244`). Consequently a model can resolve and vegetation readiness can settle even with missing maps. The existing capture error guard correctly refuses such a scene. It must not be suppressed.

Normal `vite.config.ts` and the accepted `scripts/diagnose-vision-data.mjs` do **not** set that restrictive capture CSP. Both use the existing local assets/loaders. Browser flags, GPU rendering mode and production loading code therefore need no change. Asset existence/checksum preflight had already succeeded in the failed run; changing/replacing textures is not justified.

**Evidence limit:** the failed telemetry did not record `securitypolicyviolation` events. The code-path/CSP mismatch is established by the inspected source and matches all 18 blob failures, but a browser-level before/after reproduction is still pending: this recovery's browser launch was policy-blocked. Do not interpret the source diagnosis as a newly observed zero-error render.

### Minimal repair and bounded verification support

Only these four existing files were amended during recovery:

| File | Recovery change and justification |
| --- | --- |
| `scripts/generate-vision-pilot.mjs` | Actual fix: `connect-src 'self'` → **`connect-src 'self' blob:`**. CSP remains enforced; no remote connection source or `--disable-web-security` added. Add CSP-violation telemetry, existing vegetation-ready log inventory, GLB JSON referenced-image inventory and `--smoke` support to the same runner. |
| `scripts/vision-pilot-client.js` | Reuse the exact existing plan/capture/export path for six deterministic smoke slots, one attempt each; record timing and decoded embedded-image inventory; capture one live gameplay-camera RGB view before pausing. Check texture errors before entering the first attempt. |
| `src/vision-pilot.test.ts` | Three focused recovery regressions: CSP blob-fetch permission without remote connections, unchanged full plan with independent smoke limits, six frames plus one live view and fail-closed texture errors. |
| `docs/SZ-05B.2.md` | This recovery evidence, blockers and resume commands. |

No loader, GLB, material, URL lifetime, image quality, annotation policy, planner seed/pose, dataset quota or validation threshold was changed. The full planner remains 150 slots / eight attempts per slot / 600 global attempts. Existing console-error guards remain active; new CSP violations also fail capture. Before capture, the runner now checks decoded ImageBitmap sources against referenced embedded images in the **existing** GLB JSON chunks and requires all existing vegetation models to have reached their existing readiness log. A missing inventory refuses capture rather than using placeholders.

`--smoke` is explicitly **not a dataset run**:

- One browser process; at most **six 1280×720 candidate renders**, using unchanged slots `[0,1,2,3,5,22]` (all three intended houses, clipping/chase and a feature-grounded negative request), **one attempt per slot**; no quota retries.
- One additional `gameplay.png` from the real live chase camera, before the existing pause action; its actual camera/canvas dimensions are recorded separately. This image is not a dataset frame and may have different viewport dimensions.
- **Three-minute** deadline, existing per-image transport/disk limits, no inference or training. Readiness/error guards are checked before capture and afterwards.
- Candidate originals, metadata, labels/letterboxes for eligible frames, ambiguity quarantine and review HTML use the existing Python writer. All actual candidate dimensions are checked by that writer. Rejected non-ambiguous originals/metadata remain in `rejected/`; the existing HTML displays accepted/quarantined records.
- Only `execution.json` can report `smoke-complete` when six frames were exported and inventory/error/integrity guards passed. **`manifest.json` stays `incomplete`, requested count stays 150, manual review stays pending.** The strict dataset validator continues to reject this six-frame manifest. Smoke success cannot be mistaken for a complete pilot or manual annotation approval.
- `frameTimingsMs`, decoded/expected texture counts, model names, CSP events, WebGL/fallback lists, live camera and adapter/renderer information are included in capture telemetry. An operator must still inspect originals/overlays/model images; an automatic smoke status is not visual approval.

### Actual recovery verification and blockers

| Check | Recovery result |
| --- | --- |
| Branch / HEAD | Confirmed expected branch / `152e1e4` |
| Existing representative Python tests, existing `.venv-openvino` | **Blocked by configuration policy before execution**; no new pass/fail result |
| Focused JS: pilot + annotations + export | **28 tests passed / 3 files, 2.61 s** (8 pilot, 15 annotation, 5 export) |
| Final pilot-only regression rerun | **8 passed / 1 file, 0.972 s**, including refusal on incomplete decoded-texture/model inventory |
| `npm exec tsc -- -b` | **Passed** |
| `git diff --check` | **Passed** for tracked edits, LF/CRLF advisory only |
| Runner syntax-only Node check | **Policy-blocked before execution** |
| One bounded `--smoke` launch | **Policy-blocked before execution**, not a failed renderer test |
| Texture/WebGL/fallback zero-error checks after repair | **Not measured** |
| Actual dimensions, rendered annotation alignment, complete environment, normal-gameplay visual regression | **Pending real smoke/visual inspection**; CPU geometry/export regressions pass and production source is untouched, but those are not visual proof |

Attempted smoke command, rejected before process creation:

```powershell
node scripts/generate-vision-pilot.mjs runs/aura-vision/sz05b2r-smoke-20261213-recovery-01 --python .venv-openvino/Scripts/python.exe --seed 20261213 --smoke
```

**No recovery smoke artifact directory was created.** The only actual run artifacts examined are the preserved failed run above. No full 150-image pilot, training, download, installation, inference, commit/push/merge/deploy or alternate execution-policy bypass occurred.

### Exact PowerShell resume commands — smoke only

Resolve the execution-policy blocker before running these through the authorized terminal. Use the existing environment; do not install anything if it is missing. Preserve any failed output and select a fresh directory. These commands **do not launch the full pilot**:

```powershell
Set-Location '<source-workspace>'
git status --short --branch
git log -1 --oneline
$python = (Resolve-Path '.\.venv-openvino\Scripts\python.exe').Path
& $python -B -m unittest discover -s ai/training -p 'test_*.py'
if ($LASTEXITCODE -ne 0) { throw 'Python dataset/helper tests failed; stop before smoke' }
npm test -- --run src/vision-pilot.test.ts src/vision-annotations.test.ts src/vision-export.test.ts
if ($LASTEXITCODE -ne 0) { throw 'Focused tests failed' }
npm exec tsc -- -b
if ($LASTEXITCODE -ne 0) { throw 'TypeScript failed' }
node --check scripts/generate-vision-pilot.mjs
if ($LASTEXITCODE -ne 0) { throw 'Runner syntax check failed' }
node --check scripts/vision-pilot-client.js
if ($LASTEXITCODE -ne 0) { throw 'Client syntax check failed' }
$smoke = Join-Path 'runs\aura-vision' ('sz05b2r-smoke-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
node scripts/generate-vision-pilot.mjs $smoke --python $python --seed 20261213 --smoke
if ($LASTEXITCODE -ne 0) { throw "Smoke failed/incomplete; preserve and inspect $smoke" }
Get-Content (Join-Path $smoke 'execution.json')
Start-Process (Join-Path (Resolve-Path $smoke).Path 'index.html')
Start-Process (Join-Path (Resolve-Path $smoke).Path 'gameplay.png')
git diff --check
```

Review `execution.json.report.capture`: zero `assetFallbacks`, zero `glErrors`, zero `cspViolations`; `textureAudit.complete=true` with matching expected/decoded images and all six models; bounds/protected integrity true. Inspect all six candidate PNGs and their metadata, including `rejected/` when present, along with green/amber overlays and 640-square letterboxes. Check 1280×720 source dimensions, actual house extents, clipping, occlusion, terrain/sky/roads/river/foliage textures and alpha cutouts, not just nonempty images. Inspect `gameplay.png` for the accepted live environment appearance. This is a bounded startup/render regression sample, not a complete flight/HUD playtest. Leave manual approval pending and stop for operator review.

### Full-pilot readiness, time and resources

**Not yet cleared for the 150-image pilot.** Remaining gates are authorized Python/syntax execution, one successful real smoke with zero texture/CSP/WebGL/fallback errors, rendered annotation/letterbox and environment review, and operator approval. The previous production-build check is also still pending. No full-pilot authorization is inferred from the recovery request.

The failed 7.727 s run stopped before the first candidate render and **cannot estimate generation throughput**. After smoke, use `frameTimingsMs` to estimate rendering/raycast cost: roughly `150 × typical frame time` as a no-rejection lower scenario; up to `600 × slow frame time`, plus startup/Pillow/export/review, as a bounded retry scenario. Yield remains unknown; these are planning estimates, not promised completion times. The full run retains the **30-minute / 600-attempt / 2 GiB output** ceilings and may fail a coverage/quota gate within them.

Resources: one local Edge GPU-rendering process using the existing adapter, main-thread CPU triangle/ray visibility, and one Pillow CPU worker with sequential disk writes. No model/CUDA training/cloud process. One 1280×720 RGBA pixel buffer is ~3.52 MiB; a color+depth render target is roughly 7 MiB before implementation overhead; a 640×640 RGB image is ~1.17 MiB. Several transient canvases/encoding/letterbox copies coexist, **in addition to** the cached accepted world, textures, atlases, shadows and browser runtime. Total RAM/VRAM and actual pilot disk consumption have not been measured; no precise resource or speed claim is justified yet. Token usage and reliable total implementation wall time are unavailable.

**Recovery stop:** execution is blocked, not verified complete. Await authorized smoke execution and operator review; do not start the full pilot.

---

## Original SZ-05B.2 implementation record

## Status and execution boundary

**Implementation delivered for deferred execution. No browser capture, pilot dataset generation, model inference, training, downloads, dependency installation, GPU/cloud workload, commit, push or deployment was performed.** The operator's final instruction to protect the concurrent HackerRank/Qwen workload supersedes the earlier request to execute the pilot now.

Branch verified with `git status --short --branch`: `feature/astra-cinematic-rebuild`. `git log -1 --oneline` confirms accepted checkpoint **`152e1e4`**. Initial compound Git command and direct `git rev-parse HEAD` were policy-blocked; the successful status/log commands establish branch and short checkpoint. First successful status showed only this implementation's changes and the pre-existing untracked `scripts/inspect-environment-assets.mjs`. That operator script was not edited or removed. No accepted runtime/environment/settlement/mission/drone/HUD/relay source, frozen weights, inference configuration, historical data or diagnostic evidence was changed.

Read `docs/SZ-05B.1.md`, the historical dataset planner/export and validator/training code, CaptureBridge, projected-triangle annotation implementation, accepted lighting/environment/vegetation and chase-camera code, and production preprocessing/parity implementation before implementation.

## Implementation and changed files

| File | Purpose |
| --- | --- |
| `src/vision-pilot.ts` | Separate versioned deterministic offline plan, session splits, bounded retries, real-world feature anchors, unchanged annotation eligibility |
| `src/vision-pilot.test.ts` | Five planner/split/quarantine/chase and mocked sequential transport/retry-bound tests; no WebGL/browser |
| `scripts/generate-vision-pilot.mjs` | Deferred existing-Edge/Vite fixture, baseline/asset preflight, streaming disk transport, isolated Python writer, integrity checks, deadline |
| `scripts/vision-pilot-client.js` | Offline opt-in CaptureBridge calls, per-frame fog restoration, WebGL/fallback telemetry, sequential export |
| `ai/training/representative_dataset.py` | Pillow-only letterbox, labels, hashes, duplicate rejection, disk writer, coverage, strict new-format audit and static review UI |
| `ai/training/validate_dataset.py` | Dispatch new format to strict audit; preserve legacy 100-image 70/20/10 contract |
| `ai/training/test_representative_dataset.py` | Nine small synthetic helper/export/legacy compatibility tests; no real dataset capture/inference |
| `docs/SZ-05B.2.md` | This implementation/evidence/deferred execution handoff |

No package/lockfile changes. No new dependencies. Browser generation uses the existing Vite/Edge approach; Python imports Pillow and existing YAML support, **not OpenVINO, PyTorch or Ultralytics**. The legacy UI planner/export is unchanged: use the dedicated command below, not the old UI dataset button.

## Dataset design

- Version: **`sz05b2-representative-v1`**; default uint32 seed `20261213`.
- Exactly **150 accepted frames: 110 positives / 40 negatives**. Thirty complete five-frame capture sessions: 22 positive sessions and eight negative sessions. Every slot retains its preassigned class, house, session and split through retries.
- Split counts **105 train / 25 validation / 20 test** (70% / 16.7% / 13.3%). Five-frame session granularity gives this approximation to 70/15/15. Positive/negative counts by split: train 75/30; validation 20/5; test 15/5. No group crosses a split. Validator checks each slot against the versioned session layout, not just totals.
- Sessions are sparse arc/composition capture sessions, not simulated continuous flights. Headings progress by ~38° within a session; sessions are interleaved to avoid adjacent neighboring samples. Retries rotate headings in bounded increments and jitter distance. Near/medium/distant, edge clipping, low external-occlusion candidates and settled chase geometry are requested across all three unmodified houses. Natural additional houses are labelled, never suppressed.
- Chase poses use the actual **52° FOV and rotated `(0, 5.2, 10)` camera-to-drone offset**. The virtual drone target must satisfy the existing 1.1–48 m terrain-relative altitude limits. Other composition cameras also require bounded playable coordinates and terrain clearance. This is not collision-free route validation or transient camera-lag simulation.
- Negative aims use existing `ROAD_PATHS`, `RIVER_PATH`, actual `scree.outcrops`, and actual `generateVegetation()` positions. They look down toward local ground/features, not outward empty sky. Feature source/index is recorded. Roads, rocks, riverbanks, woodland and roof-like vegetation are requested in every negative session. **These are composition intentions, not semantic human approval**: verify that the intended feature is actually visible and the negative is useful during review.
- Ambient `.27` and directional `2.18` vary together by at most ±6%; sun direction, hemisphere, environment/background settings, foliage placement and seed remain accepted values. Linear fog near stays 17 m; far varies by at most ±6% around 285 m. No terrain/building/vegetation redesign or permanent randomization.
- The temporary fixture launches hosted mode (no local inference), waits for assets, uses the accepted pause action to stop mission timing, and enables reduced motion. CaptureBridge restores lights/exclusions; the client restores fog in `finally`. Environment fallback is refused in the fixture; vegetation/renderer failure warnings/errors and WebGL error codes/context loss fail the run. These transforms never rewrite production files.

### Annotation and image contract

**`projected-triangles-amodal-v2` is unchanged.** Full owned triangle extents are image-clipped; boxes are amodal with respect to external occlusion, not fragment boxes. CaptureBridge's existing grid-ray visibility/fog guardrails remain authoritative: ≥8 px short side at model scale, ≥4 isolated and visible samples, visible fraction ≥.25, mean fog transmission ≥.35. Export and audit additionally check those guardrails; no thresholds are lowered to fill quotas.

Every candidate is rendered at **1280×720**. Its original renderer PNG is preserved byte-for-byte (RGB content; the browser PNG may carry opaque alpha). Pillow converts to RGB and applies the exact production-compatible fixed-aspect transform:

1. Bilinear resize 1280×720 → 640×360.
2. Paste at `(0, 140)` on a 640×640 RGB canvas filled with 114.
3. For normalized original `cx,cy,w,h`, model labels are `[cx, cy*360/640 + 140/640, w, h*360/640]`.

The validator recomputes the image letterbox **pixel-for-pixel**, checks parameters/dimensions, recomputes transformed labels, verifies source/model coordinates and image/label hashes. FP32 tensors are not saved or inferred in this phase.

Any ambiguous owner or candidate quarantines the **whole frame**, even with otherwise eligible labels. Quarantine has an original PNG and metadata, but **no YOLO text file and no accepted image path**. Other rejections retain originals/metadata under `rejected/`; all attempts and reasons are logged. A negative requires the accepted annotator to report no supported in-frame building triangles, not merely an empty weak detection result.

Each slot has at most **eight attempts**; the whole run has at most **600 rendered attempts**, a **30-minute deadline**, and a **2 GiB output budget** with reserved headroom before image/review writes. PNG transport is capped at 8 MiB/frame and metadata at 256 KiB. One original at a time is streamed to disk; Pillow processes one original/model image at a time. No all-images in-memory archive is constructed. Exceeding any bound or missing any quota/coverage produces failure/incomplete evidence, never silent relaxation. A failed/interrupted run is not resumed into its existing directory: preserve it and use a new destination after operator diagnosis.

### Coverage and independence checks

Completion requires all 150 unique slots and complete sessions, exact positive/negative/split counts, ≥15 labelled objects from each house, every measured object-size bin, actual clipping, actual sampled partial external occlusion, at least one naturally multiple-building frame, chase views and all five negative requested categories.

Size bins use the **measured short side in 640-letterbox pixels**: distant `[8,16)`, medium `[16,40)`, near `≥40`. Pose names/distances do not prove footprint size. Clipping uses annotation flags; partial external occlusion requires both visible and occluded surface samples. Report counts are recomputed during audit.

Duplicate checks compare each prospective accepted image with **all earlier accepted images**, including its own split:

- Exact decoded original RGB hash and exact model-space RGB hash reject duplicates (independent of PNG encoding).
- Near duplicates: grayscale 9×8 horizontal dHash Hamming distance **≤6 AND** 32×18 grayscale thumbnail mean absolute error **≤8/255**. Reject, record the previous frame ID, and retry the same slot/session/split.
- Audit recomputes fingerprints and all accepted pairs, also checking original/model encoded-file hashes. Identical empty label files across negatives are expected; labels are not used as image-duplicate keys.

The 35 diagnostic gameplay poses and previous diagnostic captures are **not read or used as the holdout**. New validation/test sessions are independent of training sessions, not independent buildings/worlds. Same three houses, same roof assemblies/materials, same layout and nearby camera families create substantial spatial/appearance leakage despite session and duplicate checks. Near-duplicate screening is a deterministic heuristic, not proof of semantic independence; it may miss translated/cropped similarities or over-reject similar vegetation. Test results from this dataset would not establish generalization to new architecture/layouts.

## Provenance and artifacts

The runner refuses existing destinations and anything outside ignored `runs/aura-vision/`. It checks branch/checkpoint and refuses tracked edits outside this implementation. Before capture it hashes accepted runtime source, inference source, existing frozen model artifacts, operator script and every environment asset. It compares declared asset checksums/sizes where available, then checks protected hashes after capture and unchanged house bounds. Existing assets are reused without acquisition. Source provenance is copied from `public/assets/environment/manifest.json`: **vegetation licensing/source verification remains pending**, as recorded there; this phase does not certify it.

`provenance.json` records full Git checkpoint, branch, working tree/diff, pipeline source hashes, asset/source/license records and byte hashes, protected hashes, seed and UTC start. Each frame includes capture seed, session/group, split, attempt, requested/observed status, feature anchor, camera pose/FOV/near/far/aspect, lighting/fog, visibility/fog samples, policy, source/model dimensions/transform, PNG/label and decoded pixel hashes, and pending review status. Final capture report includes browser/adapter, renderer settings, fallback/error telemetry and integrity results.

Deferred intended directory (not created by this session):

```text
runs/aura-vision/sz05b2-pilot-<unique timestamp>/
  provenance.json                 # source/asset/checkpoint identity
  originals/{split}/*.png,*.json  # untouched renderer PNG + full frame record
  images/{split}/*.png           # 640-square RGB letterboxes
  labels/{split}/*.txt           # transformed YOLO boxes; negatives empty
  quarantine/*.png,*.json        # ambiguous, excluded; no YOLO text
  rejected/*.png,*.json          # status/coverage/camera/duplicate rejections
  review/*.png, index.html       # overlays and quarantine model previews
  attempts.jsonl                 # every rendered attempt, decision and reason
  manifest.json, dataset.yaml, classes.txt
  execution.json, browser.log    # run result, bounded browser diagnostic log
```

`manifest.json.report` records accepted/rejected/quarantined counts; positive/negative/split counts; per-house, measured size, occlusion, clipping, multiple-building and requested-negative coverage; rejection reasons; duplicate comparisons; generation time from writer startup through review generation; storage before manifest; WebGL/fallback telemetry and protected integrity. `execution.json.executionSeconds` additionally includes preflight/startup. `execution.json.storageBytes` records output consumption immediately before writing execution.json (excluding that small report and any browser shutdown additions). A startup/browser/transport fatal failure may leave only partial frame/attempt/provenance evidence and execution/failure records: do not treat those as a dataset.

## Actual verification

| Check | Actual result |
| --- | --- |
| Branch / accepted checkpoint | Confirmed `feature/astra-cinematic-rebuild` / `152e1e4` via status/log |
| `npm test -- --run` | **303 passed / 18 files, 4.20 s**; all 298 existing tests retained, five new tests |
| Final focused planner/client tests | **5 passed / 1 file, 0.763 s**, after the final client retry-report adjustment |
| `npm exec tsc -- -b` | **Passed** after fixing an initial literal-union coordinate type error |
| `npm run build` | **Policy-blocked before execution; pending**, not a pass |
| Python training/helper tests | **Policy-blocked before execution; pending**, not a pass; nine new tests plus existing runtime-YAML test authored/preserved |
| `node --check scripts/generate-vision-pilot.mjs` | **Policy-blocked before execution; pending** |
| `git diff --check` | **Passed** for tracked edits; LF/CRLF advisory only; new files additionally inspected in editor |
| Real browser capture / pilot generation | **Not launched, per operator instruction** |
| Real pilot validation / coverage / duplicates | **Not executed** |
| Model inference / Python inference suite | **Not run** to honor the no-inference boundary; earlier 28-pass baseline is not claimed as rerun |
| Manual dataset approval | **Pending; never set automatically** |

The mocked client test performs 600 tiny **mock transport** attempts in Node to verify the global retry bound and fog restoration; it creates no real image, browser, WebGL context or pilot output. Python tests, when run, use small temporary synthetic fixtures, including a flat-color legacy compatibility fixture; they do not capture gameplay or load models. Existing CPU-only regression tests run as requested; no separate resource-intensive benchmark was launched.

**No actual pilot counts/distributions, storage, generation duration or WebGL outcome are available.** All remain unmeasured until deferred execution; planned quotas are not reported as observations. Exact implementation wall time and token usage are not reliably exposed. JavaScript runner duration above is not end-to-end execution time.

## Exact deferred PowerShell commands

**Wait until the separate HackerRank/Qwen workload has finished.** Use existing local dependencies/environments only. Do not install/download anything if a prerequisite is missing. First run the pending lightweight checks:

```powershell
Set-Location '<source-workspace>'
git status --short --branch
git log -1 --oneline
npm test -- --run
if ($LASTEXITCODE -ne 0) { throw 'JavaScript tests failed' }
npm exec tsc -- -b
if ($LASTEXITCODE -ne 0) { throw 'TypeScript failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
node --check scripts/generate-vision-pilot.mjs
if ($LASTEXITCODE -ne 0) { throw 'Runner syntax check failed' }
node --check scripts/vision-pilot-client.js
if ($LASTEXITCODE -ne 0) { throw 'Client syntax check failed' }
& '.\.venv-openvino\Scripts\python.exe' -B -m unittest discover -s ai/training -p 'test_*.py'
if ($LASTEXITCODE -ne 0) { throw 'Python dataset/helper tests failed' }
git diff --check
if ($LASTEXITCODE -ne 0) { throw 'Whitespace check failed' }
```

Only after those pass and when ready to capture the **single bounded pilot**, run:

```powershell
Set-Location '<source-workspace>'
$pilot = Join-Path 'runs\aura-vision' ('sz05b2-pilot-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$python = (Resolve-Path '.\.venv-openvino\Scripts\python.exe').Path
node scripts/generate-vision-pilot.mjs $pilot --python $python --seed 20261213
if ($LASTEXITCODE -ne 0) { throw "Pilot incomplete/failed; preserve and inspect $pilot. Do not train or relax thresholds." }
& $python -B ai/training/validate_dataset.py --data (Join-Path $pilot 'dataset.yaml')
if ($LASTEXITCODE -ne 0) { throw "Dataset validation failed: $pilot" }
Get-Content (Join-Path $pilot 'execution.json')
Start-Process (Join-Path (Resolve-Path $pilot).Path 'index.html')
```

No inference service needs to be running. No commands here train/evaluate a model. If shell policy blocks a command, stop and retain its error; do not substitute an alternate runner to bypass the policy. If generation fails, inspect `execution.json`, `failure.txt` when present, `attempts.jsonl`, rejected/quarantined metadata and browser log. Retain the directory. **Do not automatically rerun new seeds to fish for a passing dataset or expand quotas.** Investigate a failed gate with the operator first; generation yield has not yet been measured.

## Operator review and next steps

Open the local `index.html` after capture/validation. Its buttons show every proposed accepted frame, quarantined frames separately, or both. Each record has clickable original RGB, green proposed/amber ambiguity overlay, model-space image and full metadata. Images are lazy-loaded; no web service/external resources are required. Rejected non-ambiguous frames and their reasons remain directly inspectable under `rejected/` and in `attempts.jsonl`.

Review **all 150 accepted frames**, not just a contact sheet. Check every house extent, tiny/low-contrast object, clipping, sampled occlusion, missed/unlabelled object and hard-negative composition. Check model padding/box alignment. Inspect the quarantine separately; never copy its empty/unreviewed annotations into accepted splits. Record frame-level operator decisions/corrections in a separate review record; this UI does not automatically approve anything. Corrections/removals invalidate hashes/quotas and require a separately reviewed repair and validation, not silent file edits or backfilling from quarantine.

Remaining limitations: only three same-layout houses; sparse approximate visibility and alpha-aware CPU raycasts; no pixel-level recognizability/segmentation guarantee; negatives' feature semantics and roof-like appearance require human review; near-duplicate heuristic is not semantic independence; settled chase examples exclude transient lag/drone pixels; cross-browser/adapter rendering hashes may differ; licensing caveats persist. Python tests, production build and real-browser integration remain pending because of policy/operator limits. No improved detector accuracy is claimed.

**Stop here.** Resolve pending checks, perform one deferred pilot when resources are free, validate and obtain comprehensive operator review. No bulk generation or training is authorized by this implementation handoff.
