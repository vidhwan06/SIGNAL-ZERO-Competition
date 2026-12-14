# SZ-04R.1C — Tree Asset Inspection, Extraction and Optimisation

## Status: blocked before inspection

No tree models were extracted, optimised, or added to `public/`. The source GLB and its provenance could not be inspected in this session, so no source-derived claims or asset records have been added to `docs/ASSET_LICENSES.md` or `public/assets/environment/manifest.json`.

### Blocker

The execution tool rejected even read-only PowerShell commands with `permission.rejected: Blocked by configuration policy`. This prevented checking whether `<source-workspace>-ASSETS\raw\trees\gravel-rally-trees.glb` exists, its byte size and SHA-256, local processing-tool availability, and the actual public asset total. The file reader separately reported `Cannot read binary file` for the GLB. Consequently, GLB validity, hierarchy, mesh and triangle counts, materials, embedded textures, variants, dimensions, orientations, transparency, and previews are all **unverified**. No output models or before/after sizes exist.

The project declares `three` as a dependency, but no GLB inspection or processing tool could be run. This does not establish that a suitable local CLI is available.

### Minimum operator steps to unblock

Run these read-only checks in PowerShell with access to the project and supplied asset:

```powershell
$source = '<source-workspace>-ASSETS\raw\trees\gravel-rally-trees.glb'
Get-Item -LiteralPath $source | Select-Object FullName, Length
Get-FileHash -Algorithm SHA256 -LiteralPath $source
Get-ChildItem -LiteralPath 'public\assets\environment' -File -Recurse |
  Measure-Object -Property Length -Sum
npx --yes @gltf-transform/cli inspect $source
```

Provide the resulting GLB inspection (including node/mesh names and primitive geometry counts) and enable shell execution for this workspace. Model selection must be based on those results; extraction, optimization, validation, checksums, and truthful licensing/provenance updates can then follow. Do not put the source pack into `public/`.

### Results and limitations

- Selected models: none; source contents unavailable.
- Extracted/optimised models: none.
- GLB validation and visual previews: not performed.
- Licence/source URL and attribution: not independently verified; the supplied CC BY 4.0 report is not treated as verified provenance.
- Existing manifest size discrepancy: unreconciled because actual filesystem measurements were blocked.
- Tests and production build: not run because shell execution was blocked.
- No gameplay, rendering, mission, drone, HUD, AURA, or audio files were changed.
