# SZ-05A.1 · Vegetation and flight controls

Sprints 01 and 01B are based on `feature/astra-cinematic-rebuild` at `2954197`. The operator accepted the Sprint 01 flight controls and asked for a second vegetation pass.

## Sprint 01 changes and historical verification

- Removed live waypoint and relay clearings from environment dressing. Seeded plant positions, authored clearings and the existing GLBs and leaf-alpha correction are retained.
- Full-detail plants enter at 30 m and retain their slots until 38 m. The 48-plant cap still applies. Vacancies go to the nearest eligible plants with a stable index tie-break.
- Billboard atlas selection now uses an 8° yaw margin and separate pitch thresholds, with continuous quad tilt. Gameplay and offscreen camera histories are independent, and annotation raycasts use the selected atlas tile.
- Q rotates left and E rotates right. The drone faces local −Z, so the previous yaw signs turned both keys in the opposite direction. The HUD and onboarding now spell out the same mapping as the Controls panel.

Changed files are `src/App.tsx`, `src/environment/{Environment.tsx,ForestVegetation.tsx,generation.ts,vegetation.ts}`, `src/ui/{screen-input.ts,Hud.tsx,onboarding.ts}`, `src/environment/{environment.test.ts,reconstruction.test.ts}`, `src/ui/screens.test.tsx` and this handoff.

- Vitest passed 180 focused tests across 7 files and 315 tests across the full 19-file suite. Python passed 28 inference/service tests and 27 training/data tests. The standalone TypeScript app check, production build and Git diff check passed. Vite emitted its chunk-size advisory, and the Python training suite emitted dependency deprecation warnings.
- Headless Edge on Windows used the RTX 4050 Laptop GPU through ANGLE/D3D11 at 1280 × 720 and DPR 1. The fixed woodland hover, forward/reverse flight, camera orbit, climb and descent completed with no WebGL errors or console warnings. The chase-camera test measured compass headings of 000° at start, 328° after Q and 027° after E.
- Changing the search waypoint, deploying a relay and retrieving it left the fixed-camera forest matrices and atlas selections identical. The representative OpenVINO CPU service accepted the live scan and returned an empty woodland result. The offscreen recon frame produced one positive annotation and one building detection, then restored the live forest. [Browser report](../node_modules/.tmp/sz05a1/candidate/report.json)

| Matched camera sample | Baseline → sprint mean FPS | Baseline → sprint p95 frame interval |
| --- | ---: | ---: |
| Woodland hover, 180 frames | 165.02 → 165.02 | 6.2 → 6.2 ms |
| Forward and reverse traverse, 240 frames | 154.69 → 160.98 | 12.1 → 6.2 ms |
| Orbit and elevation change, 240 frames | 146.67 → 150.03 | 12.1 → 12.1 ms |

Median draw counts matched in all three samples. The first baseline run saved its measurements, then timed out during browser shutdown. The isolated repeat exited cleanly and supplies the baseline values above. These are browser frame intervals on one adapter at DPR 1. [Baseline browser report](../node_modules/.tmp/sz05a1/baseline-repeat/report.json)

## Sprint 01B vegetation correction

The 30/38 m hysteresis reduced repeat switching but each real mesh-to-card change still altered outline, scale and shadow participation. Atlas angle changes and camera-facing orientation also continued within the card representation. The directional light was already fixed at 2048² over a 188 m orthographic span, about 9.2 cm per shadow texel, with depth bias −.0002 and normal bias .06. Fine alpha-cutout caster detail and changing caster membership were a poor match for this shadow pass. The light projection and its settings remain in place for regular scene shadows.

