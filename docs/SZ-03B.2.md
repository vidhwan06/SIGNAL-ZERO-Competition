# SZ-03B.2 — Competition-ready gameplay balancing and AURA

## 1. Outcome and scope

Implemented approved Option B: correct terminal-settlement networking, robust deterministic relay advice, conservative battery estimates, physical relay retrieval, accepted scan history and approximate exploration guidance, contextual Vision advice, and inventory recovery feedback.

**156 tests pass across 10 files: all 99 previous tests retained, plus 57 new tests.** Production-module tests complete all three requested layouts after the forwarding correction. The robust two-relay layout passes 625/625 independent integer-grid perturbations within ±2 m per axis.

**Build unverified:** `npm run build` was attempted and blocked by configuration/execution policy before execution. No alternate invocation or policy bypass was attempted. **Browser acceptance unverified:** no browser automation tool was available. No human playtest, browser FPS improvement, deployment, commit or push is claimed.

Inspected the repository, `docs/SZ-03A.4.md`, `docs/SZ-03A.3.md`, `docs/SZ-02C.2.md`, `docs/SZ-02C.8.md`, and the available temporary local audit runner/README outside the repository. There was no tracked SZ-03B.1 report under `docs/`. The temporary README explicitly says its production-module audit had not executed; its simulation results were treated as hypotheses, not test evidence. The repository was clean at initial inspection.

No changes to terrain, settlements, environment/drone geometry, approved numerical gameplay configuration, models, Python service, inference contract, CORS, dependencies or deployment configuration. Flight speed literals were extracted into a shared `FLIGHT` constant with identical values. No additional mission or difficulty preset.

## 2. Files created and modified

Created:

- `src/feasibility.test.ts` — imported-production feasibility, placement perturbations, discovery-order rollouts and timing measurements.
- `src/gameplay-balancing.test.ts` — networking/privacy, ranking/planning/energy, retrieval, exploration, lifecycle and Vision-independent completion regressions.
- `docs/SZ-03B.2.md` — this report.

Modified:

- `src/mission.ts` — typed forwarding, retrieval transactions/confirmation, unique deployment identities and deployment count, accepted scan history, shared unchanged flight values.
- `src/intelligence.ts` — safe observations, bounded/refined ranking, path margins, placement-tolerance probes, two-step fallback, energy estimates, exploration and recovery advice.
- `src/App.tsx` — G action, scan-history refresh, visible-only 3D links, unchanged speeds from shared constants, current-frame position ref for physical actions.
- `src/aura-inference.ts` — pure returned-detection investigation advice; transport and inference gate unchanged.
- `src/training-data.ts` — compatibility with new mission fields/unique IDs and corrected estimator; deployed-identity counting replaces prefix counting. No dataset regeneration or training.
- `src/ui/Hud.tsx` — retrieval hint, estimated-affordability wording, measured recommendation explanation and exploration text; next deployment number uses total actions.
- `src/ui/TacticalMinimap.tsx` — approximate accepted scan circles and an explicitly approximate search-sector marker.
- `src/ui/tactical.ts` — unique preview identity and known-only network preview.
- `src/ui/ScanPanel.tsx` — contextual frame-based investigative suggestion.
- `src/ui/ScreenPrimitives.tsx`, `src/ui/MissionBriefing.tsx`, `src/ui/screen-input.ts` — G reference/briefing and existing repeat/focus/screen boundary.
- `src/ui/screen-controller.ts`, `src/ui/MissionResults.tsx` — accurate current-relay versus cumulative-deployment metrics; success requires discovery as well as connectivity.
- `src/ui/screens.test.tsx` — one existing expected label updated from “Relays deployed” to “Relays currently deployed”. No previous test removed or weakened.

The accepted UI structure, geometry and stylesheets are preserved. Additions use existing HUD, minimap, controls, briefing and results components.

## 3. Network correctness and hidden-information isolation

`NetworkNode.kind` is explicitly `base`, `relay` or `settlement`. Only base and relay nodes enter the forwarding queue; identifiers do not grant forwarding. Generic graph tests cover misleading settlement IDs (`relay-site-04`, `relay-1`, ordinary text) and real relays without a `relay-` prefix.

