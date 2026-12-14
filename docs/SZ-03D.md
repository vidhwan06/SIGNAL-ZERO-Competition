# SZ-03D — Player onboarding and mission guidance

## Outcome and boundaries

Implemented lightweight, in-mission first-flight guidance, contextual next actions, and visual AURA navigation. No separate tutorial, automatic flight, automatic deployment, dependency, mission, or inference changes were added. The accepted AETHER interface, keyboard controls, and existing menu structure are retained.

`src/mission.ts` and `src/intelligence.ts` are unchanged. Terrain/settlement positions, inventory, communication range, battery rules, scan rules, physics, network semantics, retrieval confirmation, and success conditions are unchanged. This milestone addresses comprehension, not a claim of mathematical infeasibility.

No deployment, commit, or push was performed. The public deployment has not received these changes. Awaiting operator acceptance.

## Briefing and onboarding flow

The briefing presents three actions: explore and scan, deploy relays to connect settlements to base, and restore all three settlements. It explicitly distinguishes discovery from restored communication.

First-flight help is embedded in the objective card; it does not pause gameplay or consume additional resources:

1. **Move:** WASD movement and Q/E turning; progresses after actual horizontal displacement of at least 3 m.
2. **Follow exploration guidance:** follow the suggested search marker. Arrival is measured from the actual waypoint, not elapsed time.
3. **Distress scan:** F scans the area. Only an accepted mission scan advances the scan milestone. An empty accepted scan continues exploration rather than pretending a settlement was found.
4. **Restore communication:** explain that discovery is not connectivity; follow relay guidance and inspect the base-path preview. Progress records successful deployments, not keypresses or rejected attempts.
5. **Connect to base:** explain intermediate relays and require an actual newly connected discovered settlement for the connectivity milestone. The core flow finishes after movement, scanning, deployment, and connectivity, or authoritative mission completion.

Altitude instructions appear when deployment/retrieval requires descent or ascent. Recovery instructions appear contextually; retrieval is not a mandatory exercise that forces players to dismantle a good network. Successful actions taken out of order are retained.

- **Skip guidance** hides onboarding without disabling normal objectives or navigation.
- Skipped/completed status is stored under `signal-zero.onboarding.v1`; experienced players are not repeatedly interrupted.
- **Pause → Replay onboarding** resumes the current mission with fresh action baselines, without resetting resources or discovery.
- Mission restart/result replay resets mission-local milestones and navigation; skipped/completed preference remains respected.
- Denied storage does not break gameplay. Suppression still works for the current app session, but cannot survive a page reload when persistence is denied.

## Dynamic objectives and deployment feedback

`deriveGuidance` supplies a shared player-safe result to the objective card, AURA panel, minimap, and world navigation:

- Travel to an actual suggested search area; prompt F on arrival only if scanning is available.
- Explain discovered-but-disconnected settlements and travel to a real verified relay recommendation.
- Prompt descent/ascent or repositioning when placement is invalid.
- Prompt R only after the existing validator allows deployment and the live network calculation verifies useful connectivity. A verified two-step plan is rechecked with its first relay at the **drone's actual position**, not simply near the suggested site.
- Recognize a useful strategic placement away from the recommended marker.
- Continue searching after known connectivity is restored.
- Handle exhausted inventory, insufficient battery, lack of an affordable verified plan, and terminal/paused states without issuing unavailable action prompts.

The placement instrument continues to report validator rejection, valid-but-isolated placement, base reachability, terrain obstruction, and the number of **discovered** settlements restored by a hypothetical placement. Scan/deployment feedback now describes actual connectivity changes after the successful action. Marker proximity never guarantees a link.

Recovery uses known-network removal calculations to prefer relays on which no connected, discovered settlement currently depends. It does not claim such a relay can never be useful later. G guidance respects nearest-relay selection, range, altitude, and inventory space. Existing release-and-press-again disconnection confirmation and no-battery-refund rules remain authoritative.

