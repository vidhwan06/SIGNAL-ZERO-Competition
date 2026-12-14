# SZ-04A — Disaster environment transformation

**Implemented; awaiting operator acceptance. Not visually or AURA-accuracy accepted.** No commit, push, deployment, model retraining, model export, audio, dependency, or remote asset was introduced.

## 1. Environment design summary

A restrained post-monsoon Western Ghats treatment: muted evergreen broadleaf clusters, damp upland grass, exposed stone and warm slide mud, narrow rural tracks, stranded timber, damaged utility poles and dangling cable, silt-coloured water and muddy banks. Cream walls and terracotta hip roofs remain the principal settlement recognition features. The launch site gains ground paint and lightweight mast supports, not another building.

The intended mood is isolated and humanitarian rather than futuristic. There are no casualty representations, destruction particles, neon scenery, volumetrics, reflections, or post-processing stack. Artistic success still requires viewing the game on the operator's browser.

### Architecture inspection and safe-change boundary

- `src/App.tsx` previously owned the terrain plane, cone-tree instances, river ribbon, village meshes, lighting, drone/chase camera, and capture bridge. Only environment integration, settlement detail children, and lighting were changed; the drone/controller and capture implementations were left intact.
- `src/mission.ts` is authoritative for terrain height, world/deployment extent, settlement/base coordinates, flight constants, radio antenna height, sampled terrain LOS, and all transactions. It is unchanged. New scenery is **not** added to collision or radio calculations.
- `src/intelligence.ts`, onboarding, waypoints, HUD, cinematic menus, preferences, runtime separation, and inference contract are unchanged.
- `CaptureBridge` renders the actual Three scene into an RGB PNG. `auraBuilding` identifies label geometry; `auraCaptureExclude` hides drone/advisory geometry; `auraOccluder` participates in geometric training-label visibility. Building additions remain inside the tagged group; vegetation and solid roadside meshes carry occluder tags. Launch markings/supports remain capture-excluded with the existing base marker.
- `src/vision-dataset.ts` generates seeded camera plans and lighting presets. Dataset retry/visibility checks, annotation projection, ZIP export and `src/vision-export.ts` are unchanged. Future captures naturally contain the new scenery; they are **not** automatically equivalent to the old training domain. The separate tactical training-data generator is also unchanged.
- The frozen distribution model metadata describes one `building` class, FP32 `[1,3,640,640]` input and raw `[1,5,8400]` output. Existing RGB preprocessing, letterboxing, confidence filtering/NMS, HTTP service and CPU execution remain unchanged.

## 2. Before-and-after visual changes

These describe implementation differences, **not screenshot-verified acceptance**.

| Before | After |
| --- | --- |
| Three hard elevation-colour bands | Continuous elevation/slope blends, grass/soil/rock/mud regions and low-amplitude procedural colour variation |
| Undetailed ground material | Locally generated mipmapped bump detail; no vertex displacement |
| Single green cone per tree | Visible tapered trunk and three overlapping irregular broadleaf crowns; three silhouette families, multiple sizes/greens and seeded clusters |
| No deliberate damage narrative | Three widening downhill slide scars, interrupted track surfaces, slide-foot stones, a branched fallen tree, leaning utility poles and broken cable |
| Uniform blue-grey river strip | Olive-brown monsoon water, subtle animated silt/flow shading, irregular muddy banks and bank stones |
| Bare cream box/terracotta roof | Same primary meshes and colours, with plinth, eaves, door, shutters, weathered side panel and restrained roof-course lines |
| Small base cylinder | Same cylinder and coordinates, with terrain-conforming launch paint, guy supports and a small crossarm |
| Procedural sunny sky/stronger direct light | Overcast background/fog, more ambient fill and softer-coloured directional light; explicitly bounded shadow coverage |

Settlement differences use only muted shutter/material details, not names, signs or mission-specific equipment. No extra houses, tents, sheds, or other building-like scenery were added. Distant decorative hills were deliberately omitted to avoid introducing unverified terrain cues.

## 3. Files created and modified

Created:

- `src/environment/generation.ts` — seeded scatter, clearings, rural tracks, preserved river centreline, downhill slide tracing and material noise.
- `src/environment/geometry.ts` — exact terrain grid, blended colours, terrain-conforming ribbons, local surface map, lightweight water shader and bounded facade/roof details.
- `src/environment/Environment.tsx` — instanced scenery, active relay/navigation clearings, river animation, utility damage, resource lifecycle and reference review poses.
- `src/environment/SettlementDetails.tsx` — recognition-conscious settlement detailing and launch-site details.
- `src/environment/environment.test.ts` — 20 new focused tests, including generated-count and CPU-only setup measurements.
- `docs/SZ-04A.md` — this report.

