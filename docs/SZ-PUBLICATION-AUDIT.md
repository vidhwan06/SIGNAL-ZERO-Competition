# SIGNAL ZERO — Corresponding Source and Privacy Audit

**Status:** Corresponding-source artifacts and the stated integrity checks are reported complete by the operator. This audit distinguishes those verified results from legal and operational limitations that remain. The operator results below are recorded from the provided verification report; no tests, builds, copies, package edits, commits or deployments were performed during this documentation-only correction.

## Verified publication results

Evidence/checksum summary: [`PUBLIC-RELEASE-CHECKSUMS.json`](PUBLIC-RELEASE-CHECKSUMS.json).

| Check | Reported result |
|---|---|
| Candidate publication inventory | 877 files |
| Largest individual file | 20.41 MiB |
| Selected representative trained checkpoint | Included; SHA-256 verified: `7fb2605ec917b6f46497ea32e1b5c588713d43f4aaa43bca2e93b9dfee1f4f9d` |
| Synthetic dataset | 150 images, 150 labels; 105/25/20 train/validation/test |
| Dataset image/label/original captures | All 600 files verified against the original |
| Sanitization | Eight metadata files sanitized; targeted local-path scan passed |
| OpenVINO model manifest | All four recorded model checksums match |
| Audio | Nine CC0 assets; no menu soundtrack |
| Windows ZIP | 153.64 MiB; 3,100 files verified; extracted executable smoke test passed |
| Contributor consent | Previously obtained; private consent records are not included |
| Portable runtime notices | Runtime licence records are present |

The selected run is `sz05c1-yolo11n-cpu-seed20261213`: YOLO11n, Ultralytics 8.3.0, PyTorch 2.5.1+cpu, Python 3.11.9, CPU, seed 20261213, 100 epochs, batch 8, 640px; checkpoint selection used validation fitness. Dataset generation/recovery run: `sz05b3-recovery-20261213-204707-254`, seed 20261213. The pretrained `yolo11n.pt` SHA-256 recorded by the training summary is `0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1`; see [`PRETRAINED-YOLO11N.md`](../ai/reproducibility/PRETRAINED-YOLO11N.md) for version, AGPL-3.0 route and acquisition/hash instructions. The pretrained binary itself is not included.

The model's unchanged OpenVINO weight hashes are:

- `best.xml`: `da9dc10ad21c8c66ef4c77ead94eb242407d67c2621ea2e12baf1e64387cde64`
- `best.bin`: `e536d78dd3312270abfd939b35d0628c8ce34ee694febb55b62fc550c1ddf1e0`

## Corresponding-source materials

The public source includes the selected trained checkpoint, training configuration and summary, training trace, selection/evaluation records, synthetic dataset and labels, original captures, manifests, source/recovery provenance, and the relevant training/recovery/evaluation/export/inference scripts. The 150-image dataset records 105 training, 25 validation and 20 held-out test samples. Exact file paths are under `ai/reproducibility/representative-training/` and `ai/reproducibility/representative-dataset/`; the trained checkpoint and dataset files were reported individually verified. Model metadata and manifest hashes are reported in `PUBLIC-RELEASE-CHECKSUMS.json`.

Metrics are from synthetic stylized-game imagery only; they do not establish real-world building, disaster, flood or emergency-detection accuracy. Evaluation results are not a field-performance claim.

## Reproducibility limitations

The dataset, labels and recovery/source manifests are included and verified. However, the generation process records a historic source commit/branch and has guards tied to that worktree. **Fresh-clone reproduction has not been demonstrated.** Byte-identical reruns may depend on the original source snapshot/assets, browser/renderer, package versions and runtime/hardware behavior. The seed alone is not a guarantee of byte-identical data or training output. No retraining was performed for this audit.

## Privacy and file-list review

The operator reports 877 candidate publication files, eight sanitized metadata files and a passing targeted local-path scan. The report also confirms the 600 dataset image/label/capture files against the original. This is not a comprehensive privacy/security review. Before publication, review the complete file inventory and binaries for credentials, personal identifiers, certificates, browser/profile artifacts, caches, local paths and the eight historical Pixabay recordings. Keep private contributor-consent records and certificates out of the public tree. Do not publish the original repository history.

## Licensing and distribution limitations

- The source project and YOLO-derived representative model are declared AGPL-3.0; the corresponding source materials are included as described above. The legal sufficiency of the combined work and distribution route has **not** been determined here.
- Portable runtime licence records are present. Full package-wide review of redistribution restrictions, required notices/source availability, native components and any separate terms remains outstanding. The launcher relies on .NET Framework 4.x on the target machine.
- Review CC BY 4.0 vegetation attribution and treatment of derivatives, plus all other third-party material. Having licence text/records does not itself establish permission or compliance.
- **Complete redistribution compliance is unresolved.** No blanket legal clearance is claimed.

## Windows delivery and remaining operational checks

The reported ZIP is 153.64 MiB/3,100 files and passed file verification plus an extracted executable smoke test. This is not clean-machine compatibility testing. **Clean-machine compatibility remains unverified.** A human gameplay/audio acceptance on the final public package and full mission/inference revalidation after extraction are not claimed by the executable smoke test.

When distributing the Windows ZIP, provide the public Corresponding Source repository URL alongside the download. The URL must be added once the clean source repository has been published; it is not asserted in this tree.

No tests, builds, commits, pushes, repository creation, uploads or deployments were performed in this documentation correction. No game code, frontend build, audio, model, dataset, launcher, Windows package or ZIP was modified.
