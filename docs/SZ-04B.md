# SZ-04B — Industrial rescue drone visual upgrade

**Implemented; awaiting operator visual acceptance. No commit, push or deployment.**

Baseline supplied by the operator: 233 tests and 18/18 SZ-04A environment browser checks accepted; quantitative rendering and paired OpenVINO verification still pending. Those browser results are baseline context, not acceptance of this drone.

## Design summary

An original compact industrial rescue quadcopter, with a chamfered graphite shell over a titanium belly, visible impact gasket, layered armour, twin-spar arms and finned motor housings. Four swept blade pairs replace the opaque primitive rotor disks. A front optical barrel sits inside a mechanical gimbal yoke; braced landing skids have rubber feet. A rear battery cassette, latch, side ventilation, short communication antenna and small top-deck SIGNAL ZERO stencil establish a serviceable disaster-response identity.

Graphite and titanium dominate. Deep Forest identifies the battery cassette; restrained turquoise rails/front motor caps and amber rear caps/latch detail orient the airframe. Obsidian rubber and low-roughness lens material provide contrast. There are no weapons, added gameplay equipment, audio, external assets or new dependencies.

This describes the intended design and implemented geometry, **not a screenshot-reviewed artistic result**.

## Inspection and gameplay preservation

- `src/App.tsx: Drone` owns the existing position/velocity/yaw refs, key input, acceleration interpolation, terrain clamp, battery tick and telemetry publication. These calculations, FLIGHT constants and publication cadence remain unchanged.
- Previously, presentation pitch/roll were applied directly alongside yaw on the outer group. The outer group now carries translation and yaw only; a nested `visual-tilt-only` group carries the new banking. The authoritative yaw ref has not changed.
- Hierarchy: **gameplay position/yaw → capture-excluded model root → visual tilt → airframe, rotors and lamps**. The factory cannot access or update the flight-controller refs.
- Chase tracking still uses `position + yaw-rotated (0, 5.2, 10)`, the same exponential camera smoothing, `lookAt(position)` and 52° FOV. There is no camera inside the model. Cosmetic gimbal geometry does not control capture.
- Reset tokens restore the model attitude/phase/counters alongside the existing controller reset. Paused missions retain their state; the accepted `frameloop="never"` pause behaviour is unchanged.
- Relay deployment/retrieval, scans and AURA continue to use `drone.current`, never a visual mesh position. Communication calculations do not traverse the model.
- `CaptureBridge.render` and `captureLive` are unchanged: both temporarily hide `auraCaptureExclude` ancestors and restore their previous visibility. The outer drone group retains that flag, and the procedural model root is also flagged. No component is tagged as a building or occluder; no model camera or light can leak into the captured scene.
- The previous decorative underbody point light was removed with the primitive model. Navigation lamps use small emissive surfaces, not lights that alter settlement illumination.
- No changes were made to mission/terrain/environment generation, controls/physics, battery or relay rules, tactical intelligence, inference/model/service, onboarding, HUD layout, waypoint layout or hosted/local separation. Existing SZ-04A working-tree changes and its report were preserved.

## Geometry and materials

All geometry is constructed in memory using existing Three.js primitives, extruded polygon profiles and local vector stencil strokes. No canvas/font loading, network fetches or runtime textures are needed.

- Chamfered plates use one bevel segment; cylinders use 8–16 radial segments, blur rings 32.
- Static parts are merged into seven material batches, rather than individual meshes for every vent, fastener and letter stroke.
- Four rotor meshes share one blade-pair geometry/material. Four blur meshes share a ring geometry/material. Two rear navigation lamps share one merged mesh/material.
- The accepted rotor centres `(±1.18, ±0.9)` and approximately 0.52 m blade radius are retained. Model envelope and maximum-bank flat-plane landing clearance have focused tests.
- Material contrasts use built-in `MeshStandardMaterial` roughness/metalness: graphite polymer `.7/.25`, titanium `.38/.8`, rubber `.96/0`, and dark lens `.12/.45`. The lens is opaque and glossy, avoiding refraction/transmission passes. The blur alone uses a lightweight transparent basic material.

Exact palette: Obsidian `#101B19`, Deep Forest `#29483C`, Graphite `#26312F`, Titanium `#899895`, Turquoise `#62D9C5`, Amber `#E7B96B`.

## Animation implementation

`src/drone/animation.ts` updates one mutable visual-state object. `model.apply` changes only the visual tilt, rotor rotations/blur visibility and lamp material. No new per-frame React state, geometry creation or vector allocation is introduced by these visual helpers. Existing controller allocations/publications were deliberately not refactored.

