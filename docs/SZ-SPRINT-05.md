# SIGNAL ZERO · SZ-SPRINT-05 · Operation Lifeline

Work began on `feature/sprint-04-weather` at `b9ceb55` with the uncommitted Sprint 04 weather implementation. All comparisons below use that working tree as the baseline.

## What changed

| Operator feedback | In-flight change |
| --- | --- |
| Villages feel alike and damage is hard to see | Kelagur has a rockslide, a fallen trunk and a splintered fence across the bend. A buckled red and white radio mast marks the outage at Relay Site 04. Ridge Outpost has a beached inflatable, paddle, sandbags and supply boxes above the closed ford. |
| Empty roads and generic terrain make travel dull | Follow a flagged barrier on the western route, an open blue relief shelter in the east and a striped depth gauge with debris trapped at the southern crossing. Six pennants flutter at different phases. |
| Weak urgency and little connection to the mission | The briefing, AURA advisory and debrief explain how radio contact helps local teams reroute access, coordinate repairs and request supplies. A lost link withdraws the earlier confirmation. Flight risks and scoring stay as before. |
| Fog failed acceptance and rain was hard to see | Mist begins just beyond the chase camera. Valley haze separates forest layers from higher ridges. More of the same rain budget falls in front of the camera. |
| Audio competes with the environment | Lower menu music and motor peaks leave more room for forest ambience. Playback fades in and the success cue has a lower peak level. |

### Scene and mission boundaries

- `src/environment/lifeline.ts` samples the existing terrain at authored road and building locations. It reuses the settlement mesh builder, basalt geometry and wall grain texture. A seeded stream varies stones, flood debris and sandbags. One static batch holds the solid details. A second holds 192 flag vertices and updates positions in place. Neither casts shadows. Both geometries are disposed on unmount.
- The new props are visual only. They have no collision, radio occlusion, target or annotation role. Their parent uses the existing `auraCaptureExclude` tag. The existing capture path suspends weather. No changes to the inference pipeline, geometry of the valley, vegetation, settlement locations, flight, battery, network or victory rules.
- `src/ui/dispatch.ts` reads mission snapshots and public search guidance. Before discovery it can refer only to the current search sector. Each approach fires once per sector within 10 m of the marker radius. Confirmed discoveries and link changes take precedence over routine placement notices. Those notices distinguish isolated and reachable relays and have a four-second cooldown. The low battery call uses the mission threshold and runs once. Messages expire after six seconds of mission time, freeze on pause and reset on restart. Results use the actual outcome and linked counts. No rescues or deliveries are inferred.
- The existing atmosphere controller keeps Low at 144 rain streaks and Standard at 384 in one draw. The field now measures 26 × 19 × 26 m and wraps around a point 9 m along the view direction. Depth attenuation, edge fades and a clear near-lens zone soften the lines. No extra render pass or post-processing.
- Previously, stronger rain moved the near fog plane away from the player toward 32 m while the distant backdrop brightened. The new near plane is 14 m. Far distance varies from about 219 to 159 m over the existing weather cycle. The existing mountain material cools high faces and pools mist in valleys. Off returns to 17–285 m. App or OS reduced motion removes rain, suppresses lightning and stops pennant animation.
- The local audio files vary widely in level. A first-channel RMS check after decoding at 24 kHz gave roughly −7 dBFS for success, −11 for music, −28 for scan and failure, −31 for the motor, −34 for relay cues and −41 for the forest. These source levels guided the initial mix. Native volume targets are 0.10 for success, 0.15 for music, 0.63 for scans, 0.80 for failure, 0.14–0.33 for the motor and 0.78 by default for ambience. Relay cues remain at unity. `useLoopVolume` fades music and ambience in over 650 ms and respects immediate slider edits and manual pause. Existing audio files and licensing records are unchanged.

## Matched performance

Headless Edge 159, ANGLE D3D11, Vite development server in hosted mode. Fixed Kelagur review camera at (66, 27.216, −13), 52° field of view, 1280 × 720, DPR 1, HUD and shadows on. The existing rendering measurement used 5 s of warm-up and 15 s of browser animation-frame intervals. The Intel runs selected the adapter by DXGI LUID with low-power rendering and the in-process GPU flag on both versions. WebGL reported Intel UHD Graphics (0xA78B) or GeForce RTX 4050 Laptop GPU (0x28E1) as appropriate.

| Adapter and preset | Sprint 04 FPS | Sprint 05 FPS | Median frame ms, before → after | p95 frame ms, before → after |
| --- | ---: | ---: | ---: | ---: |
| Intel UHD Low, 1 | 18.04 | 18.58 | 54.1 → 53.9 | 61.4 → 55.6 |
| Intel UHD Low, 2 | 19.31 | 16.85 | 51.8 → 59.5 | 54.6 → 67.9 |
| Intel UHD Low, 3 | 19.35 | 18.55 | 51.7 → 54.1 | 54.1 → 55.7 |
| Intel UHD Standard | — | 18.36 | — → 54.4 | — → 56.9 |
| RTX 4050 Low | 164.88 | 165.02 | 6.0 → 6.0 | 8.1 → 6.6 |
| RTX 4050 Standard | — | 165.02 | — → 6.1 | — → 6.6 |

The Sprint 04 Low view used 273 draw calls, 2,265,560 triangles, 102 geometries and 47 textures. Both Sprint 05 presets used 275 calls, 2,271,658 triangles, 104 geometries and 47 textures. Scenery adds two calls and 6,098 triangles (0.27%). Weather retains its single rain batch.

