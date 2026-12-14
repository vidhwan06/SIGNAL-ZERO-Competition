# SIGNAL ZERO — Project Documentation

**Full title:** SIGNAL ZERO — Beyond the Last Tower
**Tagline:** When the world loses its voice, you become its connection.
**Event:** Game for Good 2026 | **Track:** 3 — Humanity XP: Open Innovation
**Prepared:** 12 December 2026 | **Status:** Working draft, not final submission
**Technical baseline:** Read-only OpenCode audits of `7d68209`, `bf7027c` and latest target `056907d` (12 December 2026). Earlier gameplay was tried on the original build; production Vision acceptance and detector timings were reported at `bf7027c`. Latest frontend tests are developer-documented; production build, browser playthrough, live Vision and clean-PC deployment at `056907d` remain unverified.

## 1. Abstract

SIGNAL ZERO — Beyond the Last Tower is a browser-based 3D humanitarian exploration and network-strategy game designed to illustrate the importance of restoring communications after disasters. Set in a fictional mountainous region, the game places the player in control of a drone tasked with discovering isolated sites and establishing communication paths to a base station. Players navigate terrain, manage finite battery capacity and deploy a limited number of relays while considering communication range and terrain obstruction. AURA, an explainable decision-support component, evaluates candidate relay positions and offers recommendations without removing player agency.

The game now integrates learned building recognition through AURA Vision, an optional local OpenVINO CPU service invoked by accepted scans. Production inference is developer-reported as working at `bf7027c`; the detector is unchanged at `056907d` but has not been revalidated in the latest build. Tactical screens, relay recovery, scan coverage and refined, resource-aware AURA planning are now implemented in source; relay guidance remains deterministic and independent of Vision. SIGNAL ZERO aims to promote awareness of infrastructure resilience and resource-aware decision-making through interactive gameplay. Its intended educational outcomes have not yet been measured, and it is not an operational disaster-response tool.

## 2. Background and problem statement

Disasters can damage telecommunications infrastructure, disrupt power and transmission links, and isolate affected communities. Loss of connectivity can impede the exchange of information needed for emergency coordination. Mountainous terrain introduces additional challenges for communication links. Temporary networks and alternative connectivity methods can support recovery, as documented in the institutional sources collected in [Social Impact Research](02_Social_Impact_Research.md).

SIGNAL ZERO addresses the educational challenge of making these issues understandable and engaging through a simplified interactive scenario. The central problem is how a player can reconnect isolated locations using limited resources while navigating a terrain-constrained environment. The game models selected connectivity concepts rather than reproducing real radio propagation or emergency operations.

## 3. Aim and objectives

**Aim:** Create an engaging humanitarian game in which communication restoration is a core gameplay objective, supported by transparent computational decision assistance.

- Provide a navigable 3D drone environment and a clear communication-restoration mission.
- Represent communication links using range, terrain visibility and network reachability.
- Encourage strategic relay placement under battery and equipment constraints.
- Offer explainable AURA recommendations while preserving player control.
- Provide optional learned building recognition through synthetic data and local OpenVINO inference, and validate deployment and educational use.
- Communicate the importance of disaster connectivity and resilient infrastructure.
- Deliver a stable, demonstrable game with accurate technical documentation and reproducible evidence for completed features.

## 4. Scope and target audience

The current audited implementation is a single-mission desktop browser game aimed at hackathon judges, students and general players interested in humanitarian technology and strategy games. The audited game includes one authored low-poly terrain, three isolated sites, drone flight, scanning, relay placement, mission state transitions, a tactical HUD, minimap, relay recovery, AURA Orb, scan panel, menu, briefing, pause, persisted reduce-motion setting and frozen debrief. The cinematic design is static scenery and UI motion, not animated cutscenes.

The project does not currently substantiate a full campaign, operational rescue services, real-world RF sensing, calibrated disaster simulation, or autonomous drone flight. Earlier concepts such as supply delivery, survivor identification and extreme weather should not be presented as implemented unless subsequent builds verify them.

## 5. Proposed solution and gameplay

Silent Valley is a single mission: discover and connect Kelagur Village, Relay Site 04 and Ridge Outpost to base before battery depletion. The player can reuse relays but must consider the connectivity consequences of recovery.

### 5.1 Player journey and gameplay loop

