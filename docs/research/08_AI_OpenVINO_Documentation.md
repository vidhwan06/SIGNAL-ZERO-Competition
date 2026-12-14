# SIGNAL ZERO — AURA, Machine Learning and Intel OpenVINO

**Event:** Game for Good 2026 | **Track:** 3 — Humanity XP: Open Innovation (team-reported)
**Prepared:** 12 December 2026 | **Status:** Technical documentation draft; final verification pending
**Evidence baseline:** Read-only OpenCode audits of `7d68209`, `bf7027c` and latest target `056907d` (12 December 2026). Earlier gameplay was tried on the original build; production Vision acceptance and detector timings were reported at `bf7027c`. Latest frontend tests are developer-documented; production build, browser playthrough, live Vision and clean-PC deployment at `056907d` remain unverified.

## 1. Executive summary

SIGNAL ZERO uses deterministic AURA relay advice and a distinct learned AURA Vision detector. At `bf7027c`, the optional vision service invokes local OpenVINO CPU inference on an accepted scan and displays advisory building detections. The developer reports production acceptance at `bf7027c`. At `056907d`, the detector and runtime contract are unchanged, with improved scan UI, lifecycle cancellation and loopback origin compatibility; latest live acceptance is pending. This does not make relay ranking ML-based, nor does it establish operational disaster recognition. The offline relay-policy feasibility pilot and historical MLP smoke benchmark remain separate experiments.

## 2. AURA gameplay intelligence

At `056907d`, deterministic AURA evaluates 225 coarse positions (15 × 15), refines up to eight seeds with up to 200 further evaluations, and evaluates legal placement, base reachability, range and sampled terrain clearance. Up to 16 finalists receive eight first-placement offset probes at ±2 m. Ranking prioritizes estimated affordability, newly connected known targets, tolerance passes, then score and deterministic coordinate tie-breaks. Up to five recommendations are returned. If no immediate connecting candidate exists and inventory/nominal deployment costs permit, AURA evaluates up to 1,800 first/second pairs and may recommend an intermediate relay. It does not trigger lookahead merely because immediate candidates are estimated unaffordable. The player places both manually; advice is recomputed after the first.

Battery estimation includes sampled terrain-following travel, horizontal/vertical time, baseline and movement drain, two seconds per placement, deployment costs and a safety allowance (greater of 0.35 battery units per deployment or 25% of travel energy). This is not a flight-path or battery guarantee. An 11 × 11 exploration-sector search uses accepted scan circles, player position and unknown-objective count, not hidden site coordinates. At zero inventory AURA suggests nearby physical retrieval, but does not optimize which relay to recover. Advice updates about once per second and on relevant mission changes. Finite search/probes can miss valid plans; in a two-step tolerance probe the second site stays fixed and its legality is not fully revalidated for every perturbed first site. No optimality or continuous tolerance guarantee is established. Vision predictions remain separate from relay advice.

| Evidence at 056907d | Developer-reported result |
|---|---|
| Controlled planner P95, all known / four relays | 7.153 / 12.809 ms |
| Robust scripted two-relay layout | 625/625 sampled integer-grid ±2 m perturbations |
| Scripted discovery orders | All six completed with two AURA-selected relays |

These are controlled tests, not browser frame times, human success rates, or proof of optimality. Earlier Relay Site 04 prefix forwarding is fixed with explicit node kinds; tactical projections use known sites, but faint world locators and a hidden DOM snapshot remain. See `src/intelligence.ts:34–189`, `src/mission.ts:60–170`, `docs/SZ-03B.2.md` and `src/feasibility.test.ts`.

AURA is deterministic decision support, not a trained policy. It never autonomously flies the drone or deploys/retrieves relays.

## 3. Relay-policy feasibility study (SZ-02C.2)

An offline seeded simulator evaluates candidate placements on copied mission states. It varies terrain, discoveries, resources and drone position, and evaluates rollouts of up to three placements. This experiment tests whether learning a relay policy would be justified; it is separate from the building-detection vision dataset.

