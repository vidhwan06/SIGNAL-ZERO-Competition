# SIGNAL ZERO · Sprint 02A

**Conditionally accepted by the operator. Implemented on `feature/astra-cinematic-rebuild` from baseline `51aa4c3`.**

## Operator acceptance

| Check | Result |
| --- | --- |
| Villages look like real settlements | Pass |
| Buildings do not float or overlap | Pass |
| Roads and terrain look natural | Pass |
| Trees remain stable at all distances | Pass |
| Drone movement and Q/E controls work correctly | Pass |
| Minimap and AURA navigation are accurate | Pass |
| All three villages can be connected | Pass |
| Game runs smoothly in the operator's test | Pass |
| Debrief and replay work correctly | Pass |
| Map feels significantly larger | Not verified |
| Villages are sufficiently far apart | Not verified |

Perceived world scale and settlement separation carry forward to Sprint 02B. Intel integrated GPU performance remains unverified.

## Baseline and dimensions

The branch matched the expected HEAD and its remote-tracking branch. The only pre-existing working-tree entry was the untracked `scripts/inspect-environment-assets.mjs`. Its SHA-256 remained `65ebbdc5883ee3c666bdd6ab3c50ea34354ae2ea2adb253c9a4d80e8b8113cd9`. All 309 baseline frontend tests passed. The accepted Sprint 01 and 01B vegetation, flight and performance results are in [SZ-05A.1](SZ-05A.1.md). The prior house assemblies and the accepted Vision baseline are in [SZ-04R-ASTRA](SZ-04R-ASTRA.md) and [SZ-05C.7](SZ-05C.7.md).

| Space | Before | Sprint 02A |
| --- | ---: | ---: |
| Mission and relay square | 178 × 178 m | 356 × 356 m |
| Rendered flight terrain | 180 × 180 m | 360 × 360 m |
| Terrain grid spacing | 1 m | 2 m |
| Terrain vertices / triangles | 32,761 / 64,800 | 32,761 / 64,800 |
| Horizontal flight | Could fly past the deployment area and rendered terrain | Limited to X and Z ±178 m, with 2 m of rendered terrain beyond each boundary |

The 356 m flight envelope accommodates a wider valley and a more isolated outpost while keeping all objectives within an 82 m horizontal radius of launch. A direct crossing takes about 36 seconds at the existing 10 m/s forward cruise speed. The tested mission uses four of five relays with the original 48 m range, 1.2 m LOS clearance, 22 m scan radius, 100% battery capacity, and original action costs and drain rates. The launch site stays at X −5 / Z 4. Existing drone speeds, yaw and vertical clearance are preserved.

| Settlement | Old X / Z (m) | New X / Z (m) | New ground Y (m) | Buildings | Distance from base, old → new |
| --- | ---: | ---: | ---: | ---: | ---: |
| Kelagur Village | 21 / −31 | 62 / −38 | 8.22 | 8 | 43.6 → 79.1 m |
| Relay Site 04 | −34 / −19 | −52 / −29 | −5.52 | 7 | 37.0 → 57.4 m |
| Ridge Outpost | 5 / 39 | 15 / 83 | 3.13 | 6 | 36.4 → 81.5 m |

Village-to-village distances increased from 56–72 m to 114–131 m.

## Implementation

- The terrain extends the original relief in metres and adds broader outer spurs. Collision, foundation fitting and radio queries interpolate the exact rendered triangles. The decorative foothill apron welds to the perimeter. The river crosses the expanded valley, and the gravel network connects the launch area, village lanes, and individual porches. One track crosses the shallow channel.
- Kelagur groups houses around a compact valley road and a bench court. Relay Site 04 sits on irregular slopes with taller retaining walls and a smaller turnout. The outpost uses a longer approach, branching paths and more widely spaced houses. All three use the existing regional roof, shutter, verandah, masonry, ground and vegetation assets. Their central houses retain the distress beacons and capture roles.
- The playable forest still uses the original 3D GLBs with static transforms at all distances. It uses 42 m frustum-cullable instance batches in the expanded area. The fixed model-derived foothill cards start beyond the new apron. The shared terrain control texture carries anchored tree and building contact shadows. The 18 additional houses receive scene shadows and use this contact lighting, retaining the previous number of dynamic casters. House finishes are shared and short footpaths are merged into one submission.
- The launch and restart positions come from the base configuration. The chase camera retains its offset and clears terrain on steep approaches. The briefing map, minimap contours, 50 m scale, markers and radio lines use the new terrain and coordinates. AURA extends search coverage and filters relay candidates by the existing radio envelope and known objectives. Onboarding uses the same search and placement waypoints. Capture and synthetic scenario checks use the expanded envelope. AURA Vision still uses the approved service, model and fallback behavior, and the three original capture indices remain reserved for the distress houses.