1. Main menu → mission briefing → launch a fresh operation.
2. Fly, inspect the tactical minimap and scan. Accepted scans record coverage, even when nothing is discovered; optional Vision recognizes rendered buildings.
3. Examine deterministic AURA advice, estimated costs, search sectors and placement preview.
4. Deploy relays to connect sites. Recover relays when useful; confirm a recovery that would disconnect a known connected site.
5. Discover and connect all three settlements or fail on battery depletion. Empty relay inventory alone is not failure.
6. Review a frozen success/failure debrief, including deployed relays, total deployments and recoveries; replay or return to menu.

### 5.2 Controls

| Input | Action |
|---|---|
| W/A/S/D | Fly relative to heading |
| Space / Ctrl | Climb / descend |
| Q/E | Yaw |
| Shift | Boost |
| F | Proximity scan; optional Vision if mission remains active |
| R | Deploy relay |
| G | Recover nearby relay; fresh press confirms disconnection warning |
| Esc | Pause/resume/back or close modal as appropriate |

Pause freezes flight, camera and rotors. Loss of focus or tab visibility pauses active play. Restart/menu return require confirmation. Settings currently only persist reduced interface motion; no audio, graphics or sensitivity controls are implemented.

### 5.3 Mission parameters

| Parameter | Value / behavior |
|---|---|
| Map | One deterministic 180 × 180 game-unit environment |
| Target speeds | 8 sideways / 7 vertical / 10 forward; boost ×1.85 |
| Flight altitude | 1.1–48 m AGL (simulation units) |
| Battery | 100 initial; time/movement/boost coefficients 0.09 / 0.006 / 0.16 |
| Inventory | Five starting relays |
| Scan | 22 horizontal units; 1.5 battery; at most one new site; last 128 accepted centers |
| Deployment | 2 battery and one relay; ground snapped; 1.1–24 m AGL; ±89 X/Z bounds; minimum spacing 5 |
| Recovery | Nearest relay within 5 horizontal units; 1.1–24 m AGL; returns one relay, no battery refund |
| Recovery confirmation | Fresh G press within six active seconds if a known connected settlement would disconnect; cleared by pause/reset |
| Network | 48-unit 3D range, sampled line of sight; only base/deployed relays forward |
| Outcome | All three discovered and connected / battery depletion failure |

Flight/battery numerical settings were not retuned in this delta. Placement bounds do not limit flight. Values are simulation parameters, not real radio or battery specifications.

## 6. Methodology

### 6.1 World and flight

The 3D scene is rendered with Three.js and React Three Fiber. It includes terrain, vegetation, a river, fog, sky, houses and beacons. Keyboard input and frame updates drive smoothed drone motion, altitude limits, camera following, tilt and rotor animation.

### 6.2 Communication-network simulation

Mission state tracks the base, sites, deployed relays, resources and discovery status. Candidate communication links are evaluated against a distance threshold and sampled terrain line of sight. Graph reachability determines which sites have a continuous path to the base. Deployment also checks available resources, mission state, spacing, height and bounds. A placed relay is not guaranteed to restore a useful connection. Only base and deployed relays forward traffic; authored settlements are terminal nodes. Recovery recalculates reachability immediately while preserving discoveries, and uses cumulative deployment IDs to prevent collisions. Actions use latest-frame position, not slower HUD samples.

### 6.3 AURA decision assistance

At `056907d`, deterministic AURA evaluates 225 coarse positions (15 × 15), refines up to eight seeds with up to 200 further evaluations, and evaluates legal placement, base reachability, range and sampled terrain clearance. Up to 16 finalists receive eight first-placement offset probes at ±2 m. Ranking prioritizes estimated affordability, newly connected known targets, tolerance passes, then score and deterministic coordinate tie-breaks. Up to five recommendations are returned. If no immediate connecting candidate exists and inventory/nominal deployment costs permit, AURA evaluates up to 1,800 first/second pairs and may recommend an intermediate relay. It does not trigger lookahead merely because immediate candidates are estimated unaffordable. The player places both manually; advice is recomputed after the first.

Battery estimation includes sampled terrain-following travel, horizontal/vertical time, baseline and movement drain, two seconds per placement, deployment costs and a safety allowance (greater of 0.35 battery units per deployment or 25% of travel energy). This is not a flight-path or battery guarantee. An 11 × 11 exploration-sector search uses accepted scan circles, player position and unknown-objective count, not hidden site coordinates. At zero inventory AURA suggests nearby physical retrieval, but does not optimize which relay to recover. Advice updates about once per second and on relevant mission changes. Finite search/probes can miss valid plans; in a two-step tolerance probe the second site stays fixed and its legality is not fully revalidated for every perturbed first site. No optimality or continuous tolerance guarantee is established. Vision predictions remain separate from relay advice.

