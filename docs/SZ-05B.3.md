# SZ-05B.3 — Targeted representative dataset recovery

## Status / execution boundary

Implemented **opt-in, missing-slot-only recovery**, on `feature/astra-cinematic-rebuild`, HEAD `152e1e4`. **Recovery was NOT launched.** No recovery output directory or recovered images exist from this implementation session. The original pilot remains incomplete at **137/150**; the acceptance criteria for a recovered dataset are **pending execution**, not claimed satisfied.

Original, read-only source:
`runs/aura-vision/sz05b2-pilot-20261213-200514-589`.

Existing uncommitted SZ-05B.2 implementation and the operator's `scripts/inspect-environment-assets.mjs` were retained. Only offline capture/planning/export/validation files and new recovery tests/documentation were changed. No production gameplay, environment, assets, models, dependencies, inference code or thresholds were edited. No training, OpenVINO export, commit or push occurred.

## Phase A — findings

Inspected the existing runner, browser client, deterministic planner, annotation implementation, writer, shared validator, tests, execution report, attempt log and rejected/quarantined JSON metadata. Original execution reports 137 accepted (101 positive / 36 negative), splits 97/22/18, 367 attempts, 230 rejected (147 ambiguous, 72 composition-status, 10 illegal-camera, one near duplicate), 1263.463 seconds and 1,166,005,076 bytes before the execution-report write. All seven coverage gates passed; all 18 embedded textures and six vegetation models loaded, with no CSP/WebGL/fallback events and protected hashes unchanged **in that original report**.

### Why these slots failed

All thirteen exhausted **eight per-slot attempts**. This was **not** exhaustion of the 600 global attempts, the time ceiling or a renderer/asset failure. Together these slots account for 104 failures: 66 ambiguous, 28 composition-status, ten illegal-camera. The one near duplicate occurred elsewhere and did not cause a missing slot.

Notation: `a0`–`a7` are original attempts; house numbers are zero-based owner indices. “Evidence” means `insufficient visible surface evidence`; “severe” means `severe external occlusion`. A valid target label does not rescue a frame with any ambiguous incidental owner.

