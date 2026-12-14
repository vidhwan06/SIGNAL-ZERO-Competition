# SIGNAL ZERO — AGPL-3.0 Public Release Plan

**Preparation status:** Corresponding-source materials for the representative model are included in the public source tree, with operator-reported hash and dataset verification summarized in [`SZ-PUBLICATION-AUDIT.md`](SZ-PUBLICATION-AUDIT.md) and [`PUBLIC-RELEASE-CHECKSUMS.json`](PUBLIC-RELEASE-CHECKSUMS.json). This is not a legal opinion or a declaration of complete redistribution compliance.

## Corresponding Source inventory

| Component | Public source location | Reported status |
|---|---|---|
| Application, build/configuration, tests | `src/`, root package/configuration files | Included |
| Training, recovery, evaluation, export and inference source | `ai/`, `scripts/` | Included |
| Representative OpenVINO model and metadata | `model/`; `ai/inference/model_bundles.json` | Included; four manifest checksums reported matching; model weight bytes unchanged |
| Selected trained PyTorch checkpoint and run records | `ai/reproducibility/representative-training/` | Included; checkpoint SHA-256 reported verified |
| Synthetic dataset, labels, original captures and recovery evidence | `ai/reproducibility/representative-dataset/` | 150 images, 150 labels, 105/25/20 split; all 600 image/label/original-capture files reported verified against original |
| Pretrained YOLO11n provenance | `ai/reproducibility/PRETRAINED-YOLO11N.md` | Version, declared licence, recorded hash and official acquisition route documented; pretrained binary not included |
| Public audio | `public/assets/audio/` | Nine CC0 assets; no menu soundtrack |
| Portable Windows executable | Sibling `Windows-x64/` package/ZIP | 153.64 MiB, 3,100 ZIP files verified, extracted executable smoke test reported passed |

## Model and dataset provenance

Representative training run: `sz05c1-yolo11n-cpu-seed20261213` (YOLO11n, Ultralytics 8.3.0, PyTorch 2.5.1+cpu, Python 3.11.9, CPU, seed 20261213, 100 epochs, batch 8, 640px). The selected trained checkpoint SHA-256 is `7fb2605ec917b6f46497ea32e1b5c588713d43f4aaa43bca2e93b9dfee1f4f9d`. Synthetic dataset/recovery run: `sz05b3-recovery-20261213-204707-254`, with 150 images and 105/25/20 train/validation/test split.

The deployed OpenVINO IR hashes are `da9dc10ad21c8c66ef4c77ead94eb242407d67c2621ea2e12baf1e64387cde64` (`best.xml`) and `e536d78dd3312270abfd939b35d0628c8ce34ee694febb55b62fc550c1ddf1e0` (`best.bin`). The pretrained YOLO11n checkpoint hash recorded by the run is `0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1`; it is not bundled. Applicable Ultralytics AGPL-3.0 terms are declared; no Enterprise licence is claimed.

Reported evaluation uses synthetic stylized-game imagery only. It does not establish real-world emergency/building detection performance.

## Reproducibility boundaries

Training scripts, checkpoint, run records, dataset and recovery provenance are included. The original data-generation process is tied to a historical source commit/branch and worktree guard. **Fresh-clone reproduction has not been demonstrated**; byte-identical regeneration may depend on the source snapshot/assets, browser/renderer, package/runtime versions and hardware behavior. Seed-only reproducibility is not claimed.

## Remaining review before distribution

1. Complete a legal review of AGPL-3.0 obligations for the combined application, derived model and Windows executable; included source files alone do not establish compliance.
2. Verify redistribution terms, notices and any source-availability obligations for every bundled Python/OpenVINO/native/JavaScript/.NET-related component. Runtime licence records are present, but the package-wide redistribution review remains open.
3. Review CC BY 4.0 vegetation attribution/derivatives and other third-party material.
4. Complete a comprehensive privacy and credential review; the reported local-path scan was targeted only. Keep private consent records, certificates and download receipts out of the public tree. Contributor consent was previously obtained.
5. Validate compatibility on a clean Windows machine and separately confirm full gameplay/inference/audio acceptance on the final package. The reported extracted executable smoke test is not clean-machine validation.
6. When distributing the Windows ZIP, publish the public Corresponding Source repository URL alongside the download. The URL is pending publication and must not be invented or implied by this document.

Do not publish the original repository history; use the reviewed clean public source. No commits, pushes, repository creation, uploads or deployments are authorized or claimed by this plan.
