# SIGNAL ZERO · Sprint 02B.1

**Accepted by the operator.** Final acceptance covers Sprint 02B and the Sprint 02B.1 corrections.

## Operator finding

The initial Sprint 02B operator session failed manual acceptance after automated verification passed. At **1:49**, the operator was hovering at **17 m AGL** with **16% battery**, **0/3 discoveries**, **0/3 restored settlements** and **3/5 relays in inventory**. The HUD showed **3.5%** per scan and **4.5%** to deploy. Local OpenVINO showed **Service unavailable / Failed to fetch**, while deterministic AURA guidance continued. The preceding 37.50 s keyboard fixture finished with 27.18% battery and four relays. The fixture used predefined waypoints.

## Root causes and changes

- The old model charged 1.19 battery points per second at 10 m/s and 0.14 points per second at hover. Base draw alone cost about 15.26 points by 1:49. At least two deployments cost a further 9 points. The operator evidence cannot separate the remaining expenditure into distance, boost, scans and any retrievals. A retrieval already returned the mast without spending or refunding charge, but each placement after retrieval cost another 4.5 points. Reducing the price per action keeps deliberate recovery viable.
- The original search ring had a 30 m radius and its center was outside the 22 m scan range of its distress source. At launch, the world indicator could say just a few metres to the area. Arrival required the player to infer an extra leg and identify roofs from the chase camera. The scan itself uses horizontal distance, so 17 m AGL and camera occlusion did not cause a correctly positioned radio scan to fail. The HUD also showed a green relay placement card during search, even when the player had no known recipient for a relay path.
- The active development listener was on port 5173, the recorded launcher PIDs were stale, and the expected OpenVINO health endpoint on port 8765 did not respond during preflight. This is consistent with a frontend running alone. The original browser made a single health check and surfaced the transport error. A CORS rejection from an unsupported frontend origin can look the same in a browser, so the operator screenshot alone cannot establish the historical cause.

### Battery

| Charge or flight behavior | Sprint 02B | Sprint 02B.1 |
| --- | ---: | ---: |
| Battery at launch | 100% | 100% |
| Base draw, points per active second | 0.14 | 0.04 |
| Motion draw, points per metre at controller velocity | 0.105 | 0.033 |
| Boost surcharge, points per second of boosted translation | 0.75 | 0.38 |
| Accepted radio scan, including a miss | 3.50 | 0.75 |
| Accepted relay placement | 4.50 | 1.50 |
| Retrieval charge and refund | 0 | 0 |
| Cruise at 10 m/s, points per second | 1.19 | 0.37 |
| Sustained forward boost at 18.5 m/s, points per second | 2.8325 | 1.0305 |

Thirty seconds at hover now costs **1.2 points**. A 30 m detour at 10 m/s costs about **1.11 points**. Constant 10 m/s cruise, three scans and four deployments allow about **4:08** of flight at cruise speed. More time is available when the operator stops to read. Boost still costs about 50% more per metre at sustained forward speed. The active-time clock, 120 Hz flight step, charge settlement before actions, low-battery warnings and pause handling retain their normal behavior. The existing debrief uses battery reserve and deployments as before. With the new reserve, players who finish above the grading cap can share the same grade even if their flight times differ.

### Discovery and HUD

- Each named dispatch uses a scan approach on its side of the terrain, offset about 15.6–16.6 m from its source. Getting within 5 m of the marked approach works from any side at the existing 22 m horizontal scan range. Exact distress beacons and links are revealed only on discovery. The marker shows distance to scanning and changes to **SCAN HERE · F**. An early missed scan leaves the same approach available. After an early miss or 30 s without discovery, the objective explicitly explains how to follow the arrow and scan through visual occlusion.
- The objective and first-flight lesson share the next action. The live relay placement panel is available throughout active flight, including the initial search. The panel reports placement validity, base reachability, uplink distance, terrain obstruction and how many discovered settlements the placement could restore. The minimap shows the uplink preview for valid placements. The HUD highlights R only for a verified useful placement. Premature deployment remains possible and spends its normal charge. Feedback tells the operator to scan before spending another mast. Isolated relays remain recoverable with G.
- Vision shows a small independent status during search. The existing image preview, actual timings, detections and confidence remain available when the service returns results. In-flight radio scans work during an outage without trying to upload a frame to an endpoint already known to be offline. The client checks local health every five seconds and offers **Retry Vision connection**. A new mission or in-flight image inference takes precedence over older health responses.

## Windows launch and recovery

From the repository root in PowerShell with the provisioned local model and dependencies, run:

