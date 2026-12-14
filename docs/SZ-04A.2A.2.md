# SZ-04A.2A.2 — Pre-overhaul Baseline Capture

## Status and evidence boundary

Minimal development-only diagnostics are now implemented; the operator still needs to run them in the browser. No screenshots, target-laptop renderer timings, or new AURA predictions were generated in this coding session. Values below are labelled as existing historical measurements, not measurements of this baseline. No downloaded asset was loaded or integrated. Production behavior, model, thresholds, dependencies, and deployment configuration were not changed.

The baseline artifact root for the operator is `runs/pre-overhaul-baseline/` (outside `public/`, ignored by the existing `runs/` ignore rule). Preserve this directory unchanged for paired post-overhaul comparison. Do not place captures in `data/aura-pilot/` or overwrite the existing AURA reports.

## Existing capabilities reused

- `src/environment/Environment.tsx`: `ENVIRONMENT_REVIEW_POSES` defines five stable camera position/target pairs.
- `src/App.tsx`: `CaptureBridge.render` renders a supplied pose to an offscreen WebGL target, takes RGB pixels, and computes visible-building boxes/occlusion from geometry. `captureLive` captures current gameplay RGB while hiding `auraCaptureExclude` objects. The new fixed-pose controls use the five existing poses; while review mode is active the drone/mission simulation is frozen, and exiting review mode restores the live chase-camera path. These controls and camera override are guarded by `import.meta.env.DEV` and the `?devtools=1` panel gate.
- `src/vision-dataset.ts` and the dev-only AURA DATASET PILOT: deterministic seeded camera and lighting plans, RGB captures, labels, and camera/scene metadata in a manifest. This is a *synthetic dataset* pipeline, not a set of five exact review-pose screenshots or live-gameplay imagery.
- `ai/inference/live_feasibility.py`: unchanged frozen-model CPU inference for live PNGs, per-image detections/confidence/boxes, actual execution device, annotated outputs and HTML review. It does not calculate accuracy or latency and its captures have no ground truth.
- `ai/inference/benchmark.py`: synthetic validation-image CPU benchmark with compile/first-call separated from warmup and steady-state, preprocessing/inference/postprocessing/end-to-end timing, median and p95. Existing report location is configurable.
- `ai/inference/local_service.py`: live service reports actual device, inference latency and processing latency per request; `/health` reports model identity/device. This service does not report browser frame timing.
- `scripts/start-signal-zero.ps1`: supported production-preview + service launcher. `src/App.tsx` conditionally exposes development capture tools. Browser manual testing is the available rendering route; no browser automation/screenshot harness was found.
- New on-demand renderer measurement samples browser `requestAnimationFrame` intervals after a 5-second warm-up and for 15 seconds, and reads Three.js `gl.info` render/memory counters. It reports average FPS, median/p95 frame interval, draw calls, rendered triangles, textures and geometries. Browser frame intervals are not GPU execution time. Sampling is operator-triggered only.

## Fixed review poses

Coordinates are world-space `(x,y,z)`. For the terrain-relative values, `terrainHeight(x,z)` is the existing environment sampler. FOV for the live canvas is **52°** (`src/App.tsx`, camera config); the review pose array itself stores only position and target. Current scene lighting in `World` is ambient `1.05`, directional `1.65`, direction `[35,55,-25]`, background `#bac8c5`, fog `58–190`; fixed-pose capture metadata records these values. Hardware/adapter is operator-recorded from the actual system, not inferred by the app.

| Pose | Camera position | Target | FOV |
|---|---|---|---|
| spawn | `[-5, terrainHeight(-5,4)+7.2, 14]` | `[-5, terrainHeight(-5,4)+2, 4]` | 52° |
| low-flight | `[4, terrainHeight(8,-8)+7, 3]` | `[8, terrainHeight(8,-8)+1.5, -8]` | 52° |
| high-recon | `[0,65,42]` | `[0,3,0]` | 52° |
| settlement | `[21, terrainHeight(21,-31)+9, -16]` | `[21, terrainHeight(21,-31)+1.2, -31]` | 52° |
| relay | `[8, terrainHeight(8,-8)+9, 3]` | `[8, terrainHeight(8,-8)+1.2, -8]` | 52° |

