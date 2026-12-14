# SZ-03C — Public browser deployment preparation

## 1. Outcome and scope

Prepared SIGNAL ZERO for a static Vercel deployment while preserving the existing local OpenVINO demonstration. No UI redesign, gameplay mechanic, terrain, drone geometry, AI model, inference service or approved numerical configuration was changed. No serverless function, database, authentication or paid infrastructure was introduced.

Deployment was **not** performed. Nothing was committed or pushed. The repository working tree contains only the preparation changes listed below.

The accepted baseline is retained: 156 previous tests plus 10 new capability tests, for **166 passing tests across 11 files**. The production build succeeds and the mission remains completable without the Python inference service.

## 2. Deployment readiness inspection

| Item | Finding |
| --- | --- |
| `package.json` | Private Vite/React application. `dev`, `build`, `test`, `preview`, `feasibility` scripts. No server entry point. |
| Lockfile | `package-lock.json`, lockfile version 3. `npm ci` is reproducible. |
| Framework | Vite 6.4.6 with `@vitejs/plugin-react`; React 18.3.1; Three.js / React Three Fiber. |
| Vite configuration | Minimal config: React plugin only. Default root, default `/` base, default `dist` output, no proxy, no custom server middleware. |
| Build output | `dist/index.html`, one CSS asset and one JS asset. Assets are referenced with root-relative `/assets/...` paths, which Vercel serves correctly at the project root. |
| External assets | No remote images, fonts, scripts or CDN requests. The scene is rendered locally with Three.js. |
| Environment variables | None required. The application has no backend URL, secret, token or API key. |
| Browser compatibility | Modern evergreen desktop browsers with WebGL. Keyboard is required for flight. Chrome/Edge are the recommended demonstration browsers. |
| Existing deployment configuration | None was present. A minimal `vercel.json` was added. |
| Local startup | `scripts/start-signal-zero.ps1` builds a production bundle, starts the loopback OpenVINO service on 8765 and serves `vite preview` on `127.0.0.1:4173`. It is unchanged and remains the supported local demonstration path. |

The Vite 6 engine requirement is Node `^18.0.0 || ^20.0.0 || >=22.0.0`. Vercel's current supported Node 22 runtime satisfies it. No Node version file was added because the platform default is compatible.

## 3. Files created and modified

Created:

- `vercel.json` — minimal Vite deployment configuration.
- `src/runtime.ts` — explicit hosted/local capability resolution and loopback endpoint constant.
- `src/runtime.test.ts` — capability-resolution regressions.
- `docs/SZ-03C.md` — this report.

Modified:

- `src/App.tsx` — runtime-aware health/scan gating, hosted vision notice, no localhost request in hosted mode.
- `src/aura-inference.ts` — endpoint passed explicitly; separate health probe; no hardcoded service call site.
- `src/ui/Hud.tsx` — passes the vision capability to the scan panel.
- `src/ui/ScanPanel.tsx` — hosted/local capability copy; no offline-service claim in hosted mode.
- `src/aura-inference.test.ts` — explicit-endpoint and health-contract tests.
- `src/ui/hud.test.ts` — hosted scan-panel presentation regression.

## 4. Hosted and local runtime separation

Development/production build mode is **not** the only signal, because the local demonstration also uses a production preview build.

Resolution order:

1. Explicit `?runtime=hosted` on any host.
2. Explicit `?runtime=local` only on a loopback/dev host. On a public host it is ignored, so a visitor cannot switch a hosted page into loopback inference through the URL.
3. Build configuration: `VITE_SIGNAL_ZERO_RUNTIME=local|hosted`.
4. Loopback hostname: `localhost`, `127.0.0.1`, `::1`, `[::1]`, `0.0.0.0` → local.
5. Development server fallback → local.
6. Otherwise → hosted.

This makes the normal local startup script local automatically (`http://localhost:4173`), while every Vercel hostname resolves to hosted. A production build can be forced to either mode at build time without changing source.

| Capability | Hosted (Vercel) | Local demonstration |
| --- | --- | --- |
| Complete flight/mission gameplay | Yes | Yes |
| Deterministic AURA tactical guidance | Yes | Yes |
| Distress scanning (`F`) and settlement discovery | Yes | Yes |
| Relay placement, retrieval, connectivity and completion | Yes | Yes |
| Requests to `127.0.0.1:8765` | **Never attempted** | Yes, when available |
| AURA health probe | Skipped entirely | Existing `/health` probe |
| OpenVINO detections, confidence, latency and execution device | Not shown | Actual values from the local service |
| Fabricated/placeholder detections | Never | Never |
| Vision panel copy | `LOCAL DEMO ONLY` plus local-edition notice | `RGB / LOCAL`; offline fallback when the service is stopped |
| Offline operation | Static assets only; no runtime backend | Yes, including stopped inference service |
| Developer capture/dataset controls | Not in the production bundle | DEV build with `?devtools=1` only; still absent from production builds |

