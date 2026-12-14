# SIGNAL ZERO — System Architecture and Data Flow

**Event:** Game for Good 2026 | **Track:** 3 — Humanity XP: Open Innovation
**Prepared:** 12 December 2026 | **Status:** Architecture baseline; final-build review pending
**Evidence:** Read-only OpenCode audits of `7d68209`, `bf7027c` and latest target `056907d` (12 December 2026). Earlier gameplay was tried on the original build; production Vision acceptance and detector timings were reported at `bf7027c`. Latest frontend tests are developer-documented; production build, browser playthrough, live Vision and clean-PC deployment at `056907d` remain unverified.

## 1. Architecture overview

SIGNAL ZERO is a browser-based 3D drone game combining interactive rendering, authoritative mission and graph rules, deterministic AURA decision support and optional learned building recognition through a separate local Python service. The network engine is a conceptual responsibility within the mission module, not a separate deployed service.

```mermaid
flowchart TD
    P[Player input] --> I[App input boundary and latest flight frame]
    I --> S[ScreenController navigation and debrief]
    I --> M[Authoritative mission store]
    M --> S
    M --> N[Network rules and known-site projection]
    N --> A[Deterministic AURA planner]
    N --> T[Tactical map and placement preview]
    A --> H[HUD and AURA Orb]
    T --> H
    S --> U[Menu briefing pause results]
    M --> W[3D world and mission HUD]
    M --> F{Accepted scan and mission active}
    F --> C[Offscreen chase-camera PNG]
    C --> B[Browser inference client]
    B --> L[Loopback Python service]
    L --> O[OpenVINO CPU detector]
    O --> J[JSON boxes scores timing device]
    J --> V[Advisory scan snapshot panel]
    subgraph Offline[Offline model workflow]
      D[Synthetic building images and labels] --> R[YOLO11n training and evaluation]
      R --> E[FP32 OpenVINO export]
    end
    E -. separately obtained model package .-> O
```

Vision does not write to mission state or relay ranking. The ScreenController manages screen navigation and frozen debriefs; `mission.ts` remains authoritative for gameplay.

## 2. Architectural layers and source modules

| Layer | Main files or technologies | Responsibility |
|---|---|---|
| Application entry | `index.html`, `src/main.tsx` | Browser entry and React mounting |
| Presentation | `src/ui/`, `src/App.tsx`, `src/style.css` | Menu, briefing, tactical HUD, minimap, AURA Orb, scan panel, pause, settings and debrief |
| Screen lifecycle | `src/ui/screen-controller.ts`, `screen-input.ts`, `preferences.ts` | Navigation, frozen debrief, input guards, persisted reduced motion |
| Tactical projections | `src/ui/tactical.ts`, `TacticalMinimap.tsx` | Known-site map, scan coverage and placement preview; read-only |
| Flight and rendering | `src/App.tsx`, Three.js, React Three Fiber, Drei, WebGL | Keyboard-driven movement, camera, terrain, buildings, drone and visual feedback |
| Mission and network rules | `src/mission.ts` | Authoritative mission state, resources, discovery, placement validation and network reachability |
| Decision support | `src/intelligence.ts` | Evaluate candidate relays using shared mission rules and return advice |
| Offline relay research | `src/training-data.ts`, `scripts/generate-training-data.ts`, `data/` | Seeded feasibility simulations, candidate outcomes and pilot reports |
| Synthetic vision research | `src/vision-dataset.ts`, `src/vision-export.ts`, development capture in `src/App.tsx` | Image capture planning, projected labels and dataset archive generation |
| Offline model tools | `ai/training/` | Dataset audit, detector training and evaluation scripts |
| Vision capture and client | CaptureBridge in `src/App.tsx`, `src/aura-inference.ts`, `src/aura-vision.css` | Accepted scan capture, PNG transport, advisory snapshot panel |
| Local service | `ai/inference/local_service.py` | Loopback HTTP readiness and detection |
| Detector | `ai/inference/openvino_detector.py` | CPU inference, preprocessing and postprocessing |
| Export and evaluation | `ai/inference/export_openvino.py`, `parity.py`, `benchmark.py` | Conversion, parity and detector benchmark |
| Deployment | `scripts/*aura*`, `scripts/*signal-zero*`, `scripts/package-openvino-model.ps1` | Windows setup/start/stop and packaging |
| Tooling and verification | Vite, TypeScript, Vitest, Python unittest | Local development, builds and automated test definitions |

