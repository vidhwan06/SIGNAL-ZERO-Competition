# SIGNAL ZERO · Final validation and release readiness

Consolidated release evidence for the frozen gameplay build. This document records verified results, hardware measurements, known limitations and release blockers. No gameplay, visual, audio or AI model behaviour was changed during this validation pass.

## Verified results

| Check | Result | Source / note |
| --- | --- | --- |
| Frontend test suite | **393/393 passed** across 25 files | Re-run during this validation pass (`npm test -- --run`, 8.97 s) |
| TypeScript check | Passed | Re-run (`npm exec tsc -- -b`) |
| Production build | Passed | Re-run (`npm exec vite -- build`, Vite 6.4.6, 677 modules, 4.27 s); emits the existing >500 kB chunk-size advisory (JS 1,238.57 kB / 363.10 kB gzip, CSS 33.31 kB / 7.42 kB gzip) |
| Python inference tests | **28/28 passed** | Verified result carried from the completed acceptance run; not re-run in this documentation pass |
| Final bug-fix acceptance | **9/9 passed** | Verified manual acceptance result |
| Live AURA acceptance | **7/7 passed** | Verified manual acceptance result |
| Mission connectivity | All three villages successfully scanned and connected | Verified live result (Kelagur Village, Relay Site 04, Ridge Outpost) |
| OpenVINO runtime | **2026.5.1** | `2026.5.1-23908-ab249a03430-releases/2026/5.1` |
| Git whitespace check | Passed with LF→CRLF advisories | `git diff --check` |

Detailed bug-fix, keyboard, relay and audio browser evidence is recorded in [SZ-FINAL-BUGFIX.md](SZ-FINAL-BUGFIX.md). Browser evidence directories under `runs/` are Git-ignored and are not part of a clone.

## Hardware benchmarks

Benchmarks below are measurements of **detector/inference workloads**, not foreground gameplay frame rate. They are not accuracy evaluations.

### Synthetic input — device comparison

20 warmups and 100 measured iterations; actual execution devices confirmed and finite outputs on both.

| Device | Mean | Median | P95 |
| --- | ---: | ---: | ---: |
| Intel i7-13650HX (CPU) | 14.13 ms | 13.53 ms | 17.65 ms |
| Intel UHD GPU.0 | 23.06 ms | 22.81 ms | 24.62 ms |

### CPU validation-image benchmark

20 warmups and 200 measured iterations, batch size 1, FP32 `[1,3,640,640]` input, synchronous, `LATENCY` hint. Recorded against the local `pilot-seed-422-clean` OpenVINO IR.

| Metric | Value |
| --- | ---: |
| Mean inference | 13.76 ms (13.758 ms) |
| P95 inference | 16.33 ms (16.326 ms) |
| Mean preprocessing | 6.24 ms (6.239 ms) |
| Mean postprocessing | 0.33 ms (0.327 ms) |
| Mean end-to-end processing | 20.32 ms (20.325 ms) |
| P95 end-to-end processing | 23.24 ms (23.237 ms) |
| Compilation | 185.17 ms (185.172 ms) |

Evidence: `runs/aura-vision-openvino/benchmark.json` (Git-ignored local artifact; not shipped in the repository). The benchmark JSON records inference median 13.42 ms, min 13.01 ms, max 18.10 ms, first inference before warmup 16.05 ms, and notes: "Single-process CPU latency benchmark; no PyTorch speedup claim is made."

## Hardware limitations and recommendations

- Foreground Intel UHD gameplay was manually observed to be **laggy**. Exact foreground FPS was not measured.
- Fixed-camera headless measurements and detector benchmarks do not establish foreground gameplay FPS.
- **Recommended configuration:** Intel CPU OpenVINO inference with RTX 4050 rendering, subject to competition hardware requirements.
- No new accuracy claim is made in this document. Model accuracy, parity and held-out evaluation are frozen from `docs/SZ-05C.4.md` and `docs/SZ-05C.5.md`, including their stated limits (small held-out set, five negative frames, limited settlement diversity, one missed heavily occluded distant building).

## Release audit

### Production build and deployment