The actual `(12, -12)` counterexample now leaves the relay and Kelagur unreachable; reachable RELAY SITE 04 cannot forward to that relay. Authoritative range, antenna height, terrain sampler, LOS clearance, sample count and physical-link calculation remain unchanged.

Observations whitelist the actual base ID, deployed relay IDs and discovered settlement IDs. Connected IDs are also discovery-filtered. Recommendation calculations receive only discovered disconnected objectives, not the authored hidden village list. Terminal nodes cannot provide transit paths. Observation, recommendations and exploration are invariant when hidden IDs, names, coordinates and hidden connected flags change. A regression additionally compares all recommendation terrain-query arguments across that change.

The minimap, placement preview and 3D link overlay use known/deployed identities. Existing physical building geometry remains visible as before; it is not automatically identified or discovered.

## 4. Production-module feasibility results

`src/feasibility.test.ts` imports the actual mission, terrain, network, placement, scan, tick, recommendation and debrief modules. No manually transcribed rule implementation is used.

For each nominal layout: launch active; travel from base to the listed relay sites in order; deploy legally at 2 m AGL; then visit/scan the three configured settlements in configuration order. Ground-following travel is sampled at ≤0.25 m and charged through `tickMission` at 8 m/s unboosted, with legal tick sizes and a 0.1 s hover flush per leg. All three tests end with real `completed` state, three discoveries, three connections, three accepted scans and a successful authoritative debrief.

| Requested layout (X, Z) | Currently deployed | Battery remaining | Mission elapsed |
| --- | ---: | ---: | ---: |
| (8, -13.5), (-19.5, -7.5), (0, 21.5) | 3 | 84.6643% | 35.2500 s |
| (8, -8), (0, 12) | 2 | 87.6586% | 28.0101 s |
| (8, -13.5), (0, 21.5) | 2 | 87.1651% | 31.5859 s |

These are scripted legal-position routes with actual battery/time transactions, **not full flight-controller replays or human completion times**. They do not include human navigation/decision time, actual acceleration/yaw control, camera handling or inference latency.

All six discovered-settlement orders also complete through actual scans, AURA-selected deployments and charged travel, using two relays in these scripted runs. Remaining battery spans 86.8035–87.6960%; elapsed spans 27.7395–34.2064 s. This is regression evidence for those routes, not a general player success-rate or minimum-relay claim.

No contradiction was found for the three proposed nominal layouts or the robust layout's ±2 m simulation hypothesis. The old greedy audit layout `(12, -24), (0, 36)` does **not** connect all settlements under corrected production semantics; a regression records this. Its former success depended on the forwarding bug, as the temporary README already warned. Production behavior is authoritative.

Successful fixture coordinates appear in tests/report only, not as hardcoded recommendation answers or hidden objective markers. No global optimality claim.

## 5. AURA ranking and limited planning

- Existing deterministic 15×15 coarse grid (225 points, 12 m spacing).
- Refine up to eight promising seeds with 5×5 offsets at 2 m spacing between coarse points: at most 200 additional evaluations, with duplicate suppression and legal placement checks.
- Candidates must attach to the reachable forwarding network and benefit a discovered disconnected objective.
- Score known connections, computed terrain-clearance and range margins on verified base paths, and estimated energy. Path evaluation never forwards through settlements.
- Up to 16 finalists receive eight independent first-placement offset probes at ±2 m per axis. Each probe rechecks placement legality, base reachability and target connectivity.
- Final priority: estimated affordability, connected known-objective count, tolerance passes, margin/energy score, deterministic coordinates. Thus small travel savings do not outrank better sampled tolerance.
- At most five recommendations. Explanations state actual target counts/names, measured path margins and passed probe counts. Margin calculations use the same LOS sample positions as production networking, not continuous-terrain guarantees.

If no immediate candidate exists, inventory permits two deployments and nominal deployment costs fit, examine at most eight reachable first sites against the 225 coarse second sites (≤1,800 pairs). Return an intermediate only when the nominal second placement is legal and a verified full network path reaches a known objective. The estimate includes both legs and both deployment costs. Guidance explicitly calls this an intermediate two-placement plan; both actions remain manual and advice is recomputed after deployment. A synthetic, already-discovered distant objective regression exercises this path, including inventory and battery gating. It is not another playable mission.

