# SZ-03A.3 — Gameplay HUD and active scanning

## Status

Implementation is in place. Frontend regression and presentation tests pass. Production build and browser acceptance are **not verified in this session**: the execution policy rejected `npm run build` and the browser-tool availability command. No browser automation tool was exposed. Do not treat the prior milestone's browser/build acceptance as acceptance of these changes.

No commit or push was made. No mission calculations, flight physics, AI models, inference algorithms, CORS code, dependencies or dataset generation algorithms were changed. Work stops at SZ-03A.3.

## Implementation and design decisions

Inspected the canonical design-system Markdown and both `standard_gameplay_hud/code.html` and `active_scanning_relay_deployment/code.html` in the supplied Stitch export.

- Operation/objective upper left; actual-yaw compass upper centre; integrated flight telemetry upper right.
- Separate AURA gameplay intelligence lower left, contextual controls lower centre, and relay validation plus north-up map lower right.
- A constrained right rail shares available height between Vision results and the deployment/map stack. Expanded snapshots scroll within that rail rather than crossing the map. Capture tools share a collapsible left peripheral dock in development mode.
- Existing tokens supply obsidian/graphite surfaces, mist-white text, turquoise active/connectivity states, amber warnings, industrial hairlines and typography roles. No Tailwind, remote images, icon fonts or network fonts were introduced.
- AURA uses layered SVG geometry and labelled standby/observing/recommendation/warning states. Vision processing has its own indicator; rotation/progress animation exists only while the real scan gate is pending. Reduced-motion users get static indicators.

## Authoritative state mapping

| Instrument | Source |
| --- | --- |
| Operation identity | Approved Stitch operation name (presentation copy) |
| Current objective | Existing `getIntelligence().objective`, mission status/failure, discovery state |
| Mission progress | Connected villages / actual configured village count |
| Discovered distress and connected settlements | `mission.villages.discovered` / `.connected` |
| Relay inventory and nodes | `mission.relayInventory`, `mission.relays`, `MISSION.relayCount` |
| Battery and elapsed time | `mission.battery`, `mission.elapsed` |
| AGL altitude | Published drone Y minus actual terrain height |
| Speed and boost | Existing flight velocity magnitude and boost flag, sampled at the existing 120 ms publication interval; speed is zero while flight is frozen |
| Compass / drone map orientation | Existing drone yaw; `-yaw` converted to clockwise north-up degrees, because forward is local -Z |
| Map positions | World X/Z mapped uniformly from `±MISSION.bounds` to SVG coordinates; north is -Z |
| Map terrain contours | Static marching-squares samples of existing `terrainHeight` |
| Map network | Existing links/reachability, filtered to base, deployed relays and discovered settlements only |
| Current-position placement | Existing `validateRelayPlacement` and read-only `calculateNetwork`; range/obstruction checks use existing LOS and antenna rules |
| Recommendation and estimated cost | Existing feasible recommendation, explanations, warnings and estimated battery; refreshed once per second and on network/status changes |
| Deployment/distress feedback | Unmodified `deployRelay` / `scanVillage` result messages |
| Vision status | Existing health request and `AuraScanGate` lifecycle; network-unavailable errors labelled separately from inference errors |
| Snapshot / detections / timing / execution device | Actual captured image and inference response, with identical image/overlay aspect ratio and captured-pixel viewBox |

Restart still uses the existing authoritative reset. It additionally clears displayed speed/yaw, snapshot expansion and advisory state, and does not claim service readiness when the last known service state was unavailable. Pending scan results are invalidated as before.

## Adaptations and omissions

- Corrected mock controls: F scan, R immediate deployment at the drone, Q/E yaw, Space/Ctrl altitude, Shift boost and Escape pause. There is one keyboard-action listener, not a second HUD action path. Editing capture-tool fields does not trigger flight actions.
- No candidate selection, placement mode, confirmation/cancel mechanic or placement-at-recommendation action was introduced. Guidance explicitly states that R deploys at the drone.
- No invented dBm, signal percentage, ridge-clearance measurement, weather observation or hidden objective markers. Actual base reachability, known-path obstruction counts and new discovered-settlement coverage replace unsupported mock metrics.
- The scan reticle indicates captured-frame processing, not an invented terrain-analysis capability. No decorative world-space scan rings or unverified topology were drawn over the 3D terrain.
- Exact export fonts were not bundled with the reference. The existing local-first token stacks remain in use; exact typeface appearance depends on locally installed fonts.
- The pre-existing simple completion/failure message is retained. No menu, briefing, settings, pause screen or results redesign was added.

