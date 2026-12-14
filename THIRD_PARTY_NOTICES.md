# SIGNAL ZERO — Third-Party Notices

**Public release review date:** 2026-12-15
**Scope:** The release tree contains SIGNAL ZERO source, a representative OpenVINO model, a public frontend build, and a separate portable Windows x64 executable/package. Public audio comprises nine CC0 files; main-menu background music is disabled and excluded. This file supplements [LICENSE](LICENSE) (GNU AGPL-3.0); it is not legal advice or a legal-clearance opinion.

## 1. Licence scope

SIGNAL ZERO's original source code, documentation and original project assets are released under **GNU Affero General Public License v3.0 (AGPL-3.0)**. Third-party material is **not relicensed by AGPL-3.0**; each item remains under its own licence and attribution/redistribution conditions.

This public release was assembled to remove the eight Pixabay recordings from the accepted private build. The public audio set is the verified CC0 archive identified in the release preparation record. Private workstation paths and the accepted private package are not part of this release.

## 2. Software dependencies

### JavaScript / TypeScript

Pinned in `package.json` and `package-lock.json`. Dependencies are installed by `npm ci`; they are not vendored as source trees. The lockfile and each installed package's licence file provide the dependency set and notice texts.

| Dependency | Declared version | Licence | Role |
|---|---|---|---|
| `@react-three/drei` | `^9.122.0` | MIT | Three.js React helpers |
| `@react-three/fiber` | `^8.17.10` | MIT | React renderer for Three.js |
| `fflate` | `~0.8.4` | MIT | Dataset ZIP encoding |
| `react` | `^18.3.1` | MIT | UI runtime |
| `react-dom` | `^18.3.1` | MIT | DOM renderer |
| `three` | `^0.170.0` | MIT | 3D renderer |
| `@types/react` | `^18.3.12` | MIT | Development type definitions |
| `@types/react-dom` | `^18.3.12` | MIT | Development type definitions |
| `@types/three` | `^0.170.0` | MIT | Development type definitions |
| `@vitejs/plugin-react` | `^4.3.4` | MIT | Build tooling |
| `typescript` | `~5.6.3` | Apache-2.0 | Build/type tooling |
| `vite` | `^6.0.1` | MIT | Build/dev server |
| `vitest` | `^2.1.8` | MIT | Test runner |

### Python AI toolchains

Pinned by `ai/requirements.txt`, `ai/inference/requirements-export.txt` and `ai/training/requirements-training.txt`.

| Environment | Pinned principal packages | Principal licences / notes |
|---|---|---|
| Local inference | `openvino==2026.5.1`, `numpy==2.4.6`, `Pillow==10.4.0` | OpenVINO Apache-2.0; NumPy BSD-3-Clause; Pillow HPND / MIT-CMU |
| OpenVINO conversion | `openvino==2024.6.0` plus the training stack | OpenVINO Apache-2.0; conversion-only environment |
| Training / evaluation / export | `ultralytics==8.3.0`, `ultralytics-thop==2.0.9`, `torch==2.5.1+cpu`, `torchvision==0.20.1+cpu`, plus pinned NumPy, OpenCV, Pillow, YAML, plotting, data, CPU-info and HTTP packages | Ultralytics packages are AGPL-3.0 (see §3); PyTorch/torchvision BSD-3-Clause; other packages retain their upstream licences. |

The portable Windows executable is `Windows-x64/SIGNAL-ZERO.exe`. Its Python 3.11.9 runtime and selected inference packages have licence records under `Windows-x64/licenses/`. Verify each bundled component's redistribution terms, notices and source-availability requirements before release; presence of these records alone is not clearance. The launcher also relies on the target's .NET Framework 4.x.

## 3. YOLO11n and OpenVINO

- **Included model:** `model/best.xml`, `model/best.bin`, `model/metadata.yaml` and `model/model_metadata.json` are the validated representative one-class building detector, derived from Ultralytics YOLO11n and exported as static FP32 OpenVINO IR.
- **Licence:** AGPL-3.0, consistent with Ultralytics' licensing terms and the model metadata declaration. The model weights are unchanged from the validated bundle. Only metadata placeholders that previously named local training paths were replaced; metadata hashes were recomputed.
- **Corresponding Source status:** The public source includes the selected representative trained checkpoint, training records, synthetic dataset/labels/original captures, recovery and evaluation evidence, model weights and applicable training/export/inference source. Operator-reported file/hash validation is summarized in `docs/PUBLIC-RELEASE-CHECKSUMS.json` and `docs/SZ-PUBLICATION-AUDIT.md`. This is a source-material inventory, not a legal conclusion that every AGPL Corresponding Source obligation is satisfied.
- **Ultralytics project:** <https://github.com/ultralytics/ultralytics> — AGPL-3.0. Attribution: “This project utilizes code from Ultralytics YOLO, licensed under AGPL-3.0.”
- **OpenVINO runtime:** <https://github.com/openvinotoolkit/openvino> — Apache-2.0. OpenVINO is a runtime dependency and does not remove the AGPL-3.0 obligations attached to the YOLO-derived model or combined work.
- **No Enterprise licence:** No Ultralytics Enterprise licence evidence is present. The declared route is AGPL-3.0. Applicability and complete redistribution compliance still require review; no legal clearance is asserted.
- **Licence references:** <https://www.ultralytics.com/license>, <https://docs.ultralytics.com/help/contributing/>, <https://www.gnu.org/licenses/agpl-3.0.html>.

## 4. Audio — public release uses CC0 replacements only

