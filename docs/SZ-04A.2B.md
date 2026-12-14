# SZ-04A.2B — Cinematic Terrain, Sky and Lighting

## Final implementation status

The SZ-04A.2B implementation is complete for operator visual acceptance, subject to the browser checks below. All additions are rendering-only. The accepted terrain grid, vertex positions, triangle indices, height sampling, world bounds, roads, river, vegetation and AURA building tags/capture semantics remain unchanged.

- Terrain uses all three approved 1K sets. Diffuse maps use sRGB; OpenGL normals and packed ARM maps remain linear. ARM R/G/B feed AO/roughness/metalness. Shared `useLoader` URLs avoid duplicate image/texture loads.
- Smooth 256² overlay masks are sampled by terrain UV. Existing landslide scar weight exposes laterite, and measured terrain slope selects rock. Broad deterministic macro variation softens boundaries and breaks up repeated coverage. The same accepted geometry is reused for all three layers; two overlay draws are added, without subdivisions or displacement. Textures use moderate repeat and distinct offsets.
- The Kloofendal HDR is loaded locally through `RGBELoader`, checked for dimensions, complete RGBA buffer length and finite values over the entire decoded pixel buffer, then assigned as equirectangular scene background and a restrained environment light. Three.js handles environment prefiltering. The scene background/environment are restored on unmount; cached loader textures are intentionally not manually disposed.
- Three low-poly, fogged ridge bands are outside the 90 m half-extent playable terrain, non-collidable and not AURA occluders. They add no shadow casters.
- An error boundary replaces failed texture/HDR rendering with procedural, vertex-coloured terrain. Both successful HDR readiness and fallback readiness release pending capture waiters. Review, live, measurement and dataset captures wait for readiness; AURA can proceed using the fallback rather than being permanently disabled. Existing capture uses actual scene rendering; no simplified AI scene was introduced.
- Soft overcast ambient/hemisphere/directional lighting and restrained fog are used. Existing renderer configuration remains in place; no weather simulation, new dependencies, graphics presets, or post-processing were added.

## Remaining limitations and measurement caveats

Operator browser visual acceptance is still pending. Browser/GPU-specific image decoding, HDR appearance/orientation, failed-request injection, final draw calls, GPU texture residency, frame time and hosted deployment behavior were not measured here. Comparative AURA model accuracy was not measured; the supplied baseline diagnostics were not comprehensively completed. No before/after AI or performance claim is made. The 8 MB Balanced budget is **not claimed as satisfied**.

## Asset and memory accounting

The checked-in asset manifest reports **10,545,424 bytes** on disk for the nine 1K JPEG maps and 1K HDR. Nine 1024² RGBA8 decodes are approximately 36 MiB before mipmaps (roughly 48 MiB with a full mip chain); HDR float pixels at 1024×512×RGBA32F are approximately 8 MiB before environment prefiltering. Two RGBA8 256² blend masks add about 0.5 MiB. GPU formats, PMREM allocation, transfer compression and total resident memory are implementation-dependent and were not measured. Loader caching avoids duplicate image loads; shared texture objects are deliberately not disposed by individual materials. Actual delivery remains 10,545,424 bytes; the proposed 8 MB Balanced budget is not met on the supplied asset-byte accounting.

## Verification

- `npm test -- --run`: **258 tests passed** (14 files), preserving all previous tests and adding focused material paths/configuration, blend distribution/masks and HDR decoded-buffer tests.
- `npm run build`: blocked by shell execution policy, not a reported TypeScript/build failure.
- Full HDR data-buffer integrity is checked in code and unit-tested, but a browser decode of the supplied HDR and visual orientation check remain part of operator acceptance.
- Runtime loader failure recovery is implemented with an error boundary/procedural fallback; browser fault-injection was not run.
- Terrain geometry invariance remains covered by the pre-existing exact vertex/index equality test. Rendering-only isolation is covered by existing mission-state invariance tests.

Run locally in PowerShell:

```powershell
npm test -- --run
npm run build
git diff --check
```

## Browser acceptance checklist

1. Start local and hosted modes; ensure the approved assets resolve from `/assets/` with no external requests.
2. Wait for readiness; inspect spawn, low-flight, high-recon and settlement views for complete rendering and no console errors.
3. Confirm the sky orientation, soft depth fade, subdued ridge silhouettes, moderate daylight, visible dark drone and readable settlements.
4. Fly low over ordinary ground, landslide scars and steep slopes; check soft forest/laterite/rock transitions and texture repetition.
5. In development tools, capture review and live AURA frames; verify controls wait for readiness, fallback remains capturable, and existing building labels/capture behavior is unchanged.
6. Locally test a failed asset request to confirm fallback and capture recovery; record browser/GPU, renderer counters and texture memory before making performance/budget claims.

## Rollback

Revert only the SZ-04A.2B edits in `src/App.tsx`, `src/environment/Environment.tsx`, `src/environment/geometry.ts`, `src/environment/environment.test.ts`, and this document. Do not remove the pre-existing uncommitted work or downloaded assets/asset records from earlier milestones. No commit, push, or deployment was performed.
