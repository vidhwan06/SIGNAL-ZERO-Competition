# SZ-05B.1 — AURA Vision data contract repair

## Status and stop boundary

**SZ-05B.1 accepted for progression to the representative dataset pilot, based on the operator verification results recorded below.** The earlier harness execution blockers are superseded by those operator results. Visual acceptance is sample-based, not a comprehensive quantitative annotation audit. No improved model accuracy is claimed.

This finalization updates documentation only. No implementation changes, training-data generation, retraining, commit or push were performed during finalization. Progression acceptance does not initiate the pilot or authorize bulk generation or retraining in this session.

Baseline verified on `feature/astra-cinematic-rebuild`, commit `45b0681` (`git status --short --branch`, `git log -1 --oneline`). The only pre-existing untracked file was `scripts/inspect-environment-assets.mjs`; it was not edited or removed. Baseline `npm test -- --run` passed **281 tests / 16 files**, 5.25 s.

Reviewed the SZ-02C dataset/training/OpenVINO documentation, ASTRA continuation handoff, actual capture implementation, Three.js bounds handling, settlement transforms, original training/evaluation artifacts and stored current captures. The ASTRA handoff describes an earlier uncommitted state; Git, not that stale status, establishes this baseline.

No environment/settlement/mission/drone/flight/HUD/onboarding/relay/runtime-selection implementation, dependencies, historical dataset or frozen model artifact was edited. No training, conversion, download, bulk dataset generation, commit, push, merge or deployment occurred. Agent-side QA launch commands were initially rejected before execution; the operator subsequently completed diagnostic capture and verification. Results below are attributed to the operator, not represented as agent reruns.

## Verified root cause of annotation inflation

`CaptureBridge` formerly used the same `buildings` values for historical capture diagnostics and YOLO training. It obtains a world-axis-aligned `Box3` with `setFromObject(object)` and projects that box's corners.

Three.js's default `Box3.expandByObject(..., precise=false)` transforms each mesh's **local bounding-box corners**, not its actual vertices. The accepted roof geometry is authored in wall space, rotated **−45° into roof-local coordinates**, and rendered with a **+45° roof transform**. Enclosing the rotated geometry in a local AABB and then transforming that enclosing AABB back expands it again. Projecting the final world AABB adds further image-space looseness, especially under perspective. Changing to `setFromObject(..., true)` alone would still project an enclosing world box, not the actual triangles.

The new CPU regression constructs **all three unmodified accepted house assemblies** and reproduces:

| Measurement | Historical default bound | Actual transformed vertices |
| --- | ---: | ---: |
| X span | 5.232590248 m | 2.616295208 m |
| Z span | 5.232590248 m | 2.616295208 m |
| Y span | 2.300000024 m | 2.300000024 m |

At the regression fixture's 15 m camera distance, 60° FOV and 1280×720 aspect, the projected normalized width is **0.205835033 → 0.093084566** and height **0.160845116 → 0.132790563**. This is a CPU geometry/projection fixture, **not a newly rendered gameplay image or an accuracy measurement**. The stored ASTRA report independently records the same default-versus-tight span discrepancy.

Historical source: `runs/aura-vision/astra-settlements-20261213/pass10/result.json`, bounds section. Implementation: `src/environment/settlementRoof.ts`, `node_modules/three/src/math/Box3.js` (inspected, unchanged).

## Implemented correction

### Separate training from historical capture bounds

`CaptureApi.render` gains an optional fifth boolean, default **false**. Existing four-argument callers, returned historical `buildings`, fixed-pose diagnostics and `captureLive` retain their prior contracts. Only explicit training/diagnostic requests receive a separate `training` result. No production inference threshold or runtime selection changed.

The seeded dataset flow opts into the new contract and writes its labels, not historical bounds. Ambiguous frames are deterministically retried, including random compositions, within the existing 40-attempt bound. Failure produces no successful archive. The preview displays the repaired labels. Historical folder re-export remains compatible.

### Image-grounded projection

`src/vision-annotations.ts`:

