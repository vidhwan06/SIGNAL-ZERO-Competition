# SZ-02C.4 — Automated AURA Vision dataset generation

## Implementation

The development-only panel in `src/App.tsx` now generates a deterministic building-detection pilot using the existing recon render path and `auraBuilding` scene groups. Defaults are **100 images at 640×640**; count is configurable from 50–100 in groups of ten, resolution from 320/640/960 square, and seed is configurable. No model, training code, inference input, model download, or server was added.

`src/vision-dataset.ts` creates seeded capture plans and split assignments. Ten-frame scene/lighting configuration groups stay wholly in one split. At 100 frames this gives 70 train, 20 validation, 10 test. Each group schedules negative, multi-building, clipped, partially-occluded, and varied views. Constrained roles retry deterministic poses and are accepted only after the captured frame's geometry/visibility checks meet the role. The batch fails explicitly rather than silently exporting a pilot missing a required coverage case.

Capture renders directly into a temporary square `WebGLRenderTarget` at the selected dimensions and reads those pixels into PNGs; it does not resize/stretch the gameplay canvas. A cloned perspective camera is used. Temporary gameplay object visibility and ambient/directional light state are restored in `finally`, including render/readback failures. The generator rejects an active mission and suppresses keyboard/restart input during its run; it does not call mission APIs or mutate mission state.

### Visibility and annotations

For each tagged building group, the capture code gets a world-space `Box3` from the actual house/roof meshes, clips its projected bounds against the camera near plane and image edges, and emits one YOLO row: `class_id center_x center_y width height` (class 0 is `building`; coordinates are normalized to `[0,1]`). Fully off-frame, behind-camera, or fully occluded objects have no row. Partial image-edge objects are clipped and retained. Empty frames have an empty annotation file. Multiple visible buildings receive separate rows.

Projected bounds alone are insufficient to assert visibility. The generator samples actual building-mesh vertices that project inside the image, tests line-of-sight against tagged building/tree/water occluders and samples the authored terrain-height function along each camera ray, and retains a building only if at least one sampled surface point is visible. It records the visible-sample fraction in the sidecar manifest and retries the constrained occlusion cases until a building has both visible and blocked samples.

**Visibility limitations:** this is sampled ray visibility, not per-pixel visibility/segmentation. Sparse vertex sampling can miss thin visible slivers or small occluders; terrain occlusion is approximated with the analytic height function along the ray (the rendered terrain is a triangulated interpolation of that function). The box is the clipped full geometry extent and can include naturally occluded portions, as standard detection boxes often do. Raycast and GPU rasterization edge rules can differ. The preview is intended for operator QA; inspect a sample from each split before using labels for training. Tree-instance raycasting and retries can make generation slow on some CPUs/GPUs.

### Export

**Export root cause and repair:** the original flow serialized PNGs, annotations, and `manifest.json` as separate files under a File System Access API directory. It never built or downloaded a ZIP, so an archive assembled from only the image directories naturally omitted the labels and manifest; they were not embedded into the PNGs. The corrected flow still mirrors files to the selected folder, and now creates and validates a single ZIP containing every image and label plus `manifest.json`, `classes.txt`, and `dataset.yaml`. `fflate` 0.8.4 was already present in the lockfile transitively; it is now declared directly and used for ZIP encoding without fetching another archive package.

The generator retains the pilot in memory until the user downloads the validated archive. Its ZIP layout is:

```text
signal-zero-aura-SEED.zip
  dataset.yaml
  classes.txt
  manifest.json
  images/{train,validation,test}/image-NNNN.png
  labels/{train,validation,test}/image-NNNN.txt
```

The ZIP contains images and YOLO `.txt` labels under matching `labels/<split>/` paths, including zero-byte annotation files for negatives, plus `dataset.yaml` and `manifest.json`. `dataset.yaml` points Ultralytics-style loaders at `images/train`, `images/validation`, and `images/test`, with class 0 named `building`. Before ZIP creation and before reporting success, the exporter checks the archive entries, PNG signatures, image/label split and basename correspondence, label counts and normalized values, empty negative labels, manifest consistency, split-group isolation/counts, YAML/classes, and then unpacks the generated ZIP and repeats completeness validation. The **DOWNLOAD ZIP** button is enabled only after validation.

The manifest records base/per-frame seeds, image and label paths, camera pose/FOV, scene/light configuration, scene group, composition, retry count, resolution, split, visible-label count, and visibility fractions. It declares the inference interface to be **RGB image files only**; labels and camera/scene metadata are training/evaluation ground truth and must not be passed to a model. Completed exports are retained in memory for another ZIP download during the page session. Cancellation/failure does not create a success archive. **RE-EXPORT EXISTING FOLDER** can package a previously generated folder (including the legacy `annotations/` layout) without recapturing, if its images, labels, and complete manifest are still present. An images-only ZIP cannot reconstruct omitted ground truth; the source labels/manifest must remain available.

Seeded poses and configuration are reproducible. PNG bytes are not promised identical across browsers/GPUs because rasterization, color management, and driver behavior can vary. Fixed authored building/terrain/foliage geometry is currently used; only camera pose and modest ambient/directional lighting vary. Train/validation/test groups use distinct light seeds and no scene-configuration group crosses splits. The split assignment is exact 70/20/10 at 100 images; smaller allowed counts are group-rounded.

## Focused tests and manual verification

`src/vision-dataset.test.ts` covers seed reproducibility, grouped split isolation, in-frame projection, edge clipping, off-frame/behind-camera rejection, near-plane crossing, YOLO normalization/invalid boxes, and invalid pilot inputs.

Manual browser check:

1. Run `npm run dev` in Chrome/Edge desktop and wait for the dev panel to become enabled. The File System Access API requires a secure context (localhost is supported).
2. Leave the mission ready or paused. Set seed `20261211`, count `100`, resolution `640`, and press **GENERATE SEEDED DATASET**. Watch candidate/image progress. Cancel once as a separate check; verify no incomplete ZIP is marked successful and gameplay objects/camera are restored.
3. On completion click **DOWNLOAD ZIP**. Inspect it with an archive utility: expect 100 PNGs, 100 TXT files (including empty negatives), `dataset.yaml`, `classes.txt`, and `manifest.json`; verify split counts 70/20/10 and matching image/label paths. The app validates completeness before making the button available.
4. Use **RE-EXPORT EXISTING FOLDER** and select an existing generated output folder (or the legacy folder containing `images/`, `annotations/`, and `manifest.json`). Verify it produces a ZIP without recapturing. An images-only archive cannot be re-exported as a complete dataset because labels/manifest are absent.
5. Use the preview overlay to inspect several boxes, including a boundary-clipped building and a partially occluded building. Compare image dimensions to the selected square resolution. Confirm PNGs contain no drone, relay/base/signal markers, lines, or HUD.
6. Run `npm test` and `npm run build`.

## Verification status

Archive regression tests cover ZIP entries, required metadata, image-label correspondence, and empty negative annotations. Tests and production build remain to be run after this repair; shell command execution was blocked by policy in the previous session. Browser ZIP export and re-export have not been runtime-verified in this session. See the manual check above.