## Files

Created:
- `src/ui/Hud.tsx`
- `src/ui/AuraOrb.tsx`
- `src/ui/ScanPanel.tsx`
- `src/ui/TacticalMinimap.tsx`
- `src/ui/tactical.ts`
- `src/ui/hud.css`
- `src/ui/hud.test.ts`
- `docs/SZ-03A.3.md`

Modified:
- `src/App.tsx` — orchestration connections, presentation telemetry, stable callbacks and memoized world, reset/health presentation, development-tool dock.
- `src/style.css` — removed replaced legacy HUD selectors; retained completion feedback and development capture styling.
- `src/aura-vision.css` — token-based captured-image/box styling.

`src/ui/tokens.css` is reused without modification.

## Verification evidence

- Baseline: `npm test -- --run` — 38 tests passed.
- Updated: `npm test -- --run` — 63 tests passed across 7 files (25 new presentation tests).
- Presentation coverage: actual forward-vector/yaw agreement; coordinate scaling; hidden-node/link filtering; out-of-zone indication; finite deterministic contours; validator rejection parity; read-only placement preview; reset map state; all six Vision lifecycle states; unavailable/error distinction; captured box coordinates, aspect ratio, confidence, CPU and latency; control/state mapping; low battery; React presentation warnings.
- The first presentation run exposed React warnings from multi-child SVG titles. Those titles were converted to single strings; the subsequent run was clean, including an explicit no-warning test.
- `git diff --check` — passed; only repository LF-to-CRLF notices.
- `npm run build` — attempted, rejected by execution policy before the build ran. TypeScript/production bundling therefore remain unverified.
- Python service tests — not rerun; service code is unchanged.

### Browser acceptance still required

| Resolution | Rendering, clipping and overlap | Live gameplay / console |
| --- | --- | --- |
| 1280 × 720 | Pending | Pending |
| 1366 × 768 | Pending | Pending |
| 1920 × 1080 | Pending | Pending |

For each target resolution, inspect the real 3D view with default and locally installed reference fonts. Check ready, active, recommendation, paused, empty inventory, low battery, Vision processing/results/error and expanded snapshot states. Confirm the centre remains usable and the right rail scrolls without crossing the map.

Operator checklist:
- [ ] Run `npm run build` in an authorized terminal.
- [ ] Verify initial load and no new browser console errors.
- [ ] Fly with WASD, Space/Ctrl, Q/E, Shift; verify heading and AGL against motion.
- [ ] Scan with F: distress outcome remains separate from Vision classification.
- [ ] Verify local health, positive inference, zero detections, offline service, inference error and recovery on a later scan.
- [ ] Review a detection snapshot; move/yaw the drone and confirm boxes stay with the captured image.
- [ ] Deploy with R at valid and invalid heights; verify inventory, battery and feedback against mission state.
- [ ] Discover settlements; verify map reveals only discovered nodes and their real links.
- [ ] Pause/resume with Escape; verify mission telemetry freezes appropriately.
- [ ] Restart while idle and while inference is pending; verify zero clock, reset inventory, no relays/discoveries/detections, reset heading and no late scan result.
- [ ] Check `?devtools=1` on the development server: live capture, batch/cancel, ZIP, re-export and recon controls remain accessible without panel collisions; input fields do not issue mission actions.
- [ ] Verify reduced-motion preference and keyboard focus visibility.

## Performance and limitations

No dependencies or mandatory external services were added. The existing optional local Vision endpoint is unchanged. Terrain contours are generated once, not per frame. Flight telemetry retains the pre-existing ~8 Hz publication rate. Gameplay intelligence is bounded to ~1 Hz plus structural mission changes. Placement preview is memoized against relevant state/position rather than fractional battery updates. Stable capture callbacks avoid repeatedly re-registering the capture API; the world subtree is memoized independently of HUD updates. Blur is restricted to small peripheral instruments; animations use transform/opacity only.

No measured frame-time/FPS comparison or browser profiling was possible. Actual visual fidelity, target-resolution collision testing, live inference alignment and input/restart integration still require browser acceptance. SSR tests are not substitutes for those checks. Exact full-session elapsed time and token usage were not exposed by the harness and are not estimated here.