```powershell
.\scripts\start-signal-zero.ps1
```

Open `http://127.0.0.1:4173/?runtime=local`. The command validates the pinned model bundle, builds the game preview if needed, checks both endpoints, and prints their status. For Vite development with live reload, use `.\scripts\start-signal-zero.ps1 -Development` and open `http://127.0.0.1:5173/?runtime=local`. If port 5173 already has a manually started Vite server, the default launcher on 4173 can start the same Vision service for both allowed origins. The launcher reports unrelated port conflicts and leaves the existing listeners in place.

| Component | Local configuration |
| --- | --- |
| Python executable | `.venv-aura\Scripts\python.exe` |
| Service entry | `ai/inference/local_service.py` |
| Approved model | `runs/aura-vision-openvino/sz05c5-representative-fp32` |
| API / health | `POST http://127.0.0.1:8765/detect` and `GET http://127.0.0.1:8765/health` |
| Allowed frontend origins | `http://localhost:4173`, `http://127.0.0.1:4173`, `http://localhost:5173`, `http://127.0.0.1:5173` |
| Frontend mode | `?runtime=local` on loopback for the local demo; public production defaults to hosted |
| Launcher logs | `runs/aura-vision/local-launcher/` |

Rerun the same launcher command to reuse a healthy session or replace its missing Vision process. `.\scripts\stop-signal-zero.ps1 -VisionOnly` stops the managed service while leaving the game open. Run the launcher again, wait for **Ready to scan** or select **Retry Vision connection**, then press F for a new frame. `.\scripts\stop-signal-zero.ps1` stops the managed session. Setup and provisioning commands remain in [SZ-05C.7.md](SZ-05C.7.md).

## Measured human-paced simulations

These scenarios use scripted controls and simulated travel. The final manual results are recorded in the operator acceptance section.

| Scenario | Active duration | Battery | Discoveries / links | Relay and scan use |
| --- | ---: | ---: | ---: | --- |
| Efficient keyboard run in Edge | 37.62 s | 77.96% | 3/3 and 3/3 | Four relays, three scans, A / 100 |
| Beginner-paced keyboard run in Edge | 215.18 s | 64.27% | 3/3 and 3/3 | Five relays, six scans including three misses, A / 94 |
| Beginner-paced terrain simulation | 226.53 s | 68.85% | 3/3 and 3/3 | Four relays, six scans including three misses |
| Isolated relay recovery in Edge | 7.53 s | 95.62% after recovery | 0/3 and 0/3 | One deployment, one retrieval, all five slots restored |
| Isolated relay recovery simulation | 12.10 s | 95.24% after recovery | 0/3 and 0/3 | One deployment, one retrieval, all five slots restored |
| Sustained inefficient flight | 238.81 s | 0.00% | 0/3 and 0/3 | Six empty scans, depletion debrief |

The beginner simulation cruised at **6 m/s**. Before the three sectors it waited **60 / 12 / 12 s**, took an early miss near **(−12,−9), (23,−23), (−6,48)**, and allowed **28 / 8 / 9 s** for inspection. It paused at hover for **14 / 7 / 5 s** after the discoveries and **3 s per deployment** to read the uplink. The 167 s of scheduled hover delays were charged normally. Discovery occurred at **95.91 s / 93.14%**, **149.49 s / 84.77%**, and **213.32 s / 71.89%**. A separate test found every distress source at the farthest edge of its marked circle from **17 m AGL**. The depletion case cruised for 228 s, taking six empty scans, and then held boosted translation for 10.81 s until failure. [Frontend route and test evidence](../runs/aura-vision/sz-sprint-02b1/frontend-tests.log)

The keyboard driver used the same hover waits and detour coordinates, flew with normal keys, searched at **17 m AGL** and followed live scan and relay advice. It added 3 s before each of five deployments, for **170 s** of scheduled hovering. The first discovery was at **93.89 s / 93.02%**, the second at **144.52 s / 84.15%**, and the third at **197.08 s / 70.99%**. The next two masts restored the final link. The isolated-placement scenario separately flew to **(−60, −37)**, confirmed isolation, then recovered the mast with G. [Browser report](../runs/aura-vision/sz-sprint-02b1/hosted/report.json) · [First scan cue](../runs/aura-vision/sz-sprint-02b1/hosted/screen-beginner-ready-to-scan.png) · [Beginner debrief](../runs/aura-vision/sz-sprint-02b1/hosted/screen-beginner-debrief.png) · [Isolated relay](../runs/aura-vision/sz-sprint-02b1/hosted/screen-isolated-relay.png)

