# SZ-04A.2A.1 — External Asset Acquisition

## Scope and outcome

This milestone organizes the ten operator-acquired Poly Haven files into the approved environment asset directories and records official source/API metadata. No rendering implementation or asset optimization was performed. The downloaded source quality is intended to remain unchanged.

The worktree contains all ten expected file paths. The asset inventory and official metadata are in `public/assets/environment/manifest.json`; licence provenance is in `docs/ASSET_LICENSES.md`.

## Verification status

Official Poly Haven `/info/{id}` metadata confirmed the asset names and creators. `/files/{id}` supplied the exact approved 1K download URLs, byte counts and MD5 checksums. The selected texture normal maps use Poly Haven's `nor_gl` variant (OpenGL convention, compatible with the Three.js normal-map convention).

Operator-supplied PowerShell validation completed the local checks. All ten local sizes and MD5 hashes match the official API values (no mismatches). The nine JPEG files each measured 1024×1024 and successfully opened. Their format was JPEG (the PowerShell output also supplied format identifier `b96b3cae-0728-11d3-9d7b-0000f81ef32e`). Each file's SHA-256 is recorded in the manifest. The HDR file measured 1024×512 in Radiance HDR format; its header validation passed and SHA-256 is recorded. Full HDR pixel decoding remains pending rendering integration. The exact operator acquisition dates were not available and are not invented.

Confirmed local total: **10,545,424 bytes** (10.55 MB decimal / about 10.06 MiB), matching the API-reported total and about **275,424 bytes (2.68%) above** the 10,270,000-byte estimate. The same total is approximately 1.32 MB above the future 8,000,000-byte Balanced budget. Preserve the acquired originals until any future optimization is separately approved.

For a future 8,000,000-byte Balanced first-load budget, assess lossless packaging/transfer compression and selective/lazy loading before considering texture transcodes or reduced resolution. Do not apply lossy optimization without approval; none was applied here.

## Boundaries and source changes

No gameplay, terrain geometry, rendering components, lighting, drone, HUD, AURA Vision, audio, dependency, or Vercel source changes were made. Operator-provided Git evidence reports branch `feature/cinematic-overhaul`, no tracked source modifications, and no output from `git diff --stat` or `git diff --check`. Status showed `?? docs/ASSET_LICENSES.md`, `?? docs/SZ-04A.2A.1.md`, and `?? public/`. Available recursive listing tools showed only `public/assets/environment/manifest.json` and the ten approved files under `public/`; no unexpected files were found. The listing is the available inspection evidence, while the Git status evidence was supplied by the operator.

## Acceptance and remaining limitation

**Acquisition accepted with one integration validation pending:** all ten assets have verified local measurements and matching API byte counts/MD5; all JPEG readability checks passed; the HDR header passed. Full HDR pixel decoding remains pending rendering integration. No further implementation is authorized by this milestone; await approval for SZ-04A.2A.2.
