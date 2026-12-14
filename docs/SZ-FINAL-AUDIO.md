# SIGNAL ZERO · Final audio handoff

> **Current public release change:** Main-menu background music is disabled, and `public/assets/audio/music/mainmenu.mp3` is removed. Menu button clicks continue to use `uiclick.mp3`. Gameplay, environmental audio and mission result cues are unchanged. The playback/measurement results below are historical and were recorded before this menu-music removal; they do not claim that the current public source was rebuilt or retested.

The working tree replaces eight Pixabay recordings at their existing game paths and adds CC0 rain ambience. The forest WAV is byte-for-byte unchanged. Master volume, environmental volume and mute are saved with the existing local preferences. An older preferences record defaults to full volume and mute off.

## Asset mapping and size

Game paths below are relative to `public/assets/audio/`.

| Supplied filename | Game path | Final bytes |
| --- | --- | ---: |
| `drone_flight.mp3` | `drone/drone_flight.mp3` | 1,311,181 |
| `mission_failure.mp3` | `gameplay/mission_fail.mp3` | 110,803 |
| `mission_success.mp3` | `music/mission_success.mp3` | 138,543 |
| `rain_ambience.mp3` | `environment/rain_ambience.mp3` | 419,674 |
| `relay_placement.mp3` | `gameplay/relayplacing.mp3` | 12,581 |
| `relay_retrieval.mp3` | `gameplay/relay_retrieval.mp3` | 2,968 |
| `scanning.mp3` | `gameplay/scan.mp3` | 57,303 |
| `ui_click.mp3` | `interface/uiclick.mp3` | 3,805 |
| Retained forest WAV | `environment/forest_ambience.wav` | 21,403,284 |

**Current MP3 total** 2,056,858 bytes (1.96 MiB), excluding the removed menu soundtrack. The [asset register](assets/AUDIO_REGISTER.md) records decoded durations and SHA-256 hashes for the included files and supplied originals. The [credits](assets/AUDIO_CREDITS.md) link to the included recordings' source pages.

## Playback and mixing

- A single native rain loop reads the same intensity value as the weather scene. Low and Standard share the weather intensity curve. Off or zero intensity gives a zero target, and a short fade pauses the media element. Reduced motion suppresses moving weather visuals while leaving active weather audible.
- The master control scales gameplay audio and menu button clicks. Environmental volume scales rain and forest, and the forest control still adjusts or manually pauses the forest alone. Mute acts on every media element. Rain restarts only when wet gameplay resumes or an accepted gesture unlocks autoplay. There is no menu background music.
- Rain fades on pause, success, failure and return to menu. Replay reuses the same element. A hidden tab stops rain immediately. Native looping preserves the current track position across pause and resume.
- At full master and environmental volume, nominal rain targets are about 0.19 in light rain and 0.61 at peak storm. The initial sound of accepted scan and relay actions briefly ducks rain and motor. The motor still follows actual flight velocity. The success, failure and click gains were reset for the new recordings.

### Measured file edits

Five MP3s were copied unchanged. Four were rendered from the supplied originals and encoded once for these specific issues.

| Recording | Supplied file | Integrated result |
| --- | --- | --- |
| Relay placement | 1.061 s of initial signal below −58 dBFS | About 10 ms to the first 5 ms frame above −50 dBFS. The short impact was raised 10 dB and its decay retained. |
| Drone | 1.002 s of trailing signal below −58 dBFS | Quiet tail removed and a 280 ms circular crossfade added. Final decoded length 81.888 s. |
| Rain | −47.67 dBFS full-file RMS, below the motor and forest in the existing mix | Gain raised 14 dB from the WAV with a 150 ms circular crossfade. Final RMS −33.68 dBFS and final peak −9.66 dBFS. |

No final MP3 reached digital full scale in the FFmpeg decode. The 125 ms retrieval cue starts at the first measured frame and peaks at −1.49 dBFS before mixer gain.

## Licensing and Git history

The eight replacement snapshots in the supplied clearance package show CC0 1.0 and match its SHA-256 manifest. The public rain page links its license badge to CC0 1.0. The [rain evidence record](assets/evidence/freesound-167034-cc0.md) preserves that verification. The submitted clearance package did not include a full HTML snapshot for rain. Originals and the larger evidence archive remain outside the repository.

The current working audio tree contains no matches for the eight earlier Pixabay file hashes. Commit `51b5f41` still contains the earlier assets. Local remote-tracking refs `origin/assets`, `origin/feature/audio-integration` and `origin/integration/sprint-03-audio` include that commit. Historical copies may still be obtainable from published refs or clones. Current-tree replacement leaves the historical redistribution issue open. [Pixabay Content License Summary](https://pixabay.com/service/license-summary/)

## Verification

| Check | Observed result |
| --- | --- |
| FFmpeg and SHA-256 | Historical measurement: nine MP3s and ten audio files were checked before menu music was removed. Recompute the current public asset hashes after rebuilding. |
| Focused frontend | 85 tests passed across audio, weather and settings. |
| Full frontend | 389 tests passed across 25 files, including real-terrain feasibility and relay recovery. |
| Python inference | 28 tests passed. |
| TypeScript, production build and Git whitespace | Passed. Vite reported the existing chunk-size warning. |
| Browser | Headless Edge loaded all ten files. Playback started from a real browser click with default autoplay restrictions in force. Rain gain rose from 0.171 in light rain to 0.584 in heavy rain under a controlled advance of the actual weather clock. The browser measured a nonzero rain signal during flight (0.00758 RMS, about −42.4 dBFS), wrapped the native loop, observed the scan duck, and verified zero gain and paused rain with weather Off. Mute produced silence. The two volume controls scaled the rain gain together. |
| Mission lifecycle in browser | Forest, place and retrieve cues, pause and resume, one rain element across restart, success and failure cues, and return to menu passed. The test exercised the mission APIs for a four-relay completion that linked all three settlements. The final run recorded no media errors or unhandled exceptions. |

The local FFmpeg measurements, browser checks and SHA-256 manifest are in `runs/aura-vision/sz-final-audio/` (Git-ignored).

## Known limitations

- The supplied recordings passed the operator’s listening check before integration. Browser measurements verify loading, gain and signal. Target-hardware listening should confirm the four edited files and the in-flight balance.
- Rain follows the mission’s visual weather intensity. Low and Standard affect rendering density only. The two presets produce the same audio level at the same intensity.

## Manual acceptance checklist

- [ ] Start from a fresh page. Confirm menu background music stays silent and menu button clicks play after interaction; launch and check forest, rain and motor.
- [ ] Compare Off, Low and Standard. Confirm that rain is silent with Off and rises and falls with rainfall during hover, cruise and boost. Wait through a rain loop boundary.
- [ ] Adjust master and environmental volume, mute and unmute, and manually pause and resume the forest. Confirm the settings persist after reload and that environmental volume leaves cues and motor alone.
- [ ] Scan, place and retrieve a relay in rain. Check that placement is immediate, the short retrieval cue is recognizable, and rain and motor recede under the cues.
- [ ] Pause, resume, restart, complete a mission, deplete the battery in another mission, and return to the main menu. Check each result cue and listen for overlapping loops or abrupt cuts.