- Reads actual indexed/non-indexed static building triangles, respecting complete ancestor transforms and draw ranges.
- Includes only geometry owned by that building; excludes capture markers, hidden objects and unrelated scene meshes.
- Projects vertices directly through model/view/projection matrices.
- Clips **triangle polygons in homogeneous coordinates against all six frustum planes**, before perspective division. This handles near-plane crossing and triangles covering the screen even when all original vertices lie outside it.
- Unions clipped triangle image extents into one normalized box per owner. No local or world AABB corners enter training labels.
- Rejects non-finite/invalid geometry, invalid indices/ranges, singular cameras and unsupported deformed/alpha-dependent target geometry rather than silently exporting a negative.

### Explicit annotation policy: `projected-triangles-amodal-v2`

The target is a **tight projected full-object extent, clipped to the image**, not a visible-fragment box. Partially occluded portions of that same house may lie within the box; unrelated objects do not determine its extent. Rectangular boxes naturally contain background around non-rectangular silhouettes. Separate retaining infill outside the existing owner is not relabelled as part of the house.

Visibility is a deterministic **12×12 screen-grid sampling estimate**, not a segmentation mask:

1. Each ray first intersects the isolated owner. Its nearest surface is the denominator; back-facing/internal building vertices are not misclassified as external occlusion.
2. The ray then intersects the real visible scene, including rendered terrain, foliage and other buildings. Existing vegetation alpha-aware raycasts are reused.
3. A different nearest owner/scene surface means genuine external occlusion. Fog transmission is estimated with the renderer's linear smoothstep or exponential-squared fog curve.

Automatic label eligibility requires:

- At least **8 px short side at the 640-input letterbox scale**.
- At least four isolated-surface and four visible-surface samples.
- Visible-sample fraction at least **0.25**.
- Mean estimated fog transmission at least **0.35**.

Otherwise the in-frame owner is an explicit ambiguous candidate with a reason and available sampling statistics. **Any ambiguous owner quarantines the whole frame**, even when another owner has a good label. Completely blocked in-frame geometry is conservatively ambiguous, not an automatic negative. Automatic negatives require no supported building triangles intersecting the frustum. This intentionally sacrifices yield to avoid unlabelled visible targets.

These thresholds are annotation-review guardrails, not detector confidence thresholds. They do not establish human recognizability. Operator review must reject/correct low-contrast or otherwise ambiguous positives before training.

New manifest frame fields identify annotation policy/status. Archive validation rejects ambiguous statuses and missing/inconsistent review status for new-policy frames. Legacy archives without those fields remain readable without recapture or relabelling.

## Targeted tests

Added **15 annotation tests** covering rotated/nested geometry, perspective/nonuniform scaling, edge/near/far clipping, covering triangles, self versus external occlusion, fully blocked targets, haze/tiny targets, multiple owners, exclusions, invalid geometry/indices/deformations/cameras, determinism and all three accepted house assemblies. Two archive tests cover ambiguity rejection and versioned-status/legacy compatibility.

Focused result: **20 passed / 2 files**, 1.17 s. TypeScript check passed after these changes.

## Bounded rendered diagnostic — operator verified

`scripts/diagnose-vision-data.mjs` uses the existing Vite/Edge approach without changing source environment rendering. A temporary Vite transform launches the real hosted-mode game and calls its CaptureBridge with repaired annotations.

The diagnostic plans **24 frames at 1280×720**:

- Five fixed review poses; roof, west and south review views.
- Low/high views for all three houses.
- A medium-distance and an edge-clipped view per house.
- River, woodland, stream and bank (occlusion candidate) views.

The tool produces a fresh ignored directory containing original PNGs, red historical-bound overlays, green repaired-label/amber ambiguity overlays, a comparison sheet, local `index.html`, poses/annotations, integrity and coverage reports. Ambiguous frames receive **no YOLO text file**, avoiding empty negative labels. The tool refuses existing destinations, checks unchanged owner bounds and operator-script hash across capture, and reports missing coverage/nonzero WebGL errors as failure. Coverage requires all three houses labelled, clipping, actual sampled partial external occlusion and at least two negative frames; a preselected pose name alone does not prove occlusion.

**Operator result: 24 diagnostic frames captured — 17 positive, 5 ambiguous and 2 negative. All four capture coverage requirements passed; WebGL errors: zero.**

