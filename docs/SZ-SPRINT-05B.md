# SIGNAL ZERO · SZ-SPRINT-05B · Final polish

Sprint 05B addresses the seven failed operator checks on `feature/sprint-04-weather`. The Sprint 04 and 05 working tree is the baseline. Operator acceptance remains pending.

## Failures and corrections

| Failed check | Cause observed in Sprint 05 | Correction |
| --- | --- | --- |
| Flood aftermath | The narrow ford and regular roadside objects read as ordinary scenery. The road shoulders lacked visible deposits and waterlogged damage. | Terrain-following silt, damp wheel tracks and broken road edges surround the existing ford. A lower stained depth gauge, broken rails and irregular driftwood show where water crossed the road. The southern outpost has a smaller muddy apron below its supply cache. |
| Relief shelters and supplies | The tarp looked like a flat sheet on tall poles. Matching stacks and a straight wall of identical bags made the caches look arranged. | A pitched tarp has a windward skirt, a clear approach, and stakes and poles seated individually on the slope. The supplies sit on low pallets with varied case sizes and orientations. Fewer bags and a smaller, terrain-seated boat leave the approach open. |
| Rain | One short field concentrated streaks in front of the camera. The near lens fade and uniformly pale lines made depth and contrast inconsistent. | Two depth ranges share the existing world-space line batch and 144/384 budgets. Drops follow the same wind slope, using different speeds and a soft tail and head for contrast. Depth and volume edges fade before individual streaks wrap. |
| Fog | Foreground and distant terrain used separate haze colors. Weather pulled the far plane inward enough to flatten middle-distance features and leave a separate tint on the backdrop. | A longer distance falloff leaves the chase view clear. The playable fog and backdrop share an overcast horizon tint, with more haze in distant saddles and more contrast on high ridges. The HDR sky and shadow setup are retained. |
| Lightning | A pulse boosted both directional and hemisphere lighting, brightening the whole foreground for about a second. | A 0.58-second pulse affects one distant part of the mountain backdrop. The first pulse starts after 38 active render seconds, followed by intervals of 48–66 seconds. Both reduced-motion settings suppress it, and pausing during a pulse cancels it. |
| Environmental audio | Forest playback stayed at a fixed gain through the storm. Motor gain and pitch rose sharply under load, and its fade could overlap result cues. The existing menu music was still prominent before launch. | The forest volume control remains the player’s baseline. Storm intensity gradually lowers its effective gain to 58% of that level at peak storm. The motor has a quieter hover, a smaller pitch range and a short duck for accepted scan and relay cues. Result cues stop in-progress tactical audio and get a faster motor fade. Music gain is lower and playback remains limited to the menu and briefing. |
| Mission urgency | Dispatch acknowledged events, but it rarely connected a stalled mission to the remaining outages or available resources. A routine call could delay the first low-battery message. | Restoration and loss calls report the actual remaining outage count. Low and critical battery thresholds and an empty relay inventory have distinct, actionable calls. A single reminder per 45-second stall explains what the outage prevents. Confirmed progress briefly holds the message area, and new discoveries or link changes take precedence. Outage totals are public from briefing and unscanned sites remain unnamed. |

Flood and shelter details are visual geometry under the existing AURA capture exclusion. Their changes do not alter terrain height, water simulation, collisions, settlement positions or radio propagation. The sediment uses one additional transparent batch so its edges blend over the existing gravel and grass. It adds no textures or shadow casters. Rain uses the existing line buffers and atmospheric illumination uses the existing mountain material.

## Verification