| Reported metric | Committed pilot value |
|---|---:|
| Attempted scenarios | 100 |
| Valid scenarios | 30 |
| Candidate examples | 150 |
| Train / validation / test examples | 100 / 30 / 20 |
| Heuristic vs rollout top-choice disagreements | 1 |
| Meaningful gains | 0 |
| Data generation time | 107.98 ms |

The checked-in report recommends against training on this pilot. This is a valuable feasibility result, not evidence of a trained policy or detector accuracy. The generation time is not model inference latency.

**Evidence:** `docs/SZ-02C.2.md`, `data/sz-02c2-report.json`, `src/training-data.ts`, `scripts/generate-training-data.ts`.

## 4. AURA Vision: synthetic dataset pipeline (SZ-02C.3–SZ-02C.4)

A development-only capture workflow renders the authored game world from a separate camera. Drone, beacon, signal marker and link overlays are masked; the DOM HUD is outside the capture. Geometry projection and sampled visibility produce YOLO-format building bounding boxes. Negative images have empty label files.

| Dataset specification | Audited default |
|---|---|
| Images | 100 synthetic pilot images |
| Resolution | 640 × 640 pixels |
| Class | building (one class) |
| Train / validation / test | 70 / 20 / 10 images |
| Variation | Seeded camera poses and lighting on the same authored map |
| Archive | PNGs, labels, manifest, class names, dataset YAML |
| Label method | Projected geometry with approximate sampled visibility |
| Runtime export verification | Capture/export code present; retain archive and verify on demo PC |

```mermaid
flowchart LR
    A[Game world] --> B[Seeded camera and lighting]
    B --> C[Render PNG images]
    B --> D[Project building geometry]
    D --> E[YOLO bounding box labels]
    C --> F[Dataset archive]
    E --> F
    F --> G[Python dataset validation]
```

Synthetic data is appropriate for a game-world experiment but does not establish performance on real disaster imagery, other maps or unfamiliar environments. The detector class is building; do not imply that the dataset labels survivors, distress signals, floodwater or damaged infrastructure.

**Evidence:** `src/vision-dataset.ts`, `src/vision-export.ts`, `src/App.tsx`, `docs/SZ-02C.3.md`, `docs/SZ-02C.4.md`.

## 5. Detector training and evaluation (SZ-02C.5)

The audited training scripts use Python 3.11, Ultralytics, PyTorch and torchvision. The default detector is pretrained YOLO11n (`yolo11n.pt`), with a CPU fine-tuning workflow. The accepted trained checkpoint is documented, but the following are configured defaults, not verified settings of that run.

| Parameter | Configured default |
|---|---|
| Model | YOLO11n detection |
| Initialization | Pretrained weights |
| Seed | 42 |
| Epochs | 20 |
| Batch size | 4 |
| Image size | 640 |
| Early stopping patience | 5 |
| Training device | CPU |

The validator audits the pilot dataset. Training prepares an absolute-path runtime dataset YAML. The evaluation script accepts a local checkpoint and reports validation and held-out test results separately.

| Evaluation metric | Meaning | Verified value |
|---|---|---|
| Precision | Fraction of predicted detections that are true positives | Pending |
| Recall | Fraction of ground-truth objects successfully detected | Pending |
| mAP50 | Mean average precision at IoU 0.50 | Pending |
| mAP50–95 | Mean average precision across IoU thresholds 0.50–0.95 | Pending |
| TP / FP / FN | Synthetic validation parity at documented operating point | 29 / 0 / 0 for each runtime (developer-reported) |
| Negative-image false positives | Incorrect detections in images without labeled objects | Pending |

Record the confidence threshold, matching settings, dataset version, checkpoint and evaluation split when presenting results. Ten test images from one world provide limited evidence of generalization. The 20-image validation parity counts imply raw precision and recall of 1.0 at that operating point only; do not present them as the official Ultralytics metrics or held-out accuracy. No held-out results or raw evaluation JSON are tracked.