| Slot | Original assignment (split / category / target) | Exact exhausted-attempt failure and recovery plan |
| --- | --- | --- |
| 25 | train / negative roads / house field 1 | `a0,1,2,5,6`: positive house 0, not negative. `a3,4`: incidental house 1 under 8 model pixels; `a7`: house 2 insufficient evidence. Keep actual road anchors, explore different road indices/full azimuth and require geometric absence of **all** owners before rendering. |
| 33 | train / positive occlusion / 0 | `a0`: illegal camera despite valid target annotation. `a1`: severe target occlusion; `a2,3,5`: house 1 evidence; `a4`: severe house 1; `a6`: houses 1/2 evidence; `a7`: house 2 evidence. Preselect legal full-azimuth/height-tier cameras, prefer excluding incidental owners; still require observed partial occlusion. |
| 39 | train / positive occlusion / 0 | `a0–2`: illegal camera. `a3`: severe target occlusion (also illegal, masked by earlier ambiguity rejection); `a4`: house 1 evidence; `a5`: severe target plus house 1 evidence; `a6,7`: house 1 evidence. Same legal/height/azimuth/owner-exclusion strategy. |
| 51 | test / positive occlusion / 0 | `a0–3`: illegal camera. `a4`: severe owners 0/1; `a5,6`: house 1 evidence; `a7`: severe house 1 plus house 2 evidence. Same strategy, preserving test route 21. |
| 59 | test / negative roads / house field 2 | `a0–6`: positive house 2, not negative; `a7`: house 0 evidence alongside valid house 2. Keep roads and test route 29; prefilter all projected building geometry out. |
| 72 | train / positive distant / 0 | All ambiguous. `a0`: target evidence; `a1–3`: owners 0/1 evidence; `a4`: severe target; `a5`: owners 1/2 evidence despite valid target; `a6`: all owners evidence; `a7`: severe house 1 plus house 2 evidence. Keep the distant distance family, explore full azimuth/height tiers and prioritize no incidental owners. |
| 78 | validation / positive distant / 0 | All ambiguous. `a0`: severe house 1; `a1`: owners 0/1 evidence; `a2–4`: house 1 evidence; `a5`: severe house 1 plus house 2 evidence; `a6`: house 2 evidence; `a7`: house 2 under 8 pixels. Same distant strategy, retaining validation route 18. |
| 83 | train / negative roads / house field 2 | `a0–7`: positive house 2, never a genuine negative. Road index/azimuth diversification plus strict geometric absence prefilter. |
| 107 | validation / positive distant / 2 | All ambiguous. `a0–2`: house 0 under 8 pixels (`a1,2` also illegal); `a3`: house 0 evidence, house 1 under 8 pixels, severe target; `a4`: house 0 evidence and house 1 under 8 pixels; `a5–7`: target/house 1 evidence. Keep target 2 and validation route 17; legal full-azimuth/height exploration, fewer incidental owners. |
| 117 | train / negative roads / house field 0 | `a0–7`: positive house 1 (also house 0 in `a6`). Road index/azimuth diversification plus geometric absence; never relabel these positives as negatives. |
| 120 | train / positive occlusion / 0 | `a0,1`: illegal camera. `a2`: house 1 under 8 pixels; `a3`: house 1 evidence; `a4`: severe target plus house 1 evidence; `a5,6`: house 1 evidence; `a7`: owners 1/2 evidence. Legal full-azimuth/height tiers, incidental-owner exclusion priority, unchanged partial-occlusion requirement. |
| 132 | train / positive occlusion / 0 | All ambiguous. `a0`: house 1 evidence; `a1,2`: severe house 1; `a3`: house 1 evidence; `a4`: house 2 evidence; `a5`: severe target plus house 2 evidence; `a6,7`: house 2 evidence. Same occlusion strategy, preserving route 12. |
| 138 | validation / positive occlusion / 0 | All ambiguous. `a0`: house 1 evidence; `a1,3`: owners 1/2 evidence; `a2,4–6`: house 2 evidence; `a7`: severe target. Same occlusion strategy, preserving validation route 18. |

These assignments recover exactly **nine positives / four negatives**, and **eight train / three validation / two test**. No accepted slot is replaced or moved between sessions/splits.

### Selection and ambiguity root causes

The original yaw retries advance only `.31` radians each (about 124 degrees over seven increments, plus bounded jitter). Several house-0 occlusion slots start on the same unfavorable side of the hillside. Their height is only 3–5 m **above the house target**, not above the camera's local terrain. A low pose may therefore violate the unchanged `position.y - terrainHeight(x,z) >= 1.1` rule; legality was checked by the writer only **after** expensive rendering/annotation. Later poses often reveal a valid target but retain hidden, in-frustum houses 1/2. Distant slots suffer the same incidental-owner problem and terrain/vegetation obstruction; slot 107 additionally catches tiny owners at the frustum edge.

Road candidates are genuinely anchored to `ROAD_PATHS`, but original index increments of three and the narrow heading arc repeatedly frame nearby settlements. Looking toward a road does not imply building absence.

The annotator correctly rejects any projected owner with short side <8 model pixels, <4 visible/isolated samples, visibility fraction <.25 or transmission <.35. For example, `quarantine/f072-a1.json` has **0/104** visible target samples and **0/96** for house 1, although both have projected triangles. Such geometry is **not a negative**. The recorded reason cannot distinguish every physical blocker (terrain versus individual vegetation meshes); no unsupported per-mesh attribution is claimed. None of these checks should be weakened.

**No reusable resume mechanism exists.** The runner refuses existing destinations, the writer starts with empty accepted/fingerprint lists, and the client always traverses the entire plan. Restarting it unchanged would regenerate the 137 accepted slots and omit their duplicate baseline. The new recovery mode reuses the existing render, annotation, letterbox, duplicate, coverage, review and validator paths instead.

## Phase B — implementation and invariants

