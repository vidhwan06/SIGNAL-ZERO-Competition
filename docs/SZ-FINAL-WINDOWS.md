# SIGNAL ZERO — Final Portable Windows x64 Package

**Prepared and validated:** 2026-12-15  
**Result:** Built, launched and exercised end-to-end on the development laptop. This is a **private validation artifact**, not a public distribution.  
**Scope:** No gameplay, visual, accepted audio or model-weight changes. The accepted production `dist/` build, original audio and validated OpenVINO representative model are used as-is.

## 1. Artifact and entry point

| Item | Value |
|---|---|
| Package directory | `<private-windows-package>` |
| Double-click entry point | `<private-windows-package>\SIGNAL-ZERO.exe` |
| Final file count | **3,101 files** |
| Final size | **409,996,183 bytes (391 MiB)** |
| Launcher SHA-256 | `b852daaf1b4466e81319775f10519b4c1b23e7463789a5126b6d1666f9d44588` |
| Model `best.xml` SHA-256 | `da9dc10ad21c8c66ef4c77ead94eb242407d67c2621ea2e12baf1e64387cde64` |
| Model `best.bin` SHA-256 | `e536d78dd3312270abfd939b35d0628c8ce34ee694febb55b62fc550c1ddf1e0` |
| Notices SHA-256 | `2dcad9c57e8e915d85f5c4a4eb3367a220f659d1450625326b29d98061522cdf` |

The package contains:

```text
SIGNAL-ZERO.exe                 native .NET Framework 4.x launcher
SIGNAL-ZERO-stop.cmd            stop helper
README-QUICKSTART.txt           operator quick start
THIRD_PARTY_NOTICES.md          redistribution notices
LICENSE                         project AGPL-3.0 text
app/                            accepted production frontend build and original audio
runtime/python/                 reconstructed portable Python 3.11.9 + OpenVINO runtime
vision/                         local AURA Vision inference service
model/                          validated representative OpenVINO model bundle
licenses/                       project/runtime licence records and dependency map
```

No `logs/` directory, `runtime/session.ini`, generated browser profile or validation copy is shipped. The launcher creates runtime state and logs on first launch.

### Runtime prerequisites

- Windows x64.
- **Microsoft .NET Framework 4.x** (the launcher uses the Windows-installed framework; no Node.js, Python or compiler is required by the end user).
- A local browser (the launcher opens the default browser).

The launcher listens only on loopback:

- Game: `http://127.0.0.1:4173/?runtime=local`, falling back to `5173` when `4173` is occupied and `5173` is free.
- AURA Vision: `http://127.0.0.1:8765`.
- Inference CORS permits only `127.0.0.1`/`localhost` on ports `4173` and `5173`.

## 2. Commands

Run from the package directory:

```powershell
.\SIGNAL-ZERO.exe              # start both services, wait for health, open browser
.\SIGNAL-ZERO.exe --no-browser # start without opening a browser
.\SIGNAL-ZERO.exe --stop       # stop the tracked package session
.\SIGNAL-ZERO.exe --help       # usage
```

`SIGNAL-ZERO-stop.cmd` is the double-click stop helper. Pressing Enter in the launcher console or closing its console window also stops the tracked session. The launcher refuses a duplicate session and opens/reports the existing instance.

## 3. Validation environment

All executed evidence below is from **this development laptop**, not a clean machine:

| Item | Observed |
|---|---|
| CPU | 13th Gen Intel(R) Core(TM) i7-13650HX |
| Portable Python | 3.11.9 |
| OpenVINO | 2026.5.1 (`2026.5.1-23908-ab249a03430-releases/2026/5.1`) |
| NumPy | 2.4.6 |
| Pillow | 10.4.0 |
| Browser automation | Microsoft Edge headless via local CDP; no network service used |
| Launcher compiler | `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe` during packaging only |

The Python runtime was assembled from the installed Python 3.11 base plus only the required validated packages; an existing virtual environment was **not** copied as a portable runtime.

## 4. Executed validation evidence