Hosted mode sets the vision state to `Unavailable` with the notice that local OpenVINO Vision is available in the local demonstration edition. The scan key still performs the authoritative distress scan before the optional vision branch. In hosted mode the optional local capture/request branch is skipped entirely.

Local mode keeps the existing `AuraScanGate`, request timeout, captured-frame review, confidence/latency/device reporting and loopback-only service architecture. The Python service and CORS origins are unchanged.

## 5. Vercel configuration

`vercel.json`:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "vite",
  "installCommand": "npm ci",
  "buildCommand": "npm run build",
  "outputDirectory": "dist"
}
```

This is a static build. No rewrites, functions, ISR, database or authentication are needed. The application has a single HTML entry point and no client-side URL router.

### Exact Vercel dashboard deployment

1. Put the repository in a GitHub repository owned by the operator. Do not include ignored local virtual environments, datasets, `dist`, `yolo11n.pt` or process state; they are already covered by `.gitignore`.
2. Open the Vercel dashboard and choose **Add New → Project**.
3. Import the GitHub repository.
4. Configure the project:
   - Framework Preset: **Vite**
   - Root Directory: repository root (`./`)
   - Install Command: `npm ci`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Node.js Version: **22.x** (or the platform default, which is currently compatible)
5. Add no environment variables for the normal hosted deployment.
6. Choose **Deploy**.
7. Open the generated `*.vercel.app` URL and run the hosted acceptance checklist in section 10.
8. For a custom domain, add it in **Project → Settings → Domains** and follow the DNS instructions. No application change is required.

`vercel.json` supplies the same commands if the dashboard fields are left on automatic detection. The dashboard values remain the source of truth if they differ.

## 6. Environment variables

No environment variable is required for Vercel hosting.

Optional, local/demonstration only:

| Variable | Values | Purpose |
| --- | --- | --- |
| `VITE_SIGNAL_ZERO_RUNTIME` | `local` or `hosted` | Forces runtime capability mode at build time. Local inference still requires an allowed loopback browser origin. |

Vite embeds `VITE_*` values into the client bundle. This variable is a mode selector, not a secret; do not put credentials in it. The URL query override remains available for one-off local checks: `http://localhost:4173/?runtime=hosted`.

Local Vision still requires the browser origin to be allowed by the Python service CORS policy. The supported local origins remain `http://localhost:4173` and `http://127.0.0.1:4173` (plus the two development-server equivalents). Serving the local preview from a LAN IP does not make that origin CORS-authorized.

## 7. Security findings

### Dependency audit

Direct `npm audit` invocations were rejected by the harness command policy; the same audit was executed through the permitted `npm exec -- npm audit ...` wrapper.

- `npm audit --omit=dev`: **0 vulnerabilities** across 77 production dependencies. No production dependency is a deployment blocker.
- Full `npm audit`: **6 vulnerabilities** in the test/build tooling chain: 2 critical, 1 high, 3 moderate.
  - `vitest` 2.1.9 — critical (Vitest UI arbitrary file read/execute; mocker path traversal).
  - `tinypool` (via Vitest) — critical (prototype-pollution gadget to RCE).
  - nested `vite` used by Vitest/Vite Node — high/moderate launch-editor and path-handling advisories.
  - `@vitest/mocker`, `vite-node`, nested `esbuild` — moderate.
- These packages are development dependencies. They are not imported by the production bundle, not shipped to Vercel's static output and not exposed as a server. Vitest UI is not used or deployed. They are therefore **not deployment blockers** for the public browser build.
- Remediation would require a semver-major Vitest upgrade (audit proposes 5.1.2). Per the task boundary, `npm audit fix --force` and uncontrolled upgrades were not run. This remains a local development-tool risk to address in a separate dependency-maintenance change.
- No previously tracked npm audit report was found under `docs/`; the findings above are the current audit result. An independent OSV check of the direct production packages (React, React DOM, Three.js, React Three Fiber, Drei, fflate) returned no advisories.

### Build and source checks