### 6.4 AI research and live AURA Vision

- Relay-policy feasibility: the offline pilot found no meaningful gains and recommended against training on those scenarios.
- AURA Vision: a one-class YOLO11n detector trained on synthetic game imagery is documented as converted to OpenVINO FP32 and connected to gameplay. The prior MLP smoke test is historical and not evidence of detector acceleration.

An accepted F scan first executes the authoritative proximity-based mission scan; if the mission remains active, the scan count increase triggers optional AURA Vision capture. The current chase camera renders to an offscreen target, excluding the drone, normal HUD and gameplay markers. The browser encodes an in-memory PNG and sends it via `POST http://127.0.0.1:8765/detect`. A resident Python OpenVINO CPU detector returns JSON boxes, scores, timings and device. The browser validates and displays these in an advisory snapshot panel, including structure count, confidence and service latency. Boxes remain on the captured image, not the moving camera. No images are written in the ordinary scan path, and no labels or mission state are sent. Model outputs do not change mission state, discover distress sites, locate survivors or feed into relay ranking.

The accepted checkpoint is documented at `runs/aura-vision/pilot-seed-422/weights/best.pt` (Ultralytics 8.3.0, PyTorch 2.5.1+cpu); the checkpoint, XML/BIN and raw evaluation reports are not tracked. The distribution directory contains a README only. The approved frozen package must be obtained separately after checking model/weight redistribution licensing or agreeing an approved acquisition route. Raw evaluation JSON, accepted-run training configuration and held-out results remain missing. Do not infer the training seed from the checkpoint directory name. A clean clone cannot reproduce the AI demonstration unaided.

## 7. System architecture overview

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

## 8. Technology stack

| Layer | Technology |
|---|---|
| Client | React 18, TypeScript/TSX, CSS |
| 3D rendering | Three.js, WebGL, React Three Fiber, Drei |
| Build | Vite 6, npm, TypeScript compiler |
| Game logic | TypeScript mission store, geometry checks, graph reachability, deterministic candidate ranking |
| Dataset export | Browser rendering and fflate ZIP generation |
| Offline vision research | Python 3.11, Ultralytics YOLO11n, PyTorch, torchvision |
| Local inference | Python 3.11, OpenVINO 2026.5.1, NumPy 2.4.6, Pillow 10.4.0; CPU |
| Model export | Ultralytics 8.3.0, isolated OpenVINO 2024.6.0 |
| Automated testing | Vitest, Python unittest |
| Collaboration | Git, GitHub |

## 9. Implementation status at commit `056907d`

| Feature | Evidence status |
|---|---|
| Flight, mission, scanning, battery and network | Implemented; older build played by research lead |
| Rule-based AURA | Refined search, terrain-aware cost, two-step fallback, tolerance and exploration advice implemented |
| Tactical UI and screen lifecycle | Implemented; latest browser QA pending |
| Relay recovery and scan coverage | Implemented; regression and scripted feasibility documented |
| Synthetic capture and relay-policy pilot | Implemented; pilot results documented |
| YOLO11n trained detector | Checkpoint documented; artifact and raw metrics absent |
| OpenVINO export and CPU inference | Implemented; developer validation reported |
| Live scan integration and snapshot HUD | Implemented; earlier production acceptance developer-reported, latest live acceptance pending |
| Windows deployment tooling | Implemented; clean-PC acceptance pending |
| Final submission build | Not yet independently verified |

| Developer-reported result | Value |
|---|---:|
| Hardware / execution device | Intel Core i7-13650HX / CPU |
| Frozen XML + BIN | 10,748,623 bytes |
| Model compilation | 203.46 ms |
| Isolated inference mean / P95 | 16.71 / 22.84 ms |
| Isolated end-to-end mean / P95 | 24.89 / 30.27 ms |
| Warm-ups / timed batch-one calls | 20 / 200 |
| Matched / unmatched predictions | 29 / 0 |
| Mean matched-box IoU | 0.9999996588076301 |
| Maximum absolute confidence difference | 0.0000017881393432617188 |
| One production gameplay detector call | 75.20 ms |

