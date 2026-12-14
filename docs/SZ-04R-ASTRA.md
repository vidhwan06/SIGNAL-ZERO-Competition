# SZ-04R ASTRA — continuation handoff

## Settlement checkpoint · 13 December 2026 · 08:29 UTC

**Stopped at operator request after pass 10. Implemented, partially verified, uncommitted.** Branch `feature/astra-cinematic-rebuild` at `b3895d8`. Recovery reference `8813ded`. Resume from the working tree. No commit, push, merge, deployment, new dependencies or asset downloads. No temporary QA processes or listeners remained. Operator file `scripts/inspect-environment-assets.mjs` remains untracked and unchanged.

- Modified `src/App.tsx`, `src/environment/{SettlementDetails.tsx,geometry.ts,environment.test.ts}` and this handoff. New untracked files in `src/environment/` are `settlement.ts`, `settlementMesh.ts`, `settlementRoof.ts`, `verandah.ts` and `settlement.test.ts`. Preserve all five.
- Three fitted houses share filtered clay tile and weathering maps. Each has a pitched hip roof with stepped courses, ridge caps and overhangs, recessed joinery, plaster, a furnished timber verandah and fitted entry steps. Stonework below the original owner datum is separate terrain infill to preserve AURA bounds. The road still runs directly under the sites. Steep downhill walls remain prominent.
- Evidence is local and **git-ignored** in [astra-settlements-20261213](../runs/aura-vision/astra-settlements-20261213/). [Before](../runs/aura-vision/astra-settlements-20261213/before/result.json) and [pass10](../runs/aura-vision/astra-settlements-20261213/pass10/result.json) each contain 35 matched 1280 × 720 poses plus live canvas and HUD PNGs. Compare [original roof](../runs/aura-vision/astra-settlements-20261213/before/roof.png) and [latest roof](../runs/aura-vision/astra-settlements-20261213/pass10/roof.png). Also saved 1080p and flight baselines, [24 inspected pass 9b angles](../runs/aura-vision/astra-settlements-20261213/grid-orbit9/sheet.png) and local fixtures `qa/{review.mjs,suite.js,sheets.mjs,compare.py}`. Pass 9 failed on a missing import, fixed in 9b. Pass 10 changed contact shading, trim and roof materials. Its frames were saved but have not been visually signed off.
- Both hosted runs recorded 3 owners, identical capture bounds, 8 exclusions, 38 occluders, no captured console warnings/errors or WebGL errors. Launch calls changed from 84 to 75 and triangles from 782,115 to 806,273. Only baseline moving flight measured, 59.70 FPS at 1080p.
- Actual frozen OpenVINO CPU `pilot-seed-422-clean`, 640 input, confidence 0.25, NMS IoU 0.5. [Before](../runs/aura-vision/astra-settlements-20261213/inference-before.json) → [pass10](../runs/aura-vision/astra-settlements-20261213/inference-pass10.json) returned 4 → 2 boxes in 35 frames. West 0.390 → miss, west-high 0.404 → 0.368, ridge-rear distant house 0.508 → miss, Kelagur-low trees 0.299 → 0.302 false positive. All five fixed poses returned zero both times. Median/p95 inference 41.61/65.84 → 60.67/133.25 ms in separate single sweeps. No accuracy acceptance or controlled latency conclusion.
- Pass 8 passed 47 environment tests and `npm exec tsc -- -b`. Earlier `git diff --check` passed. **Outstanding on pass 10** — review saved frames, run `npm test -- --run`, `npm exec tsc -- -b`, `npm run build`, `git diff --check`, compare moving flight and exercise local fixed-pose controls. Recheck paired inference interleaved if timing matters. Await operator direction before further work.

## Historical landscape handoff · superseded by the settlement checkpoint above

**13 December 2026 local time · Partially implemented · Operator acceptance pending**

Work stopped at the operator's usage-budget checkpoint after correcting the riverbank overlap. The game builds and launches. The settlement rebuild has **not** begun. Branch `feature/astra-cinematic-rebuild` at `325f252` contains the SZ-04R.2 baseline. ASTRA changes are in the working tree. Production recovery reference remains `8813ded`. No commit, push, deployment, new dependency or asset acquisition.

## Start here

- [Latest gameplay with HUD](../runs/aura-vision/astra-20261213/after/gameplay.png) · [Checkpoint gameplay](../runs/aura-vision/astra-20261213/before/gameplay.png)
- [Valley](../runs/aura-vision/astra-20261213/after/vista.png) · [Woodland](../runs/aura-vision/astra-20261213/after/woodland.png) · [River bend](../runs/aura-vision/astra-20261213/after/stream.png) · [Unfinished house](../runs/aura-vision/astra-20261213/after/roof.png) · [Slide](../runs/aura-vision/astra-20261213/after/slide.png)

