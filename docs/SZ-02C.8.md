# SZ-02C.8 — Final AURA Vision packaging and reproducible startup

For current startup, representative model provisioning and explicit pilot rollback, see [SZ-05C.7](SZ-05C.7.md). This document retains the pilot packaging and original acceptance record.

## Final acceptance evidence

Operator-confirmed acceptance: production gameplay inference works; snapshot boxes align with the captured frame and do not follow drone motion; empty terrain scans work; mission restart clears prior detections; service restart recovery works; Python regression tests pass; and production CORS connectivity is resolved. This records operator results, not tests rerun in this implementation session.

| Measurement | Verified result |
| --- | ---: |
| Frozen OpenVINO IR size | 10,748,623 bytes |
| Mean isolated inference | 16.71 ms |
| P95 isolated inference | 22.84 ms |
| Mean isolated end-to-end latency | 24.89 ms |
| P95 isolated end-to-end latency | 30.27 ms |
| Observed production gameplay inference | 75.20 ms |
| Execution device | CPU |
| Processor | Intel Core i7-13650HX |

The isolated benchmark and one observed gameplay measurement have different measurement scopes. No speedup is claimed because there is no comparable baseline. These observations do not measure real-world detection accuracy. The model remains frozen; no retraining, re-export, or optimization is part of this milestone.

## Distribution and integrity

`distribution/aura-vision-openvino/pilot-seed-422-clean/` is the dedicated, versionable inference-model location outside ignored `runs/`. It must contain only `best.xml`, `best.bin`, `model_metadata.json`, `metadata.yaml`, `LICENSE-REVIEW.txt`, and generated `SHA256SUMS.json`. The binaries are not duplicated automatically from the local experimental run in this change. This avoids overwriting or silently distributing a model before the license question is cleared.

From the repository root on the machine holding the already frozen source artifact, after redistribution is authorized:

```powershell
.
scripts\package-openvino-model.ps1 -SourceModelDirectory .\runs\aura-vision-openvino\pilot-seed-422-clean
```

The script refuses an existing destination, checks the model contract and expected XML/BIN sizes, copies only inference artifacts, compares SHA256 hashes across the copy, and creates a manifest for all four files. Preserve that manifest and obtain any required licensing and transfer clearance before using the project-approved acquisition mechanism. The launcher verifies the selected bundle against the pinned digests in [model_bundles.json](../ai/inference/model_bundles.json).

Expected frozen XML and BIN sizes from model metadata are 318,135 and 10,430,488 bytes respectively. Their sum is 10,748,623 bytes. This document does not publish hash strings because packaging/checksum generation was not executed in this session; the script generates them from the approved source during packaging.

## Licensing review

- The model's own `metadata.yaml` identifies Ultralytics YOLO11n and declares **AGPL-3.0**. Model weights/IR redistribution and the obligations for combining this model with the SIGNAL ZERO application require review by the project owner or counsel. Do not distribute the model package externally until this is resolved; the packager writes an explicit review notice and does not assume permission.
- The repository inspection found no upstream license text files. `ai/requirements.txt` pins OpenVINO 2026.5.1, NumPy 2.4.6, and Pillow 10.4.0. Their upstream projects publish Apache-2.0, BSD-3-Clause, and HPND/Pillow licenses respectively; verify exact wheel metadata/notices and retain required notices for the chosen redistribution method.
- This setup installs dependencies from pinned package requirements and does not bundle Python wheels or a virtual environment. The game retains its existing npm lockfile for JS dependency reproducibility.

**Licensing is an unresolved distribution blocker.** The local runtime can be reproduced after setup, but model redistribution requires explicit authorization or a documented approved acquisition route.

## Fresh-clone Windows setup

