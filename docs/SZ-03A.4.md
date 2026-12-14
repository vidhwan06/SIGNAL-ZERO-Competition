# SZ-03A.4 — Cinematic screens and complete mission lifecycle

## 1. Outcome and verification status

Implemented the cinematic main menu, Silent Valley briefing, pause/settings interface and operational debrief, integrated with the authoritative mission store. The application now opens at the main menu rather than in flight.

**Automated regression suite: 99 tests passing across 8 files.** This includes the previous 63 tests, 34 new screen/lifecycle/preference tests and 2 additional Vision lifecycle tests.

**Production build is not verified:** `npm run build` was attempted but rejected by execution policy before execution. **Browser acceptance is not verified:** no browser automation tool was exposed; the shell browser-package discovery command was also rejected. Static-render tests are not browser tests or TypeScript production-build verification. Operator build and visual acceptance remain required.

Repository was clean at initial inspection. No commit or push was made. Work stops at SZ-03A.4 pending operator approval.

## 2. Design fidelity decisions

Inspected the canonical design-system Markdown and all four relevant `code.html` exports under the supplied `<source-workspace>-DESIGN\Stitch-Export\stitch_signal_zero_ui_system\stitch_signal_zero_ui_system` directory before implementation:

- `cinematic_main_menu`
- `mission_briefing_the_silent_valley`
- `pause_settings`
- `mission_results`

Reused `src/ui/tokens.css` and its button, panel, focus, typography and semantic-color conventions without modifying it. Preserved obsidian/deep-forest surfaces, mist-white text, turquoise confirmation/connectivity accents, amber caution, industrial hairlines and asymmetric hierarchy.

- **Menu:** large left-anchored SIGNAL ZERO wordmark, restrained vertical navigation, sector instrumentation and AURA standby. Static local SVG scenery supplies layered valley silhouettes, atmospheric depth and a distant communications mast, with an asymmetric scrim. No external images/fonts, full-screen blur, continuous animation or menu WebGL scene.
- **Briefing:** large topographic map beside situation, objectives, limits and AURA guidance. Map contours reuse the actual terrain sampler and the existing north-up world projection. Only the configured base/launch station is marked; undiscovered distress coordinates and identities are not rendered. Removed the export’s invented impact figures, resident counts, geographic measurements, damage-zone markers and incorrect resource values.
- **Pause:** restrained two-column navigation/settings composition above the retained, frozen game canvas. The accepted HUD itself is not redesigned.
- **Debrief:** cinematic outcome statement and six real operational measurements. Failed operations get explicit failure/incomplete-network language rather than the success artwork’s unsupported restored-network claims. No lives-saved, coverage percentage, efficiency or battery-savings claims.
- Existing local-first font stacks remain in use. Exact export typefaces are not bundled; appearance depends on locally available fonts.

Compact-height and responsive rules are supplied for desktop layouts, including the requested dimensions, but their actual rendered fit has **not** been measured in this session.

## 3. Navigation and lifecycle architecture

`ScreenController` stores only the presentation entry (`menu`, `briefing`, `operation`) and a frozen terminal report. Gameplay/pause/results are derived from the existing mission status via a mission subscription. There is no second copy of live mission state, router or state-management dependency.

| Action | Integration |
| --- | --- |
| Main menu → briefing / back | Presentation change only; mission remains ready |
| Launch operation | Clear runtime/UI/input/Vision state; existing `restartMission()`; explicit `startMission(terrainHeight)` |
| Gameplay → pause | Existing `togglePause()`, guarded by active status |
| Pause → resume | Existing `togglePause()`, guarded by paused status |
| Restart | Pause and show abandonment confirmation; confirmed action uses the same fresh-launch path |
| Pause → main menu | Confirmation, runtime invalidation and authoritative reset to ready |
| Success / failure → results | Synchronous observation of actual terminal mission state; scalar report captured once |
| Replay | Same authoritative fresh-launch path |
| Results → main menu | Runtime invalidation and authoritative reset to ready |

All restart resource/discovery/network/failure resets still come from the unmodified mission reset. Drone spawn, velocity/yaw reset, presentation telemetry and snapshot state are reset as well. A restarted/replayed operation explicitly starts active; no flight key is needed to begin it.

### Pause, input and focus

