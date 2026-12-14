# SZ-02C.7C — Live AURA Vision gameplay integration

## Implementation

The existing `F` scan remains authoritative: it starts a ready mission as before and calls `scanVillage` unchanged. AI capture/inference starts only when that transaction increments the mission scan count (accepted scan with battery cost and existing discovery behavior). Building predictions are advisory only and never affect distress discovery, rescue outcomes, or mission state.

`src/aura-inference.ts` is a dependency-free typed HTTP client and response validator for `http://127.0.0.1:8765`. After each accepted scan, the existing `CaptureBridge.captureLive()` captures rendered gameplay RGB to an in-memory PNG; no normal-gameplay file is written. It posts that blob to `/detect` with a 20-second abort timeout. A gate suppresses duplicate simultaneous requests, and mission restart invalidates pending responses. Capture, network, HTTP, timeout and schema failures become a visible error state and do not throw into gameplay. A service health check distinguishes unavailable from ready.

The AURA advisory panel reports state, number of structures, confidence, actual response inference latency and execution device. A retained image snapshot is shown separately from prediction text; boxes are not projected over a moving camera. The image URL is revoked on replacement, restart, and unmount.

Vite development uses `http://localhost:5173`; the production preview origin `http://localhost:4173` is also explicitly allowed by the service, as is `http://127.0.0.1:5173`. The service reflects only these exact origins in its CORS responses; wildcard origins are not used.

## Focused tests

`src/aura-inference.test.ts` covers response validation, single-flight suppression, service failure/recovery, and stale response discard. Execute:

```powershell
npm test -- --run src/aura-inference.test.ts
npm run build
```

Tests/build were not executable in the implementation environment (shell policy blocked commands); no test pass is claimed. Subsequent operator acceptance confirmed production inference, snapshot-aligned boxes, stationary snapshot annotations during drone motion, empty-terrain scans, restart clearing, and recovery after inference service restart. Python regression tests passed according to operator verification.

## Manual operator acceptance

Terminal 1, from repository root:

```powershell
& .\.venv-openvino\Scripts\python.exe .\ai\inference\local_service.py --model .\runs\aura-vision-openvino\pilot-seed-422-clean --port 8765
```

Terminal 2:

```powershell
npm run dev
```

Open the printed `http://localhost:5173` URL. Start a mission and use `F` to scan, first at a view with a visible structure and then at an empty view.

- [ ] Health reads ready and the service reports CPU.
- [ ] A scan accepted by the mission invokes one image request; rejected scans do not invoke AI.
- [ ] Existing battery cost, cooldown/scan transaction, distress discovery, and mission outcomes remain unchanged.
- [ ] The AURA panel reports `Scanning`, then results or no structures, with confidence, actual inference milliseconds and CPU.
- [ ] Snapshot represents the captured frame; predictions are not pinned over the moving live view.
- [ ] Concurrent key presses do not issue duplicate inference requests; gameplay remains interactive while requests run.
- [ ] Stop the service and scan: an error/unavailable status appears without a crash. Restart it and verify recovery.
- [ ] Restart mission while a request is pending; its late result is discarded and the old snapshot is cleared.
- [ ] AI predictions do not reveal distress signals or change mission/rescue state.
- [ ] No gameplay image is saved to disk.

## Changed files

- `src/aura-inference.ts` — client, response validation, and request gate.
- `src/aura-inference.test.ts` — focused unit tests.
- `src/App.tsx` — post-accepted-scan capture/request and advisory snapshot UI.
- `docs/SZ-02C.7B.md` — verified operator runtime results.
- `docs/SZ-02C.7C.md` — implementation and acceptance procedure.

## Remaining blockers

Build/tests and browser acceptance remain to be run manually. CORS explicitly supports the Vite development and production-preview localhost origins without weakening restrictions. No model or gameplay mechanics were changed.