- Local forward/lateral velocity is derived from the existing world velocity and authoritative yaw. Forward pitch is limited to 0.14 radians, lateral roll to 0.16; boost raises these by only 8%. There is no synthetic translation/bobbing.
- Attitude uses `1 - exp(-5 * dt)` interpolation, smoothly returning level as actual velocity decays. Clamping bounds the response without modifying velocity.
- Diagonal rotors share rotation direction; adjacent rotors counter-rotate. Exponential spool-up targets 142 rad/s normally and 172 on boost. Phase integrates the spool-up analytically; 30/60/144 Hz agreement is tested.
- A faint non-rotating annulus (maximum approximately 0.065 opacity) appears above 60 rad/s. Distinct blades remain visible. There is no post-processing, motion-vector pass or rotor shadow shimmer.
- Animation follows the existing controller's capped active delta. Pause freezes pose, phase and acknowledgement timers, without wall-clock catch-up. Ready/terminal states stop rotors. A new reset discards old counters, phase and acknowledgements.
- The existing **Reduced motion** setting disables banking, rotor rotation and blur. Blades retain a static phase; steady truthful lamps remain available. The model consumes the accepted in-app preference, without changing preference storage or adding an OS-preference override.

### Functional lights

Fixed turquoise front/amber rear motor caps are painted orientation marks, not telemetry. Small rear navigation lamps use actual mission state:

| State | Restrained feedback |
| --- | --- |
| Active / normal | Steady low-intensity turquoise |
| Battery ≤25% | Steady amber, matching the existing HUD warning threshold; takes priority over acknowledgements |
| Accepted scan counter increases | Steady amber acknowledgement for 1.4 active seconds |
| Successful total-deployment counter increases | Brighter steady turquoise for 2 active seconds |
| Completed | Steady turquoise terminal state |
| Ready / non-battery failure | Off |

Scan feedback acknowledges a real instantaneous mission scan; it does **not** claim that OpenVINO is processing, that a building was detected, or that the service is available. Rejected actions and relay recovery do not trigger deployment feedback. Cumulative deployment count supports recovery followed by redeployment. There is no flashing or fabricated telemetry. Completion immediately transitions to the accepted results screen, so the terminal lamp is not promised as a visible celebration.

## Performance considerations

Measured by CPU scene traversal in the focused tests:

| Resource | Count |
| --- | ---: |
| Meshes, including all optional blur rings | 16 |
| Triangles, including all optional blur rings | 3,292 |
| Unique geometries | 10 |
| Materials, including blur and lamps | 9 |
| Shadow-casting material batches | 3 |

These are generated mesh/triangle counts, **not measured browser draw calls, FPS or GPU timings**. The seven static material batches, four blade meshes and lamp are 12 potential main-pass submissions without blur, 16 with it, before renderer culling and shadow passes. Only substantial metal/shell/battery batches cast shadows. No additional lights, shaders, post-processing or shadow maps were added. Shared geometries/materials have explicit teardown disposal.

The existing DPR cap and scene lighting/shadows are unchanged. Actual Intel-laptop frame time, draw calls, capture latency, thermals and restart GPU-memory behaviour remain operator gates. The existing production chunk warning remains; no runtime/loading architecture redesign was attempted.

## Files modified

Created:

- `src/drone/model.ts` — deterministic airframe, batched materials, propellers, lamps and resource disposal.
- `src/drone/animation.ts` — isolated animation/lifecycle/mission-feedback state.
- `src/drone/drone.test.ts` — 21 focused tests.
- `docs/SZ-04B.md` — this report.

Modified:

- `src/App.tsx` — replace primitive visual hierarchy, apply visual-only animation, pass existing reduced-motion preference and reset cosmetic state. Pre-existing environment integration remains intact.

All 233 existing regression tests and their source files are retained without edits. Package manifests/lockfile and external/model assets are unchanged. `dist/` is ignored local build output, not deployment.

## Verification results

| Check | Result |
| --- | --- |
| Baseline `npm test -- --run` | **233 passed**, 13 files; 2.92 s runner duration |
| Final full `npm test -- --run` | **254 passed**, 14 files: existing 233 plus 21 new tests |
| `npm run build` | Rejected by execution policy before execution; not claimed successful |
| `npm exec tsc -- -b` | Passed |
| `npm exec vite -- build` | Passed; 650 modules; 5.26 s; JS 1,084.63 kB / gzip 307.72 kB; existing >500 kB chunk warning |
| `git diff --check` | Passed, with only Git's LF→CRLF advisory for `src/App.tsx` |
| New untracked source/report whitespace | Checked separately; no trailing whitespace |
| Browser/WebGL execution | No browser execution tool available in this session; not performed |
| Actual AURA PNG / paired frozen-OpenVINO verification | Not performed; remains pending |