The accepted checkpoint is documented at `runs/aura-vision/pilot-seed-422/weights/best.pt` (Ultralytics 8.3.0, PyTorch 2.5.1+cpu); the checkpoint, XML/BIN and raw evaluation reports are not tracked. The distribution directory contains a README only. The approved frozen package must be obtained separately after checking model/weight redistribution licensing or agreeing an approved acquisition route. Raw evaluation JSON, accepted-run training configuration and held-out results remain missing. Do not infer the training seed from the checkpoint directory name. A clean clone cannot reproduce the AI demonstration unaided.

**Evidence:** `ai/training/validate_dataset.py`, `ai/training/train.py`, `ai/training/evaluate.py`, `ai/training/test_runtime_yaml.py`, `docs/SZ-02C.5.md`.

## 6. Intel OpenVINO conversion and CPU results

The earlier untrained MLP smoke benchmark is historical. The detector now uses the direct Ultralytics exporter (no ONNX) with Ultralytics 8.3.0 and OpenVINO 2024.6.0 in an isolated export environment. OpenVINO 2026.5.1 lacks an API required by that exporter; deployment is separate. The validated clean export is staged atomically with provenance metadata. Older partial exports are not interchangeable. Cross-version load, CPU compile and zero-input inference are developer-reported as passing.

| Runtime contract | Value |
|---|---|
| Precision | FP32 (not FP16 or INT8) |
| Input / output | `[1,3,640,640]` / `[1,5,8400]` |
| Batch / device | 1 / CPU |
| Runtime | OpenVINO 2026.5.1, NumPy 2.4.6, Pillow 10.4.0 |
| Preprocessing | RGB letterbox, normalization, FP32 NCHW |
| Postprocessing | Decode, filter, external NMS, source-coordinate remap |
| Execution | Latency hint, one stream; no PyTorch/Ultralytics runtime dependency |

| Developer-reported result | Value |
|---|---:|
| Hardware / execution device | Intel Core i7-13650HX / CPU |
| Frozen XML + BIN | 10,748,623 bytes |
| Model compilation | 203.46 ms |
| Isolated inference mean / P95 | 16.71 / 22.84 ms |
| Isolated end-to-end mean / P95 | 24.89 / 30.27 ms |
| Warm-ups / timed batch-one calls | 20 / 200 |
| Matched / unmatched predictions | 29 / 0 |
| Mean matched-box IoU | 0.9999996588076301 |
| Maximum absolute confidence difference | 0.0000017881393432617188 |
| One production gameplay detector call | 75.20 ms |

Source: incremental audit of `docs/SZ-02C.6.md:7–30,77–83`, `docs/SZ-02C.8.md:3–18` and `ai/inference/local_service.py:90–114`. These are historical operator-reported results from `bf7027c`; the detector/runtime are unchanged at `056907d`, but timings were not rerun. Raw logs and benchmark JSON are not tracked. Parity measures prediction agreement, not speedup. No comparable PyTorch latency or sustained throughput is available. The gameplay service detector timing includes preprocessing and postprocessing, excludes browser capture/encoding and HTTP round trip, and is not comparable to model-only inference.

For a valid speed comparison, collect comparable PyTorch and OpenVINO latency under the same device, workload, precision and timing boundary. Measure energy separately before claiming power savings. Record raw benchmark logs and runtime versions. NPU/GPU use is not established.

## 7. Implemented integration and player experience

An accepted F scan first executes the authoritative proximity-based mission scan; if the mission remains active, the scan count increase triggers optional AURA Vision capture. The current chase camera renders to an offscreen target, excluding the drone, normal HUD and gameplay markers. The browser encodes an in-memory PNG and sends it via `POST http://127.0.0.1:8765/detect`. A resident Python OpenVINO CPU detector returns JSON boxes, scores, timings and device. The browser validates and displays these in an advisory snapshot panel, including structure count, confidence and service latency. Tactical scan-panel states include processing/results/empty/unavailable/error; detections may prompt visual investigation and a nearby scan, not a world-coordinate target or distress determination. Boxes remain on the captured image, not the moving camera. No images are written in the ordinary scan path, and no labels or mission state are sent. Model outputs do not change mission state, discover distress sites, locate survivors or feed into relay ranking.