The operator accepted the supplied **settlement, high-recon, edge-clipping, spawn and comparison-sheet samples**. This establishes sample-based visual acceptance of the repaired annotations and ambiguity presentation. It does **not** establish that every annotation in all 24 frames was independently audited, nor provide reviewer-box IoU distributions, annotation precision/recall or a comprehensive quantitative annotation audit. Full pilot-label review remains required. No capture-performance measurement is supplied.

## Widescreen parity — operator verified

`ai/inference/tensor_parity.py` is independent of the old 20-square-image comparator. It selects **12 existing genuine current-environment captures**, including clear misses, distant/edge views, the west-high detection, Kelagur-low false positive and negatives; plus one original square positive control.

Protocol:

1. Verify the checkpoint against frozen IR provenance and the existing model SHA256 manifest.
2. Prepare RGB, Pillow-bilinear, centred-114, `/255`, FP32 NCHW **640×640 tensors once** with the production preprocessor; save and hash them.
3. Pass those exact saved arrays to raw CPU PyTorch forward inference in the existing training environment and raw CPU OpenVINO inference in the existing runtime environment. Both sides verify the RGB/tensor identity. Neither consumes annotations or camera metadata.
4. Record raw arrays, shape/finite checks, coordinate/confidence differences, subthreshold confidence distributions, decoded/NMS predictions and source-coordinate restoration.
5. Compare the shared production decoder/NMS with **independent Ultralytics NMS** on the PyTorch raw output.
6. Separately prepare explicit square `auto=False` OpenCV tensors and run the same PyTorch model. This isolates interpolation differences from conversion differences; report native PyTorch `auto=True` shape separately.

Gates: matched-box IoU **≥0.99**, confidence difference **≤0.01**, no unmatched detections, raw maximum confidence error ≤0.01 and at least one actual widescreen matched detection (all-empty outputs cannot pass). Production confidence remains **0.25**, NMS IoU **0.5**. Five Python helper tests exercise matching/deviation handling and subthreshold score summaries.

**Operator result: identical-tensor PyTorch/OpenVINO parity passed.**

| Measurement | Operator result |
| --- | ---: |
| Images evaluated | 13 |
| Matched detections | 4 |
| Widescreen matched detections | 2 |
| Minimum matched box IoU | 0.9999984401184674 |
| Maximum matched confidence difference | 1.043081283569336e-06 |

The reported matched-box values satisfy the ≥0.99 IoU and ≤0.01 confidence-difference targets. The operator reports the identical-tensor parity gate passed. The supplied summary does not include detailed raw-output differences, confidence distributions or Pillow-versus-OpenCV interpolation measurements; no numerical claims are added for those diagnostics. Identical-tensor conversion parity must not be interpreted as equivalence of independently prepared inputs or as improved detection accuracy. The frozen model remains unchanged.

## Verification record

| Check | Actual result |
| --- | --- |
| Baseline branch/commit/tree | `feature/astra-cinematic-rebuild`, `45b0681`; only operator script initially untracked |
| Baseline `npm test -- --run` | 281 passed, 16 files, 5.25 s |
| Intermediate full regression | 294 passed, 17 files, 4.09 s (before four final regression cases were added) |
| Final `npm test -- --run` | Agent: **298 passed, 17 files, 4.07 s**; operator independently reports **298/298 passed** |
| Final focused annotation/archive tests | 20 passed, 2 files, 1.17 s |
| `npm exec tsc -- -b` | Passed in agent checks; operator also reports passed |
| `npm run build` | **Operator: passed in 4.34 s** |
| `git diff --check` | Passed for tracked edits; LF/CRLF advisory only |
| Existing and new Python inference tests | **Operator: 28/28 passed in 3.216 s** |
| Real diagnostic capture | **Operator: 24 frames; 17 positive / 5 ambiguous / 2 negative** |
| Capture coverage | **Operator: all four requirements passed** |
| WebGL errors | **Operator: zero** |
| Same-tensor widescreen parity | **Operator: passed; 13 images, 4 matches including 2 widescreen** |
| Visual review | **Operator accepted supplied settlement, high-recon, edge-clipping, spawn and comparison-sheet samples; sample-based acceptance only** |

Historical execution limitation: the operator selected **Enable and continue**, but agent retries were still rejected by harness policy. No alternative command runner or policy workaround was used. The subsequent operator verification supplied for this documentation finalization supersedes the earlier pending build, Python, capture and parity statuses; those commands were not rerun by the agent during finalization.

