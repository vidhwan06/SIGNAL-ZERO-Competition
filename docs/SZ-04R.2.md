# SZ-04R.2 — Cohesive cinematic world reconstruction

**Implemented; visual acceptance and production build pending.** Branch observed: `feature/cinematic-world-rebuild`. Operator-supplied accepted recovery reference: `8813ded`. No commit, push or deployment performed.

## Scope and inspection

Reviewed the environment renderer/generation/materials, authoritative terrain and mission architecture, AURA `CaptureBridge`/visibility/readiness paths, existing regression tests, asset manifest/licences, previous environment reports, and the available SZ-04R planning document (`SZ-04R.1C.md`). That document describes an earlier blocked extraction attempt; the six operator-provided GLBs now exist in the workspace. The planning document and supplied binaries were preserved as pre-existing untracked work.

**Important inspection limitation:** direct Node/browser-tool discovery and read-only PowerShell GLB inspection were rejected with `permission.rejected: Blocked by configuration policy`; the file reader cannot decode GLBs. Actual model bounds/transforms could not be inspected offline before implementation. The renderer therefore measures decoded mesh vertices and complete ancestor transforms at runtime, and logs normalized bounds before rendering. Synthetic transform tests verify this mechanism; they do not verify these six actual models. Offline geometry counts, individual GLB checksums and runtime screenshots remain pending. The included read-only audit script is for the operator to run; it was not executed here.

## Visual reconstruction implemented

### Woodland and scale

- Removed spherical primitive crowns and upright primitive trunks from the forest renderer. All upright vegetation now selects the six acquired summer GLBs; no additional vegetation was downloaded.
- Four mature silhouettes, varied deterministic yaw/height, woodland clusters, full-canopy spacing and selectively placed saplings/bushes. Mature placements measured by the retained generator tests: **437**, plus a maximum **84** understory plants. This is generated placement data, not a visible-object or GPU-performance measurement.
- Each source hierarchy is baked into owned geometry. The lowest 1.5% height band locates the trunk foot; lowest Y becomes the ground anchor. A single uniform scale fits both intended height and measured canopy radius. Mature height requests span about 4–9.3 m; actual height can be reduced to satisfy canopy clearance. Ground contact has a 2.5 cm visual inset.
- Static base/building/relay/flight-corridor clearings, road/river/slide setbacks, steep-slope rejection, and dynamic relay/navigation clearings apply to complete canopy envelopes. Pairwise envelope spacing is tested, including understory.
- Full-detail source materials, embedded textures, alpha cutoff, vertex attributes and sidedness are retained. Unsupported embedded skinned/instanced source primitives fail explicitly into asset fallback rather than silently losing their transforms.
- Missing models select a surviving model of the same class first. Complete model failure renders an explicit empty forest with console errors and settles readiness; terrain remains available. This degraded state requires operator investigation, not visual acceptance.
- Pack labels Plane/Oak/Locust/Hornbeam are **not authenticated native Western Ghats species**.

### Ground, water and tracks

- Replaced the four stacked terrain-material draws with one opaque PBR splat material. The original 180×180 terrain grid, **32,761 vertices**, all position/index arrays and authoritative height queries remain exact.
- Grass/moss colour is the base. Dark forest floor follows the actual deterministic canopy footprint; laterite exposure follows existing downhill scars; rock contribution is restrained and slope-driven. A continuous control texture blends all surfaces, including their normal and ARM data.
- Six-metre detail and rotated 29-metre diffuse variation reduce visible repetition between low flight and reconnaissance. Muted greens, darker wet earth and small macro reflectance changes replace uniform colour tinting. No displacement changes the ground.
- Tracks keep their authoritative paths and settlement connections. Slightly wider visual shoulders, four-metre longitudinal texture scale, soft irregular edges, restrained dark wheel ruts and existing scar interruptions replace hard ribbons.
- River centreline and nominal width are preserved. Olive-brown sediment colour, restrained HDR reflection, fragment-only current/ripple variation, wet graded laterite banks and existing scattered shoreline stones replace the pale strip. Bank shading has sediment variation rather than road ruts. Reduced motion freezes water time.

### Valley composition

- Replaced circular ridge bands with a connected square terrain apron: the complete inner boundary samples authoritative terrain exactly, then blends into irregular world-space mountain masses. Multiple offset peaks and cooler distant colours provide layered depth without an exposed gap around the playable grid.
- Existing overcast HDR supplies clouds and restrained indirect light. Lower ambient fill, a soft warm directional key, muted hemisphere fill and a longer restrained fog range preserve foreground/drone contrast.
- One bounded 2048² shadow map supplies contact shadows. New distant mountains and silhouette cards do not cast shadows. Existing drone geometry, settlement meshes and gameplay cameras are preserved.
- Fixed-review captures and their JSON lighting metadata now use the same `WORLD_LIGHTING` settings as the live environment instead of stale hard-coded intensities/fog values.

These are implementation descriptions. No gameplay screenshot was available to establish professional visual quality, eliminate all visual defects, or claim operator acceptance.