## Mission evidence

One tested route starts at **(−5, 4)** and places relays at **(2, −40)**, **(24, −24)**, **(−40, −24)** and **(−14, 48)**. Scan each objective from within 22 m. Kelagur connects through the first two relays, and the other two settlements each connect through one relay. Placements must remain within the 1.1–24 m AGL deployment window.

- The authoritative flight-and-mission simulation completed the four-relay route with 77.26% battery after 74.43 simulated seconds and three scans. It completed a shifted four-relay route and a five-relay alternate route with 77.36% and 74.09% battery. AURA-guided flights completed all six discovery orders with four relays and 79.82–80.21% battery.
- The primary route passed 36/36 single-placement perturbations at ±1 m and 97/100 at ±2 m. An independent terrain probe sampled the primary radio links every 0.1 m or less. The longest measured link was 46.13 m, and the tightest point kept 0.34 m above the required 1.2 m clearance.
- Headless Edge flew the four-relay route through actual keyboard inputs, with scans near **(56, −39)**, **(−52, −22)** and **(14, 73)**. All three objectives connected. The debrief appeared at 81.92% battery and 36.84 mission seconds. Replay restored an active mission with zero scans and zero deployed relays. [Browser report](../runs/aura-vision/sz-sprint-02a/acceptance/report.json)

## Verification and performance

- Frontend regression suite and focused spatial checks passed. **312 tests across 20 files.** Coverage includes expanded bounds, minimap range, search outside the previous grid, the complete route, building separation, entry treads, foundations and porch access. [Local frontend log](../runs/aura-vision/sz-sprint-02a/frontend-tests.log)
- Standalone TypeScript verification, production build and Git diff check passed. The existing Vite chunk-size advisory remains. The production bundle measured 1,197.49 kB minified and 348.25 kB gzip. The repository has no lint command.
- In Edge, W/S advanced and reversed along the drone heading. The compass changed from 000° to 336° after Q and 034° after E. Climb, descent, relay placement, retrieval and capture left the fixed forest instance state unchanged. Returning to the same woodland view produced identical RGB. The lowest sampled chase-camera clearance during the keyboard route was 1.34 m. The run recorded zero console warnings or errors and zero WebGL errors. [Browser report](../runs/aura-vision/sz-sprint-02a/acceptance/report.json)
- A separate hosted run accepted a distress scan, displayed the optional-Vision notice, and made zero loopback inference requests. Holding boosted forward flight stopped at Z −178 m and displayed the flight-limit indicator. WebGL and console checks passed. [Hosted report](../runs/aura-vision/sz-sprint-02a/hosted-final/report.json), [north edge capture](../runs/aura-vision/sz-sprint-02a/hosted-final/north-edge.png)
- The promoted representative OpenVINO FP32 bundle ran on CPU. The live woodland scan returned zero detections. Captures of Kelagur, Relay Site 04 and Ridge Outpost returned seven, five and six detections in 31.6, 28.4 and 29.2 ms of reported inference time respectively. The hillside frame had one ambiguous automatic training annotation. These captures verify the inference integration and RGB delivery. [Capture report](../runs/aura-vision/sz-sprint-02a/acceptance/captures.json)
- The matched benchmark uses headless Edge at 1280 × 720 and DPR 1 on the RTX 4050 Laptop GPU through ANGLE/D3D11. A first preflight run was capped at 60 Hz. The repeat and candidate both ran at the 165 Hz cadence used for the comparison below. These figures are browser frame intervals and renderer submissions. [Protected-head benchmark](../runs/aura-vision/sz-sprint-02a/baseline-final/report.json), [Sprint 02A browser benchmark](../runs/aura-vision/sz-sprint-02a/acceptance/report.json)