Modified: `src/App.tsx` — replace the old scenery with the environment module, add settlement/base detail components, configure atmosphere/shadows, and pass existing waypoint/reduced-motion data to visual rendering.

All 213 pre-existing test cases and their source files are retained without edits. No package/lockfile, model artifact, service, HUD/CSS or gameplay module changed. `dist/` is an ignored local build output, not a deployment.

## 4. Terrain and gameplay preservation

- Terrain remains the exact `PlaneGeometry(180,180,180,180)` grid: **32,761 vertices**, identical position and triangle-index arrays to the accepted renderer. A focused test compares the complete arrays, not a few heights. No collision mesh, height function or visual displacement was changed.
- All strip vertices sample `terrainHeight(x,z)` plus only their small surface offset: tracks 0.055 m, banks 0.07 m, water 0.18 m and launch paint 0.08 m. Cross-strip subdivisions reduce floating edges. The original river's 3D Catmull–Rom centreline parameterisation is retained in X/Z, with denser sampling; water is now draped at local ground height rather than bridging the terrain at a single cross-strip height.
- Slide paths integrate downhill gradients from the actual terrain. Every successive point is tested to be lower than the previous point. Scars change material colour, not geometry. Track triangles are omitted where slide material interrupts the road.
- Launch/building clearings, direct first-flight corridors, track/river setbacks, and the accepted relay sites reject scenery placement. Full tree-crown extent is considered. Additional visual clearings follow **any** active relay and the current navigation target. These clearings do not validate, recommend, place or modify a relay.
- The accepted site coordinates are used only as unmarked visual exclusion zones, not exposed as guidance. Existing HUD discovery and network visibility rules remain in control.
- Scenery has no collision or radio obstruction semantics. Terrain LOS, flight physics/boundaries, ranges, costs, battery, inventory, scan rules, success, recommendations, onboarding and runtime/inference contracts are unchanged.
- New facade and roof details are tested to fit **inside the original building AABB**, preserving geometric label bounds. This is a structural safeguard, not a detection-accuracy result.

Existing authoritative feasibility tests still exercise ordinary deployment, charged travel, discovery and completion:

| Existing layout | Relay X/Z sites | Result |
| --- | --- | --- |
| Existing three | `(8,-13.5)`, `(-19.5,-7.5)`, `(0,21.5)` | All three connected; successful |
| Robust two | `(8,-8)`, `(0,12)` | All three connected; successful |
| Alternative two | `(8,-13.5)`, `(0,21.5)` | All three connected; successful |

The new tests additionally confirm those sites are scenery-clear. The existing independent offset and all-six-discovery-order feasibility tests remain passing. This is not new human playtesting.

## 5. Asset generation approach

All assets are original procedural Three.js primitives, vertex colours, line geometry, or deterministic data generated by this milestone's source code. The only surface map is a seeded **64×64 RGBA DataTexture (16,384 raw bytes before mipmaps)**, generated in memory. There are no downloaded files, runtime asset URLs, texture packs, paid assets or new libraries.

The default scenery seed is `1729`; the microdetail map uses `9404`. Bounded rejection loops, cluster sampling and clearance predicates make the scatter reproducible. The same seed reproduces the complete generated dataset of scenery placements. Water time and active relay/waypoint clearings are intentional runtime variations; they must be matched or frozen for image comparisons.

## 6. Rendering optimisation

- Shared geometry/materials and instanced batches for trunks, crowns, rocks, fallen trunk/branches, utility shafts, crossarms, roadside posts and slide-foot stones. No per-tree React mesh hierarchy.
- Geometry generation and transforms are memoised. Instance matrices/colours update when clearance targets or relay topology change, not every flight frame. Tree silhouette/colour variation stays stable when other trees are cleared.
- A relay-array-only external-store snapshot avoids rebuilding scenery for battery/time publications. Bounds are recomputed after instance population, preventing stale frustum/raycast bounds.
- Water changes one uniform per frame; no per-frame allocations, React state updates, vertex displacement, framebuffer reflections or fluid simulation. Reduced motion stops water animation; pause retains the existing stopped render loop.
- Existing DPR cap `[1,1.5]` is unchanged. One 1024×1024 directional shadow map covers the mission area; foliage and the existing buildings/drone cast shadows. Small rocks and roadside detail do not add shadow casters. Terrain receives shadows.
- Explicit disposal covers procedural geometry, textures and materials on environment teardown; individual primitives and facade children use normal React Three Fiber disposal.

## 7. Measured performance and counts

An isolated focused-test run measured five warmed Node CPU scene-setup iterations (one discarded warm-up): **median 97.20 ms, maximum 102.22 ms**. Scope: scatter plus terrain and track/bank/water geometry creation; GPU upload, instance-transform population, React mounting, rendering, capture/readback and inference are excluded. This is **not a frame time or FPS measurement**, and is not an Intel-laptop browser performance guarantee.