## Rendering, capture and lifecycle strategy

- At most **48 full-detail plants** within **34 m** of the actual rendering camera; imported primitives are instanced per source material/geometry. All other plants use eight-view source-derived silhouette atlases: four azimuths at two elevations, 256² pixels per view, one 1024×512 atlas per surviving model. Elevated views support reconnaissance rather than presenting only vertical tree cards.
- Atlas baking occurs once per model load, before readiness. Shared linear lighting is baked and normal display tone mapping/fog applies to cards. Distant silhouettes use alpha testing and depth writing, not sorted translucent sheets. Their transparent atlas pixels are rejected by AURA's geometric visibility raycasts.
- Vegetation updates run in the scene's pre-render hook, before culling/shadows, using the camera actually passed to the renderer. Offscreen recon capture therefore gets appropriate detail and orientation, and the following live render restores gameplay-camera detail. Scene-hook ownership is restored on teardown.
- The readiness gate waits for sky/HDR and the settled vegetation setup. Terrain/road textures remain behind the existing Suspense/error boundary. A fallback also settles readiness. No environment-wide `auraCaptureExclude` flag was added; imported meshes and distant cards retain `auraOccluder` tags. Actual RGB capture, existing exclusions and inference/runtime paths remain intact.
- Owned normalized geometry, GLB geometry/materials/maps, ImageBitmaps, instance buffers, atlas targets, control textures and procedural resources are disposed. Late loads after unmount are disposed. Partial atlas failure restores render state and releases previously completed atlases. Cached terrain/HDR textures retain their existing shared loader ownership.
- The terrain shader uses 13 active texture inputs plus environment/shadow sampling; redundant metalness/AO sampler reads are eliminated. Terrain texture configuration happens during resource creation rather than on each navigation render.
- Six atlas RGBA8 colour chains are approximately 16 MiB including mipmaps, before depth buffers; CPU alpha silhouettes total 3 MiB. These are calculated buffer sizes, **not measured VRAM usage**. A cold successful load performs 48 small atlas views. There is no post-processing stack or new dependency.
- The i7-13650HX / RTX 4050 Laptop 6 GB / 16 GB system is the target, not a measured pass. Source triangle counts, GPU upload time, loading stalls, frame intervals, thermals, draw calls and restart memory still require measurement.

Mission rules, physics/controls, relay connectivity, settlement/base coordinates, drone model, HUD/onboarding, tactical intelligence, OpenVINO service, audio and hosted/local runtime separation were not edited.

## Asset documentation

Updated `public/assets/environment/manifest.json` and `docs/ASSET_LICENSES.md` with all six supplied file sizes, Deni S. (`deni_spa`) attribution, reported CC BY 4.0 status, original source SHA-256, operator validation evidence and extraction/runtime modification history.

**Reconciled arithmetic:** the six grass/road JPEGs sum to **5,109,305**, not 4,109,305. With the original 10,545,424 bytes, texture/HDR assets total **15,654,729**, matching the operator's report. Vegetation adds **5,210,116**, producing **20,864,845 documented payload bytes**, excluding the manifest/runtime derivatives. Actual recursive measurement remains pending. The historical 8 MB delivery target is exceeded.

No official tree-pack URL, individual extraction checksum, geometry count or independent licence verification was invented. Those fields remain pending. The original source hash is explicitly operator-supplied, not a new checksum measurement. Earlier texture verification is retained as historical evidence.

## Files changed

Modified:

- `src/App.tsx` — environment integration, lighting and truthful fixed-review lighting metadata.
- `src/environment/Environment.tsx` — resource composition, imported forest integration and combined readiness.
- `src/environment/generation.ts` — complete canopy spacing and forest-floor coverage.
- `src/environment/geometry.ts` — PBR splat ground, wet tracks/banks and water shading.
- `public/assets/environment/manifest.json` — vegetation provenance and corrected totals.
- `docs/ASSET_LICENSES.md` — attribution, modifications and evidence status.

Added:

- `src/environment/vegetation.ts` — placement, model normalization, asset fallback and detail selection.
- `src/environment/ForestVegetation.tsx` — loading, instancing, silhouette baking, camera-specific rendering and lifecycle.
- `src/environment/atmosphere.ts` — continuous backdrop and shared lighting settings.
- `src/environment/reconstruction.test.ts` — 16 focused tests.
- `scripts/inspect-environment-assets.mjs` — read-only file/hash/transformed-geometry audit.
- `docs/SZ-04R.2.md` — this report.

No existing regression test file was changed. No package/lockfile, asset binary or deployment configuration was changed. Pre-existing untracked `docs/SZ-04R.1C.md` and `public/assets/environment/models/` remain operator work.

## Verification results