The exact numeric Y values require evaluating the current terrain sampler. The dev UI now selects these same constants and passes their position/target/FOV to the existing offscreen CaptureBridge. Screenshots are rendered at up to 1920×1080 (16:9, bounded by display width); metadata records actual dimensions, DPR, pose and current scene lighting.

Additional requested views: normal low-altitude flight, high-altitude reconnaissance, settlement approach, landslide/damaged road, river/valley, and active search waypoint. These must be captured from gameplay and logged with actual camera position/target/FOV, lighting, mission/waypoint state, output resolution and DPR. Existing `captureLive` yields PNG but does not write this metadata. Screenshot UI captures should include the gameplay HUD where useful; AURA input PNGs must use `captureLive` (HUD/drone/markers excluded).

## Reproducible operator procedure

Run from `<source-workspace>` in PowerShell. Confirm branch/worktree and leave the ten approved assets untouched. The benchmark output below is new and does not overwrite the historical `runs/aura-vision-openvino/benchmark.json`:

```powershell
New-Item -ItemType Directory -Force .\runs\pre-overhaul-baseline\visual, .\runs\pre-overhaul-baseline\aura-live, .\runs\pre-overhaul-baseline\aura-synthetic | Out-Null
```

### Browser / visual and rendering record

1. Use the operator’s Intel Core i7-13650HX / RTX 4050 6GB / 16GB RAM laptop, plugged in, same power mode, and close unrelated GPU-heavy apps. Record Windows build, exact browser/version, GPU shown by `chrome://gpu` (or `edge://gpu`), physical display mode, browser zoom 100%, canvas CSS size, drawing-buffer size, and `window.devicePixelRatio`. The Canvas requests DPR `[1,1.5]`, so record the actual DPR and actual canvas dimensions rather than assuming them.
2. Start `npm run dev`; open the printed localhost Vite URL in Chrome/Edge and append `?devtools=1`. Use a 1920×1080 viewport if available, DevTools docked separately (not reducing the game viewport); otherwise record the actual viewport. Start the mission, dismiss onboarding consistently, use the same mission state and settings each run. Do not use browser zoom or change game settings between paired captures.
3. Expand **Development / capture tools**. Under **PRE-OVERHAUL VISUAL / RENDER BASELINE**, select each of the five pose names. Selecting enters review mode; the active mission and drone simulation are paused while the fixed view is displayed. Click **CAPTURE REVIEW PNG + JSON**. The browser downloads paired `review-<pose>.png` and `review-<pose>.json` files. Keep these originals under `runs/pre-overhaul-baseline/visual/` (create/move files there); the JSON contains pose, target, FOV, dimensions, DPR, lighting and geometry-projected visible-building records.
4. Capture a further gameplay screenshot for each: low flight, high recon, settlement approach, landslide/damaged road, river/valley, active search waypoint. Record the PNG filename and actual state/pose/lighting/resolution in a sidecar table. Preserve raw originals; do not crop, resize, recolor, or annotate them.
5. For startup/loading, record navigation-to-interactive/first stable rendered frame and note asset/network activity and any errors. For renderer performance, after the first load and shader/scene warm-up, measure a separate 60-second steady-state idle segment and 60-second representative flight segment. Then repeat flight while issuing repeated scans that actually trigger local AURA inference; log each inference request and keep the rendering interval separate from inference-only measurements. Record frame-time samples and calculate average FPS, median and p95 frame time. Browser performance panel/Performance Monitor is manual; it does not supply Three.js draw calls or triangle counts.
6. With the desired gameplay view and no other benchmark activity, click **MEASURE RENDERING (5 s warm-up + 15 s)** once. Wait for **Rendering measurement complete**. Results identify interval-based browser FPS/frame-time (not GPU execution), latest completed render draw calls/triangles, renderer texture/geometry counts, canvas resolution, DPR and browser user-agent. Use **EXPORT RENDER JSON** or **COPY RENDER JSON** and save into `runs/pre-overhaul-baseline/`. Record laptop hardware/actual adapter from system/browser GPU diagnostics. Repeat separately for idle, flight, and active AURA inference; never combine/label the intervals as one scenario. Do not infer counts from object tests. Do not claim integrated-GPU results unless that adapter was explicitly tested and recorded.
7. Use **EXIT REVIEW MODE / RESTORE GAME CAMERA** after pose captures. Closing the dev-tools disclosure also exits review mode. The original live chase-camera logic resumes; diagnostic review does not write drone coordinates or mission state.