Source: incremental audit of `docs/SZ-02C.6.md:7–30,77–83`, `docs/SZ-02C.8.md:3–18` and `ai/inference/local_service.py:90–114`. These are historical operator-reported results from `bf7027c`; the detector/runtime are unchanged at `056907d`, but timings were not rerun. Raw logs and benchmark JSON are not tracked. Parity measures prediction agreement, not speedup. No comparable PyTorch latency or sustained throughput is available. The gameplay service detector timing includes preprocessing and postprocessing, excludes browser capture/encoding and HTTP round trip, and is not comparable to model-only inference.

## 10. Social impact and sustainability

The intended learning outcomes are awareness of communication outages, infrastructure resilience, network redundancy and resource constraints. The game concept aligns with SDG 9 (Industry, Innovation and Infrastructure) and SDG 11 (Sustainable Cities and Communities), especially the resilience and disaster-related targets discussed in [Social Impact Research](02_Social_Impact_Research.md). This mapping is conceptual, not proof of achieved UN targets.

Originality is based on drone exploration, communication network restoration, constrained resources, recoverable relays that can break existing links, and explainable terrain-aware guidance. The related game comparison and its limitations are recorded in [Competitor Analysis](03_Competitor_Analysis.md) and [Originality Analysis](04_Originality_Analysis.md). No claim of global first-of-its-kind status is made.

## 11. Testing and expected outcomes

The expected deliverable is a stable, playable humanitarian communication-restoration game with a coherent mission, usable controls, meaningful resource trade-offs and understandable guidance. Detailed testing should cover:

- Mission start, pause, resume, success, failure and restart.
- Flight controls, altitude boundaries, battery depletion and resource consumption.
- Scan and deployment validity, connectivity range, terrain obstruction and graph reachability.
- AURA guidance consistency, discovered-site filtering and misleading recommendations.
- Browser compatibility, production build and demo-device performance.
- Dataset archive integrity, model evaluation, local inference and Intel hardware evidence if included in the final build.

Historical developer-reported Vision acceptance at `bf7027c`: SZ-02C.6 reports export, cross-version smoke, real-image inference, 17/17 focused tests, parity and CPU benchmark; SZ-02C.7B reports sequential requests and production CORS; SZ-02C.7C–.8 reports production scans, aligned stationary snapshot boxes, empty scans, restart clearing, service recovery and Python regressions. Duplicate export controls were removed. These are not rerun results for `056907d`.

| Latest milestone | Developer-documented frontend results |
|---|---|
| SZ-03A.3 | 63 tests / 7 files (25 new presentation checks) |
| SZ-03A.4 | 99 tests / 8 files (screen, input, preferences and stale-Vision coverage) |
| SZ-03B.2 | 156 tests / 10 files (57 new cases); runner duration 1.43 s |

Scripted feasibility: three real-terrain layouts completed via mission transactions. One two-relay layout at X/Z (8, −8) and (0, 12) completed with 87.6586% battery in 28.0101 s on the scripted route; 625/625 sampled integer-grid ±2 m perturbations succeeded (alternative 325/625). All six discovery orders completed with two AURA-selected relays in scripted trials. Controlled `getIntelligence` P95 was 7.153 ms with all objectives known and 12.809 ms with four relays. These are not human flight times, browser frame timings, proof of minimum relay count or continuous tolerance guarantees.

Explicit node kinds fix the Relay Site 04 transit bug in source, with regression coverage. AURA observations, placement preview, minimap and 3D links filter hidden settlements. Faint undiscovered world locators and a visually hidden DOM snapshot containing all positions/links remain; do not claim complete information concealment. Production build was blocked before execution in the latest milestone, and browser acceptance/live Vision were not revalidated. Test 1280×720, 1366×768 and 1920×1080, input focus, pause/replay, retrieval confirmation, panel overlap, service failure/recovery and full scan-to-panel latency. Obtain approved model artifact and verify fresh-PC deployment.

On an eligible Windows x64 PC with Python 3.11 x64 and py.exe, Node/npm, PowerShell and the approved frozen model package in `distribution/aura-vision-openvino/pilot-seed-422-clean/`, the documented deployment sequence is:

```powershell
.\scripts\setup-aura-windows.ps1
.\scripts\start-signal-zero.ps1
# Open http://localhost:4173 and perform an accepted F scan.
.\scripts\stop-signal-zero.ps1
```

