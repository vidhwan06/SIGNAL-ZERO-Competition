# Asset Licences

The textures and HDR in `public/assets/environment/` were manually acquired from Poly Haven. The official Poly Haven licence page states its assets are released under **CC0 1.0 Universal**: <https://polyhaven.com/license>. Prior licence and author metadata checks against the official Poly Haven API (`/info/{asset-id}`) are retained; official asset pages and download URLs are listed in `public/assets/environment/manifest.json`. Vegetation has separate provenance below.

| Asset | Creator(s) | Licence | Official page |
|---|---|---|---|
| Forest Ground 04 | Rob Tuytel; Rico Cilliers | CC0 1.0 Universal | <https://polyhaven.com/a/forest_ground_04> |
| Red Laterite Soil Stones | Amal Kumar | CC0 1.0 Universal | <https://polyhaven.com/a/red_laterite_soil_stones> |
| Rock Ground 02 | Rob Tuytel | CC0 1.0 Universal | <https://polyhaven.com/a/rock_ground_02> |
| Kloofendal Overcast (Pure Sky) | Greg Zaal | CC0 1.0 Universal | <https://polyhaven.com/a/kloofendal_overcast_puresky> |
| Grass Ground | Charlotte Baglioni | CC0 1.0 Universal | <https://polyhaven.com/a/grass_ground> |
| Gravel Road | Amal Kumar | CC0 1.0 Universal | <https://polyhaven.com/a/gravel_road> |

Poly Haven attribution is not a condition of CC0, but creator/source details are retained for provenance. This record does not substitute for reviewing the licence source.

## Local asset validation

Operator-supplied PowerShell validation reports that all ten files match the official API byte counts and MD5 hashes; **no size or MD5 mismatches** were reported. All nine JPEG files opened successfully and are 1024×1024 JPEGs. The HDR file is 1024×512 Radiance HDR and its header is valid; full pixel decoding remains pending rendering integration. The manifest records each actual byte count, local MD5 comparison, SHA-256 checksum, dimensions, format and validation result. No acquisition date was supplied, so none is asserted.

**SZ-04R.2 size correction:** the six grass/road JPEG byte counts actually sum to **5,109,305 bytes**. The earlier 4,109,305 total was an arithmetic error. The original ten files total 10,545,424; the combined texture/HDR payload is therefore **15,654,729**, agreeing with the operator's reported total. The six GLBs add **5,210,116**, giving **20,864,845 bytes** across 22 listed assets, excluding the manifest and runtime atlases. These are sums of documented byte counts; current recursive disk measurement is still pending. The historical 8 MB target is exceeded.

Grass Ground's official identifier is `grass_ground`; operator-provided filenames use `grass_02`. The prior diffuse-image reads and original ten checksum records remain historical evidence, not fresh SZ-04R.2 verification. Grass/road checksums and complete metadata remain pending. The read-only `scripts/inspect-environment-assets.mjs` enumerates actual bytes and SHA-256, checks recorded original MD5/SHA-256, and inspects transformed GLB vertices when run by the operator.

## Extracted vegetation — SZ-04R.2

**Attribution and verified licence:** [Gravel Rally tree pack (27 trees, 3 seasons)](https://sketchfab.com/3d-models/gravel-rally-tree-pack-27-trees-3-seasons-65da19fc1a4449a988f8dbaf2513ae59) by [Deni S. (deni_spa)](https://sketchfab.com/deni_spa), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The official Sketchfab model page was verified on 2026-12-15 and states the required credit: **"Deni S., Gravel Rally tree pack"**, with a link to the model page. **Modifications:** six models were extracted from the pack before SZ-04R.2; the extraction tool/version and any pre-extraction transformations were not recorded. Runtime derivatives apply hierarchy transforms, ground-foot centring, uniform envelope-limited scaling, recolouring and alpha correction, and bake eight-view distant silhouette atlases in GPU memory. The GLB binaries were left intact in SZ-04R.2; no decimation or species authentication is claimed. This pack remains under CC BY 4.0 and is not relicensed by the project's AGPL-3.0 licence. The verified source and licence are also recorded in `public/assets/environment/manifest.json` and [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

| Local model | Supplied pack label | Supplied bytes |
|---|---|---:|
| `models/trees/tree-01.glb` | Plane, summer | 1,007,752 |
| `models/trees/tree-02.glb` | Oak, summer | 1,020,248 |
| `models/trees/tree-03.glb` | Locust, summer | 1,142,504 |
| `models/trees/tree-04.glb` | Hornbeam, summer | 909,084 |
| `models/trees/sapling-01.glb` | Sapling, summer | 565,196 |
| `models/trees/bush-01.glb` | Bush, summer | 565,332 |

The names are pack labels, **not verified native Western Ghats species**. All six passed operator-executed glTF validation with zero errors and zero warnings. This session could not rerun the validator or read the binary files; individual extracted-file checksums, geometry counts and offline bounds are pending.

Original source SHA-256, supplied by the operator:
`9F6576CD95A9D177A2F348F6107B729378CF67EECF464CC32AB021198200DE3E`.
It was not recomputed here and is not a checksum of any individual extraction.

**Modifications:** the operator extracted six individual models before this milestone; extraction commands, tool versions and other extraction transformations were not supplied. SZ-04R.2 leaves their binary files intact. Runtime derivatives apply the source hierarchy transforms, center on the lowest trunk-foot vertices, uniformly scale within a measured height/radius envelope, and bake eight-view distant silhouette atlases in GPU memory. Full-detail material maps, alpha masking and sidedness are retained. No decimation, additional vegetation download or species authentication is claimed.
