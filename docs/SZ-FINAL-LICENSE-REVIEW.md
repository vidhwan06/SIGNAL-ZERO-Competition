# SIGNAL ZERO — Final Licensing and Distribution Audit

**Review date:** 2026-12-15  
**Scope:** Frozen, manually accepted SIGNAL ZERO build. No gameplay, audio, model, visual, asset or repository-licence changes were made. This document is a practical compliance review, not legal advice.  
**Result:** No unconditional public-release clearance is claimed. Hosted integrated gameplay is **CONDITIONAL**; publishing the current raw audio or the AI package in a public repository is **UNRESOLVED/LOCKED** until the actions in this document are approved and completed.

## 0. Licence package update — 2026-12-15

Owner approval has been provided to **prepare** an AGPL-3.0 open-source release. The following preparation actions were completed without changing gameplay, visuals, the accepted audio configuration or model binaries:

- Added the complete, unmodified GNU AGPL-3.0 text as root `LICENSE`.
- Updated `README.md` with the AGPL-3.0 scope, source-availability policy, model privacy and third-party asset exclusions.
- Added `THIRD_PARTY_NOTICES.md` covering JavaScript/Python dependencies, YOLO11n/OpenVINO, all ten audio files, the CC BY 4.0 vegetation, Poly Haven CC0 assets and excluded private material.
- Corrected the verified vegetation attribution and modification notice in `docs/ASSET_LICENSES.md` and `public/assets/environment/manifest.json`.
- Added `docs/SZ-AGPL-RELEASE-PLAN.md` with the Corresponding Source audit, reproducible-release requirements, private model provisioning/distribution plan and clean public-repository plan.
- Audited proposed release files for credentials, private certificates and personal profile paths. A historical personal temp-path reference in `docs/SZ-03B.2.md` was sanitized. Model bundle metadata still contains a local profile path and remains private.

Publication is **not** complete. Written consent from the other contributors whose work is included has been obtained and is recorded privately. The AGPL-3.0 addition does not resolve Pixabay, CC BY 4.0, Ultralytics or other third-party obligations.

## 1. Classification summary

| Item | Classification | Conclusion |
|---|---|---|
| Pixabay Content License terms | **CLEARED** | Official Terms §5–6, Content License Summary and FAQ reviewed. Integrated use in a new creative work is permitted subject to the Prohibited Uses; attribution is not required. |
| Eight existing Pixabay recordings in the Vercel game | **CONDITIONAL** | Integrated game use on Vercel is permitted as part of the larger creative work, subject to the standalone prohibition and third-party rights. The build must not present the files as standalone downloadable assets. Static hosting still makes direct file URLs reachable; see §3.3. |
| Eight existing Pixabay recordings in a public GitHub repository | **UNRESOLVED / NOT CLEARED** | Raw, substantially unchanged MP3 files in a public repository (including current refs or history) are standalone redistribution. They must be excluded, history must be cleaned with approval, or the files must be replaced with cleared assets. |
| Main-menu music certificate and Content ID registration | **UNRESOLVED** | The recorded certificate `Main_Menu_Music_License_Certificate.pdf` was not present in the local workspace, so its contents were not reviewed. The certificate proves permitted use/download for dispute purposes; it does not grant standalone redistribution rights. |
| Main-menu music in a demo video | **CONDITIONAL** | Integrated use in a larger creative video is permitted. Content ID may still claim the video; a claim is not a copyright strike. Dispute with the track title, Pixabay URL, licence link and use explanation, keeping the private certificate available. |
| Rain and forest CC0 audio | **CLEARED** | Existing records identify Freesound 167034 (CC0 1.0) and BigSoundBank Countryside (CC0). |
| Ultralytics YOLO11n trained/exported model and inference service licensing | **CLEARED (licence determination)** | Local `metadata.yaml` declares AGPL-3.0; Ultralytics' official licensing terms state that YOLO code, training pipelines and trained/fine-tuned models are AGPL-3.0 by default, including models produced by the training code. The OpenVINO export is derived from that model. |
| Existing model distribution warning (`LICENSE-REVIEW.txt`) | **CLEARED (determination)** | The warning is resolved by the supported finding below: the model is AGPL-3.0; it may only be distributed as part of an AGPL-3.0-compliant whole-project release or under an Ultralytics Enterprise licence. No Enterprise licence evidence exists. This review does not edit the git-ignored model package. |
| Public source release under AGPL-3.0 | **CONDITIONAL** | Owner approval and written contributor consent are present (consent record held privately), and root `LICENSE`/notices/plan are prepared. Publication still requires completion of the AGPL-3.0 release package. Third-party assets remain under their own licences and cannot be relicensed or redistributed contrary to those licences. |
| Hosted Vercel gameplay vs local AI-enabled gameplay | **CLEARED (distinction)** | The hosted static Vercel bundle contains no YOLO model, no OpenVINO model bundle and no inference service, and hosted mode disables loopback inference. Local AI-enabled play runs the separately provisioned OpenVINO model and loopback service. Hosting the game alone therefore does not serve or interact with the YOLO Program remotely. |
| Model bundle publication as-is | **UNRESOLVED** | The bundle is Git-ignored and must stay private. Its metadata embeds a local Windows user-profile path; that personal/environment path must not be published. A public model release also needs AGPL compliance files and an approved licence decision. |
| Gravel Rally tree pack source and licence | **CLEARED** | Original source identified as the Sketchfab model "Gravel Rally tree pack (27 trees, 3 seasons)" by deni_spa, published under CC BY 4.0. |
| Existing Gravel Rally vegetation credits/manifest | **CLEARED** | `docs/ASSET_LICENSES.md`, `public/assets/environment/manifest.json` and `THIRD_PARTY_NOTICES.md` now record the verified Sketchfab source, creator, CC BY 4.0 licence, required credit/link and modification notice. No asset binaries were changed. |
| Poly Haven textures/HDR | **CLEARED** | Existing records identify Poly Haven assets as CC0 1.0. |