### AURA live gameplay capture and inference

Use **CAPTURE FIXED-POSE AURA FRAME + INFER** under the baseline panel to capture each selected fixed pose and call the existing local inference service. This exports paired `aura-<pose>.png` and JSON including detections/boxes/confidence, the geometry-projected visible building candidates, pose/lighting/resolution/DPR, model identity/device when reported, capture/inference/service/end-to-end latency, and explicit pending accuracy fields. Review the original image and geometry candidate labels; these are not a substitute for manually validated ground truth. Continue using the live feasibility tool for arbitrary gameplay captures and its four-category workflow.

1. With the Vite development app running, open `http://localhost:5173/?devtools=1` (or append `?devtools=1` to its printed URL), start/continue the mission, expand **Development / capture tools**, and select `runs\pre-overhaul-baseline\aura-live` with **SELECT OUTPUT FOLDER**.
2. Capture RGB frames for all three settlements, at multiple angles, close and distant views, partial building occlusion, high-altitude reconnaissance, and negatives containing forest, road, river, and damage with no visible building. Use clear, honest category filenames; do not count a frame as negative if any building is visible. For every image record camera position/target/FOV, image dimensions, DPR, lighting, scene/settlement, and manually reviewed visible building count/IDs in a CSV/JSON sidecar. This is operator ground truth; the detector never receives it.
3. Preserve original PNGs. Run the existing detector (frozen OpenVINO CPU, existing default thresholds 0.25 confidence / 0.5 NMS IoU) against this directory:

```powershell
& .\.venv-openvino\Scripts\python.exe .\ai\inference\live_feasibility.py `
  --model .\distribution\aura-vision-openvino\pilot-seed-422-clean `
  --images .\runs\pre-overhaul-baseline\aura-live `
  --output .\runs\pre-overhaul-baseline\aura-live\review `
  --confidence 0.25 --iou 0.5 --minimum 1
```

4. Review `review\report.json` and `review\index.html`. Join predictions to manually verified sidecar by filename. Report per-image detection count/confidence and visible-building misses/false positives. Compute IoU/precision/recall only if the sidecar includes valid matching ground-truth boxes in original-image pixel coordinates and an explicit matching rule; the current live tool does not calculate these metrics. Do not treat auto-projected synthetic labels as human-reviewed truth for live gameplay.
5. Report inference latency/device from the service response separately from browser capture/encoding/request end-to-end time. The live feasibility script itself only runs offline image inference and reports no latency. For service measurements use the existing app’s successful scan response/DevTools Network timing and service JSON (`inference_latency_ms`, `processing_latency_ms`, `execution_devices`); timestamp request start/end externally in the sidecar. Do not attribute the offline Python time to browser or total pipeline.

### Existing synthetic capture set and OpenVINO benchmark

Keep this domain separate from live gameplay. Existing synthetic dataset is seed `422`, 100 frames at 640×640 with manifest and labels in `data/aura-pilot/` (ignored), covering deterministic negative/multiple/clipped/occlusion/random roles. Its source lighting/pose randomization is described in `src/vision-dataset.ts`. Reuse the existing data without regenerating or altering it. The existing benchmark uses the 20 validation images, 20 warm-ups and 200 measured iterations; use a new output path if rerunning:

```powershell
& .\.venv-openvino\Scripts\python.exe .\ai\inference\benchmark.py `
  --model .\distribution\aura-vision-openvino\pilot-seed-422-clean `
  --images .\data\aura-pilot\images\validation `
  --output .\runs\pre-overhaul-baseline\aura-synthetic\openvino-benchmark.json `
  --warmup 20 --iterations 200 --confidence 0.25 --iou 0.5
```

This measures inference pipeline latency on the synthetic validation set, not rendering during concurrent gameplay. The live integration concurrency scenario must be observed separately as described above.

## Existing facts (not new baseline measurements)