- Only gameplay mounts a continuously rendering canvas. Pause retains that same canvas with `frameloop="never"`; the drone frame callback also exits unless mission status is active. Camera smoothing and propellers therefore stop too. Menus, briefing and results have no canvas.
- Battery/time updates remain guarded by the mission store. Gameplay intelligence runs only during active gameplay, retaining the prior bounded update cadence. It does not start on the main menu.
- One keyboard-action boundary rejects non-game commands, repeated keydown events and focused interactive/editing controls. Escape pauses/resumes, returns from briefing, or closes a modal without resuming behind it.
- Held inputs clear on screen transitions, reset, UI focus, window blur and document hiding. Loss of focus also pauses an active mission, preventing background progression.
- Restart from the accepted HUD now opens the same confirmation used by pause. Cancel/Keep/Escape leave the mission paused, not abandoned. Only the explicit confirmation launches/replaces it.
- Modals trap Tab/Shift+Tab, take initial focus, handle Escape and restore connected trigger focus. Screen changes move focus to the application container unless a modal is present. Native buttons and visible token focus rings are retained.
- Development capture remains opt-in through `?devtools=1`. Its dock is accessible above pause; resume/restart/return are disabled during an active dataset batch, preserving the no-gameplay-during-batch constraint.

## 4. Supported preferences and omissions

**Supported:** Reduce interface motion. It immediately disables interface animations/transitions through a scoped data attribute and persists a validated boolean under `signal-zero.preferences.v1`. Existing CSS system reduced-motion rules always apply; turning the local setting off cannot override the system preference. Invalid JSON, wrong types, unknown-only payloads and denied storage fall back safely. If saving fails, the preference still works for the current session and the panel reports that limitation.

**Omitted:** audio/music/effects levels (no implemented audio subsystem), graphics presets/render-scale/shadow sliders (not connected to a tested quality configuration), sensitivity changes (would alter flight behavior), HUD visibility/density/scale (would expand changes to the accepted HUD), subtitles and language selectors (no corresponding content pipeline). No placeholder sliders or toggles were added.

## 5. Results data mapping

| Display | Authoritative source / derivation |
| --- | --- |
| Successful | `status === 'completed'` and every configured settlement connected |
| Failed | `status === 'failed'` |
| Incomplete | Any non-success/non-failure report; an inconsistent completed report is not labelled successful |
| Settlements discovered | Count of `mission.villages[].discovered` |
| Settlements connected | Count of `mission.villages[].connected` |
| Settlement denominator | Actual `mission.villages.length` |
| Relays deployed | `mission.relays.length` |
| Remaining battery | `mission.battery`, formatted to one decimal |
| Mission duration | `mission.elapsed`, formatted as elapsed `MM:SS` |
| Distress scans | `mission.scans` |
| Failure reason | `mission.failureReason`, displayed only when present |

Reports contain only scalar values and are frozen at the first terminal transition. They do not depend on subsequent drone telemetry, inference responses or mutable village/relay references. Abandonment returns to the menu as requested; it is not presented as mission success.

## 6. AURA and Intel integration

Existing gameplay advice, detector request/response contracts, model, dataset, service algorithms, CORS and actual execution-device readouts are unchanged.

Launch, restart, replay, menu return and terminal results invalidate the scan gate, abort any in-flight detection request, revoke the previous snapshot URL and clear snapshot expansion/scanning presentation. Readiness reflects the last known local service state rather than an invented ready state. The gate now also checks its generation **after asynchronous capture and before detection**, so an abandoned capture cannot start a stale inference request. Its existing post-response generation guard still prevents an old request from publishing into, or unlocking, a new mission’s scan.

About/briefing/debrief attribution describes the implemented optional local OpenVINO CPU structure detection separately from terrain-aware gameplay advice. It does not claim that Vision finds distress signals or controls mission success.

## 7. Files created and modified

Created:

- `src/ui/MainMenu.tsx`
- `src/ui/MissionBriefing.tsx`
- `src/ui/PauseMenu.tsx`
- `src/ui/SettingsPanel.tsx`
- `src/ui/MissionResults.tsx`
- `src/ui/ScreenPrimitives.tsx` — local scenery, headers/footer, controls, accessible modal and abandonment confirmation
- `src/ui/screen-controller.ts` — presentation navigation and immutable debrief derivation
- `src/ui/screen-input.ts` — tested keyboard screen/focus boundary
- `src/ui/preferences.ts` — versioned, validated storage helpers
- `src/ui/screens.css`
- `src/ui/screens.test.tsx`
- `docs/SZ-03A.4.md`

