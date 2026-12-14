# SZ-02C.3 — AURA Vision feasibility

## Finding

The implementation exposes a Three.js `WebGLRenderer` canvas through React Three Fiber. The canvas is the rendered world only; the React HUD is composed as DOM siblings. A development-only capture panel renders a separate reconnaissance camera view and downloads it as PNG, with `preserveDrawingBuffer` enabled for readback. It varies elevation, distance, and azimuth, aimed at the current drone position; player flight can vary the target location. Captures contain no HUD text, object IDs, labels, or metadata.

**Capture implementation status: code added, browser capture not executed in this environment.** No screenshot, browser automation, or image inspection tool is available in the current session, so successful pixel readback and a 30–50-frame pilot are not claimed. Run the app with `npm run dev` and use the panel to verify locally. The browser-download permission/settings are the remaining capture verification dependency.

## Rendered scene and visual targets

- The gameplay drone camera is a trailing camera that looks at the drone, offset about 5.2 world units upward and 10 backward, with a 52° perspective field of view. Its yaw follows drone yaw. A separate dev recon camera has capture-only elevation, distance, and azimuth controls.
- Terrain is a deterministic 180×180 subdivided plane with height-derived green/brown vertex colors and fog. The scene includes 410 deterministic low-poly conifers and a narrow, blue-green river ribbon.
- Each village has a small tan box house and brown cone roof. Relays/base are small post-and-sphere beacons. A discovered village gets a larger bright sphere and point light; this is a rendered discovery indicator, not a separate emergency object.
- **Potentially learnable from RGB:** house/roof and village-like structures (small and frequently occluded at the stock view); relay/base posts (small); the visible discovered-signal sphere (high-contrast but directly encodes game discovery state); river/water as a scene feature; trees and terrain.
- There is no explicit flood-damage geometry, inundation state, or damage appearance in the inspected renderer. The river is ordinary authored water geometry; it must not be labelled flood damage. No people, vehicles, debris, roads, or damaged buildings are implemented in this scene.
- Undiscovered villages currently have a faint locator sphere in the normal game render. Recon capture temporarily removes all village signal markers, discovered or not, as well as other artificial gameplay objects; normal rendering is restored after the capture. Inference should receive only the saved PNG, never mission state or sidecar labels.

## Strategy comparison and recommendation

| | A. Pretrained lightweight detector | B. Small custom detector |
|---|---|---|
| Fit to these graphics | COCO-trained natural-image detectors have a major domain mismatch; houses/beacons may be missed or mapped to irrelevant classes. | Can learn the exact low-poly house, beacon, and rendered signal appearances. Best fit if the intended task is recognition in this game. |
| Data / effort | Little initial labelling, but fine-tuning/validation still needed; pretrained categories do not define useful game classes. | Requires bounding-box labels and varied synthetic frames. A 30–50-frame pilot is for label/visibility feasibility only, not credible training. A useful first detector likely needs hundreds to low thousands of varied labelled views, including negatives and held-out viewpoints. |
| Licensing | Example Ultralytics YOLO distributions/weights are AGPL-3.0 (or commercial Enterprise); verify the exact model and weight terms before adoption. Other model families have different licenses. | A compact MobileNetV3-SSD/SSDLite-style implementation can be built on permissively licensed components, but the selected code, pretrained weights, and training data each still need license review. From-scratch training avoids inherited weight terms, at the cost of more data. |
| OpenVINO / CPU | OpenVINO has model-conversion/import paths for common detector formats, but this project has no OpenVINO image inference integration for vision to verify. CPU latency depends on input size, runtime, and target hardware; measure it rather than assume it. | A small detector exported through ONNX is a plausible OpenVINO path. Conversion, post-processing, and CPU timing remain unverified. |
| Gameplay utility | General-purpose classes are not currently the rescue objective. | Could give a player-facing “structure/beacon/visible signal in view” cue, but the visible signal marker duplicates authored game UI-state and is not independent evidence of distress. |

**Recommendation: investigate B, a compact custom detector, only after a labelled visual pilot shows stable visual targets.** A MobileNetV3-SSD/SSDLite-scale detector is a practical first candidate, with classes limited to `building`, `relay_beacon`, and possibly `visible_signal_marker`. Do not include flood/damage classes without corresponding visual game content. This is a direction, not a selected or benchmarked model. A pretrained detector is quicker to try but its expected mismatch and license review make it a weak default for this narrowly stylised scene. Do not download either model as part of this milestone.

## Pilot protocol

