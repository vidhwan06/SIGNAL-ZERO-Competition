# SZ-02C.7A — Live gameplay AURA Vision feasibility validation

## Status

Development-only feasibility tooling is implemented. Conditional acceptance: manual review showed useful detections, with meaningful known failures. These are qualitative observations, not accuracy metrics.

The accepted SZ-02C.6 model is reused unchanged:

- Model: `runs/aura-vision-openvino/pilot-seed-422-clean`
- Runtime: `.venv-openvino`
- Detector: `ai/inference/openvino_detector.py`
- Model input: RGB rendered pixels only

## Renderer and camera findings

The game is a React Three Fiber / Three.js scene in `src/App.tsx`.

- `World` renders terrain, instanced trees, the river, the drone, villages (buildings), relays and link lines. Lighting is fixed at ambient `0.75`, directional `2.2` from `[35, 55, -25]`, with sky, background `#b7c9c6`, and fog from `42` to `150`.
- Village buildings are the only objects tagged `userData.auraBuilding`; trees and the river are `auraOccluder`. Visual UI/markers and the drone are tagged `auraCaptureExclude`.
- The actual gameplay camera is a **third-person chase camera** in the `Drone` `useFrame` loop: it targets `drone position + (0, 5.2, 10)` rotated by drone yaw, smoothly follows with `lerp`, and looks at the drone. Effective offset is about `10` horizontal and `5.2` above the drone, with field of view `52`.
- The existing synthetic dataset pipeline uses a separate reconstruction camera. `vision-dataset.ts` generates deterministic `Pose` objects, and `CaptureBridge.render` renders them offscreen at a requested resolution. It also hides `auraCaptureExclude` objects, temporarily applies a supplied lighting configuration, and writes PNG pixels. Ground-truth boxes are projected from scene geometry for labels only.

## Training versus gameplay imagery

The frozen model was trained on synthetic captures whose camera/lighting differ from live gameplay:

| Aspect | Synthetic training capture | Live gameplay camera |
| --- | --- | --- |
| Camera placement | Per-role reconstruction poses: negative at about `z=74` looking to `z=150`; multiple at height `82–104`; clipped at `18–28` horizontal / `9–17` height; occlusion at `9–26` horizontal / `3.5–8` height; random at `12–70` horizontal / `5–38` height | Fixed chase offset `(0, 5.2, 10)` rotated by yaw; about `11.3` slant distance |
| Framing | Targets a village or arbitrary terrain point; some views are far aerial or near top-down | Always centered on the drone and looking along its heading, closer and lower |
| Field of view | `52` | `52` |
| Aspect ratio | Square `640×640` captures | Live canvas aspect, preserved by the capture tool; the detector letterboxes to `640×640` |
| Lighting | Randomized per scene group: ambient `0.69–0.83`, directional `1.95–2.45`, varied direction | Fixed ambient `0.75`, directional `2.2`, direction `[35, 55, -25]` |
| Scene contents | Terrain, trees, river, villages; drone/HUD/markers hidden | Same rendered world; capture hides drone, base, relays, links and markers |
| Motion | Static reconstruction poses | Smoothed moving chase camera; operator-controlled position and yaw |

The largest gap is camera geometry: training includes long-range and high-altitude views, while gameplay is a close chase view. Lighting and aspect ratio also differ. This milestone exists to test that gap before building any production inference service.

## Development-only capture mechanism

`src/App.tsx` now exposes a dev-only `captureLive` operation on the existing `CaptureBridge`:

- It renders the **current live gameplay camera** into an offscreen WebGL target at the current canvas drawing-buffer size, preserving the gameplay aspect ratio.
- It temporarily hides every object tagged `auraCaptureExclude` (drone, base, relays, links, village markers).
- The HTML HUD is outside the WebGL canvas and therefore is not included.
- It reads the rendered RGBA pixels, flips rows for image orientation, and encodes a PNG.
- It does not read ground-truth boxes, labels, scene metadata, camera metadata, or object identifiers. Only the rendered RGB pixels are captured.

A dev-only `LiveFeasibilityPanel` overlay writes frames into a directory selected with the browser File System Access API. Filenames encode the operator-selected review category only:

- `negative-01.png`, `negative-02.png`
- `single-01.png`, `single-02.png`
- `multiple-01.png`, `multiple-02.png`
- `challenging-01.png`, `challenging-02.png`

If the browser does not support folder access, the frame is downloaded instead and can be moved into the ignored directory with the command below. The panel is compiled only in development (`import.meta.env.DEV`).

## Visual review and inference

`ai/inference/live_feasibility.py` reuses the existing `OpenVINODetector` and:

- reads captured RGB images from `runs/aura-vision-openvino/live-feasibility/`;
- runs the unchanged FP32 OpenVINO model on CPU;
- writes one annotated PNG per input showing the captured image, predicted box, class name and confidence;
- writes `report.json` with thresholds, per-image detections and category counts;
- writes a lightweight `index.html` side-by-side review page.

No new dependency is introduced: the script uses the existing Pillow `10.4.0`, NumPy and OpenVINO runtime.