## 2. Official sources reviewed

| Source | URL | Used for |
|---|---|---|
| Pixabay Content License Summary | <https://pixabay.com/service/license-summary/> | Allowed uses and standalone prohibition summary |
| Pixabay Terms of Service (last updated 20 October 2026) | <https://pixabay.com/service/terms/> | Section 5 Content License and Prohibited Uses; Section 6 attribution |
| Pixabay FAQ | <https://pixabay.com/service/faq/> | Game/video incorporation examples; Content ID claims, disputes, certificates |
| Ultralytics License page and FAQ | <https://www.ultralytics.com/license> | AGPL-3.0 vs Enterprise triggers; trained models and whole-project source requirements |
| Ultralytics AGPL-3.0 licence text page | <https://www.ultralytics.com/legal/agpl-3-0-software-license> | AGPL-3.0 terms as published by Ultralytics |
| Ultralytics open-source compliance guidance | <https://docs.ultralytics.com/help/contributing/> | `LICENSE`, source-file notices, complete corresponding source, model weights and attribution |
| GNU AGPL-3.0 | <https://www.gnu.org/licenses/agpl-3.0.html> | Authoritative AGPL-3.0 text (source conveyance, Corresponding Source, network interaction) |
| Creative Commons BY 4.0 | <https://creativecommons.org/licenses/by/4.0/> | Attribution, licence-link and modification-indication requirements |
| Sketchfab — Gravel Rally tree pack | <https://sketchfab.com/3d-models/gravel-rally-tree-pack-27-trees-3-seasons-65da19fc1a4449a988f8dbaf2513ae59> | Original pack identity, creator, licence and required credit wording |
| Original Gravel Rally project licence notice | <https://github.com/DeniSpasovski/mini-games> and <https://github.com/DeniSpasovski/mini-games/blob/main/THIRD-PARTY.md> | Confirms original project code is PolyForm Noncommercial 1.0.0 while third-party assets keep their own licences |
| Poly Haven licence | <https://polyhaven.com/license> | CC0 confirmation for existing environment assets |
| Freesound 167034 — Light Rain | <https://freesound.org/people/soundrecorder7/sounds/167034/> | Existing CC0 rain evidence |
| BigSoundBank — Countryside | <https://bigsoundbank.com/countryside-s0097.html> | Existing CC0 forest record |