## Verification

The linked browser captures and run logs are local evidence stored in the ignored `runs/aura-vision/` directory.

- Before the relay preview follow-up, **323 frontend tests** across 20 files and **28 Python inference tests** passed. Standalone TypeScript, the production build and Git diff checks passed. The existing Vite chunk-size advisory remains. [Initial frontend test log](../runs/aura-vision/sz-sprint-02b1/frontend-tests.log)
- The launcher started port 4173 and OpenVINO CPU on port 8765. Running it again reused both processes. The browser then received **seven live building detections in 41.63 ms** reported inference time. `-VisionOnly` stopped inference while the existing game process remained up. An F scan still registered on the radio and sent no image request. Rerunning the launcher started a fresh inference process with the same model, and the original browser tab received **six live detections in 51.68 ms** after recovery. The allowed `http://127.0.0.1:5173` origin received HTTP 200 with its CORS header. An unsupported HTTPS test origin received HTTP 403. [Startup and recovery report](../runs/aura-vision/sz-sprint-02b1/service/report.json) · [Offline radio scan](../runs/aura-vision/sz-sprint-02b1/service/offline-radio.png) · [Recovered detections](../runs/aura-vision/sz-sprint-02b1/service/recovered-detection.png)
- The successful launch used the production preview. The `-Development` check reported the existing port 5173 listener without starting a duplicate. The managed verification preview and service were stopped after testing, and the original Vite listener remained active.
- The original production smoke used hosted mode on a locally mapped test hostname, accepted a distress scan and made **zero loopback requests**. The gameplay runs had zero WebGL errors and zero application console warnings. Q and E took the compass from 000° to 332° and 029°. Pause and replay checks passed. [Original production smoke](../runs/aura-vision/sz-sprint-02b1/production/report.json)
- The matched 720p benchmark on the RTX 4050 Laptop GPU via ANGLE/D3D11 measured **6.2 ms p95** on the orbit, hover, traverse and slow pan, matching Sprint 02B. Orbit submitted **406 p95 draw calls** and **3,128,189 p95 triangles**. The forest instance fingerprint was stable. These are browser frame intervals at 165 Hz cadence. [Matched benchmark](../runs/aura-vision/sz-sprint-02b1/hosted/benchmark.json)

### Relay preview follow-up

All **78 focused HUD and guidance tests**, standalone TypeScript verification and the production build passed. The HUD tests check pre-discovery base reachability and the minimap uplink, terrain blockage versus range, altitude rejection, and predicted restoration of a discovered settlement. The placement validator and radio calculations are shared with the existing deployment and guidance logic.

In the production browser smoke test, the panel and minimap uplink appeared at **0/3 discovered**. Climbing above the deployment limit changed the panel to **invalid deployment height** during that same search. The HUD fit at 1280 × 720, 1366 × 768 and 1920 × 1080. Console, WebGL and hosted loopback checks were clean. [Browser report](../runs/aura-vision/sz-sprint-02b1-relay-preview/production/report.json) · [Planning before discovery](../runs/aura-vision/sz-sprint-02b1-relay-preview/production/screen-1280.png) · [Invalid height feedback](../runs/aura-vision/sz-sprint-02b1-relay-preview/production/screen-invalid-height.png)

The pre-commit rerun passed **326 frontend tests** across 20 files and **28 Python inference tests**. Standalone TypeScript, the production build and Git diff checks passed. The unified Windows launcher, shutdown script and shared process helper passed PowerShell parsing. [Final frontend test log](../runs/aura-vision/sz-sprint-02b1-acceptance/frontend-tests.log)

## Known limitations

- First-time independent player testing, perceived world scale and settlement separation remain unverified.
- Local Vision still depends on the supplied Windows Python environment, the approved model files, a working loopback service and an allowed browser origin. The hosted mission uses the deterministic radio and relay systems. The trained model does not recognize distress or determine mission outcomes.
- Intel integrated GPU performance remains unverified.

## Operator acceptance

The operator recorded these nine passes for the accepted Sprint 02B and Sprint 02B.1 implementation.

| Manual check | Result |
| --- | --- |
| AURA Vision returns live detections. | Pass |
| Relay placement panel is visible from the beginning. | Pass |
| Placement validity updates while flying. | Pass |
| Search and scan guidance is understandable. | Pass |
| Battery lasts sufficiently long. | Pass |
| All three settlements can be connected. | Pass |
| Gameplay feels engaging. | Pass |
| Game runs smoothly. | Pass |
| Debrief and replay work correctly. | Pass |