No frames were generated in this session. When run in a browser, save approximately 30–50 PNGs, covering near/far subjects, low/high camera elevation, varied yaw, occlusion, river/terrain compositions, and empty negatives. Aim for both target-present and target-absent examples, not 30–50 nearly identical views. Use only the capture panel’s masked RGB downloads as model inputs. Keep human labels in a separate annotation file keyed to image filename; do not put IDs, mission state, coordinates, masks, or labels into the image or model input. For an initial feasibility set, use bounding boxes for visible house/building, relay beacon, and (if desired) visible signal sphere, and record “not visible/ambiguous” rather than infer hidden targets. Group near-duplicate views together when making any later train/validation split.

## Estimate and risks

- Capture check and collect 30–50 varied frames: roughly 1–2 hours of browser operation; boxes/quality review may take another 2–4 hours depending on tool choice.
- A bounded detector experiment after the pilot: roughly 3–5 engineering days for annotation conversion, a small training run, held-out-view checks, and OpenVINO conversion; highly dependent on existing ML environment and data quality. No training pipeline is included here.
- Gameplay integration should be advisory-only at first: show detections from current visible RGB, never alter authoritative mission state. Keep hidden mission state and annotations out of the inference interface.
- Synthetic-to-real generalisation is not relevant to the current all-synthetic game renderer, but generalisation across camera scale, fog, lighting, occlusion, and future art changes remains a risk. A model can also learn the game’s sphere marker or composition shortcuts instead of useful scene semantics.
- Visual feature recognition does not establish actual distress, safety, or flood damage. The current scene has no rendered damage class to recognise.

## Scope and verification

Only a development-only canvas capture panel, capture-only camera controls, and capture-time masking of artificial gameplay objects were added. No model, inference service, training workflow, or gameplay logic was added. Run `npm run build` and `npm test` for code checks, then verify a downloaded PNG contains rendered scene pixels and no DOM HUD in a browser. A 30–50-frame labelled pilot and image-based target visibility assessment remain unverified blockers for any accuracy or model-performance claim.

## Capture refinement (follow-up)

Reconnaissance capture now uses a cloned perspective camera aimed at the current drone position, with separate elevation, distance, and azimuth controls. The game camera itself remains at its original 5.2-up/10-back follow offset and continues its normal yaw-follow behavior; recon controls do not affect gameplay.

Objects marked `userData.auraCaptureExclude` are hidden only for the synchronous recon render: drone, base/relay markers, village signal spheres/lights (including undiscovered locator spheres), and network lines. Village building meshes are kept in a separate group tagged `userData.auraBuilding`. Terrain, trees, river, fog, sky, scene lighting, and normal depth/occlusion remain rendered. HUD was already outside the WebGL canvas. Previous visibility values are restored in `finally`, then the regular scene is rendered again. PNG encoding/download happens from the recon canvas bitmap; null blobs and synchronous render errors are surfaced to the developer.

### Reproducible dataset generation (implemented in SZ-02C.4)

The implemented dev-only batch button uses a seeded PRNG in the browser—no model dependencies, Python training stack, or server. Pose tuples sample targets, azimuth, elevation, distance, and modest directional/ambient light presets. Captures use stable names and the seed/pose manifest is separate from images, never a model input. A fixed seed reproduces poses/configuration, not necessarily byte-identical pixels across GPUs/browser versions.

For labels, project the world-space `Box3` of each `auraBuilding` group and perform sampled surface-vertex ray visibility checks before writing normalized YOLO boxes. This uses scene geometry only as training ground truth; inference receives pixels alone. See `docs/SZ-02C.4.md` for exact clipping/occlusion limitations and export format.

A 100-frame pilot is the current bound; generation beyond 100 is intentionally disabled pending review. Trajectory/lighting groups stay intact across dataset splits. No training is included.

### Manual verification

1. Run `npm run dev`; confirm the recon panel is present only in development.
2. Move/turn the drone and adjust recon elevation, distance, and azimuth. Save a frame. The PNG should show the recon viewpoint, with no drone, base/relay markers, discovery spheres, link lines, or DOM HUD; houses, terrain, trees, water, lighting, and occlusion should remain.
3. Immediately inspect the live scene after download: the regular drone and any placed relays/lines should still render, and the normal camera should still follow exactly as before. Repeat with browser downloads disabled or a forced capture error; scene objects should still be restored.
4. Run `npm run build` and `npm test`. If shell execution is blocked, those are the exact required checks; do not treat the capture as browser-verified until step 2 succeeds.