Evidence files are in `<private-release-workspace>\build\`:

- `validation-results.json` — package, service, launcher, path, conflict, privacy and hash checks.
- `browser-mission-results.json` — full packaged-game mission and AURA Vision calls.
- `browser-mission-complete.png` — mission-success debrief screenshot.
- `offline-results.json` — non-loopback DNS-blocked smoke run.
- `offline-smoke.png` — offline-like gameplay screenshot.
- `final-package-stats.json` — final sealed package file count, size, hashes and audio inventory.

### 4.1 Launch, services, startup time

- The executable launched from the staged package, started the static game server and the local OpenVINO service, waited for readiness and printed the local AI-enabled URL.
- Startup to ready: **2.523 s** first launch; **1.700 s** on relaunch.
- From a copied destination whose path contains spaces (`<private-release-workspace>\Space Test\SIGNAL ZERO Portal`): **6.973 s** cold run, then served correctly.
- Health returned `ready: true`, the package model path and `execution_devices: ["CPU"]`.
- Game HTML and production JS loaded from `127.0.0.1:4173` (`200`; JS 1,238,573 bytes).
- Portable runtime check reported Python 3.11.9, OpenVINO 2026.5.1, NumPy 2.4.6 and Pillow 10.4.0.

### 4.2 Actual Intel CPU OpenVINO inference

- A direct live sample of `runs/aura-vision-openvino/live-feasibility/multiple-01.png` returned:
  - `status: 200`
  - **1 detection**
  - inference **189.8 ms**, processing **270.5 ms**
  - `execution_devices: ["CPU"]`
- The packaged browser mission made two successful live AURA Vision calls:
  - KELAGUR VILLAGE: **2 structures detected**, CPU, 30.7 ms inference.
  - RELAY SITE 04: **6 structures detected**, CPU, 28.4 ms inference.
- The third distress scan completed the mission; the app intentionally skips the AURA capture once the mission is no longer active. AURA Vision remained enabled throughout.

### 4.3 Full mission with AURA Vision in the packaged game

An automated Edge session loaded the packaged executable's local URL, started Operation 01 and completed the mission using flight, relay deployment and distress scans:

| Result | Observed |
|---|---|
| Outcome | **Mission successful** |
| Grade / score | **A / 100/100** |
| Settlements discovered | **3 / 3** |
| Settlements connected | **3 / 3** |
| Relays deployed | **4** |
| Battery remaining | **76.4%** |
| Mission duration | **01:01** |
| Distress scans | **3** |
| Isolated relays | **0** |
| Browser exceptions | **0** |

This is a real packaged-game run, not the separate Node feasibility simulation. It is still an automated browser run, not a human playtest.

### 4.4 Duplicate launch, shutdown, relaunch

- A second launch returned exit code `0` with:
  `SIGNAL ZERO is already running. Opening existing instance: http://127.0.0.1:4173/?runtime=local`.
- `SIGNAL-ZERO.exe --stop` returned `SIGNAL ZERO package instance stopped.` and both `4173` and `8765` released.
- Relaunch succeeded and produced a new tracked session.
- A redirected/closed stdin no longer causes a false immediate shutdown; pressing Enter with an interactive console still stops the session.

### 4.5 Port conflicts

- When both game ports were unavailable, the launcher exited cleanly with status `1` and a clear `Game port conflict: ports 4173 and 5173 are unavailable` message.
- When inference port `8765` was occupied, the launcher exited cleanly with status `1` and a clear `Inference port 8765 is already in use` message.
- The validation preflight only stopped a stale process whose command line matched `local_service.py`; unrelated workstation processes were left alone.

### 4.6 Offline-like browser run

The package was started and the game was loaded in Edge with **all non-loopback DNS resolution blocked** (`--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`):

- Page, production JS, all audio, environment textures/models and the inference service loaded from `127.0.0.1`.
- **No external network requests** and **no external resource entries** were recorded.
- The live AURA request returned `200`, `execution_devices: ["CPU"]`, 37.6 ms inference.
- Browser exceptions: none.

**Limitation:** the Windows network adapter was not disabled and this was not a clean-machine network-isolation test. The code is loopback-only and the DNS-blocked run passed, but a full adapter-disabled/clean-VM check remains a manual acceptance item. Do not describe this as a completed adapter-off test.

### 4.7 Privacy, audio and model integrity

- Final text-file privacy scan for operator identifiers/local repository paths returned **no matches**.
- Package model metadata local training paths were redacted; the model weights were not changed.
- A build-machine path in NumPy's display-only `numpy/__config__.py` was neutralised; runtime inference does not depend on it.
- Accepted original audio is present as **10 files** under `app/assets/audio/` (drone, forest, rain, mission success/fail, relay placement/retrieval, scan, UI click, main menu). Later teammate audio changes were not introduced.
- Model hashes match `ai/inference/model_bundles.json`; see the table in §1.