The three Low comparisons used the final scenery material, with Sprint 05 first in runs 1 and 3. Median Intel throughput across runs fell from 19.31 to 18.55 FPS (about 4%). One run reached 67.9 ms p95. The direction varied by run, so the size and cause of the slowdown are uncertain. Intel performance remains limited. The RTX browser initially ran around 60 FPS, then around 165. Only the matched high-refresh runs appear here. Browser cadence can cap those numbers. These fixed views measure neither GPU execution time nor interactive performance during a full mission. Standard has no matched Sprint 04 sample.

## Verification

| Check | Result |
| --- | --- |
| Focused scenery, weather, dispatch, screens and audio | 94/94 passed across 6 files |
| Full frontend | 384/384 passed across 25 files, including four- and five-relay real-terrain feasibility routes |
| Python inference | 28/28 passed |
| TypeScript, production build, Git whitespace | Passed. Vite flagged the existing bundle above 500 kB. |

Run from the repository root in PowerShell.

```powershell
npm.cmd test -- src/environment/lifeline.test.ts src/environment/weather.test.ts src/ui/dispatch.test.ts src/ui/screens.test.tsx src/DronePropellerPlayer.test.ts src/audio-cues.test.ts --maxWorkers=1 --minWorkers=1
npm test -- --run --maxWorkers=1 --minWorkers=1
.\node_modules\.bin\tsc.cmd -b --pretty false
npm run build
.\.venv-openvino\Scripts\python.exe -B -m unittest discover -s ai/inference -p 'test_*.py'
git diff --check
```

### Browser checks and evidence

- A temporary local Vite harness used the hosted runtime and the game's review camera. It sent a flight key, drove the ambience controls through 0% and 39%, checked that manual pause survived resume and restart, then resumed playback. It invoked actual mission functions for scans, deployments, success, replay, low battery and battery depletion. This exercises the state transitions separately from manual piloting.
- Low and Standard persisted through Settings. Off removed the rain batch and restored baseline fog. Pause, resume, restart and a live OS motion preference change were exercised. The directional light rose about 0.18 above the changing overcast level during the first pulse. With in-game reduced motion the measured increment was below 0.00001 through that window and the flag position buffer version stayed fixed.
- The first cross-sprint capture comparison detected darker buildings. Passing the shared linear wall texture as a JSX map prop caused Fiber to change its color space. Constructing the prop material directly preserves the original texture. After the fix, SHA-256 matched for all six Sprint 04 and Sprint 05 PNG pairs on the RTX adapter, one live and one fixed view per settlement. This passed both with motion held still and with Low rain active. A separate paused Kelagur check compared weather and scenery enabled against Off with scenery hidden. Both capture paths matched byte for byte on both adapters.
- Local evidence is in `runs/aura-vision/sz-sprint-05/` (Git-ignored). Open `index.html` to compare 11 fixed views with the slider and review dispatch and end-state screenshots. The review camera moves independently of the drone, so HUD distances reflect the drone position. JSON files record adapter, timing, capture comparisons and image hashes.

## Limitations and manual acceptance

Manual acceptance is pending. From PowerShell, run the following for a local gameplay session without the inference service.

```powershell
Set-Location <source-workspace>
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the local game](http://127.0.0.1:5173/?runtime=hosted). In Settings select Low and disable reduced motion for the first pass. Choose Begin Operation and Launch Operation. Use WASD to fly, Q/E to turn, Space/Ctrl for altitude and Shift to boost. Follow the search arrow and press F at “Scan here”. Follow the relay marker and press R when the placement preview confirms base reachability, within 24 m of the ground. Repeat until the debrief shows 3/3 linked. For retrieval, use G within 5 m at legal altitude and press again if confirmation is requested. Use Esc for pause, settings and restart. Repeat the checks below and record the adapter, resolution and any failures. Stop the local server with Ctrl+C. The optional local Vision check requires the separate OpenVINO runtime.

The flood narrative uses the existing water crossing. Water levels, road geometry and houses stay fixed. Props do not physically obstruct flight and may be passed through at low altitude. Audio balancing uses existing recordings only. No weather audio, conversations, NPCs or simulated rescue counts were added. Automated checks do not establish subjective immersion, audible balance, operator acceptance or independent player validation.

- [ ] Approach from base via the west barrier, east shelter and ford. Identify the three emergencies without relying on text. Check ground contact, flag motion, tree stability and any obstruction of markers or antennas.
- [ ] Fly each search route. Confirm sector-only hints before discovery, one relevant report after a successful scan and no invented delivery or rescue claims. Try a miss and a rejected placement.
- [ ] Place a reachable relay, isolate one, restore a link, confirm a retrieval that drops the link and reconnect. Check that actionable guidance, reticle, minimap and battery readings stay accessible.
- [ ] Compare Off, Low and Standard across a full 58-second cycle. Check the mist between nearby rooftops, middle-distance forest and mountain saddles. Assess rain during turns and climbs.
- [ ] With normal motion, check for a gentle light pulse around 23 active render seconds. Repeat with each reduced-motion setting. Expect no flash, rain or pennant motion. A slow device can take longer because frame deltas are capped.
- [ ] Listen on the target headphones and speakers. Test music into flight, hover, boost, scan, relay placement, retrieval and both result cues. Mute the forest, adjust volume, pause, resume and restart.
- [ ] Test a low-battery flight, failure, success and replay. Confirm dispatch history, weather and mission resources reset correctly. Run a local Vision scan at each site and review the captured roofs.
- [ ] Fly a complete route on the target Intel laptop at the competition resolution. Record frame stalls, fog and lightning acceptance, sound balance and an independent player's observations.