The service binds to loopback, loads the model once, exposes `GET /health` and allows only four exact development/preview origins: `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173`, `http://127.0.0.1:4173` (the last added at this target). This is a local boundary, not authentication. It limits request/image sizes and returns HTTP 429 when busy. Browser requests are response-validated, overlapping Vision requests are suppressed, and the timeout remains 20 seconds. An accepted scan triggers Vision only if the mission remains active. Launch, restart, menu return and terminal results clear snapshots and abort the browser request; generation checks discard abandoned results before and after detection. Browser abort does not establish server-side cancellation. Service failures leave gameplay and deterministic AURA usable. Latest live service recovery and UI status must be checked on the submission machine.

```mermaid
flowchart TD
    P[Player input] --> M[Flight and authoritative mission state]
    M --> N[Network rules and deterministic AURA ranking]
    N --> H[HUD relay recommendations]
    M --> S{Accepted scan and mission active}
    S --> C[Offscreen chase-camera capture]
    C --> B[Browser PNG client]
    B --> L[Loopback Python service]
    L --> O[OpenVINO CPU detector]
    O --> J[JSON boxes scores timing device]
    J --> V[Advisory snapshot panel]
    M --> W[World and mission HUD]
    subgraph Offline[Offline model workflow]
      D[Synthetic building images and labels] --> T[YOLO11n training and evaluation]
      T --> E[FP32 OpenVINO export]
    end
    E -. separately obtained model package .-> O
```

## 8. Competition claims and limitations

| Claim | Safe wording at `056907d` |
|---|---|
| Relay recommendations | Deterministic, terrain-aware, resource-aware advice with bounded two-step fallback; independent of Vision |
| Learned vision | Accepted scan can invoke local building recognition; earlier developer-reported production acceptance, latest runtime pending |
| Model performance | 29 matched validation predictions, no unmatched; not generalization or official mAP |
| Intel contribution | FP32 OpenVINO conversion and CPU execution; historical reported detector timings, not rerun |
| Privacy | Loopback processing of rendered imagery; not a security guarantee |
| Social benefit | Intended educational awareness, not demonstrated disaster-response effectiveness |

SZ-02C.7A reports a qualitative review of eight 1920 × 962 chase-camera images: six contained detections, seven predictions total, confidence 0.3498–0.9671. Missed buildings and oversized boxes were observed; one designated negative contained a partly visible building. No annotated live ground truth exists in the audited commit. Training used square images from the same world; the moving widescreen view differs. No real-world, new-map or held-out accuracy claim is warranted. Do not claim a PyTorch speedup, sustained FPS, energy savings, NPU/GPU use, real distress detection or autonomous rescue.

## 9. Evidence request and final verification checklist

Historical developer-reported Vision acceptance at `bf7027c`: SZ-02C.6 reports export, cross-version smoke, real-image inference, 17/17 focused tests, parity and CPU benchmark; SZ-02C.7B reports sequential requests and production CORS; SZ-02C.7C–.8 reports production scans, aligned stationary snapshot boxes, empty scans, restart clearing, service recovery and Python regressions. Duplicate export controls were removed. These are not rerun results for `056907d`.

| Latest milestone | Developer-documented frontend results |
|---|---|
| SZ-03A.3 | 63 tests / 7 files (25 new presentation checks) |
| SZ-03A.4 | 99 tests / 8 files (screen, input, preferences and stale-Vision coverage) |
| SZ-03B.2 | 156 tests / 10 files (57 new cases); runner duration 1.43 s |

Scripted feasibility: three real-terrain layouts completed via mission transactions. One two-relay layout at X/Z (8, −8) and (0, 12) completed with 87.6586% battery in 28.0101 s on the scripted route; 625/625 sampled integer-grid ±2 m perturbations succeeded (alternative 325/625). All six discovery orders completed with two AURA-selected relays in scripted trials. Controlled `getIntelligence` P95 was 7.153 ms with all objectives known and 12.809 ms with four relays. These are not human flight times, browser frame timings, proof of minimum relay count or continuous tolerance guarantees.