| Check | Result |
| --- | --- |
| Focused scenery, weather, dispatch, screens and audio checks | 97 passed across 6 files. |
| Full frontend suite | 387 passed across 25 files, including real-terrain four- and five-relay routes, discovery-order coverage, relay recovery and battery failure. |
| Python inference suite | 28 passed. |
| TypeScript and production build | Passed. Vite reported the existing bundle-size warning. |
| Git whitespace check | Passed with LF-to-CRLF conversion warnings. |
| AURA capture isolation | Live and fixed PNGs matched by SHA-256 at all three settlements with weather and Lifeline scenery enabled and disabled. The paused comparison warmed each capture path before hashing. In an earlier run, Ridge Outpost’s first live render differed from its own repeat by one blue level in two pixels, before toggling weather or scenery. |
| Browser lifecycle | Hosted-mode Edge exercised Off, Low and Standard, app and OS reduced motion, forest volume and manual pause across restart, motor gain during flight and hover, scan ducking, placement and retrieval cues, link restoration, both result cues and replay. A test-only clock advance verified lower forest gain in Standard weather and observed the distant light pulse at 38.2 active render seconds. Pausing cleared the pulse. Tests observed application and media state. |

Local evidence is in `runs/aura-vision/sz-sprint-05b/` (Git-ignored). Representative views are `qa-ford.png`, `qa-shelter.png`, `qa-ridge.png`, `qa-valley.png`, `qa-storm-valley.png` and `qa-distant-light.png`. `capture-isolation.json` records the capture hashes and `qa.json` records the browser checks. The fixed review camera moves independently of the drone, so distance and heading instruments in those images refer to the drone’s actual position.

### Matched Intel UHD comparison

One Low-preset pair used headless Edge with ANGLE D3D11 on Intel UHD (0xA78B), the same fixed Kelagur camera, 1280 × 720 at DPR 1, and the existing measurement window of 5 seconds of warm-up and 15 seconds of sampling.

| Metric | Sprint 05 | Sprint 05B |
| --- | ---: | ---: |
| Average FPS | 18.48 | 18.33 |
| Median frame time | 54.1 ms | 54.1 ms |
| p95 frame time | 59.3 ms | 63.9 ms |
| Draw calls in the sampled view | 275 | 275 |
| Rendered triangles | 2,271,658 | 2,271,528 |

The average fell about 0.8% and p95 increased by 4.6 ms in this pair. A single sample at a fixed camera does not establish the cause or the cost of other views. Interactive performance on Intel UHD remains limited.

## Remaining limitations

- The ford and outpost share the existing shallow channel and terrain. Mud and pooled runoff are visual, so they have no effect on movement, water level or relay placement.
- Distant illumination is visible when its affected ridge is in view. The scene has no lightning bolt or added thunder track.
- The sprint uses the existing game recordings. There is no storm-specific field recording, and reducing forest gain does not establish that the soundscape fits the storm. Cue recognition and mix balance on target speakers and headphones require manual listening.
- Fixed-camera browser checks and automated replay do not establish visual quality, human-piloted mission pacing or acceptance of all 17 previously passed checks.

## Seven-item manual retest

- [ ] **Flood aftermath.** Fly across the ford from both sides, then approach the southern outpost. Identify the washed-out road edge, residue and stranded debris without reading AURA. Check ground contact from low altitude.
- [ ] **Relief shelters and supplies.** Circle the eastern shelter and southern supply cache. Check pole bases, canvas proportions, access to the pallets, boat contact and the spacing of supplies.
- [ ] **Rain.** Compare Low and Standard against dark terrain and bright sky while hovering, climbing and turning. Check that streaks fall in the same wind direction and pass through the view at different depths.
- [ ] **Fog.** Compare Off, Low and Standard from the valley floor and above a ridge. Nearby buildings should stay legible, with progressive contrast loss through the forest to the far mountains.
- [ ] **Lightning.** Face north toward the distant backdrop from the central valley for the first pulse. Check for brief local illumination and steady foreground lighting. Repeat with reduced motion and verify the effects stop.
- [ ] **Environmental audio.** Listen on target headphones and speakers from briefing through hover, cruise, boost, scan, place, retrieve, success and failure. Compare forest playback in light and heavy weather. Check mute, manual pause, resume and replay.
- [ ] **Mission urgency.** Fly a complete route. Verify that discovery and restored or lost links lead the dispatch, low and critical battery calls are distinct, exhausted inventory offers a useful recovery action, and restart resets the notices. Let a route stall once and check that the consequence reminder does not repeat without progress.