Local evidence reviewed: `docs/SZ-FINAL-AUDIO.md`, `docs/assets/AUDIO_REGISTER.md`, `docs/assets/AUDIO_CREDITS.md`, `docs/assets/evidence/freesound-167034-cc0.md`, `docs/ASSET_LICENSES.md`, `docs/SZ-04R-ASTRA.md`, `public/assets/environment/manifest.json`, `ai/inference/model_bundles.json`, the two local `metadata.yaml` files, `distribution/aura-vision-openvino/pilot-seed-422-clean/LICENSE-REVIEW.txt`, and the private audio evidence package outside the repository.

## 3. Pixabay audio

### 3.1 Relevant provisions

The Pixabay Terms of Service, Section 5, grant an irrevocable, worldwide, perpetual, non-exclusive, royalty-free right to download, use, copy, modify or adapt non-CC0 Content for commercial or non-commercial purposes, subject to the Prohibited Uses. Section 6 states that crediting Pixabay or the contributor is not required, although appreciated.

The key restriction is:

> "You cannot sell or distribute the Content (either in digital or physical form) on a Standalone basis."

Pixabay defines "Standalone" as use where no creative effort has been applied and the Content remains in substantially the same form as on Pixabay. The Terms also state that combining Content with other media is not Standalone use so long as the combined effect makes a new creative work. The Pixabay FAQ gives "Incorporation into a greater work (e.g. adding it to a book, app, game)" as an example of significant alteration, and permits Pixabay music in commercial videos when embedded in a larger creative work and not distributed as a standalone file.

Pixabay also warns that Content may be subject to third-party rights and does not warrant that all consents or licences have been obtained. The licence does not automatically clear third-party rights in the eight recordings.

### 3.2 The eight recordings

The eight restored Sprint 03A recordings are the drone, UI click, mission success, mission failure, main-menu music, scanning, relay placement and relay retrieval files listed in `docs/assets/AUDIO_REGISTER.md`. They are present unchanged from commit `b9ceb55` in the current tree and existing Git history. CC0 forest and rain are separate and unaffected.

### 3.3 Integrated game use on Vercel

**Classification: CONDITIONAL.**

- The game is a new creative work; the recordings are integrated as sound effects and music inside gameplay. That fits the licence's incorporated-work permission and is not a standalone asset sale.
- Attribution is not required, but the existing creator credits should be retained for provenance.
- The public static build necessarily exposes asset URLs such as `/assets/audio/...`. That is a residual risk of static hosting: do not link to or advertise the audio files as downloadable assets and do not create a public asset pack from them. The permission rests on use as part of the game, not on making the files available as a sound library.
- Pixabay's disclaimer about third-party rights remains. No separate clearance from Pixabay or the uploaders is claimed.

### 3.4 Public GitHub repository use

**Classification: UNRESOLVED / NOT CLEARED.**

Putting the eight unchanged MP3s in a public GitHub repository exposes each file individually in substantially its original form. That is the core standalone-redistribution case the licence prohibits, and it remains true whether the files are in the current commit, old commits, tags, releases or repository archives. The existing history contains them according to `docs/SZ-FINAL-AUDIO.md`.

Therefore the current public repository cannot be published as-is. The resolution must be one of:

1. **Keep raw audio out of the public repository** and deploy the accepted Vercel build from private or prebuilt sources (see §7). This does not change the game.
2. **Use a fresh public repository/history** with the eight files excluded; this still requires approval for any history replacement or new repo.
3. **Replace the eight files with verified CC0 assets** from the existing private replacement package, or obtain express redistribution permission from the rights holders. Either path changes accepted audio and therefore requires separate owner approval; neither is performed or authorised by this review.

### 3.5 Main-menu certificate and Content ID

The existing credits record "Aboard A Aurora" / `mainmenu.mp3` as Pixabay Content License **Content ID Registered**. The previously recorded certificate `Main_Menu_Music_License_Certificate.pdf` is not present in the local workspace; only the recorded source note is available. No certificate contents are asserted, and if a copy is supplied later it must be kept private if it contains personal information.