- Every playable tree and understory plant uses its original world-oriented 3D GLB representation at all distances. Fixed 30 m spatial batches use normal frustum culling. There are no per-frame instance transforms or swaps that depend on the flight or capture camera.
- Permanent foothills use two fixed crossed planes with views baked from the original GLBs. At four triangles per instance they keep the distant forest inexpensive. The card orientation, yaw, and scale are fixed at placement.
- Tree ground shadows use a rooted footprint and a tapered southeast projection in the existing terrain control texture. Buildings, the drone and other scene casters retain their directional shadows. Playable trees still receive scene shadows.
- Playable foliage raycasts use the existing leaf alpha masks. Distant cross-plane raycasts use the same UVs and cutoff as their RGB materials. The original GLBs, vertex-alpha repair and seeded placement are retained.

Sprint 01B changed `src/environment/{ForestVegetation.tsx,vegetation.ts,geometry.ts,reconstruction.test.ts}` and this handoff.

### Sprint 01B browser verification

- Vitest passed all 174 focused tests and all 309 frontend tests. The standalone TypeScript check, production build and Git diff check passed. Vite emitted its existing chunk-size advisory.
- Headless Edge, Windows, RTX 4050 Laptop GPU via ANGLE/D3D11, 1280 × 720 at DPR 1. Tested fixed hover, slow rotation, forward and reverse travel, orbit, climb and descent with no WebGL errors. Instance matrices and counts remained identical across the camera paths. The hover capture was byte-identical after waiting in place and after a climb and return to the same pose.
- Three-dimensional trees kept the same representation during a waypoint change, relay deployment and retrieval. The reference scene still had 17 regular shadow casters. The compass changed from 000° to 334° after Q and to 034° after E.
- The representative CPU OpenVINO service completed the live woodland scan and returned one building detection from the offscreen recon frame. The recon annotation also reported one visible building. The live forest was identical after the capture. [Sprint 01B browser report](../node_modules/.tmp/sz05a1/candidate01b-final/report.json)

### Matched Sprint 01 and 01B performance

| Camera sample | Mean FPS, 01 → 01B | p95 frame interval, 01 → 01B |
| --- | ---: | ---: |
| Hover, 180 frames | 165.02 → 165.05 | 6.1 → 6.2 ms |
| Forward and reverse traverse, 240 frames | 147.23 → 165.03 | 12.1 → 6.2 ms |
| Orbit with elevation change, 240 frames | 136.57 → 165.04 | 12.2 → 6.2 ms |
| Slow pan, 300 frames | 165.01 → 165.03 | 6.2 → 6.2 ms |

The fixed 3D representation met the frame-time check on the reference adapter. Its orbit p95 draw count increased from 76 to 260 and triangle count from 0.87M to 2.00M. Static instances and spatial culling give future regions a way to bound local work. The higher submission counts still need rebenchmarking on integrated graphics and expanded-map vistas. [Matched Sprint 01 browser report](../node_modules/.tmp/sz05a1/sprint01-match/report.json)

## Manual acceptance

1. Launch an operation and hover beside a treeline. Fly forward and backward past it, rotate slowly and climb and descend across canopy height. Check that trees keep their orientation and silhouette, and that ground shadows stay anchored as the camera moves.
2. From a stationary north-facing hover, tap Q and check that the compass moves toward west. Then tap E until the heading moves toward east. W should follow the direction the drone now faces. Check the HUD, onboarding and Controls panel wording against the turn.
3. In the same area, scan with F to refresh search guidance, deploy with R and retrieve with G. Check that the waypoint and relay update and that fixed scenery remains visible.
4. In local mode with the representative OpenVINO service running, scan a readable structure with F and open the AURA snapshot. Check that the RGB image and any returned boxes align. In development review mode, an offscreen capture should restore the live view afterward.

The baked tree shadows give a soft ground silhouette. The fixed foothill cards can look flatter than the playable meshes at unusually close range or steep overhead angles.

## Git status

The sprint changes and this handoff are in the working tree on `feature/astra-cinematic-rebuild` at `2954197`. The pre-existing untracked `scripts/inspect-environment-assets.mjs` was left untouched. No commit or push was made.