Modified:

- `src/App.tsx` — screen orchestration, mission lifecycle connections, pause/render/input/focus integration, settings persistence, Vision cancellation
- `src/aura-inference.ts` — post-capture generation guard only
- `src/aura-inference.test.ts` — stale capture and overlapping-generation regression tests
- `src/style.css` — removed superseded legacy terminal-message styles

Unchanged: accepted HUD components/styles, mission rules/balancing/connectivity, terrain and drone geometry, active flight physics, inference models/data/service/CORS, dependency manifests and lockfile.

## 8. Verification performed

- `npm test -- --run`: **99 passed, 8 test files**; final recorded run duration 886 ms.
- Coverage added: menu/briefing/back; fresh launch/restart/replay; pause transactions; idempotent pause/resume; menu stop; actual terrain success through valid relay/discovery actions; battery-depletion failure; stable debriefs and failure reasons; presentation subscriber stability; input isolation/repeat/focus; preference round-trip, malformed storage and access denial; configured briefing information and hidden-location filtering; screen markup and React render warnings; confirmation cancel safety; batch/pause action guards; stale capture/response isolation.
- `git diff --check`: passed for tracked changes; only repository LF-to-CRLF notices. New files were also authored without trailing whitespace.
- `npm run build`: **attempted, blocked by execution policy; not executed**. TypeScript production checking and Vite output remain unverified.
- Python service tests: not rerun; service code is unchanged. The previously reported six passing tests are baseline information, not new verification.
- No browser launch, screenshots, target-resolution measurements, console inspection, live OpenVINO inference or performance profiling was performed. No browser acceptance is claimed.

## 9. Remaining operator acceptance

First run `npm run build` in an authorized terminal. Then verify the actual application at **1280 × 720**, **1366 × 768** and **1920 × 1080**. All browser rows below are pending, even where related automated unit/static-render coverage passes.

- [ ] Application opens at main menu; all menu actions work by mouse and keyboard.
- [ ] Briefing shows the configured resources, objectives, operating limits and controls; no hidden distress locations.
- [ ] Launch starts fresh; menu/briefing time and battery never advance.
- [ ] Escape pauses/resumes once per press; mission progression, camera and propellers freeze.
- [ ] Resume restores gameplay; losing focus clears held input and pauses.
- [ ] Restart resets clock, battery, inventory, discoveries, relays, drone pose and AURA presentation.
- [ ] Restart/menu confirmations protect against accidental abandonment; Keep/Close/Escape are safe.
- [ ] Returning to menu stops gameplay; later launch is fresh.
- [ ] Reduced-motion setting works and persists after reload; system preference remains respected; denied storage remains usable.
- [ ] Actual successful mission opens successful results with correct metrics.
- [ ] Actual failed mission opens failed results with the true failure reason.
- [ ] Terminal metrics remain stable; Replay starts fresh; results → menu works.
- [ ] F scanning, local inference, snapshots, real device/latency readouts and existing HUD remain functional.
- [ ] Restart and menu return during capture/detection cannot publish stale results into a new operation.
- [ ] All four screens, settings/controls/about/confirmation dialogs, expanded Vision and existing HUD have readable text, visible focus and no overlap/overflow at each requested resolution.
- [ ] No new browser console errors; distinguish optional offline-service diagnostics from UI faults.
- [ ] Development-only capture tools remain usable while paused and prevent resuming during a batch.

Known limitations: exact reference font assets are not bundled; scenery is a stylized static vector interpretation rather than the export’s remote photograph. These are deliberate dependency/performance adaptations. Actual visual fidelity, keyboard/focus behavior in-browser, layout measurements, production build and live inference acceptance still need operator review.

## 10. Time, tokens and stop boundary

Exact full-session elapsed time and token consumption are not exposed reliably by this harness. They are unavailable and are not estimated. The test runner’s duration above is only the final test command duration, not implementation time.

No later-milestone environment, drone, audio, balancing or model work was undertaken. No automatic commit or push. Await operator approval before proceeding beyond SZ-03A.4.