| File | Minimal recovery extension |
| --- | --- |
| `scripts/generate-vision-pilot.mjs` | Explicit `--recover-from`; fresh sibling output only, exact missing set, original seed, source-tree SHA-256 inventory before/after, original protected-baseline hash checks, recovery worker handshake, cumulative budgets/deadline. Normal/smoke modes retained. |
| `src/vision-pilot.ts` | Opt-in 128-member recovery pool: full-azimuth golden-angle sequence, clearance-height tiers and wider actual feature-index strides. Normal eight-attempt candidates are unchanged. |
| `scripts/vision-recovery-client.js` | Offline geometry-only preselection using the **existing** triangle projector and a separate camera: exclude illegal/error/undersized-target candidates; negatives require no projected owner; positives prioritize fewer incidental owners. Stable score/pool-index order, at most 16 renders/slot. Does not raycast visibility, create labels or edit the scene. |
| `scripts/vision-pilot-client.js` | Filter original plan to missing slots before candidate generation. Sequential, bounded capture; unchanged renderer/annotation path and error/fog restoration. |
| `ai/training/recover_representative.py` | Read-only source audit; independent accepted-file copies, never hardlinks; SHA verification; preload all 137 accepted records/fingerprints and historical attempt accounting; identity/sub-seed guards; independent full audit before publishing complete. Read-only audit CLI is available without `--worker`. |
| `ai/training/representative_dataset.py` | Small writer hooks for retry bound/ID prefix/deferred completion; optional incomplete-source audit, never used to relax final validation; strict recovery audit dispatch. Ordinary attempts remain bounded to eight. |
| `ai/training/validate_dataset.py` | Optional in-memory manifest override, so the **same full validator** can check the proposed complete manifest while the on-disk manifest is still incomplete. No acceptance threshold or quota changes. |
| `src/vision-recovery.test.ts`, `ai/training/test_recover_representative.py` | CPU/mock JS and temporary synthetic Python recovery regressions; no actual pilot reads/capture/model loading. |

Recovery artifacts (created only by the deferred operator command):

- `source-manifest.json`: byte copy of original manifest, with SHA in recovery provenance; original seed/provenance retained, including source asset licensing caveats.
- `source-integrity.json`: pre-capture hashes of **every** original pilot file, including rejected/quarantined/review evidence. Final capture records `sourceFilesUnchanged`; no source writes occur.
- `recovery-plan.json`: exact original identities for all 13 slots, all their original rejected metadata, and explicit budgets. SHA recorded in provenance.
- Existing 137 accepted **original PNGs, model PNGs, YOLO labels and original annotation JSON** copied to their original relative paths, bytes verified; all accepted manifest records remain exactly equal to the source records. A 548-file preserved hash table is recorded and checked by the recovery validator. Review overlays are regenerated separately, never used as training labels.
- New IDs `f025-r1-a0`, etc. avoid colliding with historical attempts. Rejected and ambiguous new candidates retain originals/metadata, and ambiguity never receives accepted YOLO labels.
- Historical 367 events are copied verbatim into `attempts.jsonl`, then new events appended. Historical rejected PNG paths refer to the **preserved source tree**, not copied rejects in the recovery directory. Original quarantine remains intact there; the new manifest's quarantine/review contains new quarantined frames only. Rejection totals include history; quarantine-list length counts the new local quarantine.
- `manifest.json`, `execution.json`, usual dataset YAML/classes/review, and recovery provenance/resource results. Failure/incomplete outputs are retained; do not restart into them or chain additional rounds automatically.

For pool index `p`, recovery randomness is domain-separated:

```text
subSeed = uint32(slot.seed XOR uint32((p+1) * 0x85ebca6b) XOR 0x05b30001)
```

Original dataset seed **20261213**, per-slot seed, heading, role, house, sceneGroup, session, expected status and split stay unchanged. Each candidate records recovery version `sz05b3-recovery-v1`, round 1, pool index and sub-seed. Ranked render attempt is separate from pool index. Session lighting/fog generation, 52-degree FOV and scene assets remain unchanged. Geometry selection is only a search heuristic: it does not certify visibility/road semantics or guarantee all slots will recover.