- A Content ID claim is YouTube's automated match, not a copyright strike. Pixabay's FAQ says a claim may affect monetisation, visibility or regional availability without affecting channel standing.
- Content ID registration does not change the Pixabay licence and does not permit standalone redistribution. It affects platform matching.
- A demo video showing gameplay with the menu track embedded is integrated creative use, **CONDITIONAL** on the same licence conditions. A claim can still occur despite permitted use; dispute using the steps in the Pixabay FAQ: track title, Pixabay track URL, link to <https://pixabay.com/service/license-summary/>, and a short description of how the music is used. The private certificate/download record can support the dispute. A rejected second appeal can escalate to a strike, so dispute only when satisfied the use complies.
- If a claim-free demo is preferred, omit or mute the menu track in the edited video. That is a video-edit decision and requires no game change.

## 4. YOLO11n, OpenVINO and the inference service

### 4.1 Applicable licence

Both local `metadata.yaml` files identify Ultralytics YOLO11n and declare `AGPL-3.0 License (https://ultralytics.com/license)`. The packaged model also identifies Ultralytics YOLO11n and declares AGPL-3.0 in `LICENSE-REVIEW.txt`.

Ultralytics' official licence page states that using YOLO code, models, architectures, training pipelines or trained/fine-tuned models requires either open-sourcing the entire project under AGPL-3.0 or obtaining an Ultralytics Enterprise licence. Its FAQ explicitly says trained models are AGPL-3.0 by default and that this applies even to models trained from scratch, models used only for R&D, and SaaS/API deployments. Ultralytics' compliance guidance says the complete corresponding source includes the larger application, modifications, training/validation/inference scripts, model weights where applicable, configuration and environment files, and backend/frontend code.

The repository contains Ultralytics-dependent training/evaluation/export code (`ai/training/`, `ai/inference/export_openvino.py`) alongside the frozen OpenVINO inference bundle and local service. The exported OpenVINO model is produced from the trained checkpoint and remains subject to the same AGPL-3.0 model licensing. The OpenVINO runtime and Python dependencies have their own licences, but they do not remove the AGPL obligations attached to the YOLO-derived model.

**Licence determination: CLEARED (AGPL-3.0).** No Enterprise licence evidence was found.

### 4.2 Existing model distribution warning

The existing git-ignored `LICENSE-REVIEW.txt` correctly warned that redistribution had not been reviewed. The evidence now supports this resolution:

- **Do not treat the model as unlicensed or freely redistributable.** It is AGPL-3.0.
- **Standalone proprietary distribution is not permitted** under the AGPL route.
- **Distribution is possible only** as part of a complete AGPL-3.0-compliant release of the entire derivative work, or under an Ultralytics Enterprise licence. No Enterprise licence is present, and the project constraint is no paid services.
- Until the AGPL route is approved and implemented, keep the model bundle and `runs/` Git-ignored and unpublished. This review does not modify the model package or `LICENSE-REVIEW.txt`.

### 4.3 Is publishing source under AGPL-3.0 appropriate?

**Classification: CONDITIONAL — appropriate route in principle, not yet authorised or implemented.**

Because the repository includes Ultralytics-dependent AI code and a trained YOLO model, publishing the project under AGPL-3.0 is the supported no-cost route. It requires:

- owner approval, because changing the repository licence is explicitly outside this audit's authority; there is currently no root `LICENSE` file;
- the full AGPL-3.0 licence text and clear AGPL-3.0 notices in the README and source files;
- public availability of the complete corresponding source: the full application, AI training/evaluation/export/inference scripts, configuration, environment files, build/run instructions, and the trained/fine-tuned model weights where applicable;
- attribution to Ultralytics YOLO with a link to <https://github.com/ultralytics/ultralytics>;
- no removal of third-party notices.

**Third-party asset exceptions/notices:** AGPL-3.0 does not relicense third-party assets or override their licences. In an AGPL-3.0 project release, clearly identify excluded third-party assets and retain their own licence/attribution terms: CC0 assets, CC BY 4.0 vegetation, and the Pixabay integrated-use restrictions. The Pixabay files still cannot be redistributed as standalone raw files in that public repository. Any CC BY 4.0 material must retain attribution and modification notices. This separation is a notice/scope exercise, not a grant of permission to redistribute non-AGPL assets on AGPL terms.