## Exact operator commands

From the repository root in PowerShell:

```powershell
New-Item -ItemType Directory -Force -Path .\runs\aura-vision-openvino\live-feasibility | Out-Null
npm run dev
```

Open the printed Vite URL (normally `http://localhost:5173`). In development the **AURA VISION · LIVE FEASIBILITY** panel appears.

1. Click **SELECT OUTPUT FOLDER** and choose `<source-workspace>\runs\aura-vision-openvino\live-feasibility`.
2. Start/continue the mission and fly to a representative view.
3. Select a category, then click **CAPTURE LIVE FRAME**.
4. Capture two frames for each category:

   - `No building` — two views with no building visible.
   - `Single building` — two views with one building.
   - `Multiple buildings` — two views with two or more buildings.
   - `Challenging` — two views with distance, partial occlusion, or an awkward camera angle.

5. If folder access is unavailable, captured files download to the browser Downloads folder. Move them with:

```powershell
Get-ChildItem "$env:USERPROFILE\Downloads" -Filter "*.png" |
  Where-Object { $_.Name -match '^(negative|single|multiple|challenging)-\d{2}\.png$' } |
  Move-Item -Destination .\runs\aura-vision-openvino\live-feasibility -Force
```

Run inference and generate the visual review (requires at least eight captured frames):

```powershell
Get-ChildItem .\runs\aura-vision-openvino\live-feasibility -Filter *.png |
  Group-Object { $_.BaseName.Split('-')[0] } | Select-Object Name, Count

& .\.venv-openvino\Scripts\python.exe .\ai\inference\live_feasibility.py `
  --model .\runs\aura-vision-openvino\pilot-seed-422-clean `
  --images .\runs\aura-vision-openvino\live-feasibility `
  --confidence 0.25 --iou 0.5 --minimum 8
```

Open the review page:

```powershell
Start-Process .\runs\aura-vision-openvino\live-feasibility\review\index.html
```

Optionally inspect one frame through the existing single-image tool:

```powershell
& .\.venv-openvino\Scripts\python.exe .\ai\inference\infer.py `
  --model .\runs\aura-vision-openvino\pilot-seed-422-clean `
  --image .\runs\aura-vision-openvino\live-feasibility\single-01.png
```

## Actual feasibility observations and conditional acceptance

The review is manual because captured gameplay frames have no ground-truth labels. Do not compute or claim TP/FP/FN or mAP from this run.

Tooling acceptance:

- [ ] At least eight RGB PNG frames exist under `runs/aura-vision-openvino/live-feasibility/`, each at the live canvas aspect ratio.
- [ ] There are two frames in each of the four categories.
- [ ] No frame contains HUD text, the drone, relay/link markers, or other capture-excluded objects.
- [ ] `live_feasibility.py` completes with exit code `0`, `total_images >= 8`, and writes `report.json` plus one annotated PNG per frame.
- [ ] `index.html` opens locally and shows captured image, predicted boxes, class and confidence.

Observed on eight captured RGB gameplay frames at 1920×962 (confidence 0.25, IoU 0.5):

- 6/8 frames had detections; 7 total predictions; confidence 0.3498–0.9671.
- Both single-building frames produced correct building predictions.
- Multiple-01 produced two predictions; Multiple-02 produced one and missed a distant building.
- Both challenging frames had detections; difficult views included misses.
- Both designated negative frames returned zero detections, but visual review found a partially visible building in negative-01; that frame was incorrectly categorized as negative and is not a valid negative example.
- Bounding boxes were sometimes oversized.

Interpretation: **conditionally accepted** as sufficiently useful for advisory gameplay integration. Do not retrain the frozen model. Missed detections and oversized boxes require downstream caution; results do not establish accuracy.

## Limitations

- Eight frames from one game scene/mission are not a representative dataset.
- No ground truth is used, so precision, recall and mAP cannot be measured.
- The model was trained only on the small synthetic AURA dataset; synthetic validation parity does not imply real-world or gameplay generalization.
- Only the chase camera is sampled; other camera angles, resolutions and aspect ratios are out of scope.
- Capture encoding and browser frame timing are not benchmarked. The SZ-02C.6 latency numbers remain the only performance measurement.
- This is feasibility tooling, not an HTTP service or production gameplay integration. There is no temporal tracking, frame streaming, or deployment path yet.
- Folder saving requires a Chromium-based desktop browser; the download fallback requires manual file movement.

## Files changed

- `src/App.tsx` — dev-only live-camera capture and review panel.
- `ai/inference/live_feasibility.py` — new detector review/report script.
- `docs/SZ-02C.7A.md` — this document.

No model, conversion artifact, mission mechanic, approved CSS, or unrelated UI file is modified.

## Remaining blockers

- Browser and shell execution are blocked in the implementation session, so capture and inference must be run by the operator.
- No live gameplay frames or predictions exist yet; acceptance remains unverified until the commands above are run.
- Full gameplay integration is intentionally out of scope and must not start until this feasibility review is accepted.