## 3. Runtime data flow

1. Keyboard input changes the drone's movement, altitude, heading or boost state. The flight loop updates its position and camera; terrain-relative altitude constraints are applied.
2. Mission actions F/R/G use the latest frame position and authoritative state, not the slower HUD sample. One input boundary guards repeats, focused controls and non-game screens. Battery also changes as a consequence of flight and elapsed time.
3. Mission rules validate actions and update the state. The state store publishes updates through React's `useSyncExternalStore` subscription mechanism.
4. The 3D world and HUD render the resulting state, including discovery markers, communication links, battery, relay inventory and mission progress.
5. Approximately once per second and on relevant mission changes, App requests `getIntelligence` with the mission state and drone position to obtain AURA advice.
6. The player chooses whether to follow the advice, continues exploration and attempts to connect all sites.

An accepted F scan first executes the authoritative proximity-based mission scan; if the mission remains active, the scan count increase triggers optional AURA Vision capture. The current chase camera renders to an offscreen target, excluding the drone, normal HUD and gameplay markers. The browser encodes an in-memory PNG and sends it via `POST http://127.0.0.1:8765/detect`. A resident Python OpenVINO CPU detector returns JSON boxes, scores, timings and device. The browser validates and displays these in an advisory snapshot panel, including structure count, confidence and service latency. Boxes remain on the captured image, not the moving camera. No images are written in the ordinary scan path, and no labels or mission state are sent. Model outputs do not change mission state, discover distress sites, locate survivors or feed into relay ranking.

The service binds to loopback, loads the model once, exposes `GET /health` and allows only four exact development/preview origins: `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173`, `http://127.0.0.1:4173` (the last added at this target). This is a local boundary, not authentication. It limits request/image sizes and returns HTTP 429 when busy. Browser requests are response-validated, overlapping Vision requests are suppressed, and the timeout remains 20 seconds. An accepted scan triggers Vision only if the mission remains active. Launch, restart, menu return and terminal results clear snapshots and abort the browser request; generation checks discard abandoned results before and after detection. Browser abort does not establish server-side cancellation. Service failures leave gameplay and deterministic AURA usable. Latest live service recovery and UI status must be checked on the submission machine.

## 4. Mission state and controls

The mission state contains the information necessary to manage lifecycle, resources, sites and connectivity. The table is a conceptual description; it is not a literal TypeScript interface.

| State category | Behavior at 056907d |
|---|---|
| Lifecycle | Menu → briefing → launch → gameplay ↔ pause → success/failure debrief → replay/menu; ScreenController manages navigation |
| Battery | Initially 100 game units; drains with time, speed and boost |
| Inventory | Initially five deployable relays |
| Sites | Kelagur Village, Relay Site 04 and Ridge Outpost |
| Discovery | F scans for the first undiscovered site within 22 horizontal game units; 1.5 battery units consumed; accepted scan triggers optional Vision |
| Deployment | R requests a ground-snapped relay; a successful placement costs one relay and two battery units |
| Recovery | G within 5 horizontal units and 1.1–24 m AGL; returns one inventory, no battery refund; six active seconds for fresh confirmation when disconnecting known connected site |
| Scan history | Last 128 accepted centers, including negative scans |
| Connectivity | Explicit node kinds: only base/deployed relays forward; known-site projections for tactical UI |
| Success | All three sites discovered and connected to base |

Flight controls: W/A/S/D for movement, Space/Ctrl for altitude, Q/E for yaw and Shift for boost. R deploys, G retrieves, F scans and Esc navigates/pauses. Pause freezes the canvas render loop and flight; focus loss or tab hide pauses play. Canvas exists only during gameplay/pause. Debrief is frozen on terminal state; replay resets. Distances and resources are simulation parameters.

## 5. Communication network algorithm

The network is represented conceptually as a graph of a base, placed relays and authored sites. Candidate edges require a maximum 48-unit three-dimensional separation and sampled terrain line of sight. Graph traversal establishes which nodes are reachable from the base. The network is reevaluated using the shared mission rules as placements change.