The writer seeds duplicate screening with all preserved fingerprints and model pixel hashes. Every potentially accepted new image is checked against **all previously accepted images across every split**, including recovered images. Existing exact original/model RGB and near-duplicate dHash/MAE thresholds remain intact. The final validator independently recomputes all 11,175 accepted pairs, hashes, letterboxes, labels, slot/session identities, preserved-file integrity, seven coverage gates and exact 150 / 110-positive / 40-negative / 105-25-20 quotas. No missing slots, errors, ambiguity, duplicates or failed audit can publish complete. Manual review must remain **pending**.

## Cumulative resources / estimates

The original ceilings are **not reset** for recovery:

- **600 cumulative rendered attempts**, further restricted to 13 × 16 = **208 new / 575 cumulative** attempts. At most 128 geometry-only candidates per missing slot (1,664 total), not rendered attempts. Accepted slots are never retried. New images remain sequential and transport-limited to 8 MiB.
- **1,800 cumulative seconds**: after the original 1263.463 s, at most **536.537 s (8m56.537s)** remain. Node's absolute deadline includes new preflight/hash/copy/startup/capture/review/validation time; the worker receives the same deadline. It stops rather than expanding the budget. Worker resource reporting and final execution telemetry include cumulative time; final execution timing is authoritative for Node startup/overhead.
- **2 GiB cumulative dataset storage**, counting the **entire retained original tree plus the entire new output**, including independent accepted copies and review images. The original pre-report size leaves about **981,478,572 bytes (~936 MiB)**, slightly less after its final report/browser additions. Actual current source bytes are measured at runtime. Node reserves 32 MiB; Python additionally reserves 8 MiB report headroom and uses the remaining bound for review export. An over-budget/incomplete result is valid failure evidence, not permission to delete source evidence or relax checks.

The original observed end-to-end average is ~3.44 s/attempt. A planning scenario of 13–80 new attempts is roughly **45–275 s plus source audits/copies/review/validation**; the 208-attempt worst case would be ~716 s at that rate and **cannot fit** the remaining deadline. Candidate preselection may reduce rejected expensive renders, but its recovery yield/performance is unmeasured. Independent accepted copies plus regenerated overlays may consume several hundred MiB before retries; remaining disk is tight and explicitly enforced. No guaranteed completion/storage or RAM/VRAM claim is made. One existing local Edge GPU process and one Pillow CPU writer; no model, training or cloud process. Source hashes are streamed sequentially, not loaded as an image archive.

## Verification actually performed

| Check | Result |
| --- | --- |
| Branch / checkpoint | Expected branch / `152e1e4` confirmed |
| Focused JS (recovery + pilot + annotations + export) | **32 passed / four files** (CPU/mock; no capture) |
| Full JavaScript regressions | **310 passed / 19 files** |
| TypeScript `npm exec tsc -- -b` | **Passed** |
| Python focused recovery tests, existing `.venv-yolo` | **Policy-blocked before execution**, not a pass |
| Full Python training/helper regression suite, `.venv-yolo` | **Policy-blocked before execution**, not a pass |
| Runner `node --check` | **Policy-blocked before execution**, not a pass |
| Production `npm run build` | **Policy-blocked before execution**, not a pass |
| `git diff --check` | **Passed** for tracked changes; LF/CRLF advisory only; new files inspected separately |
| New source-byte audit / real recovered dataset validator | **Not executed**; required before capture/by completion respectively |
| Real recovery rendering, 150-image quotas/coverage/duplicate results | **Not executed / pending** |
| Manual approval | **Pending** |

The read-only Node diagnostic aggregation and Python commands were denied by execution policy. Rejected-frame findings above use the dedicated read/search tools instead. No alternate interpreter/tool was used to bypass a denied command. Consequently independent hashing of the current 137 originals/images/labels is **implemented but not newly measured in this session**; the operator's read-only audit below must pass. No new zero-error WebGL/render result or production build success is claimed.