The final full-suite rerun measured the same CPU-only scope at median 95.58 ms and maximum 104.45 ms. Concurrent test/build activity and JIT warm-up can affect these small samples; no before/after speedup is claimed.

Generated counts measured by the tests for the default seed, before active-target clearings:

| Generated item | Count |
| --- | ---: |
| Upright trees/trunk placements | 580 |
| Crown instances | 1,740 |
| Bank/slide rock placements | 150 |
| Fallen-tree placement | 1, rendered with a trunk and two branches |
| Downhill slide paths | 3 (26, 26 and 10 sampled points) |

These are generated data counts, **not measured visible objects or draw calls**. Runtime clearings can reduce them. Actual FPS, median/p95 frame times, GPU timings, total draw calls, capture latency and laptop thermals were unavailable because browser execution was blocked. Record them on an ordinary Intel laptop before accepting performance. Use identical viewport, DPR, camera, mission state, power mode and warm-up for before/after comparisons; keep shader compilation/loading frames separate from steady state.

## 8. AURA Vision compatibility results — mandatory pending gate

Before substantial rendering edits, browser startup was attempted for a baseline capture and rejected by the execution policy. No browser workaround was attempted. Therefore there are **no newly captured baseline/after screenshots or image-pair detection results** from this session.

The existing service was checked read-only at `http://127.0.0.1:8765/health` and returned:

```json
{"ready":true,"model":"D:\\SIGNAL-ZERO\\distribution\\aura-vision-openvino\\pilot-seed-422-clean","execution_devices":["CPU"]}
```

This proves only the service-reported readiness/model identity/device at that time. It is **not** an inference, confidence, false-positive, IoU, visibility or latency measurement on the changed scene. No substitute model, invented detections, stale benchmark comparison or retraining was used.

| Compatibility requirement | Current result |
| --- | --- |
| Original cream wall and terracotta hip-roof meshes/palette | Retained in source |
| Label geometry bounds | New details inside original AABB; automated test passes |
| Capture and inference contract | Unchanged; existing regressions pass |
| Building recall/confidence under new lighting | Pending real image-pair inference |
| Forest/road/debris false positives | Pending real image-pair inference |
| Predicted box accuracy | Pending image overlay/IoU review |
| New-scene inference and capture latency | Not measured |

### Operator comparison protocol

1. Preserve the accepted baseline build/images separately; do not overwrite training data or reset the working tree. Compare against this milestone locally before any deployment. Existing accepted synthetic images/manifests may supply baseline camera metadata, but they are not automatically representative live-flight acceptance.
2. Use the existing development capture tools (`?devtools=1`) and deterministic dataset camera plan/seed, or equivalent browser automation. Match camera position, target, 52° FOV, resolution, mission discovery/relay state, lighting and water phase. `ENVIRONMENT_REVIEW_POSES` in `src/environment/Environment.tsx` records spawn, low flight, high recon, settlement approach and relay reference positions/targets; it does not override the live flight camera.
3. Compare both **live lighting** and identical dataset preset lighting. Dataset rendering temporarily overrides ambient/directional intensity/position; it does not test the new live lighting by itself. Include each of the three settlements from multiple azimuths, close and distant roofs, partial terrain/tree occlusion, multiple-building high recon and negative forest/road/river/damage views.
4. Send actual PNGs only to the existing `/detect` service, keeping the frozen model and existing preprocessing/thresholds. Retain responses and frame-aligned overlays. Record expected visible buildings, detected/missed structures, confidence, false positives, box overlap/alignment, inference and processing latency, and returned execution devices. Use warmed repeated requests rather than a single cold response for latency comparison.
5. Any new persistent false positive, newly missed clearly visible building, material confidence deterioration or displaced box requires investigation and visual adjustment before acceptance. Prioritise retained wall/roof appearance and visibility; **do not retrain in SZ-04A**. Operator sign-off is required even if aggregate metrics look acceptable.

## 9. Regression and build verification

| Check | Result |
| --- | --- |
| Baseline `npm test -- --run` before edits | **213 passed**, 12 files, 1.58 s runner duration |
| Final `npm test -- --run` | **233 passed**, 13 files, 2.87 s runner duration: all 213 existing cases plus 20 new cases |
| `npm run build` | Exact invocation rejected by execution policy before execution |
| `npm exec tsc -- -b` | Passed after implementation |
| `npm exec vite -- build` | Passed: 647 modules, 3.59 s; JS 1,074.55 kB / gzip 304.18 kB; existing chunk-size warning remains |
| `git diff --check` | Passed; only Git's LF→CRLF notice for `src/App.tsx`. New unstaged source/report files also checked separately for trailing whitespace |
| Browser startup/captures | Policy rejected launch; no visual acceptance claimed |
| Local preview HTTP | Existing `127.0.0.1:4173` returned the SIGNAL ZERO page; not a WebGL/browser acceptance result |