| Check | Result |
|---|---|
| Final `npm test -- --run` | **275 passed, 15 files**: all 259 existing cases plus 16 new cases; runner duration 39.41 s |
| `npm exec tsc -- -b` | **Passed**, including final source changes |
| `npm run build` | **Blocked before execution** by configuration policy; no production-build pass claimed |
| `git diff --check` | Passed on tracked changes; only LF→CRLF advisories |
| New environment source trailing-whitespace search | No matches |
| Actual GLB audit, extracted checksums and current disk total | Unexecuted; shell inspection blocked and binary reader unavailable |
| Browser/WebGL, screenshots, target GPU performance | Unexecuted; no browser tool available; shell browser-tool discovery blocked |
| Real AURA PNG / frozen OpenVINO comparison | Unexecuted; pending actual rendered frames |

The first test run exposed a Windows case-insensitive resolution conflict between `Vegetation.tsx` and `vegetation.ts`; the renderer was renamed `ForestVegetation.tsx`. Final tests include model hierarchy/ground alignment, alpha/material preservation, deterministic selection and spacing, protected clearings, camera-specific detail caps, readiness order, complete/partial asset failures, atlas alpha visibility, resource disposal and exact terrain/backdrop invariants. GPU tests use CPU renderer fixtures and do not compile or render the custom GLSL.

The retained generator test logs `foliageInstances: 1311` because its historical diagnostic multiplies tree placements by three. That value no longer describes rendered foliage; primitive crown rendering was removed. Its CPU setup timings exclude GLB decode, atlas baking and GPU rendering and are not used as performance acceptance.

## Operator verification steps

From `<source-workspace>` in an operator-authorized PowerShell session:

```powershell
node scripts/inspect-environment-assets.mjs > environment-asset-audit.json
npm test -- --run
npm exec tsc -- -b
npm run build
git diff --check
npm run dev
```

Keep the generated audit as local review evidence. Confirm every GLB's measured hierarchy/bounds/materials, no missing external resources, expected sizes and checksums. Reconcile its actual payload total with the manifest; record the output model hashes and pending source/licence evidence without replacing operator files.

Open the printed local Vite URL with `?devtools=1`, enter gameplay and use the existing development capture tools:

1. Confirm all six GLBs load, runtime bounds logs are finite, readiness completes, and there are no shader/linking, framebuffer or texture-unit errors. Check full failure and one-model failure with browser request blocking; restore requests and reload afterward.
2. Select **spawn**, **low-flight**, **high-recon**, **settlement** and **relay** review poses. Save review PNG + JSON pairs. Inspect the live gameplay frame as well, so the unchanged rescue drone's contrast can be judged.
3. Review multiple headings at low/high altitude: continuous horizon, varied cloud detail, forest edges/open clearings, material scale, laterite scars, river bank contact and track connections. Inspect canopy roots and low branches on slopes for floating/burial; verify distant cards do not hover, visibly turn, clip or change brightness at the detail boundary.
4. Approach all three settlements from multiple directions. Check primary roof/wall readability, unchanged coordinates, natural canopy scale, contact shadows and no obvious road/water aliasing. Review at 1280×720 and 1920×1080.
5. Capture actual AURA RGB at the same poses, including negative forest/river views. Verify drone/marker exclusions, vegetation inclusion, geometric visibility and frame-aligned boxes. With the existing local service, use fixed-pose capture + infer and compare misses, false positives, confidence, boxes and latency against accepted recovery evidence. Do not infer detection compatibility from unit tests.
6. Run **MEASURE RENDERING** (5 s warm-up + 15 s sample) on the specified laptop; record power mode, browser, resolution/DPR, frame-time median/p95, draws/triangles and memory counters. Repeat menu/restart/capture cycles to inspect leaks and cold-load stalls.
7. Fly manually, deploy/recover an arbitrary relay, inspect the established relay layouts, switch navigation targets, pause/resume, enable reduced motion and complete an ordinary mission. Check hosted mode remains independent of the local inference endpoint.

## Known limitations and outstanding acceptance

- Actual-model offline inspection was blocked; this prevents certifying that all six sources take the intended static-mesh rendering path. Unsupported content falls back explicitly. Runtime normalization and synthetic tests cannot replace inspecting these models.
- Eight-view cards have discrete view/detail transitions. Baked lighting cannot follow temporary dataset-light changes as full geometry does; far cards have no individual shadows. Near-model alpha-card raycasts retain Three.js's approximate geometric visibility, while distant cards use an alpha mask sampled without GPU mip/filter equivalence. Label candidates still require human image review.
- AURA captured imagery naturally changes with this environment. Neither OpenVINO accuracy nor visual acceptance is established.
- The authoritative mathematical terrain has no excavated hydrological channel. Water/banks/roads remain ground-following visual surfaces, not a fluid or civil-engineering reconstruction. Scars change material only. Small slope-contact and transparent-shoulder sorting defects require actual screenshots.
- Imported vegetation needs source/licence confirmation and target-driver visual review. Ground green balance, tree proportions, atlas handover, mountain scale, fog and drone contrast remain artist-review items until screenshots are available.
- Initial atlas preparation is synchronous and may cause a cold-load hitch; exact source geometry cost and target-machine GPU performance remain unmeasured. Production bundling is unverified because its command was blocked.

**Stop boundary:** implementation delivered with the above verification gaps; no visual acceptance, commit, push or deployment is claimed.