## Navigation guidance behavior

- A single active world target limits clutter: search area, relay zone, or recovery relay.
- Search coordinates come from AURA's existing coverage-based exploration recommendation, **not hidden settlement coordinates**.
- Relay coordinates come from the existing recommendation engine; no optimal placements are hardcoded.
- A ground ring shows the suggested area; a camera-projected label shows the target and horizontal distance in metres.
- A directional arrow replaces the diamond when the target is behind the camera or outside the unobstructed central flight corridor. Labels are kept away from peripheral HUD instruments where practical.
- The minimap highlights the same coordinate and draws a guidance line from the drone. This line is navigation guidance, not a communication link.
- Search arrival radius is 6 m; relay-zone display/arrival radius is 2 m. Neither changes scan radius, placement validation, or network rules.
- World guidance meshes are excluded from Vision/dataset captures, like existing advisory markers.
- Discovery, topology, inventory, scan-history, and mission-status changes invalidate cached guidance immediately. Old markers are suppressed until current recommendations arrive. Travel affordability is re-estimated from current position/battery, and candidate paths are revalidated.
- Unknown settlement identities, coordinates, and links are excluded from previews, recovery decisions, and guidance output. Hidden-coordinate mutation tests verify independence.

## Hosted and local Vision presentation

Hosted Vision has one concise optional-capability explanation instead of repeated “local demonstration only” notices. The panel distinguishes real local OpenVINO structure recognition from deterministic AURA tactical guidance and explains that flight, distress scanning, and relays work without Vision.

Local captured-frame review, actual detections, confidence, execution devices, latency, unavailable-service behavior, and inference cancellation are preserved. No fabricated detections or new inference requests were introduced. Hosted/local runtime capability resolution is unchanged.

## Files modified

Added:

- `src/ui/guidance.ts` — shared state-derived objective/navigation/recovery logic and recommendation freshness checks.
- `src/ui/onboarding.ts` — action milestones, lesson selection, persistence helpers.
- `src/ui/OnboardingPanel.tsx` — embedded lesson and skip control.
- `src/ui/navigation.ts` — camera projection and directional-indicator geometry.
- `src/ui/NavigationWaypoint.tsx` — world ring, label, distance, and arrow.
- `src/ui/guidance.test.tsx` — 47 focused regressions.
- `docs/SZ-03D.md` — this report.

Updated:

- `src/App.tsx` — lifecycle integration, replay/skip, shared guidance, world marker, and connectivity-aware feedback.
- `src/ui/Hud.tsx` — contextual objective, onboarding, recovery hints, current recommendations, expandable technical details.
- `src/ui/MissionBriefing.tsx` — three-action briefing and discovery/connectivity distinction.
- `src/ui/PauseMenu.tsx` — replay onboarding action.
- `src/ui/ScanPanel.tsx` — concise hosted capability presentation.
- `src/ui/TacticalMinimap.tsx` — shared active waypoint highlight.
- `src/ui/tactical.ts` — read-only placement preview uses the authoritative active mission terrain, including alternate test terrain.
- `src/ui/hud.css` — existing design tokens for onboarding/navigation; no new visual system.
- `src/ui/hud.test.ts` — the existing hosted-presentation test now checks the requested polished copy rather than the removed repetitive wording. No existing test case was removed or skipped.

## Verification

| Check | Result |
| --- | --- |
| `npm test -- --run` | **213 passing tests across 12 files**: all 166 existing cases retained, plus 47 new cases. Final runner duration 1.85 s. |
| `npm run build` | Exact invocation rejected by harness execution policy before execution. No policy bypass attempted. |
| `npm exec tsc -- -b` | Passed with no TypeScript errors. |
| `npm exec vite -- build` | Passed: 643 modules; final build 4.35 s. Existing >500 kB chunk warning remains. |
| `git diff --check` | Passed; Git emitted only LF→CRLF conversion notices. |
| Browser launch | Execution command rejected by policy. No browser acceptance passes claimed. |