The public frontend and Windows builds use the CC0 audio replacement set. The eight Pixabay recordings from the private accepted build are **not included** in this public release. Source and hash records: `docs/assets/AUDIO_REGISTER.md`, `docs/assets/AUDIO_CREDITS.md` and `docs/SZ-FINAL-AUDIO.md`.

| Sound | Recording | Creator | Source | Licence |
|---|---|---|---|---|
| Drone propeller | FXLM drone quadrocopter flying close T02 xy | LudwigMueller | <https://freesound.org/people/LudwigMueller/sounds/329523/> | CC0 1.0 |
| Mission failure | Dramatic Piano Sting | Qvantor | <https://freesound.org/people/Qvantor/sounds/879280/> | CC0 1.0 |
| Mission success | Mission Successful | rocketpancake | <https://freesound.org/people/rocketpancake/sounds/582970/> | CC0 1.0 |
| Rain ambience | Light Rain | soundrecorder7 | <https://freesound.org/people/soundrecorder7/sounds/167034/> | CC0 1.0 |
| Relay placement | UI Sci-Fi Sound | andy12w12w | <https://freesound.org/people/andy12w12w/sounds/572903/> | CC0 1.0 |
| Relay retrieval | Relay 1 | JoontheFloof | <https://freesound.org/people/JoontheFloof/sounds/740251/> | CC0 1.0 |
| Scan | Sonar Ping | SamsterBirdies | <https://freesound.org/people/SamsterBirdies/sounds/539957/> | CC0 1.0 |
| Interface click | Soft UI Button Click | Jummit | <https://freesound.org/people/Jummit/sounds/528561/> | CC0 1.0 |
| Forest ambience | Countryside | Joseph SARDIN | <https://bigsoundbank.com/countryside-s0097.html> | CC0 |

CC0 1.0: <https://creativecommons.org/publicdomain/zero/1.0/>. Rain licence evidence is preserved in `docs/assets/evidence/freesound-167034-cc0.md`. There are nine public audio assets in total (eight MP3s plus the forest WAV); no menu soundtrack is shipped.

## 5. Vegetation

- **Asset:** “Gravel Rally tree pack (27 trees, 3 seasons)”
- **Creator:** Deni S. (Sketchfab account `deni_spa`)
- **Official source:** <https://sketchfab.com/3d-models/gravel-rally-tree-pack-27-trees-3-seasons-65da19fc1a4449a988f8dbaf2513ae59>
- **Licence:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- **Required credit:** “Deni S., Gravel Rally tree pack” with a link to the Sketchfab model page.
- **Modifications:** Six models were extracted from the pack; runtime derivatives apply hierarchy transforms, ground-foot centring, uniform envelope-limited scaling, recolouring and alpha correction, and bake eight-view silhouette atlases in GPU memory. Extraction tool/version and any pre-extraction transformations were not recorded. No decimation or species authentication is claimed.
- **Local records:** `public/assets/environment/manifest.json`.

The vegetation remains under CC BY 4.0 and is not relicensed by AGPL-3.0. The original Gravel Rally project's PolyForm Noncommercial 1.0.0 licence does not override the separate CC BY 4.0 release of this pack.

## 6. Other environment assets

The textures and HDR listed in `public/assets/environment/manifest.json` are from Poly Haven under **CC0 1.0 Universal**: <https://polyhaven.com/license>. Attribution is not required by CC0; creators and source pages are retained for provenance:

| Asset | Creator(s) | Official page |
|---|---|---|
| Forest Ground 04 | Rob Tuytel; Rico Cilliers | <https://polyhaven.com/a/forest_ground_04> |
| Red Laterite Soil Stones | Amal Kumar | <https://polyhaven.com/a/red_laterite_soil_stones> |
| Rock Ground 02 | Rob Tuytel | <https://polyhaven.com/a/rock_ground_02> |
| Kloofendal Overcast (Pure Sky) | Greg Zaal | <https://polyhaven.com/a/kloofendal_overcast_puresky> |
| Grass Ground | Charlotte Baglioni | <https://polyhaven.com/a/grass_ground> |
| Gravel Road | Amal Kumar | <https://polyhaven.com/a/gravel_road> |

These assets are not relicensed by AGPL-3.0.

## 7. Excluded private material

This public release excludes: `.venv-*`, `node_modules/`, unrelated artifacts under `runs/` and `distribution/`, the pretrained `yolo11n.pt` binary, `dist/`, Python caches, `.signal-zero-processes.json`, browser profiles, logs, private licence certificates/receipts, contributor-consent records, personal identifiers, local absolute paths and `scripts/inspect-environment-assets.mjs`. The selected trained checkpoint and verified synthetic dataset materials are intentional corresponding-source inclusions, not private-run exclusions.

The representative model weights are the deployed OpenVINO IR. The selected trained PyTorch checkpoint, run artifacts and synthetic dataset/recovery materials are included under `ai/reproducibility/`; checksums and evidence are in `docs/PUBLIC-RELEASE-CHECKSUMS.json`. The pretrained initial checkpoint is not included; provenance and acquisition/hash instructions are documented separately.

## 8. Distribution status

This is a competition release candidate, not a legal opinion or declaration of legal compliance. Review all runtime/model redistribution terms and required notices/source availability. Fresh-clone reproducibility, comprehensive privacy review and clean-machine compatibility remain unverified. Contributor consent was previously obtained; do not disclose private consent records. Publish a clean source repository, never the original private Git history. Provide its public URL alongside the Windows download once published.