```mermaid
flowchart TD
    R[Player requests relay placement] --> V{Placement valid?}
    V -->|No| X[Reject and provide feedback]
    V -->|Yes| D[Add relay and consume resources]
    D --> E[Evaluate range and terrain visibility]
    E --> G[Determine graph reachability from base]
    G --> U[Update connection state and visuals]
    U --> C{All sites discovered and connected?}
    C -->|Yes| S[Mission complete]
    C -->|No| P[Continue mission]
```

A valid placement need not create a useful link immediately. The connection model is a simplified game representation; it does not simulate actual RF propagation, interference, antenna characteristics or throughput.

**Forwarding and visibility:** The earlier `relay-site-04` prefix issue is fixed using explicit node kinds; only base and deployed relays can forward. On recovery, network reachability is recalculated; cumulative placement IDs avoid live ID reuse. If a known connected settlement would disconnect, a fresh G within six active seconds is required (auto-repeat cannot confirm; pause/reset clears confirmation). Known-only projections filter AURA observations, minimap, previews and 3D links. Faint undiscovered locators and a hidden DOM snapshot still expose positions/links; complete concealment is not established.

## 6. AURA decision-support architecture

At `056907d`, deterministic AURA evaluates 225 coarse positions (15 × 15), refines up to eight seeds with up to 200 further evaluations, and evaluates legal placement, base reachability, range and sampled terrain clearance. Up to 16 finalists receive eight first-placement offset probes at ±2 m. Ranking prioritizes estimated affordability, newly connected known targets, tolerance passes, then score and deterministic coordinate tie-breaks. Up to five recommendations are returned. If no immediate connecting candidate exists and inventory/nominal deployment costs permit, AURA evaluates up to 1,800 first/second pairs and may recommend an intermediate relay. It does not trigger lookahead merely because immediate candidates are estimated unaffordable. The player places both manually; advice is recomputed after the first.

Battery estimation includes sampled terrain-following travel, horizontal/vertical time, baseline and movement drain, two seconds per placement, deployment costs and a safety allowance (greater of 0.35 battery units per deployment or 25% of travel energy). This is not a flight-path or battery guarantee. An 11 × 11 exploration-sector search uses accepted scan circles, player position and unknown-objective count, not hidden site coordinates. At zero inventory AURA suggests nearby physical retrieval, but does not optimize which relay to recover. Advice updates about once per second and on relevant mission changes. Finite search/probes can miss valid plans; in a two-step tolerance probe the second site stays fixed and its legality is not fully revalidated for every perturbed first site. No optimality or continuous tolerance guarantee is established. Vision predictions remain separate from relay advice.

```mermaid
flowchart TD
    M[Known mission state and latest drone position] --> C[225 coarse candidates and refinement]
    C --> L[Legal placement and base reachability]
    L --> Q{Immediate connection available}
    Q -->|Yes| T[Terrain margin and offset probes]
    Q -->|No and resources permit| F[Bounded two-step search]
    F --> T
    T --> R[Rank affordability connections tolerance and score]
    R --> H[HUD advice and warnings]
    M --> X[Scan coverage exploration and retrieval advice]
    X --> H
    H --> P[Player acts manually]
    P --> M
```

## 7. Offline research and live vision pipeline

### 7.1 Relay-policy feasibility experiment

The seeded simulator explores copied mission states and evaluates candidate placements with rollouts of up to three placements. The checked-in report records 30 valid scenarios from 100 attempts, 150 candidate examples, one top-choice disagreement and zero meaningful gains over the heuristic. The pilot recommended not training a relay policy on this dataset. These results are simulator evidence, not trained-model accuracy.

### 7.2 AURA Vision synthetic dataset workflow

```mermaid
flowchart TD
    W[Authored 3D world] --> C[Development-only recon camera]
    C --> P[Rendered PNG images]
    C --> L[Geometry-projected YOLO labels]
    P --> Z[Dataset ZIP and manifest]
    L --> Z
    Z --> A[Python dataset audit]
    A --> T[YOLO11n training script]
    T --> E[Checkpoint evaluation script]
```