Limitations: two steps only; second sites remain coarse; tolerance probes vary the first site while holding the planned second site fixed. The search can miss valid off-grid/deeper plans. “No verified plan found” is not “mission impossible.” No exhaustive fine world search or optimizer runs during gameplay.

## 6. Placement robustness measurements

For both requested two-relay layouts, independently perturb X and Z of **each** relay by every integer offset in the stated interval. Every case uses production terrain, placement validation at 2 m AGL, duplicate/range rules and terminal-node networking.

| Layout | Independent ±1 m grid | Independent ±2 m grid |
| --- | ---: | ---: |
| Robust (8, -8), (0, 12) | 81/81 (100%) | 625/625 (100%) |
| Alternative (8, -13.5), (0, 21.5) | 45/81 (55.56%) | 325/625 (52%) |

Four independent extreme ±2 m combinations and one ±0.5 m combination for the robust layout additionally complete actual deploy/discover transactions. The nominal three-relay solution completes as above; no exhaustive three-relay perturbation sweep was performed. These finite samples do not guarantee continuous placement tolerance or robustness beyond the tested area.

## 7. Battery estimates

Actual battery consumption code and rates are unchanged. Recommendation energy now includes:

1. A sampled unboosted route, following terrain with a nominal 2 m ground buffer between endpoints.
2. Horizontal travel time at the actual 8 m/s sideways reference speed, plus vertical time at the actual 7 m/s vertical reference speed.
3. Two seconds per placement for alignment/acceleration/hover allowance.
4. Baseline drain × estimated duration, plus movement drain × sampled 3D route length.
5. Actual 2% cost for every planned deployment; no scan cost for already-discovered objectives.
6. Safety allowance: max(0.35% per deployment, 25% of estimated travel energy).

Terrain spacing is ≤2 m for in-bounds endpoint routes, capped at 128 segments per leg to bound work if the drone flies far outside the deployment zone. This is a heuristic route estimate, not collision/path planning or a guarantee; boosts, detours and prolonged hovering can consume more. The HUD says “Estimated affordable guidance” and retains the explicit warning that feasibility is not guaranteed. The legacy `feasible` field now means estimated affordability only; actual deployment still uses the authoritative current-state validator.

The discovered-objective 2.1% battery regression returns no estimated-affordable recommendation/objective. A flat 8 m example demonstrates the defect independently: distance-only deployment cost is 2.048%, but even ideal unboosted travel plus baseline drain and deployment costs 2.138%, before the new safety allowance. Low battery is never described as guaranteed sufficient.

## 8. Physical relay retrieval

- **G** retrieves the nearest deployed relay within **5 m horizontal distance**, inclusive.
- Drone must be within the existing **1.1–24 m AGL** legal deployment altitude, inclusive; only active missions allow retrieval.
- Distance ties use ascending deterministic identifier comparison.
- Restore exactly one inventory unit, never above five; no battery refund. Reject invalid/duplicate attempts without publishing any changed mission state.
- Recompute links/reachability immediately; preserve discovery even if a settlement loses connectivity.
- Before disconnecting a currently connected discovered settlement, identify affected known names and require a second G press within six active seconds. First action changes no mission state. Keyboard auto-repeat/focus/non-game-screen guards prevent held keys from confirming. Pause, restart, deployment, invalid retrieval, changed relay identity/topology or a changed affected set invalidate/revalidate the confirmation.
- Retrieval, deployment and scanning use the current-frame drone-position ref, not the HUD's slower telemetry sample. No flight physics or geometry changed; this adds no per-frame search or React state update.
- Briefing, controls reference and existing HUD hints include G. R still deploys only at the drone; no remote retrieval, teleportation or automatic placement.

Relay IDs are based on cumulative accepted deployment actions, not the current array length, avoiding collisions after retrieving a middle relay. Inventory plus active relay count remains five through reuse. Results label `relays.length` **“Relays currently deployed”**, separately reporting cumulative deployment actions and retrieval count. Frozen result values remain derived from the mission store; success additionally requires every settlement discovered and connected.

