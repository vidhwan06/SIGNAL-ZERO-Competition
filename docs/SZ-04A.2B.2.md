# SZ-04A.2B.2 — Environmental Visual Recovery

## Root causes and implementation

- The terrain's dominant material was Forest Ground 04 (a brown forest-floor scan) coloured olive, while no grass PBR maps were loaded. Grass Ground is now the base material; masked forest floor is a secondary understory, with existing scar-driven laterite and slope-driven rock layers retained. Diffuse maps use sRGB; normal and ARM maps use linear/no-colour-space data. Normal response is restrained.
- Road strips previously used only vertex colours. They now use the Gravel Road diffuse, OpenGL normal and ARM maps with longitudinal UVs, restrained normal response and high roughness for wet compacted ground. Existing path coordinates, widths, damage gaps and lift are unchanged.
- Distant scenery was three narrow finite-radius bands, with a dropped outer edge and exposed boundaries. It is now a closed, 256-segment continuous multi-ridge landscape with irregular profiles, overlapping radii and atmospheric colour variation. It is rendering-only; playable terrain remains the original 180×180 accepted grid and height sampling.
- The decoded HDR was assigned to both scene background and environment, but background exposure/blur were not explicit. Background intensity is now explicit and blur is zero to retain cloud detail; prior scene state is restored on cleanup. Environment intensity remains restrained. The standard asset boundary/procedural fallback remains in place.
- Lighting remains the existing soft ambient/hemisphere/directional setup; no post-processing pass was added.

## Asset verification and budget

New assets: Grass Ground by Charlotte Baglioni (<https://polyhaven.com/a/grass_ground>) and Gravel Road by Amal Kumar (<https://polyhaven.com/a/gravel_road>), both CC0 1.0 Universal (<https://polyhaven.com/license>). Official grass asset ID is `grass_ground`, while the acquired local filenames use `grass_02`; see `public/assets/environment/manifest.json`.

The six operator-reported sizes sum to **4,109,305 bytes**. The prior manifest totals 10,545,424 bytes, yielding an arithmetic combined total of **14,654,729 bytes**. The operator-provided project total of 15,654,729 bytes differs by 1,000,000 bytes; the manifest records this unresolved discrepancy. Diffuse JPEGs decoded in the workspace image reader. Execution policy blocked shell-based enumeration, checksums, and decoding of the remaining four maps, so those checks are explicitly pending (not asserted as passed). Attribution comes from the official asset pages.

Combined asset budget exceeds the 8,000,000-byte balanced target. Delivery opportunities: evaluate KTX2/Basis transcode and CDN compression, retain 1K maps or selectively reduce ARM/normal resolution, and remove unused maps only after visual review. No delivered-size or performance improvement is claimed or measured here.

## Regression coverage and verification

Focused environment tests now cover grass/road map configuration, masked understory and road material response. Existing exact terrain geometry, damage, HDR decode, gameplay-isolation and relay-layout checks remain.

Automated tests, production build, diff whitespace check and browser visual inspection were **not run** because shell execution was blocked by policy and no browser inspection tool was available. Therefore the previously passing 258-test baseline is preserved by intent but not verified for this revision. Run from `<source-workspace>` in PowerShell:

```powershell
npm test -- --run
npm run build
git diff --check
```

Review the horizon from spawn, low-flight, high-recon, settlement and relay poses, including multiple headings/altitudes; automated checks do not constitute visual approval. Asset verification follow-up:

```powershell
Get-ChildItem public/assets/environment/textures/terrain/grass,public/assets/environment/textures/roads/gravel-road | Get-FileHash -Algorithm SHA256
Get-ChildItem public/assets/environment/textures/terrain/grass,public/assets/environment/textures/roads/gravel-road | ForEach-Object { "$($_.FullName) $($_.Length)" }
```

## Protected systems, limitations, rollback

No mission, physics, battery, relay, settlement, vegetation model generation, drone, HUD/onboarding, audio, inference, deployment or authoritative terrain geometry changes were intended. AURA rendered-scene capture semantics and scene readiness/fallback paths remain in place. The ridge and forest understory are procedural approximations; HDR cloud visibility and visual quality require browser/operator confirmation. No visual acceptance is claimed. Stop for operator visual approval before any further delivery action; do not commit, push or deploy.

Rollback this milestone's tracked source/docs/manifest changes by reverting only the edits in `src/environment/geometry.ts`, `src/environment/Environment.tsx`, `src/environment/environment.test.ts`, `public/assets/environment/manifest.json`, `docs/ASSET_LICENSES.md` and this document. Do not remove manually acquired texture files: they predate this implementation and may be operator-owned work.