The focused suite covers successful-action progression, empty scans, skipping/persistence, denied storage, restart/current-mission replay, out-of-order actions, contextual objective transitions, authoritative deployment predictions, intermediate plans, invalid/unavailable actions, recovery and confirmation, actual recommendation coordinates, hidden-information isolation, stale recommendation suppression, battery rechecks, camera direction/projection, warning-free React rendering, and hosted/local compatibility.

The previous 13/13 hosted browser checks and operator mission completion are accepted baseline context, **not new validation of this milestone**.

## Browser acceptance checklist — operator pending

No boxes below indicate prior-baseline or unit-test results. Run against a local production preview first; repeat hosted checks only after an operator-authorized deployment.

- [ ] Fresh browser profile: briefing clearly communicates all three actions and discovery versus connectivity.
- [ ] First flight: movement progresses the lesson; waiting and invalid actions do not.
- [ ] Follow a search marker and press F; an empty scan suggests further exploration and discovery is reported truthfully.
- [ ] Discover a disconnected settlement: objective, world marker, distance, and minimap point to the same AURA relay recommendation.
- [ ] Turn away from a marker: directional guidance remains understandable, including targets behind the camera.
- [ ] Reach a relay zone above 24 m AGL: descent is requested, not deployment. At valid altitude, preview and prompt match actual results.
- [ ] Offset from a suggested zone: no connectivity promise based solely on proximity; useful manual strategic positions remain possible.
- [ ] Deploy an isolated/misplaced relay and recover it with G. Exhaust inventory and verify recovery guidance.
- [ ] Attempt to retrieve a relay serving a settlement: existing confirmation protects the link; no battery refund occurs.
- [ ] Skip onboarding, restart, reload, and confirm no unwanted repeat. Pause → Replay onboarding resumes the current mission without resetting resources.
- [ ] Restart/results replay clears old markers and mission-local milestones. Pause freezes battery/time and resumes normally.
- [ ] At 1280×720, 1366×768, and 1920×1080, onboarding, marker text, objective, AURA, controls, and minimap remain readable without harmful overlap.
- [ ] Complete the mission through ordinary keyboard controls using only in-game information.
- [ ] Hosted mode: concise Vision panel, no fabricated detections, and no requests to localhost/127.0.0.1 inference endpoints.
- [ ] Local mode with service: genuine Vision lifecycle/results remain intact. Stop service and complete gameplay without it.
- [ ] Check browser console, keyboard focus, pause behavior, reduced motion, frame responsiveness, and captured-frame overlays.
- [ ] Conduct new independent first-time human playtesting before claiming improved comprehension or completion rates.

## Known limitations and measurement

- Browser/WebGL layout and real keyboard acceptance remain unverified in this session because browser execution was blocked. A read-only check of the already-running local preview confirmed it serves the rebuilt assets; that is not browser acceptance.
- No new human playtest was conducted. **No improvement in human completion rates is claimed.**
- Advice remains bounded-search guidance, not globally optimal routing or a battery guarantee. Search areas are approximate and can produce empty scans.
- Ground rings use a horizontal plane and can intersect sloped terrain; projected labels and minimap highlighting provide the alternative cues. Occlusion-specific pathfinding and terrain-conforming rings are not added.
- Guidance reflects published drone telemetry; action handlers still validate the live drone position authoritatively.
- Replay adapts to the current mission; it does not restore inventory or provide a separate reset tutorial. Retrieval is contextual rather than required for onboarding completion.
- The existing large production bundle warning remains. Desktop keyboard/WebGL requirements and local OpenVINO service requirements are unchanged.
- Exact full-session elapsed time and token usage are not exposed reliably by this harness and are unavailable. Command durations above are measured runner/build times, not implementation time.

**Stop boundary: implementation complete, browser/operator acceptance pending; do not deploy, commit, or push automatically.**