## 9. Exploration and exhausted inventory

Accepted positive and negative scans record actual horizontal centers. Rejected/inactive/invalid scans record nothing. History resets with the authoritative mission reset used by restart/replay/menu return, and retains at most 128 centers. Current battery/scan cost already limits normal no-movement scans to 66.

Exploration evaluates a fixed 11×11 sector grid inside world bounds, sampling up to nine points across each actual 22 m scan footprint. It avoids centers near prior accepted scans and prefers sectors with substantial sampled unsearched area, balanced against travel distance. It uses scan history, player position, bounds and unknown-objective **count**, never hidden locations or identities. Accepted scan circles and a dashed proposed sector appear on the existing minimap; AURA text explicitly describes approximate coverage, not a confirmed objective or exact absence map.

A negative scan records its coverage and tells the player to consult underexplored-sector guidance rather than merely failing. Suggestions update on accepted scans and the existing periodic refresh. The configured scan radius, cost and one-new-settlement discovery rule are unchanged. Coverage sampling is approximate and intentionally makes no exact explored-percentage claim; an extremely thoroughly scanned history can yield no candidate sector.

At zero inventory, no deployment recommendation is returned. AURA explains nearby G retrieval/no refund, lists only discovered disconnected settlements, and continues exploration guidance when unknown settlements remain. Zero inventory alone never fails the mission. Actual exhausted-inventory/retrieval/redeployment transitions are covered.

## 10. Vision integration and hosted/local compatibility

Deterministic mission intelligence remains entirely independent of Vision. On actual returned `building`/`structure` detections, the Vision panel suggests reviewing the **captured frame**, investigating visually and using F nearby to check for distress. It explicitly does not infer world coordinates, settlement identity, distress or survivors. It does not create discoveries, links or objectives.

No fabricated/offline detections. Original model, service endpoint/contract, loopback-only architecture, request timeout, scan gate, capture snapshots, genuine confidence/latency/execution-device reporting and offline fallback remain intact. Live local inference and Python service tests were not rerun in this session.

Hosted/static frontend: flight, distress scans, recommendations, exploration, retrieval, connectivity and completion require no Python service or successful Vision request. A regression completes the real two-relay mission while every injected optional inference request fails, preserves the exact mission state across those failures, and never receives a fabricated result. Distress scanning executes before the optional asynchronous request in the existing application path.

Local: existing OpenVINO CPU service and allowed loopback browser origins remain unchanged. No cloud backend, database, authentication or paid dependency was added. No architectural change requiring a Vercel server/runtime was introduced. Future static deployment can build the existing Vite frontend; absent/blocked loopback requests are optional failure paths. Hosted-origin local inference/CORS behavior and hosted-versus-local capability presentation remain for the separate deployment milestone; no origins were broadened or services deployed here.

## 11. Bounded computation and measurements

Preserved the existing one-second intelligence refresh plus relevant structural changes; accepted scan-history changes now trigger refresh too. No recommendation/planning search runs per animation frame. Existing current-position network preview remains memoized; scan-map contours remain static. Path-edge margins are computed once per candidate edge, not repeatedly during path relaxation.

Hard bounds: 225 coarse sites + ≤200 refinements; optional ≤1,800 two-step pairs; ≤16×8 final tolerance probes; at most two estimated legs of ≤128 terrain segments; exploration 121 sectors × ≤9 samples × ≤128 history entries. Candidate/finalist/scan history storage is bounded. No persistent search cache can leak across restart.

Measured with `performance.now()` around **`getIntelligence`**, including observation/exploration as applicable, one warm-up then 20 calls per controlled state. Median averages the two middle samples; P95 is nearest-rank sample 19/20. Recorded from the final 21:30:11 Vitest run on the existing Windows development host, alongside the other tests:

| State | Median ms | P95 ms | Max ms |
| --- | ---: | ---: | ---: |
| Unsearched | 0.198 | 0.425 | 0.538 |
| One known objective | 2.053 | 3.577 | 5.140 |
| All known objectives | 5.528 | 7.153 | 7.474 |
| All known, 2.1% battery | 2.981 | 4.140 | 4.817 |
| All known, zero inventory | 0.002 | 0.005 | 0.008 |
| Four existing relays | 11.392 | 12.809 | 13.307 |
| Synthetic known-objective two-step fallback | 3.023 | 3.875 | 4.148 |