The default design specifies 100 images at 640 × 640 pixels, a 70/20/10 train/validation/test split and one class, building. Labels are generated from projected geometry and sampled visibility rather than manual annotation or exact pixel masks. Images vary camera poses and lighting within the same authored world. The later milestone documents an accepted checkpoint and validation parity. Raw evaluation metrics and the model artifact are not tracked.

### 7.3 Live Intel OpenVINO architecture

The isolated export environment uses Ultralytics 8.3.0 and OpenVINO 2024.6.0. Deployment uses OpenVINO 2026.5.1, NumPy 2.4.6 and Pillow 10.4.0. Static FP32 input `[1,3,640,640]`, output `[1,5,8400]`, batch one, external NMS. Native runtime does not depend on PyTorch or Ultralytics. The detector letterboxes RGB, normalizes to NCHW, compiles for CPU with latency hint and one stream, decodes and filters output, applies NMS and maps boxes to source pixels.

```mermaid
flowchart LR
    F[Accepted scan and mission active] --> C[Offscreen render and PNG]
    C --> P[POST /detect]
    P --> I[Letterbox and FP32 NCHW]
    I --> O[OpenVINO CPU]
    O --> N[Decode filter NMS]
    N --> J[JSON source pixel boxes]
    J --> S[Snapshot panel]
    P -. failure or timeout .-> X[Normal gameplay continues]
```

The service binds to loopback, loads the model once, exposes `GET /health` and allows only four exact development/preview origins: `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173`, `http://127.0.0.1:4173` (the last added at this target). This is a local boundary, not authentication. It limits request/image sizes and returns HTTP 429 when busy. Browser requests are response-validated, overlapping Vision requests are suppressed, and the timeout remains 20 seconds. An accepted scan triggers Vision only if the mission remains active. Launch, restart, menu return and terminal results clear snapshots and abort the browser request; generation checks discard abandoned results before and after detection. Browser abort does not establish server-side cancellation. Service failures leave gameplay and deterministic AURA usable. Latest live service recovery and UI status must be checked on the submission machine.

The accepted checkpoint is documented at `runs/aura-vision/pilot-seed-422/weights/best.pt` (Ultralytics 8.3.0, PyTorch 2.5.1+cpu); the checkpoint, XML/BIN and raw evaluation reports are not tracked. The distribution directory contains a README only. The approved frozen package must be obtained separately after checking model/weight redistribution licensing or agreeing an approved acquisition route. Raw evaluation JSON, accepted-run training configuration and held-out results remain missing. Do not infer the training seed from the checkpoint directory name. A clean clone cannot reproduce the AI demonstration unaided.

## 8. Testing and verification boundaries

Historical developer-reported Vision acceptance at `bf7027c`: SZ-02C.6 reports export, cross-version smoke, real-image inference, 17/17 focused tests, parity and CPU benchmark; SZ-02C.7B reports sequential requests and production CORS; SZ-02C.7C–.8 reports production scans, aligned stationary snapshot boxes, empty scans, restart clearing, service recovery and Python regressions. Duplicate export controls were removed. These are not rerun results for `056907d`.

| Latest milestone | Developer-documented frontend results |
|---|---|
| SZ-03A.3 | 63 tests / 7 files (25 new presentation checks) |
| SZ-03A.4 | 99 tests / 8 files (screen, input, preferences and stale-Vision coverage) |
| SZ-03B.2 | 156 tests / 10 files (57 new cases); runner duration 1.43 s |

Scripted feasibility: three real-terrain layouts completed via mission transactions. One two-relay layout at X/Z (8, −8) and (0, 12) completed with 87.6586% battery in 28.0101 s on the scripted route; 625/625 sampled integer-grid ±2 m perturbations succeeded (alternative 325/625). All six discovery orders completed with two AURA-selected relays in scripted trials. Controlled `getIntelligence` P95 was 7.153 ms with all objectives known and 12.809 ms with four relays. These are not human flight times, browser frame timings, proof of minimum relay count or continuous tolerance guarantees.

Explicit node kinds fix the Relay Site 04 transit bug in source, with regression coverage. AURA observations, placement preview, minimap and 3D links filter hidden settlements. Faint undiscovered world locators and a visually hidden DOM snapshot containing all positions/links remain; do not claim complete information concealment. Production build was blocked before execution in the latest milestone, and browser acceptance/live Vision were not revalidated. Test 1280×720, 1366×768 and 1920×1080, input focus, pause/replay, retrieval confirmation, panel overlap, service failure/recovery and full scan-to-panel latency. Obtain approved model artifact and verify fresh-PC deployment.