## Exact PowerShell verification commands — no capture

Run in an authorized terminal after resolving policy restrictions. Use existing dependencies only; do not install/download replacements. These commands do not launch Edge or recovery:

```powershell
Set-Location '<source-workspace>'
git status --short --branch
git log -1 --oneline
$python = (Resolve-Path '.\.venv-yolo\Scripts\python.exe').Path
$source = 'runs\aura-vision\sz05b2-pilot-20261213-200514-589'
& $python -B -m unittest discover -s ai/training -p 'test_recover_representative.py'
if ($LASTEXITCODE -ne 0) { throw 'Focused recovery Python tests failed' }
& $python -B -m unittest discover -s ai/training -p 'test_*.py'
if ($LASTEXITCODE -ne 0) { throw 'Full Python dataset/helper regression failed' }
npm test -- --run src/vision-recovery.test.ts src/vision-pilot.test.ts src/vision-annotations.test.ts src/vision-export.test.ts
if ($LASTEXITCODE -ne 0) { throw 'Focused JavaScript tests failed' }
npm test -- --run
if ($LASTEXITCODE -ne 0) { throw 'Full JavaScript regression failed' }
npm exec tsc -- -b
if ($LASTEXITCODE -ne 0) { throw 'TypeScript failed' }
node --check scripts/generate-vision-pilot.mjs
if ($LASTEXITCODE -ne 0) { throw 'Runner syntax check failed' }
node --check scripts/vision-pilot-client.js
if ($LASTEXITCODE -ne 0) { throw 'Pilot client syntax check failed' }
node --check scripts/vision-recovery-client.js
if ($LASTEXITCODE -ne 0) { throw 'Recovery client syntax check failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Production build failed' }
git diff --check
if ($LASTEXITCODE -ne 0) { throw 'Whitespace check failed' }
& $python -B ai/training/recover_representative.py --source $source
if ($LASTEXITCODE -ne 0) { throw 'Read-only original hash/annotation/duplicate/session audit failed; do not recover' }
```

The final command independently verifies all 137 accepted originals/model images/labels and metadata, source annotations/letterboxes/duplicates/coverage and all eight failed attempts for every missing slot, then prints assignments and detailed rejected visibility reasons. It writes nothing to the pilot. The ordinary dataset validator should still reject the original incomplete manifest; that is expected, not a reason to alter it.

## Deferred operator recovery command — DO NOT run automatically

Only after the preceding checks pass and the operator decides to execute **one targeted recovery**, use a fresh sibling destination:

```powershell
Set-Location '<source-workspace>'
$python = (Resolve-Path '.\.venv-yolo\Scripts\python.exe').Path
$source = 'runs\aura-vision\sz05b2-pilot-20261213-200514-589'
$recovery = Join-Path 'runs\aura-vision' ('sz05b3-recovery-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
node scripts/generate-vision-pilot.mjs $recovery --python $python --recover-from $source
if ($LASTEXITCODE -ne 0) { throw "Recovery failed/incomplete; preserve and inspect $recovery. Do not rerun or relax thresholds." }
& $python -B ai/training/validate_dataset.py --data (Join-Path $recovery 'dataset.yaml')
if ($LASTEXITCODE -ne 0) { throw "Final dataset validation failed: $recovery" }
Get-Content (Join-Path $recovery 'execution.json')
Start-Process (Join-Path (Resolve-Path $recovery).Path 'index.html')
```

Require `status=complete`, `validator=passed`, 150 accepted, 110/40 positives/negatives, splits 105/25/20, all seven coverage gates, zero accepted exact/near duplicates, `sourceFilesUnchanged=true`, `protectedFilesUnchanged=true`, all 18 textures/six models decoded, no CSP/WebGL/fallback errors, and resource totals within the stated cumulative ceilings. Inspect **all 150** original/overlay/model-space examples, especially recovered road semantics, distant visibility, partial occlusion and every incidental building. Technical acceptance is not manual approval. Leave review pending; stop for operator approval. **Do not train YOLO, export OpenVINO, commit or push.**