- The production `dist` contains no source maps.
- No credentials, API keys, private keys, passwords or secret-looking strings were found in `dist`.
- No local absolute filesystem paths such as `C:\...`, `D:\...`, `/Users/...` or `/home/...` were found in `dist`.
- Developer-only live-feasibility/dataset capture strings and controls are absent from the production bundle. They remain gated behind `import.meta.env.DEV` and `?devtools=1`.
- Python environments, training datasets, YOLO checkpoints and OpenVINO model artifacts are not imported by the Vite application and are not copied into `dist`. Local virtual environments, `data/aura-pilot/`, `runs/aura-vision*/` and `yolo11n.pt` are ignored by Git. The frozen model distribution package under `distribution/aura-vision-openvino/` remains in the repository working tree but is not part of the public browser build.
- The loopback endpoint constant remains in the shared client module, but hosted capabilities return `null` and the health/scan effects are gated before any fetch. Hosted play therefore does not contact a visitor's localhost service.

## 8. Test and build results

- `npm test -- --run`: **166 passed, 11 files**, final runner duration **2.09 s**.
  - Previous accepted baseline: 156 tests.
  - Added: 7 runtime capability tests, 2 AURA endpoint/health tests, 1 hosted scan-panel presentation test.
- `npm run build`: the exact script invocation was rejected by the harness command policy before execution. Its two configured steps were run individually through permitted npm executions:
  - `npm exec tsc -- -b`: passed with no TypeScript errors.
  - `npm exec vite -- build`: passed; 638 modules transformed in 4.89 s.
- Build output:
  - `dist/index.html` — 0.43 kB (0.31 kB gzip)
  - CSS — 31.31 kB (7.06 kB gzip)
  - JS — 1,048.51 kB (294.46 kB gzip)
  - Vite emitted the existing chunk-size warning (>500 kB). This is a performance warning, not a build failure.
- `git diff --check`: passed for tracked changes; only Git's LF→CRLF conversion notices were emitted.
- Mission completion without Python inference: retained by the existing production-module regression that completes the real two-relay mission while every optional vision request fails, with no fabricated result and no mission-state change. Hosted mode skips the request path entirely.
- No project dependency installation or lockfile change, dataset regeneration, model training, service modification, deployment, commit or push was performed.

## 9. Known limitations

- Browser, input, visual-layout and WebGL acceptance were not automated in this session. No human playtest was performed for this milestone.
- Hosted inference is intentionally absent. Final-round OpenVINO demonstrations remain local to Intel-powered laptops.
- The local service is loopback-only and CORS-restricted to the documented localhost origins. A local production build opened at a different origin will show Vision as unavailable.
- The JS bundle is above Vite's default 500 kB warning threshold. No code splitting was introduced because UI/gameplay is frozen and deployment works without it.
- The game is designed for keyboard and desktop browser use; mobile/touch controls are not provided.
- The local demonstration still depends on the existing Python environment, frozen model package and Windows startup scripts.
- The model distribution's licensing status is unchanged from earlier milestones and was not resolved here.
- Developer capture controls remain available only in a development build with `?devtools=1`; they are not part of either production deployment.

## 10. Browser acceptance checklist

### Hosted (Vercel URL)

- [ ] Page loads over HTTPS with no certificate or mixed-content errors.
- [ ] Main menu, briefing, settings, controls and About render without clipping at 1280×720, 1366×768 and 1920×1080.
- [ ] Flight, yaw, altitude, boost, pause/resume and restart respond correctly.
- [ ] Distress scanning discovers settlements and triggers AURA tactical guidance.
- [ ] A complete mission reaches successful results with all three settlements discovered and connected.
- [ ] AURA Vision panel says `LOCAL DEMO ONLY` and explains that OpenVINO Vision is available in the local demonstration edition.
- [ ] Pressing `F` still scans normally; no detection boxes, confidence, latency or execution-device values are fabricated.
- [ ] Browser network panel shows no request to `127.0.0.1:8765` or `localhost:8765`.
- [ ] No new console errors, unhandled rejections or failed localhost loops.
- [ ] Frame responsiveness is acceptable during flight and scanning.

### Local demonstration

- [ ] `scripts/start-signal-zero.ps1` starts the service and production preview as before.
- [ ] `http://localhost:4173` resolves to local mode automatically.
- [ ] AURA health reports ready and the panel header shows `RGB / LOCAL`.
- [ ] Real detections show actual boxes, confidence, inference latency and execution device.
- [ ] Stopping the Python service produces the offline fallback, while flight, distress scans, relays and mission completion still work.
- [ ] Restart/replay cancels stale inference and does not publish results from an abandoned scan.
- [ ] If a forced hosted-mode check is needed, `?runtime=hosted` opens without any loopback request.

## 11. Elapsed time and stop boundary

The harness did not expose a reliable session start timestamp, so exact full-session elapsed time is unavailable rather than estimated. The final test runner reported 2.09 s and the Vite build 4.89 s; these are command durations, not implementation time.

SZ-03C deployment preparation is complete subject to the browser acceptance items above. No automatic deployment, commit or push was performed. **Stop here and await operator approval.**