No execution policy was changed. Compiler and bundler commands were separately permitted; they do not turn the rejected npm-script invocation into a pass.

The new tests cover finite/deterministic full position buffers, exact palette, resource bounds/sharing/disposal, blade geometry/counter-rotation, local-yaw banking, bounded boost, stabilisation, frame-rate agreement, pause/resume, ready/terminal/restart states, reduced motion, actual scan/deploy/retrieve/redeploy transactions, warning precedence/expiry, invalid deltas, mission nonmutation, transform isolation, capture-excluded ancestry, absence of model lights/cameras, flat-plane landing clearance, projected screen bounds and integration-contract guards. Projection checks use the unchanged chase pose/FOV at 1280×720, 1366×768 and 1920×1080; they do not test live camera lag or label overlap.

## Browser acceptance checklist — all pending operator review

- [ ] Initial spawn: recognisable graphite/titanium airframe, four convincing arms/motors, camera/gimbal, skids, battery, antenna and restrained markings; no clipping or shader/material errors.
- [ ] Stationary hover: readable silhouette against forest/mud/sky, distinct spinning blades plus faint blur, no flicker/aliasing that distracts from navigation.
- [ ] Forward/reverse flight: restrained pitch and gentle stabilisation, unchanged movement/altitude clamp and camera tracking.
- [ ] Lateral flight and yaw in both directions: correct local roll, no unintended authoritative rotation or camera banking.
- [ ] Boost/release: modest attitude response and rotor speed change; no exaggerated scale/glow or control change.
- [ ] Scan: accepted scan briefly acknowledges; rejected scan does not; local AURA success/failure remains real service state, not inferred from lamp colour.
- [ ] Relay deploy/reject/recover/redeploy: correct acknowledgements only for successful deployments; actual relay positions and radio/network results unchanged.
- [ ] Battery warning: actual ≤25% battery produces steady amber, no rapid flashing and no change to drain/costs. Use ordinary mission activity or an authorised isolated review fixture; do not alter production rules.
- [ ] Pause/resume/restart: pose/rotors/timers freeze, no catch-up jump; reset level/phase/counters; no stale deployment flash or leaked geometry after repeated restarts.
- [ ] Reduced motion: no tilt, spinning or blur; normal flight controls, steady lamps and accepted HUD still work.
- [ ] Settlement approaches and steep slopes at minimum altitude: inspect gear/terrain contact, lens and blade visibility, camera-lag framing; no interference with settlement recognition or navigation waypoints at all three viewport sizes.
- [ ] Actual live AURA PNG and deterministic recon capture: entire drone, blades, blur, lamps **and drone shadows** absent; no new camera tilt, colour spill, occlusion or shifted settlement boxes; gameplay rendering restored after capture.
- [ ] Match pre-upgrade capture pose, mission state, FOV, resolution, lighting and water phase; compare RGB images and actual frozen-OpenVINO responses. Record confidence/boxes/false positives/misses and warmed capture/inference latency. Preserve the separate pending SZ-04A quantitative/paired-verification gate.
- [ ] On an ordinary Intel-powered Windows laptop, measure warmed median/p95 frame times, draw calls and restart memory; keep loading/compilation frames separate.
- [ ] Mission completion/failure, onboarding, controls, HUD and hosted/local service separation remain accepted. Operator signs off the drone before any separately authorised release.

## Known limitations

- No screenshot, browser rendering, actual capture readback, image-pair inference or target-laptop performance result was produced here. Structural exclusion tests are not visual/AURA acceptance.
- Thin blades/vent/stencil details may alias or become subpixel at the chase distance; the blur is deliberately approximate, not physical motion blur. Inspect target-driver transparency sorting and shadow behaviour.
- Flat-plane clearance and projected bounds are automated geometry checks, not guarantees of slope contact or live framing during rapid yaw/camera lag. Existing collision/terrain/flight rules have deliberately not been changed to accommodate decoration.
- The lens is an inexpensive glossy opaque approximation; gimbal, antenna, landing gear and battery parts have no new simulation/gameplay semantics. No dynamic gimbal targeting or landing mechanic was added.
- Completion normally unmounts the 3D scene for the accepted results UI; no extra celebration delay or gameplay feature was introduced.

## Actual elapsed time and token usage

Full-session elapsed time and token accounting are not reliably exposed by this harness and are unavailable. Test/build durations above are actual runner measurements, not estimates of implementation time or gameplay performance. No fabricated time/token figure is supplied.

**Stop boundary: implementation complete; await operator acceptance. Do not commit, push or deploy automatically.**