No execution policy was changed. As in the previous milestone, permitted direct compiler and bundler invocations were used for build verification; the rejected npm-script invocation is not reported as having succeeded.

The 20 added tests cover deterministic generation/count bounds, height anchoring, protected corridors/crown setbacks, arbitrary active clearings, downhill scars, original river centreline, exact terrain arrays, smooth colour variation, conforming water/bank/track strips, interrupted road faces, generated texture determinism, fragment-only water motion, original building label bounds, CPU-only setup timing, mission-state nonmutation, and all three accepted relay layouts.

## 10. Browser acceptance checklist — operator pending

The prior accepted 19/19 SZ-03D checks remain baseline context, not new SZ-04A passes.

- [ ] Initial spawn: coherent overcast valley, launch context and readable foreground; no tree at the launch/drone position.
- [ ] Low-altitude flight: convincing trunks/crowns and muddy tracks; no floating road/bank surfaces, distracting pop, or new collision response.
- [ ] High-altitude reconnaissance: blended terrain, coherent forest clusters/scars and legible settlements; inspect world edges/fog and shadow coverage.
- [ ] Approach all settlements from several directions: primary roof/wall silhouettes remain recognisable; doors/shutters/roof lines do not flicker or reveal hidden mission identity.
- [ ] Inspect all three slides, interrupted roads, leaning poles, severed wire and fallen timber for credible scale and contact with terrain.
- [ ] River: natural muddy colour, bank contact, bank stones and subtle motion without conspicuous tiling, shader errors, or bright shimmer.
- [ ] Active arbitrary relay deployment and recovery: clear interaction space, visible mast, unchanged preview/network results and no new physical obstacle. Recheck all accepted layouts.
- [ ] Search/relay/retrieval waypoint labels, ground rings, links and HUD stay readable at 1280×720, 1366×768 and 1920×1080. Do not confuse decorative poles/cables with deployed links.
- [ ] Actual AURA capture excludes drone/markers/base decorations as before and contains the displayed new scene; boxes stay attached to the captured frame.
- [ ] Complete the paired frozen-OpenVINO detection/confidence/negative-view/box/latency protocol in §8. Do not accept solely on model health or unit tests.
- [ ] Measure warmed browser FPS/frame-time distribution, draw calls and capture responsiveness on an ordinary Intel-powered Windows laptop; inspect shader compilation, console warnings and restart memory behaviour.
- [ ] Pause/resume, reduced motion, onboarding, menu/results, controls, battery and ordinary mission completion remain correct.
- [ ] Hosted mode makes no localhost inference requests; local mode uses real CPU service results and remains playable if the service stops.
- [ ] Operator signs off visual quality, gameplay preservation, actual detection compatibility and performance before any separately authorised deployment.

## 11. Known limitations

- Browser/WebGL appearance, water shader compilation on the target driver, actual rendered shadow quality, image comparisons, inference accuracy and real GPU performance are **not verified** here. Compilation/unit tests cannot replace these gates.
- The accepted mathematical terrain has no carved hydrological channel. Water retains the existing centreline and inexpensive ground-following presentation; no realistic drainage/fluid claim is made. Rivers/tracks are decorative, non-collidable surfaces, not new gameplay boundaries.
- Scars are material regions on the original slopes, not excavated terrain. Rocks/trees have simple procedural silhouettes rather than imported high-detail assets. Settlement differences are deliberately modest to limit domain shift.
- The river and very narrow tracks are triangulated approximations of a curved height function. Small contact/aliasing issues and world-edge visibility must be reviewed from the target camera/viewport.
- Clearings can visibly remove/reintroduce scenery when the active target changes or a relay is deployed/retrieved. No per-frame fading/transparency pass was added; inspect this tradeoff in play.
- Colour, foliage shape, density, shadows, fog and live lighting can still shift the synthetic-image domain despite unchanged recognition geometry. AI compatibility is explicitly **pending**, not assumed safe.
- The existing >500 kB production chunk warning remains. No attempt was made to redesign UI loading/runtime architecture in this visual-only milestone.

## 12. Elapsed time and token usage

Exact full-session elapsed time and token usage are not exposed reliably by the harness and are unavailable. Test/build runner durations and the CPU-only setup timings above are actual tool measurements, not implementation elapsed time or gameplay frame times.

**Stop boundary: SZ-04A implementation only. Await operator visual, performance and AURA compatibility acceptance. Do not commit, push or deploy automatically.**