| Area | Required independent verification |
|---|---|
| Flight and mission | Controls, complete/fail, pause/restart, battery and relay resources |
| Network and AURA | Range, terrain, Relay Site 04, discovered-state handling and guidance |
| Vision | Positive and empty scan, stationary snapshot, busy/error and restart behavior |
| Deployment | Manifest, approved package, clean-PC setup, preview and service health |
| Performance | CPU timings and full browser scan-to-panel latency; retain logs |
| Final build | Build and test logs, full demo and shutdown |

On an eligible Windows x64 PC with Python 3.11 x64 and py.exe, Node/npm, PowerShell and the approved frozen model package in `distribution/aura-vision-openvino/pilot-seed-422-clean/`, the documented deployment sequence is:

```powershell
.\scripts\setup-aura-windows.ps1
.\scripts\start-signal-zero.ps1
# Open http://localhost:4173 and perform an accepted F scan.
.\scripts\stop-signal-zero.ps1
```

Setup checks manifest hashes and installs runtime dependencies; start runs `npm ci`, builds and starts the local service and preview. These commands were not executed in any audit. Coordinate with developers before running them; the Git repository alone lacks the model artifact. Confirm the actual URL, service health and both ports released after shutdown.

Do not execute the feasibility generator on the research branch: it rewrites tracked pilot JSON files.

## 9. Evidence pointers

The following baseline source locations refer to `7d68209`; incremental paths below refer to `bf7027c`. Later line numbers may differ. This document has not independently inspected the game source.

- `src/App.tsx:32–80, 123–170, 187–222, 233–318` — world, flight, HUD and capture.
- `src/mission.ts:14–40, 44–125` — state, placement, network, lifecycle and resources.
- `src/intelligence.ts:16–71` — candidate ranking and observation rules.
- `docs/SZ-02C.2.md:3–46`, `data/sz-02c2-report.json:1–27` — relay-policy pilot.
- `docs/SZ-02C.3.md:44–58`, `docs/SZ-02C.4.md:5–55` — vision capture and dataset design.
- `docs/SZ-02C.5.md:3–26, 58–68`, `ai/training/train.py:55–135`, `ai/training/evaluate.py:92–219` — detector workflow.
- `ai/README.md:1–16`, `ai/benchmarks/openvino_smoke.py:56–115` — standalone benchmark.
- [Project Documentation](06_Project_Documentation.md) — broader project scope and technical context.

Additional evidence: `src/App.tsx:181–202,273,302–307,406`, `src/aura-inference.ts:1–48`, `ai/inference/local_service.py:15–17,45–118,126–141`, `ai/inference/openvino_detector.py:45–69,104–159,164–242`, `docs/SZ-02C.6.md` through `SZ-02C.8.md`, `distribution/aura-vision-openvino/README.md`.

Latest evidence at `056907d`: `src/ui/screen-controller.ts:3–43`, `src/ui/screen-input.ts:4–13`, `src/App.tsx:290–386,485–522`, `src/mission.ts:14–170`, `src/intelligence.ts:18–189`, `ai/inference/local_service.py:15–22`, `docs/SZ-03A.3.md`, `SZ-03A.4.md`, `SZ-03B.2.md`.

## 10. Final architecture update checklist

- [ ] Identify the final game commit and inspect changes since `056907d`.
- [ ] Update runtime modules, game mechanics, control mappings and mission parameters.
- [ ] Verify current AURA logic and address any remaining limitations in documentation.
- [x] Inspect live inference integration at `bf7027c` and latest lifecycle changes at `056907d`.
- [ ] Independently exercise it on the submission hardware.
- [x] Document audited inference interface and developer-reported CPU device.
- [ ] Verify approved model package and fresh-PC deployment.
- [ ] Insert validated model and benchmark results in the AI documentation.
- [ ] Record automated test and gameplay results, including hardware and build details.
- [ ] Export a simplified architecture diagram suitable for the presentation.
- [ ] Review all technical claims with the development team before submission.