### 4.4 Hosted gameplay versus local AI-enabled gameplay

**Classification: CLEARED (distinction).**

| Deployment | What runs | AGPL implication |
|---|---|---|
| Hosted Vercel gameplay | Static React/Vite game in the browser; no YOLO code, no model weights, no inference service; hosted mode disables loopback inference | Hosting the game does not serve or remotely interact with the YOLO model/service. No separate hosted YOLO deployment or Enterprise licence is evidenced for the hosted game itself. |
| Public source repository | Application source plus `ai/training` / export / inference code; if model weights are included, AGPL applies to the project | Publishing the repo with the YOLO-dependent code/model requires the AGPL-3.0 compliance route above (or Enterprise). |
| Local AI-enabled play | Locally provisioned OpenVINO bundle and loopback inference service on the operator machine | The model is AGPL-3.0. Local private use is not public distribution, but sharing the model bundle or combined AI package externally triggers AGPL-3.0 obligations unless an Enterprise licence applies. |
| Model bundle publication | Git-ignored `distribution/` and `runs/` model artifacts | **UNRESOLVED**: metadata contains a local Windows user-profile path; publishing also needs AGPL compliance, privacy scrubbing and any required hash/manifests update. |

If the hosted site ever calls a remote YOLO service, that would be a different deployment and would require review under Ultralytics' SaaS/API guidance. The current hosted build does not do that.

## 5. Vegetation assets

### 5.1 Original source and licence

**Source identification: CLEARED.**

- Pack: **"Gravel Rally tree pack (27 trees, 3 seasons)"**
- Creator: **deni_spa** (Deni S.)
- Official source: <https://sketchfab.com/3d-models/gravel-rally-tree-pack-27-trees-3-seasons-65da19fc1a4449a988f8dbaf2513ae59>
- Licence shown on the model page: **CC BY 4.0** (Creative Commons Attribution 4.0 International)
- Description: 27 trees and shrubs from Gravel Rally in spring, summer and autumn; generated by the game's procedural generator/AI under Deni's direction; bark uses CC0 Poly Haven scans.

The original Gravel Rally project carries PolyForm Noncommercial 1.0.0 for its own source and original assets, but that does not override the separate CC BY 4.0 release of this tree pack. Third-party assets keep their own licences.

### 5.2 Required credit and notices

The Sketchfab page states the credit requirement as:

> "Deni S., Gravel Rally tree pack", with a link to the Sketchfab model.

CC BY 4.0 requires appropriate attribution, a link to the licence, an indication of modifications, and no suggestion that the licensor endorses SIGNAL ZERO. The public credit should therefore read substantially:

> "Gravel Rally tree pack (27 trees, 3 seasons)" by Deni S. (deni_spa), licensed under CC BY 4.0. Source: <Sketchfab model URL>. Modifications: six models extracted; hierarchy transforms, ground-foot centring, uniform scaling, recolouring and alpha correction applied; distant silhouette atlases baked at runtime.

The existing `docs/SZ-04R-ASTRA.md` already records the source link and that six previously extracted models were transformed, recoloured, alpha-corrected and baked. The public licence record and runtime manifest are stale:

- `docs/ASSET_LICENSES.md` still says "CC BY 4.0 reported by the operator; independent source/licence verification pending" and "official pack/source URL ... remains pending".
- `public/assets/environment/manifest.json` has `sourceUrl: null`, `licenseSource: null`, and a pending verification note.

**Existing credits/manifest: CONDITIONAL.** Updating those two records (and the README credit section) with the verified source, CC BY 4.0 link and exact credit is a minimum pre-deployment documentation change. The GLB binaries do not need changes for this review.

## 6. Remaining uncertainties and limitations