- `vite.config.ts` is minimal: React plugin only, default root and `/` base, no proxy or server middleware.
- `npm exec vite -- build` passes and produces `dist/index.html`, one CSS asset and one JS asset with root-relative `/assets/...` paths. Vercel serves these at the project root.
- `dist/` contains no source maps and no local absolute paths (`D:\`, `C:\`, `/Users/`, `/home/`).
- `dist/` contains the localhost endpoint constant (`127.0.0.1:8765`), but hosted capability returns `null` and the health/scan effects are gated before any request; hosted play does not contact visitor localhost.
- `vercel.json` specifies `framework: vite`, `installCommand: npm ci`, `buildCommand: npm run build`, `outputDirectory: dist`. No functions, rewrites, database or authentication are configured.
- No remote images, fonts, scripts or CDNs are referenced; all assets are local.
- `package-lock.json` (lockfile v3) is present; `npm ci` is reproducible.
- Vite chunk-size advisory is a performance/maintenance note, not a release blocker.

### Environment variables and secrets

- No environment variable, API key, backend URL or credential is required for hosted deployment.
- Optional build-time variable: `VITE_SIGNAL_ZERO_RUNTIME=local|hosted` (mode selector only; not a secret).
- No secret files, private keys, certificates or `.env` files were found in the repository or `dist/`.
- `model_metadata.json` inside the locally packaged model contains a local Windows source-checkpoint path; model artifacts and `runs/` are Git-ignored and must not be published.

### Local setup verification

Instructions in [README](../README.md) were checked against the actual scripts and local packages:

| Item | Verified behaviour |
| --- | --- |
| `scripts/setup-aura-windows.ps1` | Requires `py -3.11`, creates `.venv-aura`, installs `ai/requirements.txt` (OpenVINO 2026.5.1, NumPy 2.4.6, Pillow 10.4.0); does not download a model |
| `scripts/start-signal-zero.ps1` | Default selects representative bundle at `runs/aura-vision-openvino/sz05c5-representative-fp32`; `-PilotVision` selects `distribution/aura-vision-openvino/pilot-seed-422-clean`; `-Development` uses Vite dev server on port 5173; production mode builds and serves preview on `127.0.0.1:4173`; verifies all four SHA-256 digests against `ai/inference/model_bundles.json`; checks CPU execution via `/health`; starts `ai/inference/local_service.py` on port 8765 |
| `scripts/stop-signal-zero.ps1` | Stops managed game/service; `-VisionOnly` stops only inference |
| `scripts/package-openvino-model.ps1` | Packages `best.xml`, `best.bin`, `model_metadata.json`, `metadata.yaml` plus `SHA256SUMS.json` and `LICENSE-REVIEW.txt`; refuses to overwrite an existing destination; verifies source/package sizes and hashes |
| Model bundle packaging | Both model locations are Git-ignored and **not delivered by a clone**. The local pilot bundle exists with its four artifacts and `SHA256SUMS.json` matching `model_bundles.json`; it is not part of the public release. Representative bundle exists locally under `runs/`. |
| `ai/inference/local_service.py` | Loopback-only CORS allowlist: `localhost`/`127.0.0.1` on ports 5173 and 4173; `/health` and `/detect`; one image at a time |

## Release blockers and unresolved concerns

1. **Pixabay redistribution is unresolved.** The eight restored Sprint 03A recordings are present in the current tree and in Git history. Standalone redistribution remains unresolved, including raw assets in public repository refs or downloadable archives. The menu track was recorded as Content ID registered. Do not claim licensing clearance. A CC0 backup exists locally at `D:/SIGNAL-ZERO-AUDIO/cc0-pre-restoration-20261214` for a future replacement build; previously published Git history requires a separate decision.
2. **Model redistribution is conditional.** The frozen OpenVINO bundle metadata identifies Ultralytics YOLO11n and declares AGPL-3.0. The licence determination is resolved: publish only as part of an AGPL-3.0-compliant release (including Corresponding Source and applicable weights) or under an Enterprise licence. Model files are Git-ignored and must remain private until the AGPL package and metadata privacy scrub are complete. Contributor consent has been obtained and is recorded privately.
3. **Vegetation licence verified.** The Gravel Rally tree pack is the Sketchfab model by Deni S. (`deni_spa`) under CC BY 4.0. `docs/ASSET_LICENSES.md`, `public/assets/environment/manifest.json` and `THIRD_PARTY_NOTICES.md` now record the source URL, required credit and modifications. Poly Haven assets are CC0.
4. **Intel UHD gameplay limitation.** Foreground gameplay on Intel UHD was observed as laggy; exact foreground FPS was not measured. Use CPU OpenVINO inference with RTX 4050 rendering where permitted by competition hardware requirements.
5. **Audio level caution.** The restored mission-success track decodes to a peak of +1.32 dBFS before mixer gain; its original bytes and unity default were preserved. Check on target hardware.
6. **Release scope: private records.** Private license certificates, download receipts and personal identifiers must be excluded from the public release. None were found in the tracked tree, but do not add them.
7. **Untracked tool file.** `scripts/inspect-environment-assets.mjs` must remain untracked (do not stage it).
8. **Development dependency advisories.** Historical audit in `docs/SZ-03C.md` records 0 production vulnerabilities and 6 advisories in the Vitest/test/build tooling chain. They are not shipped in the static build and are not deployment blockers; remediation requires a separate upgrade task.

## Release-readiness checklist

- [ ] Freeze scope: no gameplay, visual, audio or AI model changes; ignore any subsequent teammate audio edits and preserve the accepted original audio configuration and rain ambience.
- [ ] Confirm the working tree matches the accepted build: frontend 393/393, Python 28/28, bug-fix 9/9, live AURA 7/7.
- [ ] Confirm `npm exec tsc -- -b` and `npm exec vite -- build` pass; inspect `dist/` for no secrets/source maps/absolute paths.
- [ ] Confirm `vercel.json` and `package-lock.json` are present and no environment variables are required for hosted deployment.
- [ ] Confirm the hosted build never requests `127.0.0.1:8765` and shows the local-only Vision notice.
- [ ] Confirm local mode starts only with a provisioned bundle whose four hashes match `ai/inference/model_bundles.json`, and that CPU execution is reported.
- [ ] Confirm model bundles, `runs/`, `data/`, `.venv-*`, `node_modules/`, `dist/`, `yolo11n.pt` and `.signal-zero-processes.json` are not staged/published.
- [ ] Confirm `scripts/inspect-environment-assets.mjs` remains untracked and is not staged.
- [ ] Confirm no private license certificates, download receipts or personal identifiers are present in the release tree.
- [ ] Confirm the Pixabay, AGPL-3.0 and third-party notices are included and no licensing clearance is claimed; confirm the privately recorded contributor consent is on file and complete the public repository/model package plan before any public distribution.
- [ ] Confirm README setup commands match the scripts and the packaged local model state.
- [ ] After approval only: stage the files listed below, commit, and deploy. (No staging, commit, push, merge or deploy was performed in this pass.)

## Recommended staging plan

Stage **only** the release source, assets, tests and documentation below. Do not use `git add -A` or `git add .`.

**Modified files**

```
docs/assets/AUDIO_CREDITS.md
docs/assets/AUDIO_REGISTER.md
src/App.tsx
src/DronePropellerPlayer.test.ts
src/DronePropellerPlayer.tsx
src/ForestAmbiencePlayer.tsx
src/UIButtonAudioPlayer.tsx
src/audio-cues.test.ts
src/audio-cues.ts
src/environment/Environment.tsx
src/environment/atmosphere.ts
src/mission.ts
src/ui/Hud.tsx
src/ui/MainMenu.tsx
src/ui/MissionBriefing.tsx
src/ui/MissionResults.tsx
src/ui/ScreenPrimitives.tsx
src/ui/SettingsPanel.tsx
src/ui/guidance.ts
src/ui/hud.test.ts
src/ui/preferences.ts
src/ui/screen-input.ts
src/ui/screens.css
src/ui/screens.test.tsx
src/ui/tactical.ts
```

**New files to include**

```
README.md
docs/SZ-FINAL-VALIDATION.md
docs/SZ-FINAL-AUDIO.md
docs/SZ-FINAL-BUGFIX.md
docs/SZ-SPRINT-04.md
docs/SZ-SPRINT-05.md
docs/SZ-SPRINT-05B.md
docs/assets/evidence/freesound-167034-cc0.md
public/assets/audio/environment/rain_ambience.mp3
src/RainAmbiencePlayer.tsx
src/useLoopVolume.ts
src/environment/WorldAtmosphere.tsx
src/environment/lifeline.ts
src/environment/lifeline.test.ts
src/environment/rain.ts
src/environment/weather.ts
src/environment/weather.test.ts
src/ui/dispatch.ts
src/ui/dispatch.test.ts
```

**Explicitly excluded from staging**

- `scripts/inspect-environment-assets.mjs` — leave untracked.
- All Git-ignored local state and artifacts: `node_modules/`, `.venv-*`, `dist/`, `runs/`, `data/aura-pilot/`, `yolo11n.pt`, `.signal-zero-processes.json`, model bundles under `runs/aura-vision-openvino/` and `distribution/aura-vision-openvino/pilot-seed-422-clean/`, Python caches.
- Any private license certificates, download receipts or personal identifiers.
- Any audio changes made after acceptance (teammate edits): do not stage them; preserve the accepted original audio configuration and rain ambience.