Exact total wall time and token usage are not exposed reliably. Agent runner durations and operator-reported durations are attributed above; they are not end-to-end implementation time or model latency.

## Implementation-phase files changed

- `src/vision-annotations.ts` — training geometry projection, visibility and ambiguity contract (new).
- `src/vision-annotations.test.ts` — 15 focused/regional-house regressions (new).
- `src/App.tsx` — capture opt-in and training-only label/preview selection; historical gameplay contracts preserved.
- `src/vision-export.ts` — optional policy/status metadata and ambiguity export guards.
- `src/vision-export.test.ts` — two archive contract regressions.
- `scripts/diagnose-vision-data.mjs` — bounded real-render capture/overlay fixture (new; subsequently operator verified).
- `ai/inference/tensor_parity.py` — separate-environment identical-tensor parity diagnostic (new; subsequently operator verified).
- `ai/inference/test_tensor_parity.py` — five comparator/distribution tests (new; operator reports the full Python suite passed).
- `docs/SZ-05B.1.md` — this evidence and limitation record (new).

`scripts/inspect-environment-assets.mjs` remains pre-existing untracked operator work, unchanged by this phase. No package/lockfile, environment source, model artifact or historical data path changed.

**Documentation finalization changed only `docs/SZ-05B.1.md`.**

## Remaining limitations and recommended pilot

- **Accepted for progression to the representative dataset pilot.** The diagnostic and identical-tensor parity gates passed according to the operator, with sample-based visual acceptance. Comprehensive quantitative annotation quality remains unmeasured; review every pilot label before training. No pilot generation, bulk generation or retraining is performed by this documentation finalization.
- Visibility is sparse ray sampling with existing CPU alpha-mask approximations; GPU mip filtering, tiny slivers, transparent occluders and low contrast can differ. No pixel-level contrast/visibility proof is claimed. The conservative ambiguity rule may discard many otherwise useful frames.
- Current static opaque building geometry is supported. New skinned, instanced, morphing or alpha-dependent target geometry requires an explicit implementation rather than a silent fallback.
- The unchanged planner still has outward-facing weak negatives, square presets, old lighting ranges and only fixed-world diversity. The Python dataset validator remains fixed to 100×640-square images. This phase repairs labels, not all coverage and scaling limitations.
- Full-scene grid raycasting is opt-in offline work; its target-device cost has not been measured. Do not run generation during active gameplay. The default inference/capture path does not pay this cost.
- Suggested **next reviewed pilot only**: 100 accepted frames, 70/20/10 complete capture-session groups; all three houses, roughly 25 genuine hard negatives, low/medium/high views, clipping and verified external occlusion. Start around accepted `WORLD_LIGHTING`, not the old presets. Capture deployment-aspect RGB and apply the exact inference letterbox; support for that pilot requires a later bounded planner/validator update. Keep ambiguous records outside training and manually review every pilot label. Include a held-out route/session and duplicate checks; different random seeds alone do not guarantee independence.
- Keep official hardware constraints from `docs/research/01_Competition_Requirements.md`: Intel-powered Windows development/testing/demo; GPU/cloud/pretrained permissions and older-i7 eligibility require clarification. No training hardware change is part of this phase.

## Reproduction reference — not pending acceptance gates

The operator verification above completes this phase's acceptance. For a separately requested reproduction, from `<source-workspace>`, using existing dependencies/environments only:

```powershell
node scripts/diagnose-vision-data.mjs runs/aura-vision/sz05b1-diagnostic
.\.venv-openvino\Scripts\python.exe -B ai\inference\tensor_parity.py --output-dir runs\aura-vision\sz05b1-parity
.\.venv-openvino\Scripts\python.exe -B -m unittest discover -s ai/inference -p "test_*.py"
npm test -- --run
npm exec tsc -- -b
npm run build
git diff --check
```

Both diagnostic tools refuse existing output directories. Preserve accepted evidence and choose a fresh destination for any separately requested rerun; do not delete historical artifacts. **SZ-05B.1 is accepted for progression to the representative dataset pilot, not as proof of improved model accuracy or a comprehensive annotation audit. Stop here: this documentation-only finalization does not initiate dataset generation, retraining, commit, push or release actions.**