Prerequisites: Intel Windows x64 PC, Python 3.11 x64 with `py.exe`, Node.js/npm compatible with the repository lockfile, Git, and an approved frozen model package acquired separately. From a PowerShell prompt in the fresh clone root:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\setup-aura-windows.ps1
```

`Set-ExecutionPolicy` is optional where script execution is already permitted. The setup script creates `.venv-aura` and installs the inference pins in `ai/requirements.txt`. See [offline provisioning](SZ-05C.7.md#local-provisioning-and-portability) for a machine with no registry access.

Start both services:

```powershell
.\scripts\start-signal-zero.ps1
```

The launcher verifies the representative model, builds with installed dependencies, and starts the inference service on `127.0.0.1:8765` and the production Vite preview on `127.0.0.1:4173`. Open `http://localhost:4173`. Use **-PilotVision** after shutdown to select the original pilot.

Shutdown:

```powershell
.\scripts\stop-signal-zero.ps1
```

The launcher tracks process IDs in ignored `.signal-zero-processes.json`. If a shell/process was forcibly terminated and a port remains occupied, stop its process from Task Manager or identify it with `Get-NetTCPConnection -LocalPort 4173,8765` and `Get-Process`; do not kill unrelated processes blindly.

The Python service remains bound to loopback. Its explicit allowed browser origins are `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173`, and `http://127.0.0.1:4173`; there is no wildcard CORS. The production game preview is also bound to loopback. Do not expose or port-forward either service.

## Troubleshooting

- **Model package missing:** use the approved acquisition route, verify `SHA256SUMS.json`, then rerun setup.
- **SHA256 mismatch:** do not run inference; reacquire the intact approved package and check the manifest source.
- **Python launcher/dependency failure:** install Python 3.11 x64 with launcher, rerun setup, and inspect pip errors. Do not substitute unpinned versions.
- **Port 8765 or 4173 occupied:** resolve the known process or change only after coordinating the service port/CORS contract; the launcher deliberately stops rather than silently selecting another port.
- **Service health false or process exits:** run the command printed by docs/SZ-02C.7B.md directly in the repository root to view startup diagnostics; verify CPU support and model package files.
- **Browser CORS failure:** use one of the exact allowed origins (`http://localhost:4173` or `http://127.0.0.1:4173`), not a LAN IP or alternate hostname; verify the service is current and listening on loopback.
- **Preview build failure:** check Node/npm and run `npm ci`, `npm run build` directly to see full compiler output.

## Reproducibility and acceptance checklist

- [ ] Resolve model redistribution licensing before transferring model files.
- [ ] Package the frozen IR without changing/re-exporting it; verify the manifest and expected artifact sizes.
- [ ] On a clean Intel Windows PC, run setup and verify all four package hashes.
- [ ] Start via `scripts/start-signal-zero.ps1`; confirm service reports ready and CPU.
- [ ] Open `http://localhost:4173`, perform an accepted gameplay scan, and confirm actual response detections/latency/device.
- [ ] Verify restart clearing, empty scan, service restart recovery, snapshot alignment, and no annotation movement with the live camera.
- [ ] Confirm shutdown releases ports 4173 and 8765.
- [ ] Retain operator hardware, Python/Node versions, package hash manifest, and test results with the release record.

## Changed files

- `scripts/package-openvino-model.ps1` — safe inference-only packaging and SHA256 integrity comparison.
- `scripts/setup-aura-windows.ps1` — pinned inference runtime setup.
- `scripts/start-signal-zero.ps1`, `scripts/stop-signal-zero.ps1` — loopback production launch and shutdown.
- `distribution/aura-vision-openvino/README.md` — dedicated frozen model distribution location.
- `.gitignore` — excludes local AURA venv and launcher process record.
- `docs/SZ-02C.8.md` — acceptance evidence, benchmark, license review, and reproducible instructions.
- `docs/SZ-02C.7B.md`, `docs/SZ-02C.7C.md` — final service and production acceptance records.

## Remaining blockers

The packaging/setup/launcher scripts were not executed in this implementation environment. A hash manifest and model binary package must be generated from the approved frozen source artifact. Model redistribution licensing needs explicit resolution. Fresh-PC reproducibility remains pending operator acceptance.