The two local folders under `<source-workspace>\runs\aura-vision\astra-20261213\` are **git-ignored**. Preserve them separately when moving the handoff. Both contain 16 original PNGs plus `start.json`, `result.json` and `inference.json`. Copies were verified by SHA-256. The original attached images were unavailable here, so the comparison uses the actual checkpoint rendered before edits and the operator's written defect list.

| Review | Before | Current | Observation |
| --- | --- | --- | --- |
| Spawn | [PNG](../runs/aura-vision/astra-20261213/before/spawn.png) | [PNG](../runs/aura-vision/astra-20261213/after/spawn.png) | Leaf cover and gravel tracks read from launch. The gameplay view still shows the plain base cylinder. |
| Low flight | [PNG](../runs/aura-vision/astra-20261213/before/low-flight.png) | [PNG](../runs/aura-vision/astra-20261213/after/low-flight.png) | Canopy clusters and floor shading separate the slopes. Some trunks still meet steep ground abruptly. |
| High recon | [PNG](../runs/aura-vision/astra-20261213/before/high-recon.png) | [PNG](../runs/aura-vision/astra-20261213/after/high-recon.png) | River and road network are legible. Repetitive patches and the uniform channel remain visible. |
| Settlement | [PNG](../runs/aura-vision/astra-20261213/before/settlement.png) | [PNG](../runs/aura-vision/astra-20261213/after/settlement.png) | View corridor open. Existing walls protrude through the roof and the foundation misses the downhill grade. |
| Relay area | [PNG](../runs/aura-vision/astra-20261213/before/relay.png) | [PNG](../runs/aura-vision/astra-20261213/after/relay.png) | Approach was cleared after an early dense planting pass. Review while moving and after placing a relay. |

## Diagnosis and implemented changes

Art direction uses cool receding ridges behind wet green slopes, darker canopy floors, exposed laterite, and glints on silt-laden runoff. The existing drone and HUD remain the primary foreground cues.

- **Foliage** — All six GLBs have usable bark and leaf geometry, upright transforms, UVs and embedded RGBA leaf masks. Approximately 10.6–15.6% of source pixels pass the 0.5 cutoff. All 12 primitives carried VEC4 vertex colours with every alpha equal to zero. Three multiplies vertex alpha into sampled alpha before MASK. This discarded leaves both on instanced trees and during distant atlas baking. Opaque wood survived with unusually different vertex tints. `src/environment/vegetation.ts` repairs the uniform sentinel on owned geometry for the named pack materials, retains varying alpha and texture cutouts, balances species tints and anchors to wood. The bush has leaves below the lowest wood.
- **Instancing** — `ForestVegetation.tsx` uses physical render-target atlas tiles to avoid applying display DPR twice, filters transparent fringes, orients views per stem and checks near leaf alpha for geometric visibility. The same camera-aware forest serves gameplay and recon. Full detail stays capped at 48 plants within 34 m. Existing surviving-model selection and readiness remain.
- **Sky** — The locally decoded overcast HDR was blue-grey. The steep green enclosing backdrop obscured it. `atmosphere.ts` replaces the wall with staggered spurs, a continuous terrain perimeter and distance haze. The downward chase camera naturally shows less sky than the elevated vista.
- **Ground** — `generation.ts` and new `field.ts` provide seeded clusters, approach setbacks, canopy influence and irregular slide margins. `geometry.ts` uses the existing grass scan's luminance to reduce its dry brown cast. One control map blends forest, meadow, rock and laterite with contact shading. Terrain positions and indices remain identical.
- **Water and roads** — Reversed winding culled the single-sided road and bank strips. Corrected the faces, added worn gravel ruts and washouts, varied channel edges, slope-directed currents, foam and reflection. Final adjustment moved raised bank vertices outside the water footprint and reduced cross-slope offsets. The repeating triangles seen in the intermediate river bend were absent on reinspection. Water motion respects reduced motion. The original centreline crosses hills, so flow is a local visual approximation.
- **Surface detail** — New `groundCover.ts` batches short grass and broad verge leaves. New `scree.ts` places angular stone and gravel at bends, track shoulders and slide toes. Three-axis texture projection reduced visible stretching. `Environment.tsx` integrates these resources, clearings and cleanup. All filenames above are under `src/environment/`. New source files are untracked and needed to run the project. The pre-existing untracked `scripts/inspect-environment-assets.mjs` was left intact.

No changes to App, authoritative mission, physics, controls, drone, HUD, audio, diagnostics, model, service or runtime selection. Existing building ownership and capture exclusions remain. New larger vegetation and rock meshes participate in occlusion. Short grass is surface detail. The exact visible sample counts may change with the scene.

## Assets and credit

The local inspection reported 20,864,845 bytes and no hash mismatches. Binaries, manifest and existing licence files were left unchanged. All six GLBs embed the same author, source and licence in `asset.extras`.

[Gravel Rally tree pack (27 trees, 3 seasons)](https://sketchfab.com/3d-models/gravel-rally-tree-pack-27-trees-3-seasons-65da19fc1a4449a988f8dbaf2513ae59) by [deni_spa](https://sketchfab.com/deni_spa), identified by the operator as Deni S., [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Six previously extracted models are transformed, recoloured, alpha-corrected and baked into runtime views. The original listing could not be independently opened. Confirm public credit and update the stale manifest and `docs/ASSET_LICENSES.md` before release. Existing Poly Haven scans and HDR remain under the [Poly Haven asset licence](https://polyhaven.com/license).

## Verification at stop

| Check | Result |
| --- | --- |
| `npm test -- --run` | 275 passed across 15 files, including 41 environment tests. Existing mission, relay, UI, runtime and inference coverage retained. No new tests added this pass. |
| `npm exec tsc -- -b` | Passed. |
| `npm run build` | Passed, 658 modules. Vite warned about the 1,175.35 kB minified JS chunk, 337.59 kB gzip. |
| `git diff --check` | Passed with Windows LF/CRLF conversion warnings. No lint script defined. |
| Hosted Edge | Active gameplay, scene ready, three building owners, eight exclusions, zero loopback inference requests and zero reported WebGL errors across the 14 final offscreen captures. |
| Local inference | Real PNGs submitted separately to the running OpenVINO CPU service at loopback port 8765, model `pilot-seed-422-clean`. Before 0/14 frames with detections. After 1/14, only `west.png`, confidence 0.390. All five fixed views returned zero, including the visible settlement. Final inference latencies 32.46–68.06 ms. No accuracy or acceptance claim. Browser local-mode controls were not exercised end to end. |

The approved isolated headless Edge 159 test used a temporary Vite transform to start the real game and call its existing CaptureBridge. The fixture lives in ignored `node_modules/.tmp/astra/` and may disappear on dependency reinstall. `gameplay.png` includes the HUD, `live.png` is the canvas, and 14 offscreen 1280 × 720 PNGs use the actual exclusions. Geometry projections in `result.json` are candidates, separate from service responses in `inference.json`.

NVIDIA RTX 4050 Laptop GPU, ANGLE D3D11, 1254 × 627 live canvas, DPR 1. Stationary spawn, 5 s warmup and 15 s sampling via the existing requestAnimationFrame diagnostic.

| Pass | Frames | Mean FPS | Median / p95 ms | Calls | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Checkpoint | 2474 | 164.96 | 6.0 / 6.9 | 85 | 401,032 |
| ASTRA | 2475 | 165.02 | 6.1 / 7.0 | 99 | 782,825 |

The interval appears display-limited. Submitted triangles nearly doubled. These measurements do not establish full-resolution moving-flight performance, GPU time or integrated-graphics suitability.

## Recommended continuation order

1. Inspect `after/roof.png`, `west.png` and `south.png`. In `App.tsx` Nodes and `SettlementDetails.tsx`, replace the intersecting box and cone inside the existing building owner. Fit a tiled hip roof, shaded verandah, plaster, timber shutters and laterite plinth to the original envelope. Fill downhill gaps with terrain-following stonework. Keep coordinates, markers, exclusions and capture bounds. Recheck real inference before and after.
2. Review root contact, dark undergrowth, distant atlas transitions, reflective streaks and road erosion in motion. Logs and poles remain simple. Improve damage storytelling only after the main approach and flight clearings pass review.
3. Add targeted regressions for the zero-alpha sentinel versus mixed alpha, upward strip normals, atlas DPR, bank overlap and resource disposal. Force individual GLB, HDR and map failures in the browser. The shared asset boundary can still drop to basic terrain for a missing map or HDR. Measure the extra detail on Intel graphics and at normal desktop resolution.
4. Run `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` if needed. Open `http://127.0.0.1:5173/?runtime=hosted&devtools=1`, launch, enter review mode, capture PNG + JSON for each named pose and exit review. Repeat with `runtime=local` and the genuine service ready using the fixed-pose AURA inference control. Review positives and misses against images. Exercise onboarding, flight, deployment, recovery and mission completion manually. Full playthrough, forced failures, reduced-motion playback and operator sign-off remain outstanding.