These are Node/Vitest computation measurements, not browser frame-time/FPS or a comparative speedup. Warm-up, JIT and concurrent test scheduling affect timings. CPU identity was not independently reverified: its shell query was policy-blocked. Earlier `SZ-02C.8` operator evidence identifies an Intel i7-13650HX; that is prior evidence, not a new measurement. Browser responsiveness still needs operator acceptance.

## 12. Regression/build verification

- `npm test -- --run`: **156 passed, 10 files**, final runner duration **1.43 s**. Previous 99 tests retained; only the required current-relay result-label expectation changed.
- `npm run build`: **attempted, blocked by policy**, not executed. TypeScript production checking and Vite bundling are not verified by the transpile-based test suite.
- `git diff --check`: passed for tracked changes; Git emitted only LF-to-CRLF conversion notices. New files were also checked for trailing whitespace.
- No dependency installation, model training, dataset regeneration, service modification, deployment, commit or push.

New coverage includes explicit/misleading node kinds; hidden identifier/location/query isolation; three actual-terrain layouts; integer/fractional robustness; all six AURA discovery orders; bounded two-step intermediate plans; zero-inventory recovery; duration/vertical/terrain/safety energy estimates and 2.1% affordability; route sampling bounds; legal/edge/out-of-range/altitude/nonfinite retrieval; deterministic nearest/ties; duplicate prevention and reuse conservation; immediate network/discovery semantics; consequential confirmation/repeat/expiry/pause/terminal protections; scan history, bounds and approximate privacy-safe exploration; restart/replay isolation; cumulative versus current metrics; correct Vision advice and mission success with failed Vision; unchanged approved configuration.

## 13. Browser acceptance

**Not performed.** No available browser automation interface; static React render tests are not browser acceptance. No human playtest occurred.

Operator checks still required at 1280×720, 1366×768 and 1920×1080 after an authorized production build:

- [ ] Flight/control fidelity and accurate physical 5 m retrieval using real drone position.
- [ ] Release/press G confirmation, held-key rejection, expiry, pause/restart and terminal protection.
- [ ] Immediate disconnection/reconnection, discovery persistence and inventory/results accuracy through relay reuse.
- [ ] Recommendation/advisory scrolling, added G hint, scan circles/search sector and briefing/results text without overlap or clipping.
- [ ] Positive/negative distress scans with local service stopped; full completion without Vision.
- [ ] Genuine local CPU detections, captured-frame-only advice, latency/device/confidence, offline/recovery and restart cancellation.
- [ ] No hidden objective markers or new browser console errors; measure actual frame responsiveness.

## 14. Known limitations / deferred work

- Build, browser visual/input acceptance and live local inference reacceptance remain outstanding for policy/tool reasons.
- Nominal and perturbed layouts prove those production-rule cases only. No continuous/global minimum, exhaustive world feasibility proof, automatic flight or human performance claim.
- Planning is bounded to two placements only when direct known-target advice fails; it is not a globally optimized inventory policy. Coarse second sites and finite finalist/tolerance probes can miss better plans.
- Energy is deliberately cautious but not guaranteed; no full flight-controller/collision/return-route/boost model. Scans for already-known objectives are not charged in recommendation estimates.
- Scan coverage is approximate and bounded, not an exact absence map. Vision has no gameplay world-coordinate projection and never discovers settlements.
- Hosted deployment and capability presentation remain separate work; existing model-distribution licensing caveats in `SZ-02C.8` were not changed or resolved.

## 15. Time, tokens and stop boundary

Exact full-session elapsed time and token usage were not reliably exposed by the harness; unavailable, not estimated. The 1.43 s above is only the final test-run duration, not implementation time.

SZ-03B.2 implementation is complete subject to the explicit build/browser acceptance gaps. No later milestone, actual deployment, automatic commit or push was undertaken. **Stop here and await operator approval.**