## 5. Validation limits and claims not made

- **No clean-machine validation was possible.** The development laptop already has .NET Framework 4.x, graphics drivers, browsers and Windows components. A clean Windows x64 VM or spare machine is still required before claiming clean-machine portability.
- **No human acceptance playtest was performed in this pass.** The full mission was completed by browser automation; use the checklist in §7 for human acceptance.
- **No true adapter-disabled offline test.** See §4.6.
- **A successful 4173 → 5173 fallback was not exercised.** The workstation already had an unrelated development server on `5173`, so the conflict test validated the clear failure path when both game ports are occupied. The fallback code path remains present but is not claimed as executed.
- The launcher executable is unsigned; Windows SmartScreen may warn on another machine. Signing was not requested and no certificate was used.
- No admin rights, paid tooling or public upload was used.
- The package has not been zipped or moved outside `<private-windows-package>`; compute a ZIP hash separately if a transfer archive is created.

## 6. Redistribution and privacy status

**Keep this package private until the remaining third-party conditions are cleared.** It is not a public release artifact.

- The eight raw Pixabay recordings remain under Pixabay integrated-use terms and are **not cleared for standalone/public-repository redistribution**. The package preserves the accepted original audio unchanged.
- The YOLO11n-derived OpenVINO model is **AGPL-3.0-derived** and remains private. Publishing it requires an AGPL-3.0-compliant release with Corresponding Source and applicable weights, or an Ultralytics Enterprise licence. No Enterprise licence is present.
- The portable runtime bundles third-party Python packages. Applicable runtime licence records and dependency maps are under `licenses/`; package-wide notices are in `THIRD_PARTY_NOTICES.md`.
- Written contributor consent for the project's copyrightable work has been obtained and is recorded privately. This resolves the former contributor-consent gate; it does **not** clear Pixabay, Ultralytics, CC BY or other third-party obligations.
- The package must not be published, uploaded, sold, or presented as a standalone audio/model/runtime asset pack.

See `THIRD_PARTY_NOTICES.md`, `docs/SZ-FINAL-LICENSE-REVIEW.md` and `docs/SZ-AGPL-RELEASE-PLAN.md` before any distribution decision.

## 7. Manual acceptance checklist

1. Copy the whole `Windows-x64` folder to a path containing spaces and a non-admin writable location.
2. Double-click `SIGNAL-ZERO.exe`; confirm the console reports both services ready and the browser opens the local AI-enabled game.
3. Open `http://127.0.0.1:8765/health` and confirm `ready: true`, the package model path and `execution_devices: ["CPU"]`.
4. Start Operation 01; complete a full mission manually, including at least one `F` distress scan with visible AURA detections, four relay deployments, and the debrief showing `Mission successful`, 3/3 discovered/connected.
5. Double-click `SIGNAL-ZERO.exe` again while running; confirm it reports the existing instance instead of starting a duplicate.
6. Stop with Enter, `SIGNAL-ZERO-stop.cmd`, and `--stop`; confirm the console closes and ports `4173`/`8765` are released.
7. Relaunch and confirm the game and AURA Vision work again.
8. Optional stronger offline check: disable the network adapter, start the package from a fresh copy, complete a scan and confirm no browser/network errors. Do not perform this if network policy or admin restrictions prevent it; record the result honestly.
9. Confirm no `logs/`, `runtime/session.ini`, browser profile or local absolute paths are added to a distribution copy. Runtime state is generated locally only.
10. Confirm the package is not uploaded or shared until the audio/model/runtime distribution conditions in §6 are cleared.

## 8. Evidence location

All validation evidence is deliberately kept **outside** the package and outside Git staging:

```text
<private-release-workspace>\build\validation-results.json
<private-release-workspace>\build\browser-mission-results.json
<private-release-workspace>\build\browser-mission-complete.png
<private-release-workspace>\build\offline-results.json
<private-release-workspace>\build\offline-smoke.png
<private-release-workspace>\build\final-package-stats.json
<private-release-workspace>\build\SignalZeroLauncher.cs
```

No staging, commit, push, merge, deployment or public upload was performed.