1. **Not legal advice; no rights-holder confirmation.** The Pixabay licence is a platform licence with a third-party-rights disclaimer. No direct confirmation from Pixabay or any uploader was obtained.
2. **Static Vercel URLs.** The game build exposes the audio files at direct public URLs even though they are used as integrated game assets. This is a residual standalone-exposure risk, not a new licence permission.
3. **Pixabay terms can change.** This review relies on the terms accessed on 2026-12-15 (Terms last updated 20 October 2026).
4. **Main-menu certificate unavailable.** The recorded certificate is not in the workspace. Its contents, signatory and whether it contains personal data are unknown. It cannot be reviewed or published. It would not change the redistribution conclusion.
5. **Content ID outcomes are platform-controlled.** A valid Pixabay use can still receive a claim; dispute results are decided by YouTube/rights holders. A rejected second appeal can escalate per Pixabay's FAQ.
6. **AGPL interpretation and owner approval.** Ultralytics' official guidance is clear and conservative: open the entire project under AGPL-3.0 or obtain Enterprise. No Enterprise licence evidence exists. The repository currently has no root `LICENSE` and no approval to relicense. Whether a particular hosted deployment creates a network-interaction obligation depends on whether it modifies/interacts with the YOLO Program; the current Vercel build does not include or call it, but a future remote YOLO service would require separate review.
7. **Model metadata privacy.** The git-ignored model metadata embeds a local Windows user-profile path. It is not in the current public release, but would be a privacy leak if the model bundle were published without scrubbing.
8. **Git history.** Existing refs/history contain the eight Pixabay files. Deleting them only from the current tree would not make a public clone compliant. No history rewrite is authorised here.
9. **Sketchfab page dynamics.** The source listing was reviewed through the official model page and its indexed public description. Archiving a screenshot/PDF of the page would strengthen the evidence file but is not required to identify the licence wording quoted above.

## 7. Recommended public submission route

**Recommended route (no game changes):**

1. **Hosted submission:** Deploy the accepted Vercel build as an integrated game. This is **CONDITIONAL** on relying on the Pixabay integrated-use permission, keeping the audio bundled in gameplay (not offered as a standalone asset pack), retaining creator credits, and maintaining the private evidence/certificate records.
2. **Public source repository:** Publish a fresh or approved public repository under **AGPL-3.0** after owner approval, containing the complete corresponding source and required notices for the YOLO-derived code/model, but **excluding the eight raw Pixabay files from all public refs/history**, excluding private certificates/receipts/personal identifiers, and keeping the model bundle out unless the full AGPL release path (including privacy-scrubbed metadata and weights) is approved. If the AGPL model/source release is not approved, keep all YOLO-derived AI code and model artifacts out of the public repository too; do not publish a partial AI package under a non-AGPL licence.
3. **Avoid a public repo-to-Vercel build that pulls raw Pixabay assets from public GitHub.** Build/deploy the accepted Vercel artifact from private local sources, or use a private deployment source, so the public repository does not redistribute the eight recordings. If the public repository must be fully self-buildable with audio, the only clean option is an owner-approved later switch to the verified CC0 audio package and a clean public history; that is outside this frozen review.
4. **Model service:** Keep local AI-enabled provisioning private to the operator for now. If public model distribution is desired, obtain owner approval for AGPL-3.0 compliance, scrub local-path metadata, publish complete Corresponding Source under AGPL-3.0 with Ultralytics attribution and third-party notices, or obtain an Enterprise licence (paid, currently disallowed).
5. **Demo video:** Use the game with the menu track if desired; expect a possible Content ID claim and be ready to dispute with the Pixabay track URL, licence link and private certificate. Alternatively omit that track from the edited demo video to avoid the claim.

## 8. Minimum changes required before deployment — updated 2026-12-15

These are release/documentation actions only; none requires changing gameplay, visuals, audio or model binaries.

