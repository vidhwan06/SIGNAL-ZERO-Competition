# SIGNAL ZERO · Sprint 02B

**Accepted by the operator with the Sprint 02B.1 corrections.** [Final operator acceptance](SZ-SPRINT-02B.1.md#operator-acceptance)

Sprint 02B starts from `9436608a2ecca3b16fe061a6c58fc6e300075c76` on `feature/astra-cinematic-rebuild`. Preflight reproduced all 312 frontend passes. The only pre-existing untracked file was `scripts/inspect-environment-assets.mjs`, SHA-256 `65ebbdc5883ee3c666bdd6ab3c50ea34354ae2ea2adb253c9a4d80e8b8113cd9`. This sprint uses the 356 × 356 m flight area, the three existing settlements and their 21 buildings. [Sprint 02A acceptance](SZ-SPRINT-02A.md) · [Flight and vegetation baseline](SZ-05A.1.md) · [AURA Vision promotion](SZ-05C.7.md) · [Onboarding baseline](SZ-03D.md)

## Baseline gameplay audit

`mission.ts` owns active time, battery, accepted scans, relay inventory and terminal state. `App.tsx` supplies velocity and boost from the keyboard controller. A scan accepts a horizontal 22 m radius and records its center even on a miss. It discovers a beacon independently of the image detector, altitude and camera orientation. Discovery and network restoration are separate. Base and relays forward traffic, and settlements are terminal nodes, including Relay Site 04. Each radio hop needs ≤48 m antenna-to-antenna distance and 1.2 m terrain clearance at 15 interior samples. Relay placement is at the terrain surface under the drone, with antennas 2.4 m above ground. The deployment window is 1.1–24 m above ground, and masts must be at least 5 m apart. Climbing the drone does not raise a placed antenna.

The protected keyboard run finished in 36.84 s with 81.92% battery. Three scans cost 4.50 points, four deployments cost 8.00, and the remaining 5.58 points went to flight. Hover cost about 3.32 points over that duration. This left roughly 2.26 points attributable to movement, boost and the final fraction of time omitted by the old batched meter. The mission had real spatial constraints and recoverable isolated placements, but little resource cost for backtracking. AURA offered a pinpoint recommendation after discovery, often leaving the most visible decision as following the marker and pressing R.

The briefing and minimap already withheld undiscovered coordinates. In practice the old 16 m search grid scored nearby unscanned space across the whole map, without a distress report narrowing the search. That could send a player farther from a settlement or encourage repeated blind scans. Small beacon spheres also appeared over undiscovered distress houses. Local F already paired a true RGB inference request with the deterministic distress check, and hosted F ran the same authoritative distress check with no loopback requests. Vision results lived in the HUD and did not affect mission state.

## Changes and design rationale

### Battery and flight

| Authoritative setting | Protected baseline | Sprint 02B |
| --- | ---: | ---: |
| Initial battery | 100% | 100% |
| Hover and base draw per active second | 0.09 percentage points | 0.14 percentage points |
| Motion draw per metre of controller velocity | 0.006 points | 0.105 points |
| Boost surcharge per active second | 0.16 points with Shift held | 0.75 points while using Shift with translation input |
| Accepted distress scan | 1.5 points | 3.5 points |
| Successful relay deployment | 2 points | 4.5 points |
| Forward, sideways, vertical speed | 10, 8, 7 m/s | 10, 8, 7 m/s |
| Boost multiplier | 1.85× | 1.85× |

Cruise at 10 m/s costs 1.19 points per second. Sustained forward boost at 18.5 m/s costs 2.83 points per second, about 0.034 extra points per metre, so it trades battery for time. A 30 m cruise detour takes about 3 s and costs roughly 3.57 points. Reading at hover for 30 s costs 4.20 points. The clock and battery are held during briefing, terrain readiness and pause. Battery warnings start at 25% and 10%. Failed actions spend neither charge nor inventory.

The flight integrator advances in 1/120 s steps. A render stall contributes at most 250 ms of catch-up, and the camera still lerps at presentation cadence. Battery and clock settle before accepted actions, pause and terminal reports. A final successful action can complete with zero reserve. Otherwise depletion ends the run with a reason and the existing replay control. AURA estimates use the new costs for travel and deployment, with an unboosted route and safety allowance.

### Search, radio and Vision

- Authored radio dispatches identify the northwest hillside, northeast valley and southern ridge. Each initial area is 30 m in radius. Its center is approximately 24–26 m from its source and sits outside a guaranteed discovery scan. AURA uses accepted scan circles to suggest a smaller unsearched patch on the indicated side. Roofs, tracks and terrain remain the primary visual cues. HUD, compass, minimap and world markers use one active guidance result. The minimap shows the search footprint. Exact beacons and settlement links become visible upon discovery. The full mission snapshot is restricted to explicit development tools.
- The placement readout evaluates a grounded mast at the drone’s location through the existing radio graph. It reports the best direct uplink to a reachable mast or base, the distance and whether terrain or range prevents contact. The minimap shows the maximum horizontal reach and a proposed uplink where in range. The tactical panel reports how many discovered settlements the placement would restore. It identifies isolated and currently spare masts and keeps the established G recovery path, including disconnection confirmation and no battery refund. AURA marks a broad placement zone with an optional precise plan in the details panel. The existing live check still governs intermediate and final placements.
- Radio scans and image analysis report separately. The local panel shows RGB processing, returned boxes, confidence, device and inference latency. It points to the third of the captured image containing the highest-confidence structure box so the operator can compare it with the terrain. New accepted scans supersede pending image work. Restart and replay cancel stale work. The promoted YOLO11n FP32 model and its preprocessing, confidence threshold and OpenVINO CPU service are unchanged. Hosted mode shows the local-only capability and runs the normal distress mission. Empty, wrong or failed detections leave distress discovery and radio topology available. [Training and deployment evidence](SZ-05C.7.md)

### Debrief

All three settlements must be discovered and connected before the debrief assigns a grade. Successful score is `round(60 + 25 × min(batteryRemaining / 40, 1) + max(0, 15 − 6 × max(totalDeployments − 4, 0) − 3 × isolatedRelays))`. A is 90–100, B is 78–89, C is 65–77, and D is below 65. Unsuccessful operations show their outcome and statistics. The four-deployment allowance comes from the verified reference route. Total deployments include redeployments after retrieval, and isolated masts are those without a base path at debrief. Duration and distress scan count are descriptive. Spending longer to check a promising area can be appropriate, and the score gives no separate time bonus. Battery and inventory, discoveries, scan history and the frozen grade reset on replay.

## World scale and relay feasibility

| Straight horizontal leg | Distance | At 10 m/s cruise |
| --- | ---: | ---: |
| Base → Kelagur Village | 79.08 m | 7.91 s |
| Base → Relay Site 04 | 57.43 m | 5.74 s |
| Base → Ridge Outpost | 81.49 m | 8.15 s |
| Kelagur Village ↔ Relay Site 04 | 114.35 m | 11.44 s |
| Kelagur Village ↔ Ridge Outpost | 129.81 m | 12.98 s |
| Relay Site 04 ↔ Ridge Outpost | 130.51 m | 13.05 s |

These are straight-line travel times before acceleration, terrain and maneuvers. The full envelope takes 35.6 s to cross at that cruise speed. Even the closest pair of settlements is more than two scan diameters apart. No settlement has a direct base link. In the verified four-relay layout, `(2, −40)` and `(24, −24)` open the eastern route to Kelagur. `(−40, −24)` serves Relay Site 04 and `(−14, 48)` serves the southern ridge. The tightest verified sampled clearance above the requirement was 0.34 m, and the longest verified hop was 46.13 m. The placements passed 36/36 individual ±1 m offsets and 97/100 ±2 m offsets. A shifted four-relay layout and a distinct five-relay layout also completed. The map layout stays fixed. [Sprint 02A radio probe](../runs/aura-vision/sz-sprint-02a/radio-probe.ts)

On the hosted keyboard route, 129 of 187 chase-camera samples had zero central settlement roof anchors within the frustum and clear of terrain, and 58 had one. Zero had multiple qualifying anchors. Samples were taken every 0.2 mission seconds during travel, with a north-facing drone. This checks central anchors and terrain only. Building groups, foliage, arbitrary headings and high-altitude sightseeing are outside that visibility measurement. Perceived world scale and settlement separation remain unverified. [Hosted route and visibility data](../runs/aura-vision/sz-sprint-02b/hosted/report.json)

## Measured missions

| Run | Result | Active time | Battery | Relays | Scans | Grade |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Protected 02A keyboard reference | 3/3 linked | 36.84 s | 81.92% | 4 | 3 | — |
| Protected HEAD with the 02B keyboard itinerary | 3/3 linked | 36.83 s | 81.96% | 4 | 3 | — |
| 02B hosted keyboard, efficient | 3/3 linked | 37.50 s | 27.18% | 4 | 3 | A / 92 |
| 02B hosted keyboard, boosted detour, missed scan and spare mast | 3/3 linked | 38.12 s | 18.06% | 5 | 4 | B / 80 |
| 02B hosted keyboard depletion stress test | Battery depleted | 6.99 s | 0.00% | 4 at failure | 20 | — |
| 02B local keyboard with OpenVINO Vision | 3/3 linked | 38.58 s | 26.91% | 4 | 3 | A / 92 |
| 02B timed terrain-following, efficient four-relay route | 3/3 linked | 35.14 s | 30.42% | 4 | 3 | A / 94 |
| 02B timed terrain-following, boost detour, missed scan and spare mast | 3/3 linked | 34.74 s | 22.00% | 5 | 4 | B / 83 |
| 02B timed terrain-following, alternative five-relay layout | 3/3 linked | 39.18 s | 21.21% | 5 | 3 | B / 82 |
| 02B dispatch sweep and relay advice, one miss per sector | 3/3 linked | 47.04 s | 6.07% | 4 | 6 | B / 79 |

The protected HEAD replay loaded the original source from Git, with the same synthetic keyboard driver and coordinates used for the 02B hosted run. The timed checks use the authoritative mission transactions with separately integrated terrain-following travel. The shorter detour time demonstrates the boost trade-off. AURA relay guidance also completed all six discovery orders in that simulation at 8 m/s, using four relays with 17.30–20.11% battery. The dispatch sweep verifies a complete operation after three misses. It has limited reserve for further detours. [Protected HEAD keyboard replay](../runs/aura-vision/sz-sprint-02b/baseline/report.json) · [Frontend run with route measurements](../runs/aura-vision/sz-sprint-02b/frontend-tests.log)

Hosted Edge completed A and B using keyboard events through the normal action handlers. Scenario C filled all five relay slots, got `NO RELAYS REMAIN`, used G to recover stock, then deliberately drained the battery with 20 scans and boosted flight. The HUD showed the critical warning, and the debrief identified the depletion. Replay after both success and failure restored five relays, zero scans, no discoveries or grade, and essentially full battery. The first sample after takeoff read 99.98% at 0.108 s of hover. Q moved the compass from 000° to 332° and E to 029°. Pause held the mission state. Minimum chase-camera terrain clearance sampled during the efficient route was 1.33 m. The browser recorded zero application console warnings or errors, zero WebGL errors and zero loopback inference requests. [Hosted report](../runs/aura-vision/sz-sprint-02b/hosted/report.json) · [Search](../runs/aura-vision/sz-sprint-02b/hosted/screen-search.png) · [Discovery](../runs/aura-vision/sz-sprint-02b/hosted/screen-distress-discovered.png) · [Efficient debrief](../runs/aura-vision/sz-sprint-02b/hosted/screen-efficient.png) · [Detour debrief](../runs/aura-vision/sz-sprint-02b/hosted/screen-detour.png) · [Depletion debrief](../runs/aura-vision/sz-sprint-02b/hosted/screen-resource-failure.png)

## Matched rendering benchmark

Headless Edge 159, 1280 × 720, DPR 1, RTX 4050 Laptop GPU via ANGLE/D3D11. Used the Sprint 02A matched camera paths and sample lengths. The metric is browser frame interval. The measured 165 Hz cadence bounds the frame-interval comparison. The fixed forest instance fingerprint was stable with all 17 other shadow casters present. Removing undiscovered beacon spheres and using a minimap footprint for the broad sector reduced some submissions. The separate protected-HEAD keyboard replay ran during other verification and had inconsistent cadence. The protected reference below comes from the accepted 02A run at matching cadence. Intel integrated GPU performance is unverified. [Protected benchmark](../runs/aura-vision/sz-sprint-02a/acceptance/report.json) · [Sprint 02B benchmark](../runs/aura-vision/sz-sprint-02b/hosted/benchmark.json)

| Camera path | p95 interval, before → after | p95 calls, before → after | p95 triangles, before → after |
| --- | ---: | ---: | ---: |
| Hover, 180 frames | 6.2 → 6.2 ms | 234 → 234 | 2,135,059 → 2,135,059 |
| Traverse, 240 frames | 6.2 → 6.2 ms | 246 → 246 | 2,211,201 → 2,211,201 |
| Orbit, 240 frames | 6.2 → 6.2 ms | 409 → 406 | 3,128,549 → 3,128,189 |
| Slow pan, 300 frames | 6.2 → 6.2 ms | 247 → 247 | 2,256,359 → 2,256,359 |

## Verification and local OpenVINO

- The complete frontend suite passed 319 tests across 20 files. Focused checks cover the fixed flight clock across 30 and 165 Hz, sub-publication action costs, exact depletion, dispatch sweeps, hidden location isolation, relay terrain and range diagnostics, alternative layouts, replay, stale inference and grading. Standalone TypeScript, the production build and Git diff check passed. The final JavaScript bundle was 1,200.75 kB minified and 349.61 kB gzip. The existing Vite chunk-size advisory remains. There is no lint script. [Frontend test log](../runs/aura-vision/sz-sprint-02b/frontend-tests.log)
- All 28 Python inference tests passed. Local Edge used the provisioned `sz05c5-representative-fp32` model on OpenVINO CPU. The live 1280 × 720 Kelagur scan returned seven building detections in 33.87 ms of reported inference time, with a strongest match of 99.0% confidence. The panel displayed the computed frame region and the captured image with boxes. The local run also reached a successful debrief with clean console and WebGL checks. These detections verify real gameplay RGB and inference integration. Accuracy over the reconstructed world remains unevaluated. [CPU health](../runs/aura-vision/sz-sprint-02b/local/health.json) · [Local browser report](../runs/aura-vision/sz-sprint-02b/local/report.json) · [Detection result](../runs/aura-vision/sz-sprint-02b/local/screen-vision-result.png) · [Captured frame overlay](../runs/aura-vision/sz-sprint-02b/local/screen-vision-snapshot.png)
- During an initial cold-load browser run, the active clock advanced while the terrain load waited. Holding the flight integrator and action input until existing environment readiness resolved the issue. The hosted benchmark began after terrain and vegetation were ready with 100% battery and zero active time. The normal pause and replay controls remain available.
- The uninstrumented production bundle defaulted to hosted mode on a test hostname mapped to the local preview. It accepted a real F distress scan, exposed no debug mission snapshot, and made zero loopback inference requests. The sampled HUD panels stayed within the viewport and separate at 1280 × 720, 1366 × 768 and 1920 × 1080. Console and WebGL checks were clean. [Production smoke report](../runs/aura-vision/sz-sprint-02b/production/report.json) · [1366 × 768](../runs/aura-vision/sz-sprint-02b/production/screen-1366.png) · [1920 × 1080](../runs/aura-vision/sz-sprint-02b/production/screen-1920.png)

## Known limitations

- First-time independent player testing, perceived world scale and settlement separation remain unverified. The original six-scan dispatch run left 6.07% battery. Sprint 02B.1 revised the battery model and recorded new route measurements. [Sprint 02B.1 measurements](SZ-SPRINT-02B.1.md#measured-human-paced-simulations)
- The radio line-of-sight model uses the terrain heightfield and the existing fixed samples. Trees and houses can obscure visual reconnaissance. Vision points to image regions rather than world bearings, and its detections do not change objective state.
- Matched frame timing is from one RTX 4050 system. Intel integrated graphics performance remains unverified.

## Manual operator acceptance

The operator accepted Sprint 02B after the Sprint 02B.1 battery, discovery, Vision and relay-preview corrections. The final record lists nine manual passes. The Sprint 02B measurements above describe the original iteration. [Final manual checks and corrective sprint](SZ-SPRINT-02B.1.md#operator-acceptance)

## Changed files

- Mission and flight — `src/mission.ts`, `src/drone/flight.ts`, `src/App.tsx`.
- Dispatch, tactical guidance and Vision — `src/intelligence.ts`, `src/aura-inference.ts`, `src/ui/{guidance.ts,tactical.ts,Hud.tsx,TacticalMinimap.tsx,NavigationWaypoint.tsx,ScanPanel.tsx,MissionBriefing.tsx}`.
- Debrief — `src/ui/{screen-controller.ts,MissionResults.tsx}`.
- Regression and scenario coverage — `src/{mission.test.ts,feasibility.test.ts,gameplay-balancing.test.ts,training-data.test.ts,world.test.ts}`, `src/test/missionRoutes.ts`, `src/drone/drone.test.ts`, `src/ui/{guidance.test.tsx,hud.test.ts}`.
- Handoff and local evidence — this document and ignored QA files under `runs/aura-vision/sz-sprint-02b/`.