| Camera path | Baseline p95 frame interval | Sprint 02A p95 frame interval | p95 draw calls | p95 triangles |
| --- | ---: | ---: | ---: | ---: |
| Hover, 180 frames | 6.2 ms | 6.2 ms | 97 → 234 | 1.00M → 2.14M |
| Traverse, 240 frames | 6.2 ms | 6.2 ms | 103 → 246 | 1.03M → 2.21M |
| Orbit, 240 frames | 6.2 ms | 6.2 ms | 260 → 409 | 2.00M → 3.13M |
| Slow pan, 300 frames | 6.2 ms | 6.2 ms | 112 → 247 | 1.06M → 2.24M |

The expanded map increased rendering work at the same camera poses. In an earlier candidate run, 30 m forest batches submitted 541 draw calls and 2.91M triangles at orbit p95. The 42 m batches reduced submissions by 24%, with about 7% more triangles. Node scatter and terrain/track/bank/water setup measured 78 ms median over five warmed runs in the final suite and 42 ms in preflight. The suites ran with other checks in the same process pool. These timings exclude texture decode, model loading and GPU work. Intel integrated graphics performance is unverified.

## Inspected captures

- [Expanded valley](../runs/aura-vision/sz-sprint-02a/acceptance/expanded-valley.png), [Kelagur court](../runs/aura-vision/sz-sprint-02a/acceptance/kelagur.png), [Relay Site 04](../runs/aura-vision/sz-sprint-02a/acceptance/relay-site-04.png), [Ridge Outpost](../runs/aura-vision/sz-sprint-02a/acceptance/ridge-outpost.png).
- [Hillside entrance](../runs/aura-vision/sz-sprint-02a/acceptance/hillside-entry.png), [river crossing](../runs/aura-vision/sz-sprint-02a/acceptance/river-ford.png), [woodland hover](../runs/aura-vision/sz-sprint-02a/acceptance/woodland-hover.png). Sampled views show the separate rooflines, terrain-fitted plinths and track access. The hillside and outpost have foliage occlusion from some approaches. The geometry tests inspected all 21 foundations and entrance treads.

## Known limitations

The flight floor remains terrain-only. Buildings and vegetation occlude the camera and Vision where applicable. The ford and river are rendered against the existing heightfield, with locally slope-directed flow. The backdrop and playable mesh share a welded edge. The different materials are visible from low altitude at the boundary. The directional shadow projection stays fixed over the mission core, while baked tree and building contact shading extends to the new terrain. Offscreen captures verify image delivery to the approved model. Model accuracy on the reconstructed scene has yet to be evaluated with a labeled dataset.

## Changed files

- World, mission, application and planning — `src/world.ts`, `src/mission.ts`, `src/App.tsx`, `src/intelligence.ts`, `src/training-data.ts`.
- Environment — `src/environment/{Environment.tsx,ForestVegetation.tsx,SettlementDetails.tsx,atmosphere.ts,generation.ts,geometry.ts,groundCover.ts,scree.ts,settlement.ts,settlementLayout.ts,vegetation.ts}`.
- Tactical presentation — `src/ui/{TacticalMinimap.tsx,tactical.ts}`.
- Capture tooling — `src/{vision-annotations.ts,vision-dataset.ts,vision-pilot.ts}`.
- Tests — `src/{world.test.ts,mission.test.ts,feasibility.test.ts,gameplay-balancing.test.ts,intelligence.test.ts,vision-annotations.test.ts,vision-recovery.test.ts}`, `src/test/missionRoutes.ts`, `src/environment/{environment.test.ts,reconstruction.test.ts,settlement.test.ts}`, `src/ui/{guidance.test.tsx,hud.test.ts,screens.test.tsx}`.
- Handoff — `docs/SZ-SPRINT-02A.md`. Browser QA artifacts are local under `runs/aura-vision/sz-sprint-02a/`.