1. **Contributor consent — RESOLVED:** Owner confirms written consent from the other contributors whose copyrightable work is included has been obtained; the record is held privately. No further contributor-consent gate remains.
2. **AGPL-3.0 release package — PREPARED / REMAINING SOURCE CHECKS:** Root `LICENSE`, README scope, `THIRD_PARTY_NOTICES.md` and `docs/SZ-AGPL-RELEASE-PLAN.md` are prepared. Before publication, confirm all required source-file/README notices and assemble the complete Corresponding Source: application, AI training/export/inference scripts, requirements, configuration, reproducible instructions, and sanitized accepted training/dataset artifacts. If the fine-tuned model is distributed, include its weights and required model metadata under AGPL-3.0; otherwise keep model distribution private and state that clearly. Current status: **CONDITIONAL — owner preparation done, contributor consent obtained, Corresponding Source/package checks remain**.
3. **Public repository history/assets — BLOCKER:** Keep the eight Pixabay MP3s out of all public GitHub refs and history. Use a fresh public repository (do not push current history); no history rewriting is authorised in this pass. Current status: **BLOCKER for public GitHub release**.
4. **Vercel deployment source — CONDITIONAL implementation:** Deploy the accepted game build from private/prebuilt sources so the public repo contains no raw Pixabay files while the accepted local game/audio is preserved. Do not configure a public repo build that redistributes them.
5. **Vegetation attribution — COMPLETED:** `docs/ASSET_LICENSES.md`, `public/assets/environment/manifest.json` and `THIRD_PARTY_NOTICES.md` now contain the verified Sketchfab source, creator, CC BY 4.0 licence, credit/link and modification notice. No asset change was needed.
6. **Private records — CLEARED for current release files:** Keep any downloaded `Main_Menu_Music_License_Certificate.pdf`, receipts and personal identifiers out of the repository and deployment. No private certificate was found; remains an operational rule.
7. **Content ID readiness — UNRESOLVED:** Before publishing a demo video with the menu track, retain the private download record/certificate (or retrieve it) and Pixabay track URL for a possible claim dispute; alternatively omit the track from the video. Not a blocker to hosted game use.
8. **Model package — UNRESOLVED for model publication:** Keep both git-ignored model bundles private. If included in an approved AGPL release, scrub the local user-profile path from metadata, include notices/weights/Corresponding Source and update package hashes/manifests under separate approval. No blocker to Vercel hosted gameplay because the model is not served there.
9. **Release hygiene — COMPLETED / ONGOING:** New release documents passed the private-data scan; a historical personal temp-path reference in `docs/SZ-03B.2.md` was sanitized. Do not publish `runs/`, `distribution/`, `dist/` build output, `.venv-*`, `node_modules/`, `yolo11n.pt`, `data/aura-pilot/`, `.signal-zero-processes.json`, Python caches, or untracked `scripts/inspect-environment-assets.mjs`. Historical docs still contain machine-local workspace paths such as `<source-workspace>` in operator command examples; normalise these before public release where they are not needed. No staging, commit, push, history rewrite or deployment was performed.

## 9. Exact remaining release blockers

| # | Blocker | Status | Resolution owner/action |
|---|---|---|---|
| 1 | Written consent from other contributors | **RESOLVED** | Owner confirms consent has been obtained and recorded privately. |
| 2 | Public GitHub containing the eight Pixabay MP3s in current refs/history | **UNRESOLVED** | Fresh clean public repo; keep raw files out of public repo; deploy accepted audio via private/prebuilt Vercel source. |
| 3 | Remaining AGPL Corresponding Source assembly (source notices, sanitized training/dataset/config artifacts and reproducibility package; model weights if model is published) | **CONDITIONAL** | Complete against `docs/SZ-AGPL-RELEASE-PLAN.md` and verify before public release. |
| 4 | Model bundle contains local Windows profile path and must remain private until AGPL obligations are satisfied | **UNRESOLVED for model publication** | Keep private/local-only, or publish as part of the AGPL package after metadata scrub, hash/manifest update, notices and weights. |
| 5 | Main-menu certificate not available for review; Content ID dispute record incomplete | **UNRESOLVED** | Retrieve securely and keep private, or accept the dispute risk/omit the track from demo video; does not affect integrated hosting permission. |
| 6 | Static Vercel build exposes direct audio file URLs | **CONDITIONAL residual risk** | Rely on integrated game use; do not advertise or package files as standalone downloads; retain Pixabay records and credits. |
| 7 | Machine-local absolute paths in historical operator docs | **CONDITIONAL documentation cleanup** | Normalise paths in public docs where feasible; personal profile paths must not be published. |

**Bottom line:** The AGPL-3.0 release package is prepared and contributor consent has been obtained (record held privately), but publication is not cleared. The hosted Vercel game remains **CONDITIONAL integrated use**; a public GitHub repository containing the current history or raw Pixabay files is **not cleared**; the model package is **not cleared for publication as-is**. A clean public repository without raw Pixabay audio and completion/verification of the AGPL release package are required first.
