# SZ-04A.2B.1 — Hybrid Cinematic Environmental Art Direction

## Status

Implementation is prepared for operator visual review; it is **not visually accepted**. Changes are rendering-only. Terrain heights/topology, roads' paths and coordinates, mission systems, vegetation models, buildings, drone, AURA and deployment configuration are unchanged.

## Root causes

- The base layer is Poly Haven Forest Ground 04, a brown forest-floor scan rather than a grass/moss scan. It was being used as the dominant cover without a green material response.
- The laterite mask allowed a broad baseline contribution on low-slope terrain; overlay textures were also repeated only 12 times over the 180 m terrain (15 m per tile), making detail broad and visually conspicuous.
- The correct standard packed ARM channel mapping is used: R=AO, G=roughness, B=metalness. However, AO strength and OpenGL normal-map strength made scan detail too prominent.
- The HDR is assigned as both scene background and environment at restrained intensity. Its decoded buffer is validated before readiness. Flat fog/background colours and regular concentric procedural ridges weakened cloud/horizon depth. No renderer tone-mapping or exposure override existed.
- Track ribbons used a uniform grey-brown colour and nearly uniform edges; slide gaps were already cut at actual scars.

## Corrections implemented

- Reduced laterite to primarily scar exposure and trace lowland disturbance; raised the rock slope threshold. Ordinary gentle terrain now relies on the forest cover rather than soil overlays. Existing slope/scar-driven rock and landslide association remain.
- Gave the dominant forest-floor material a restrained olive response (not a scene-wide terrain tint), reduced normal scale to 0.32 and AO intensity to 0.42, and increased world coverage to 20 repeats (9 m/tile). Per-material/channel color-space setup and shared source textures remain unchanged.
- Made road ribbon widths more irregular, subdued their procedural color variation, and shifted road color to a natural dark brown-grey. Existing road geometry, positions and scar face removal are unchanged.
- Reworked decorative ridge profiles with inharmonic variation, adjusted their layered palette, and moved background fog onset/end farther out to preserve playable-scene visibility. Increased soft overcast fill/directional light modestly and shifted the horizon/background toward a brighter monsoon green-grey.
- Added focused checks for reduced ordinary-ground soil exposure and softened material response. Existing asset-failure fallback and readiness gate remain.

## Assets and attribution

No new asset was downloaded or added in this milestone. Existing local assets are Poly Haven CC0 1.0: Forest Ground 04 by Rob Tuytel and Rico Cilliers, Red Laterite Soil Stones by Amal Kumar, Rock Ground 02 by Rob Tuytel, and Kloofendal Overcast by Greg Zaal. Sources, validation record and existing asset sizes are in `public/assets/environment/manifest.json` and `docs/ASSET_LICENSES.md`. Their existing total is 10,545,424 bytes. No new texture bytes or rendering passes were added; two terrain overlay draws remain as before.

The operator requested grass/moss PBR if the forest-floor texture cannot provide natural ground coverage. Network policy blocked the official download endpoint during this work, so no substitute asset has been fabricated or claimed. To acquire later, use Poly Haven's official pages/API and CC0 terms: <https://polyhaven.com/a/grass_02> and <https://polyhaven.com/license>. Download the official 1K JPEG diffuse, OpenGL normal (`nor_gl`) and ARM maps from the asset page/API, verify API byte counts and MD5, and place them at `public/assets/environment/textures/terrain/grass/grass_02_{diff,nor_gl,arm}_1k.jpg`. Update the manifest and license inventory with actual metadata before wiring the maps into the shared texture loader. If that asset ID is unavailable, select a currently listed official grass/moss CC0 asset instead and record its actual paths/metadata; do not guess checksums or sizes.

## Verification

- `npm test -- --run`: **258 tests passed** across 14 files.
- `npm run build`: blocked by shell execution policy (`permission.rejected`), not a reported TypeScript/build failure.
- `git diff --check`: passed; Git emitted only LF-to-CRLF working-copy warnings for edited source files.

If build is blocked the same way from the operator shell, run from `<source-workspace>` in PowerShell:

```powershell
npm test -- --run
npm run build
git diff --check
```

No runtime/browser screenshots, performance measurements, or operator visual approval are claimed. Review fixed poses where available: `low-flight`, `high-recon` (high-altitude valley overview), `settlement` approach, plus a close-up flown view of an existing road/landslide. Also inspect low-altitude ordinary ground and confirm sky/HDR decode, terrain visibility, and fallback readiness. The operator visual gate remains open.

## Remaining limitations

- The forest-floor scan remains the only installed green-cover source; its olive material response is an interim art correction, not equivalent to actual grass/moss PBR.
- No browser image review was possible here. HDR cloud appearance/orientation, mountain horizon transitions, low/high altitude consistency and material colors still require operator review.
- Performance impact is expected to be neutral in draw count/geometry; no measured GPU/frame-time claim is made. Existing assets total 10,545,424 bytes; no additional asset size applies.
- Roads have procedural color/edge variation, not a dedicated gravel/mud PBR texture. Washout visibility still depends on the existing scar-interrupted ribbon geometry.

## Rollback

Revert only this milestone's edits in `src/App.tsx`, `src/environment/Environment.tsx`, `src/environment/geometry.ts`, `src/environment/environment.test.ts`, and this document. Preserve pre-existing dirty/untracked work and the prior milestone asset records. No commit, push or deployment was performed. Stop here for operator visual approval; vegetation replacement remains out of scope.
