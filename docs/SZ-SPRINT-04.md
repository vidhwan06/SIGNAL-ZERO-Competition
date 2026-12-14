# SIGNAL ZERO · Sprint 04 · Atmospheric Weather

Base commit `b9ceb55` on `feature/sprint-04-weather`.

## Implementation

- **Rain.** A single Three.js `LineSegments` batch draws wind-slanted, depth-tested streaks within a camera-centered 38 × 24 × 38 m volume. Drops fall through a world-space field that wraps around the camera. They fade at the volume edges and near the lens to keep the chase view legible. Low is the default with 144 streaks. Standard uses 384. Off restores the baseline atmosphere and removes the rain batch. The two tiers upload at most 7.9 KiB and 21 KiB of position and color data per active frame, respectively. The attributes are reused, and the geometry and material are disposed when the batch is replaced or unmounted.
- **Distance fog and overcast.** The existing linear fog thickens beyond the foreground, the mountain material adds matching haze, and the light rig reduces direct sun while adding a small amount of sky fill. The scene uses its existing overcast HDR sky. Weather varies smoothly between light and moderate over a 58-second cycle of active render time.
- **Distant lightning.** The first pulse starts after 23 seconds of active render time. Subsequent pulses are spaced 36–52 seconds apart. Each pulse gently raises the existing directional and hemisphere lights over 1.1 seconds. The in-game and operating-system reduced-motion settings suppress moving rain and lightning while retaining slow fog and lighting transitions.
- **Mission lifecycle.** The weather clock waits for scene readiness, freezes on pause and resumes from its previous rain phase. A pause cancels an in-progress lightning pulse. Restart resets the weather to light. Completion, failure, and return to menu unmount the Canvas and release rain resources. Frame deltas are capped at 50 ms to avoid catch-up jumps after a stall.
- **Capture and HUD.** Offscreen live and fixed-pose captures temporarily restore baseline atmosphere and exclude the rain using the existing capture tag. The HTML waypoint, minimap, and HUD retain their own rendering and layout. Weather reads mission status and the restart token. It has no mission state writes.

## Verification

Run these commands from the repository root in PowerShell.

```powershell
npm.cmd test -- src/environment/weather.test.ts src/ui/screens.test.tsx --maxWorkers=1 --minWorkers=1
npm.cmd test -- --maxWorkers=1 --minWorkers=1
.\node_modules\.bin\tsc.cmd -b --pretty false
npm.cmd run build
.\.venv-openvino\Scripts\python.exe -B -m unittest discover -s ai/inference -p 'test_*.py'
git diff --check
```

The focused run passed 47 tests, the full frontend suite passed 372 tests across 23 files, and the Python inference suite passed 28 tests. TypeScript, the production build, and `git diff --check` passed. Vite reported a chunk exceeding its 500 kB warning threshold.

Browser checks covered switching and saving weather quality, pause and resume, restart, and operating-system reduced motion. Paused live captures at the same pose produced byte-identical PNGs with weather enabled and Off. Visual inspection at launch and over Kelagur confirmed legible roofs, waypoint, minimap, and HUD in both weather presets.

## Matched performance

Headless Edge 159 on Windows, hosted mode, 1280 × 720 canvas at DPR 1. Each run used the same fixed Kelagur review pose with a 52° vertical field of view, a 5-second warm-up, and a 15-second sample. The benchmark loaded the pre-weather source from `b9ceb55` for the baseline runs. Frame times are browser animation-frame intervals on this setup. Each run also sampled the Three.js renderer counters.

| WebGL adapter | Configuration | Mean FPS | Median frame | P95 frame | Draw calls | Triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| NVIDIA GeForce RTX 4050 Laptop GPU | `b9ceb55` | 60.00 | 16.6 ms | 18.2 ms | 272 | 2,265,560 |
| NVIDIA GeForce RTX 4050 Laptop GPU | Low | 60.01 | 16.7 ms | 17.5 ms | 273 | 2,265,560 |
| NVIDIA GeForce RTX 4050 Laptop GPU | Standard | 60.03 | 16.7 ms | 18.2 ms | 273 | 2,265,560 |
| NVIDIA GeForce RTX 4050 Laptop GPU | `b9ceb55` repeat | 60.02 | 16.6 ms | 18.3 ms | 272 | 2,265,560 |
| Intel UHD Graphics (0xA78B) | `b9ceb55` | 18.40 | 53.7 ms | 74.9 ms | 272 | 2,265,560 |
| Intel UHD Graphics (0xA78B) | Low | 17.88 | 55.3 ms | 81.0 ms | 273 | 2,265,560 |
| Intel UHD Graphics (0xA78B) | Standard | 18.38 | 53.2 ms | 74.7 ms | 273 | 2,265,560 |

Both enabled tiers added one draw call and one geometry, with the same texture and triangle counts as baseline. The NVIDIA runs were limited to approximately 60 Hz. These are fixed-view development measurements. Foreground flight, higher resolutions, and local inference running alongside the renderer need separate measurement.

The Intel runs used the same camera and renderer configuration across tiers, with Edge configured for in-process GPU rendering and the Intel DXGI adapter explicitly selected. The WebGL renderer identified Intel UHD Graphics via ANGLE D3D11. The full baseline scene already ran below 20 FPS in this Intel setup. One sample per Intel tier gives a snapshot of this setup. [Chromium's D3D11 adapter selection](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/ui/gl/gl_display.cc#77)

To repeat a fixed-view comparison with the app's development tools, run `npm.cmd run dev -- --host 127.0.0.1` and open `http://127.0.0.1:5173/?runtime=hosted&devtools=1`. Launch the operation, open the development panel, select the Kelagur review pose, and use **Measure rendering**. Run each quality at the same viewport and device-pixel ratio. Check the WebGL adapter in the browser before recording hardware-specific results.

## Manual acceptance checklist

- [ ] Launch with no stored preference. Confirm Low is selected and rain starts after the terrain is ready.
- [ ] Fly and turn at treetop and higher altitudes. Check that streaks follow the camera area and do not bleed through terrain. Check settlement roofs, ridge silhouettes, relay markers, the waypoint, and the minimap at light and moderate intensity.
- [ ] Compare Off, Low, and Standard in Settings. Reload and confirm the selected tier persists.
- [ ] Let a lightning pulse run. Check for a gentle light lift. Enable in-game reduced motion and repeat with the operating-system preference. Confirm moving rain and pulses disappear while the distance haze remains.
- [ ] Pause and resume during rain. Pause during a lightning pulse and confirm it does not replay after resume. Restart from pause and confirm the new mission starts at light intensity.
- [ ] Complete a mission, fail a mission, and return to menu. Check the debrief, replay, and return flows. Check that the accepted audio cues still follow those transitions.
- [ ] Run an AURA scan with rain visible and inspect the input preview. Verify weather effects are excluded from the scan image.
- [ ] Repeat the visual checks in a foreground browser on the target Intel integrated GPU and record its actual WebGL adapter and rendering measurements.
