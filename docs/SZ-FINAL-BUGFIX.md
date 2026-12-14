# SIGNAL ZERO · Final bugfix handoff

The local operator build restores the Sprint 03A mix, retains CC0 rain and fixes keyboard navigation and the live relay indicator. The work is on `feature/sprint-04-weather`. Flight, battery and relay rules continue to use the existing mission logic.

## Keyboard navigation

Screen transitions had focused the programmatic main container, which has no visible focus indicator. The menu had no arrow navigation. The dialog trapped Tab at its ends but left the underlying screen interactive. The global key listener also suppressed browser defaults during capture work and allowed repeated native button activation to spill into a new screen.

Menu, briefing, pause and results now focus their primary controls. Launch and resume return focus to the gameplay surface. Up and Down cycle through main-menu buttons. Buttons, checkboxes, selects and sliders retain their native Tab, Shift+Tab, Enter, Space and arrow behavior. Dialogs capture focus, make the background inert while open and restore the opener on Escape or Close. The shared focus ring applies to visible screen and dialog controls. The flight handler ignores handled or UI-focused input and suppresses held-key button repeats.

## Relay placement

The HUD validated a position published about every 120 ms and a mission battery snapshot. Deployment used the current position and charge after pending flight drain. Near a height, spacing or battery boundary, the preview could show a position the action would reject. The UI also showed a reason alone when placement was invalid and could keep a generic preview prompt or a rejection message that read like current state.

The preview and deployment now use the same position and battery inputs to the existing validator. A change of the live rejection reason publishes position immediately rather than waiting for the next telemetry interval. The HUD and minimap share the resulting position and preview. The HUD identifies invalid placements with the warning color and current reason. Altitudes just outside the legal range display as greater than or less than the boundary when rounding would otherwise hide the difference. A legal but isolated deployment is still distinguished from a legal base-connected one. The result of pressing R is clearly labeled as a deployment attempt.

## Audio and modified files

- The eight MP3s under `public/assets/audio/` match `b9ceb55`. Rain and forest audio files are byte-for-byte unchanged. [Restoration details](SZ-FINAL-AUDIO.md)
- `App.tsx`, the forest, menu and motor audio player components, `RainAmbiencePlayer.tsx`, `useLoopVolume.ts` and `audio-cues.ts` restore the original levels and preserve the current controls and rain lifecycle. The rain curve was adjusted for the restored mix. The single player can retry once if the browser unexpectedly pauses it while gameplay is still wet.
- `MainMenu.tsx`, `ScreenPrimitives.tsx`, `screen-input.ts`, `screens.css` and `App.tsx` handle focus and key routing.
- `mission.ts` exposes the live placement inputs without changing any rule. `App.tsx`, `guidance.ts`, `Hud.tsx` and `tactical.ts` use them for the synchronized preview and boundary readout.
- The affected audio, screen and HUD tests cover the restored fade, keyboard routing, and placement transitions across altitude, pending battery drain, relay placement, retrieval and restart.

## Verification

FFmpeg decoded all ten recordings. The [audio register](assets/AUDIO_REGISTER.md) has SHA-256 hashes. The pre-restoration package is backed up at `D:/SIGNAL-ZERO-AUDIO/cc0-pre-restoration-20261214` and its manifest was verified before any asset was overwritten.

| Check | Observed result |
| --- | --- |
| Focused frontend | 167 passed across audio, weather, screens, HUD and guidance. |
| Full frontend | 393 passed across 25 files, including real-terrain mission routes. |
| Python inference | 28 passed. |
| TypeScript, production build and Git whitespace | Passed. The build reported the existing Vite chunk-size warning. |
| Keyboard in headless Edge | Tab and Shift+Tab, arrow navigation, Enter and Space activation, settings changes, focus ring, Escape and focus return passed. Mouse could still open a menu. Holding Enter did not skip briefing. Flight, scan and boost input worked in the operation and gameplay keys did not move the drone or change mission state while paused. |
| Relay in headless Edge | Two real ascent/descent crossings changed the HUD and map together. Both high-altitude deployment attempts were rejected. A valid placement succeeded, proximity then blocked another, and retrieval and restart restored a legal preview. The browser test completed a route with four relays and all three settlements linked. |
| Audio in headless Edge | All ten recordings loaded. Restored default levels, mute and settings controls, pause, resume, one rain element across restart, both result cues, and return to menu passed. Rain gain rose from 0.179 during the light-rain startup fade to 0.571 during heavy rain. Off stopped rain while leaving forest playback available. Rain wrapped to zero both after a near-end seek and during a separate playback run without seeking. Earlier runs observed an unexpected browser pause and motivated the bounded recovery. The full browser test logged no media errors. |

Browser evidence is in `runs/aura-vision/sz-final-bugfix/` (Git-ignored). `browser-qa.json` contains the audio and mission measurements, and `natural-loop.json` records the run without seeking. `qa-main-focus.png` and `qa-settings-focus.png` show focus, and `qa-invalid-0.png`, `qa-invalid-1.png` and `qa-valid.png` show the live placement states.

## Remaining limitations and licensing

The headless checks cover application behavior. Operator listening, monitor visibility and a full human-piloted mission remain part of target-hardware acceptance. The restored high-level mission-success recording may clip at unity gain. Its original bytes and default gain were retained.

The restored eight Pixabay files are in the current working tree and in historical Git refs. Standalone redistribution remains unresolved. The CC0 backup and provenance are available for a different distribution build. [Audio handoff and licensing status](SZ-FINAL-AUDIO.md)

## Final manual acceptance

- [ ] From a fresh page, use Tab and Shift+Tab, the main-menu arrows, Enter and Space. Open Settings, adjust audio and weather with native keyboard controls, press Escape and confirm visible focus returns to Settings. Alternate mouse and keyboard.
- [ ] Launch a mission, fly, turn, ascend, descend, boost and scan. Pause, use settings, resume, restart and return to the menu. Check that UI navigation does not apply flight input or repeat an action.
- [ ] Ascend through the deployment limit and descend below it twice. Check that the HUD and map change together, R rejects above the limit, deploying at a valid spot succeeds, and retrieval and restart clear the corresponding invalid status.
- [ ] Listen to the restored mix during hover, cruise and boost. Compare light and heavy rain, loop boundaries, forest playback, Weather Off, the volume controls and mute. Listen to both mission result cues at the intended hardware volume.
- [ ] Complete a mission with all three settlements linked. Verify the local acceptance configuration and choose the authorized audio package before any public distribution.
