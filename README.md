# SIGNAL ZERO — Beyond the Last Tower

SIGNAL ZERO is a browser-based 3D drone operations game built with React, Three.js, TypeScript and Vite. Fly over a terrain-constrained valley, scan for distress signals, deploy radio relays, and reconnect three settlements before the battery runs out. AURA provides deterministic tactical guidance; local AURA Vision uses OpenVINO to detect buildings in captured frames.

## Public release contents

- Application source, build configuration, tests and AGPL-3.0 `LICENSE`.
- Representative YOLO11n-derived OpenVINO FP32 model under `model/` (`best.xml`, `best.bin` and sanitized metadata); deployed weight bytes are unchanged.
- Nine CC0 audio assets: drone, UI click, forest, rain, scan, relay placement/retrieval and mission success/failure. **Menu background music is disabled and no menu soundtrack file is included.**
- The separate portable Windows package is in the sibling `Windows-x64/` directory; `Windows-x64/SIGNAL-ZERO.exe` is its double-click entry point. Its ZIP is 153.64 MiB and contains 3,100 verified files; an extracted executable smoke test passed. Runtime licence records are present, but redistribution compliance is still under review.

**Corresponding Source materials are included.** The representative trained PyTorch checkpoint, training records, synthetic dataset, labels, original captures and recovery/evaluation evidence are documented in [the publication audit](docs/SZ-PUBLICATION-AUDIT.md) and checksummed in [PUBLIC-RELEASE-CHECKSUMS.json](docs/PUBLIC-RELEASE-CHECKSUMS.json). The Windows ZIP passed the reported file-integrity and extracted-launcher smoke checks. These results do not establish complete legal redistribution compliance, fresh-clone reproducibility, comprehensive privacy clearance or clean-machine compatibility.

## Gameplay

| Input | Action |
|---|---|
| `W` / `A` / `S` / `D` | Move |
| `Space` / `Ctrl` | Ascend / descend |
| `Q` / `E` | Rotate |
| `Shift` | Boost |
| `F` | Scan; optional local AURA Vision detections |
| `R` | Deploy relay |
| `G` | Retrieve nearest relay |
| `Esc` | Pause / resume |

Gameplay, visuals, settings, and AURA behavior are unchanged by the menu-music removal. Menu button sound effects remain enabled.

## Web build and tests

Requires Node.js and npm. From this directory:

```powershell
npm ci
npm test -- --run
npm run build
npm run dev
```

Vite output is `dist/`; the static Vercel configuration is in `vercel.json`. Hosted gameplay does not contact localhost inference.

## AURA Vision and model provenance

The default model manifest points to `model/` and records hashes for both weights and metadata. The exact training run is `sz05c1-yolo11n-cpu-seed20261213`; the synthetic dataset/recovery run is `sz05b3-recovery-20261213-204707-254`. The selected checkpoint SHA-256 is `7fb2605ec917b6f46497ea32e1b5c588713d43f4aaa43bca2e93b9dfee1f4f9d`. The included dataset has 150 images, 150 labels, split 105/25/20; all 600 image, label and original-capture files were verified against the original. Evaluation is synthetic-only and does not establish real-world accuracy. See `docs/SZ-PUBLICATION-AUDIT.md` for evidence and limitations.

The model is derived from Ultralytics YOLO11n and is declared AGPL-3.0. No Enterprise licence is claimed. Do not claim real-world accuracy from the synthetic dataset results.

## Notices and limits

When offering the Windows download, provide the public Corresponding Source repository URL alongside it; the public repository URL is not yet available. Remaining limitations: full runtime/model redistribution compliance has not been concluded; fresh-clone reproduction and clean-machine compatibility were not verified; the targeted privacy scan is not a comprehensive privacy review. Contributor consent was previously obtained; keep private consent records out of the release. See [Third-Party Notices](THIRD_PARTY_NOTICES.md), [AGPL release plan](docs/SZ-AGPL-RELEASE-PLAN.md) and [publication audit](docs/SZ-PUBLICATION-AUDIT.md). Do not publish the original repository history.

Team VECNA — Contributors

Game for Good 2026 | Intel × CMRIT

Project: SIGNAL ZERO — Beyond the Last Tower
Track: Humanity XP — Open Innovation (Track 3)
Institution: CMR Institute of Technology, Bengaluru
Department: Computer Science and Engineering

Team Members and Contributions

Team Member	Role	Contributions
Vidhwan G	Team Lead & Lead Developer	Core game development, system architecture, 3D environment, gameplay mechanics, AI/ML development, Intel OpenVINO integration, performance optimization and deployment.
Vachana G	Audio Development	Game audio, sound effects, environmental ambience and audio integration.
Veena Mahita	Documentation & Testing	Project documentation, gameplay testing, quality assurance and validation.

Collaborative Development

SIGNAL ZERO was developed collaboratively by Team VECNA, combining software engineering, artificial intelligence, audio development, documentation and quality assurance to deliver an immersive disaster-response gaming experience.

Repository and Contribution History

This repository represents the curated public competition release of SIGNAL ZERO.

The original development repository contains the project’s detailed development history and individual team contributions. A separate public repository was prepared to support responsible asset distribution and licensing requirements.

As a result, the commit history of this public repository does not fully reflect the contributions of every team member. All members are acknowledged above for their respective work.