Explicit node kinds fix the Relay Site 04 transit bug in source, with regression coverage. AURA observations, placement preview, minimap and 3D links filter hidden settlements. Faint undiscovered world locators and a visually hidden DOM snapshot containing all positions/links remain; do not claim complete information concealment. Production build was blocked before execution in the latest milestone, and browser acceptance/live Vision were not revalidated. Test 1280×720, 1366×768 and 1920×1080, input focus, pause/replay, retrieval confirmation, panel overlap, service failure/recovery and full scan-to-panel latency. Obtain approved model artifact and verify fresh-PC deployment.

On an eligible Windows x64 PC with Python 3.11 x64 and py.exe, Node/npm, PowerShell and the approved frozen model package in `distribution/aura-vision-openvino/pilot-seed-422-clean/`, the documented deployment sequence is:

```powershell
.\scripts\setup-aura-windows.ps1
.\scripts\start-signal-zero.ps1
# Open http://localhost:4173 and perform an accepted F scan.
.\scripts\stop-signal-zero.ps1
```

Setup checks manifest hashes and installs runtime dependencies; start runs `npm ci`, builds and starts the local service and preview. These commands were not executed in any audit. Coordinate with developers before running them; the Git repository alone lacks the model artifact. Confirm the actual URL, service health and both ports released after shutdown.

- [ ] Obtain approved model package and manifest, resolve redistribution licensing.
- [ ] Obtain accepted training summary, actual settings, original validation and held-out metrics and prediction examples.
- [ ] Retain original parity, benchmark and test logs; confirm versions and hardware.
- [ ] Reproduce clean-PC setup, health, scan, empty scan, error/recovery and shutdown.
- [ ] Recheck Relay Site 04 regression, known-only tactical projections and remaining locator/DOM exposure; measure full scan-to-panel latency.
- [ ] Verify final commit, final presentation claims and competition hardware/submission requirements.

## 10. References and provenance

Implementation details and numbers above are drawn from the supplied read-only audits of `7d68209`, `bf7027c` and `056907d`. Paths identify the underlying repository evidence for later verification; this documentation does not independently attest to executed tests or benchmarks.

- Repository snapshots: https://github.com/vidhwan06/SIGNAL-ZERO/tree/7d68209 and https://github.com/vidhwan06/SIGNAL-ZERO/tree/bf7027c and https://github.com/vidhwan06/SIGNAL-ZERO/tree/056907d
- `docs/SZ-02C.6.md`, `SZ-02C.7A.md` through `SZ-02C.7D.md`, `SZ-02C.8.md`
- `ai/inference/export_openvino.py`, `openvino_detector.py`, `local_service.py`, `benchmark.py`, `parity.py`, `verify_runtime_compatibility.py`
- `src/aura-inference.ts`, `src/App.tsx`, `src/aura-vision.css`, `distribution/aura-vision-openvino/README.md`, Windows deployment scripts under `scripts/`
- `docs/SZ-02C.2.md` through `docs/SZ-02C.5.md`
- `data/sz-02c2-report.json`
- `src/intelligence.ts`, `src/mission.ts`, `src/App.tsx`
- `src/training-data.ts`, `src/vision-dataset.ts`, `src/vision-export.ts`
- `ai/training/`, `ai/benchmarks/openvino_smoke.py`, `ai/README.md`
- Latest: `docs/SZ-03A.3.md`, `SZ-03A.4.md`, `SZ-03B.2.md`, `src/intelligence.ts`, `src/ui/`, `src/gameplay-balancing.test.ts`, `src/feasibility.test.ts`, `src/aura-inference.ts:34–54`, `ai/inference/local_service.py:15–22`.
- Related research branch documents: `01_Competition_Requirements.md` through `07_System_Architecture.md`.

**Revision policy:** Preserve the audited baseline, clearly identify new evidence by commit and date, and replace pending claims only after verification. Do not modify game source code, dependencies or configuration as part of research documentation.