Setup checks manifest hashes and installs runtime dependencies; start runs `npm ci`, builds and starts the local service and preview. These commands were not executed in any audit. Coordinate with developers before running them; the Git repository alone lacks the model artifact. Confirm the actual URL, service health and both ports released after shutdown.

An educational evaluation could use a small voluntary pre/post questionnaire on communication restoration and resource trade-offs. No learner study has been conducted or verified for this draft.

## 12. Limitations and future work

- The baseline uses a single authored world and simplified, game-unit communication links.
- Mission discovery remains proximity-based; optional building recognition is separate and is not real RF or distress detection.
- AURA uses sampled terrain and energy estimates, with finite refinement and two-step fallback; it can miss feasible plans and does not guarantee affordability or optimality.
- The initial vision dataset design uses 100 images from the same environment and approximate visibility labels; generalization is unproven.
- Production inference and detector timings are developer-reported; held-out accuracy, comparable speedups, energy savings and fresh-PC reproducibility are unverified.
- Final game scope, eligibility, licenses, delivery format and organizer requirements need confirmation.

Future work may include broader vision validation, broader missions and environments, improved guidance and a measured educational evaluation. These are possible directions, not commitments or completed features.

## 13. Final submission update checklist

- [ ] Record the exact final game commit and playable build location.
- [ ] Confirm final implemented features, controls, mission parameters and screenshots.
- [x] Update architecture to match audited `056907d` runtime components.
- [ ] Recheck architecture against final submission commit.
- [ ] Obtain approved model package, actual training and evaluation JSON, raw benchmarks and device details.
- [ ] Independently verify OpenVINO on the demo PC; distinguish detector and scan-to-panel timings.
- [ ] Add detailed gameplay and build test results, including unresolved defects.
- [ ] Confirm team details, asset/model licenses, hardware eligibility and organizer submission rules.
- [ ] Remove unimplemented concepts from final feature claims; review presentation and demo for consistency.

## 14. Evidence and references

Internal sources: [Competition Requirements](01_Competition_Requirements.md), [Social Impact Research](02_Social_Impact_Research.md), [Competitor Analysis](03_Competitor_Analysis.md), [Originality Analysis](04_Originality_Analysis.md), [Competition Strategy](05_Competition_Strategy.md), and the supplied read-only OpenCode audits of `7d68209`, `bf7027c` and `056907d` (12 December 2026).

Baseline repository evidence identified by that audit: `src/App.tsx`, `src/mission.ts`, `src/intelligence.ts`, `src/vision-dataset.ts`, `src/vision-export.ts`, `src/training-data.ts`, `package.json`, `data/sz-02c2-report.json`, `docs/SZ-02C.2.md` through `docs/SZ-02C.5.md`, `ai/README.md`, `ai/training/`, and `ai/benchmarks/openvino_smoke.py`. These paths describe the audited snapshot; recheck them against the final source.

Institutional research sources and public links are retained in [Social Impact Research](02_Social_Impact_Research.md). Competitor sources are retained in [Competitor Analysis](03_Competitor_Analysis.md).

Incremental evidence (reported by audit): `docs/SZ-02C.6.md` through `SZ-02C.8.md`, `src/App.tsx`, `src/aura-inference.ts`, `src/aura-vision.css`, `ai/inference/`, `distribution/aura-vision-openvino/README.md`, Windows scripts under `scripts/`. Snapshot: https://github.com/vidhwan06/SIGNAL-ZERO/tree/bf7027c. See [AI documentation](08_AI_OpenVINO_Documentation.md).

Latest evidence: `docs/SZ-03A.3.md`, `SZ-03A.4.md`, `SZ-03B.2.md`, `src/mission.ts:14–170`, `src/intelligence.ts:18–189`, `src/App.tsx:290–386,485–522`, `src/ui/`, `src/feasibility.test.ts`, `src/gameplay-balancing.test.ts`. Snapshot: https://github.com/vidhwan06/SIGNAL-ZERO/tree/056907d.

**Research synchronization note:** Documents 01–05 were merged at an earlier baseline and remain unchanged in this package. At final review, refresh 01 compliance evidence (eligibility remains unresolved), 02 educational framing (relay reuse, not measured impact), 03 SIGNAL ZERO comparison row, 04 differentiators and 05 demo/readiness gates. Use briefing → negative scan → discovery → AURA explanation → relay/recovery warning → reconnect → debrief, with an optional verified Vision snapshot and no-service fallback.