- Hardware named for an earlier accepted CPU benchmark: Intel Core i7-13650HX. The checked-in report does **not** establish RTX rendering, browser, resolution, DPR, current laptop thermal/power state, or integrated-GPU performance.
- Frozen model identity: `pilot-seed-422-clean`, OpenVINO IR FP32, class `building`, static input `[1,3,640,640]`, no embedded NMS. Distribution metadata records source checkpoint SHA-256 `1ee87a937a3ad60e6bc3f151edc2bab161f0d94a3ef5da91a48470f7c2bd8e3a`; inference runtime OpenVINO `2026.5.1`, verified actual device CPU. Do not replace the model or alter preprocessing/thresholds/NMS.
- Historical `runs/aura-vision-openvino/benchmark.json`: compile 203.46 ms, first inference before warmup 34.63 ms; 20 warmups / 200 iterations over 20 synthetic validation images. Steady-state inference mean 16.71 ms, median 15.95 ms, p95 22.84 ms; end-to-end preprocessing+inference+postprocessing mean 24.89 ms, median 24.24 ms, p95 30.27 ms. This is historical synthetic CPU inference, not a run performed for this milestone and not concurrent rendering.
- Earlier SZ-02C.7A report records eight gameplay images at 1920×962, qualitative observations only, no valid precision/recall/IoU or latency. Those captures are historical and do not include the requested complete settlements/angles/negative coverage.
- No FPS, frame-time, GPU draw-call, rendered-triangle, GPU memory/resource, initial-load timing, concurrent AURA-rendering result, or requested-pose screenshot was measured for this baseline session.

## Repeat after cinematic overhaul

Keep the same target laptop, browser/version, adapter, viewport and browser zoom; record DPR and drawable size anew. Reuse identical mission state, settings, camera poses, FOV, lighting, capture order, flight route, inference workload, AURA thresholds/model, warm-up periods and measurement durations. Compare raw same-name visual captures side by side; do not overwrite baseline files. Use identical ground-truth review policy and report live gameplay and synthetic results in separate tables. Record any unavoidable differences and do not claim a matched pair when camera/lighting/state could not be matched. Populate actual results in a new after-overhaul output directory and link it from the follow-up milestone; leave this baseline evidence immutable.

## Browser acceptance steps

1. Run `npm test` and `npm run build` (exact PowerShell commands below); verify all original tests pass plus the review-pose regression test and that the production build contains no dev-tools UI.
2. Start the Vite development server using `npm run dev`; when testing AURA, start `local_service.py` in a second PowerShell window using the exact command below. Open the printed Vite URL with `?devtools=1`, start gameplay, and expand the diagnostics.
3. Select `spawn`, `low-flight`, `high-recon`, `settlement`, `relay` in turn. Confirm each view, take PNG+JSON, inspect metadata, then exit review mode and confirm the live chase camera resumes without a drone/mission position jump. No controls in this panel call mission actions.
4. Trigger rendering measurement once per scenario. Wait for its status, inspect/export JSON, verify 5 s warm-up + 15 s sample, finite results, and the explicit frame-interval-not-GPU note.
5. With the local service running, select each pose and click **CAPTURE FIXED-POSE AURA FRAME + INFER**. Confirm the actual input image, red detection boxes/confidence, CPU device/model identity from the service, latency fields, and accuracy fields marked pending. If service health/inference fails, preserve the error; do not substitute synthetic outputs.
6. Save the downloaded PNG/JSON and measurement JSON files under `runs/pre-overhaul-baseline/`. Close diagnostics or press **EXIT REVIEW MODE / RESTORE GAME CAMERA** to return to the live view.

The production preview launcher is intentionally not used for diagnostic UI, because `import.meta.env.DEV` is false in its production build. For AURA, start the local service in a second PowerShell window and the Vite development server in the first (existing environment and service; no new setup/dependency):

```powershell
# PowerShell window 1, repository root:
npm run dev
```

```powershell
# PowerShell window 2, repository root:
& .\.venv-aura\Scripts\python.exe .\ai\inference\local_service.py `
  --model .\distribution\aura-vision-openvino\pilot-seed-422-clean `
  --port 8765
```

Manual verification commands from the repository root (run independently):

```powershell
npm test
```

```powershell
npm run build
```

## Unresolved measurements / approval boundary

The operator must execute the browser and PowerShell steps above; no target-device values are claimed until then. Fixed-pose capture and renderer stats now have minimal development-only UI. Per-frame intervals remain browser scheduling measurements rather than GPU timings. Precision/recall/IoU remain pending valid reviewed labels and box matching. Shell execution of both `npm test` and `npm run build` was blocked by configuration policy in this session; the exact commands are listed above and must be run by the operator. No commit, push, deployment, asset integration, or further implementation is authorized by this milestone.
