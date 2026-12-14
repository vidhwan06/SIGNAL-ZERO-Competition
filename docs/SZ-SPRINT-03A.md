# SIGNAL ZERO · Sprint 03A — Audio Integration

**Status:** Functional audio integration accepted by operator acceptance. Frontend
361/361 tests and the TypeScript/production build passed; all 18 manual acceptance
checks passed. The integration merge is still in progress; no files were staged,
committed or pushed by the implementation agent.

- Accepted gameplay baseline: `f20a75d2d589c0a576d5a828cc73fb9824b89a6f` on
  `feature/astra-cinematic-rebuild`.
- Audio contribution: `origin/feature/audio-integration` at
  `bdbf4cf569b639145ddd2fd99ed92700d5a7a999`.
- Integration branch: `integration/sprint-03-audio` created from `f20a75d`.
- Merge base: `51aa4c3ab1a423918625b9aea773fcbf30a8e96f`.
- Merge state: `src/App.tsx` is the only unmerged path (`UU`). The working tree
  contains the accepted `f20a75d` implementation plus the audio port described
  here.

## Scope

In scope: manual port of the teammate audio players and cues into the accepted
`App.tsx`, flight-state plumbing, scene-readiness gating, duplicate/overlap
protection, forest-control relocation, focused regression tests and this record.

Out of scope: gameplay redesign, new audio assets, audio compression, weather,
new dependencies, branch switching, staging, committing and pushing.

`scripts/inspect-environment-assets.mjs` remains untracked and untouched.

## Preservation audit

| Accepted behaviour | Preserved evidence |
|---|---|
| Expanded world and three settlements | All `World`, `Nodes`, settlement, house-plan and marker code is unchanged from `f20a75d`. |
| Fixed-step 120 Hz flight | `advanceFlightClock`, `FLIGHT_STEP`, catch-up cap and `remainder` are unchanged. |
| Authoritative launch position | `launchPosition()` remains the sole source for the drone ref and Drone reset. |
| Scene readiness and input gating | `sceneReady`, `sceneAssetsReadyRef`, the preparation message and keydown gate are unchanged. |
| Battery balancing | `tickMission` call order and arguments are unchanged; audio never alters mission state. |
| Search and scan guidance | `guidance`, intelligence effect, onboarding, scan/history logic and toasts are unchanged. |
| Continuous relay validation | Deployment/retrieval calls and validation are unchanged; only success cues were added. |
| Network topology and terrain connectivity | `visibleNetwork`, `networkNodes`, antennas and `LinkLine` rendering are unchanged. |
| AURA Vision health polling/retry/stale protection | `probeVision`, `publishVision`, `healthAbort`, `serviceReady` and Vision handler paths are unchanged. |
| Debrief, scoring and replay | `ScreenController`, `MissionResults`, reset and `resetToken` flow are unchanged. |
| Development-only mission snapshot | Snapshot remains wrapped in `devToolsEnabled`. |

The audio port is additive except for the two documented changes to
`ForestAmbiencePlayer.tsx` (control visibility and preload hint).

## Audio integration changes

### Players and assets

`DronePropellerPlayer`, `ForestAmbiencePlayer` and `MainMenuMusicPlayer` are
mounted from `App.tsx`. Five one-shot `<audio>` elements provide scan, relay
placement, relay retrieval, mission success and mission failure sounds. No new
assets or dependencies were added.

### Flight state

`Drone` now receives the shared `flightState` ref. The ref is:

- created once in `App` with `createDroneFlightState()`;
- reset on `resetToken` changes (launch/restart);
- reset whenever the mission is not active (pause, results, failure, completion);
- published once per rendered frame after `advanceFlightClock()` settles, using
  the fixed-step velocity, yaw and boost values.

`App` also resets the ref whenever the screen is not `gameplay` or the mission is
not `active`, because pause/results can bypass the Canvas frame loop.

### Scene-readiness gating

The pure helpers in `src/audio-cues.ts` enforce:

- forest ambience: `screen === 'gameplay' && sceneAssetsReady`;
- propeller: `screen === 'gameplay' && sceneAssetsReady && status === 'active'`;
- main-menu music: menu/briefing only.

Gameplay input is already gated on `sceneAssetsReadyRef`, so scan/deploy/retrieve
cues cannot fire during terrain loading.

### Cue rules

- Scan: sound plays only when `getMission().scans` increased. Rejected scans
  (inactive mission or insufficient battery) remain silent.
- Deployment: sound plays only when `deployRelay()` returns `ok`.
- Retrieval: sound plays only when `retrieveRelay()` returns `ok`.
- Mission end: edge-triggered from the mission-status transition. Entering
  `completed` or `failed` plays the matching cue once. Only leaving a terminal
  state (`completed`/`failed` → `active`/`ready`/`paused`) stops lingering end
  audio. Ordinary transitions — `ready` → `active` (fresh launch), `paused` →
  `active` (resume) and unchanged status — are silent. The previous-status ref is
  updated before playback to prevent duplicate triggers on re-renders.
- One-shots reuse a `playOneShot()` helper that swallows playback failures. Scan
  audio additionally skips while already playing; repeated deploy/retrieve input
  restarts the same element rather than creating parallel playback.

### Autoplay and lifecycle

The contributed players keep their existing gesture-unlock listeners,
loop fallbacks, hidden-tab handling and pitch-preservation handling. The port
does not bypass those paths.

### Forest ambience control

The speaker control is now rendered only while gameplay ambience is active
(scene-ready gameplay). It is hidden on menus, briefing, pause, results and while
terrain loads, preventing menu/HUD overlap and accidental clicks. The audio
element remains mounted so volume and pause state persist. The large WAV uses
`preload="metadata"` instead of `preload="auto"` to avoid downloading ~21 MB
before it is needed.

## Changed files

Implementation changes:

- `src/App.tsx` — audio port and flight-state plumbing.
- `src/ForestAmbiencePlayer.tsx` — control hidden outside active gameplay;
  forest WAV preload changed to metadata.
- `src/audio-cues.ts` — pure audio gating and end-cue helpers.
- `src/audio-cues.test.ts` — focused regression tests.
- `docs/SZ-SPRINT-03A.md` — this record.

Teammate files staged by the operator and not modified by this port:

- `src/DronePropellerPlayer.tsx`
- `src/DronePropellerPlayer.test.ts`
- `src/MainMenuMusicPlayer.tsx`
- `docs/assets/AUDIO_REGISTER.md`
- `docs/assets/AUDIO_CREDITS.md`
- `docs/research/06_Project_Documentation.md`
- `docs/research/07_System_Architecture.md`
- `docs/research/08_AI_OpenVINO_Documentation.md`
- `public/assets/audio/**`

## Regression tests added

`src/audio-cues.test.ts` covers:

- ambience only in scene-ready gameplay;
- propeller only in active scene-ready gameplay (not ready, paused, completed,
  failed, pause screen or results);
- scan cue only when the accepted scan counter advanced;
- mission-end success/failure on entry to a terminal state;
- stop only when leaving `completed`/`failed` for a non-terminal state;
- no cue for `ready` → `active`, `paused` → `active`, unchanged status or other
  ordinary transitions.

The contributed `DronePropellerPlayer.test.ts` continues to cover flight-state
derivation, propeller mapping, fade modes, pitch preservation, visibility and
one-shot playback transitions.

## Acceptance closeout

**Functional audio integration is accepted.**

Operator acceptance results:

- **Frontend:** 361/361 tests passed across 22 files.
- **TypeScript and production build:** passed.
- **Manual acceptance:** all 18 checks passed.
- Verified menu music, UI clicks, dynamic propeller audio, forest ambience, scan
  acceptance, relay placement/retrieval, pause/resume, mission success/failure and
  restart behaviour.
- Audio balance and HUD placement accepted.
- Live AURA Vision, all three settlement connections and smooth gameplay verified.

This closeout accepts the functional audio integration only. The outstanding items
in the next sections remain open.

## Risks and limitations

1. **Audio compression is deferred.** The audio set is ~33.6 MB, including a
   21.4 MB WAV. The forest element uses metadata preload, but the files remain
   large. No compression was attempted in this sprint.
2. **No component-level React tests.** Operator manual acceptance covers the
   players' DOM/autoplay paths and the `App` wiring, but that coverage is not an
   automated component-level regression suite.
3. **HUD and balance acceptance is operator-specific.** Placement and balance
   passed the operator's 18 manual checks; independent first-time player testing
   remains outstanding.
4. **Licensing/provenance.** The main-menu track is marked Content ID Registered,
   and Pixabay assets are subject to standalone-redistribution restrictions. See
   the licensing review below. No license evidence is asserted beyond the
   register/credits.
5. **Docs provenance.** The contributed `docs/research/06–08` files were written
   on the audio-side history and predate the accepted gameplay commits. They
   should be reconciled separately.

## Static checks executed

- `git diff --check f20a75d -- src/App.tsx src/ForestAmbiencePlayer.tsx` — clean.
- `git diff --stat f20a75d -- src` — the only pre-existing gameplay file changed is
  `src/App.tsx`; all other `src` entries are contributed additions. No settlement,
  mission, vision, screen-controller or world files changed.
- Conflict-marker scan across `src` — no markers found.

These were implementation-time static diff checks. They did not replace TypeScript,
Vitest or browser verification; those were completed in the operator acceptance
run above.

## Operator verification history

Before the focused lifecycle correction, the operator reported:

- 360/361 frontend tests passed across 22 files.
- 326/326 baseline gameplay tests passed.
- 28/28 `DronePropellerPlayer` tests passed.
- 6/7 `audio-cues` tests passed.
- `npx tsc --noEmit` reported no errors.
- Sole failure: `missionEndCue('ready', 'active')` returned `"stop"` instead of
  `null`.

The focused correction changes `missionEndCue` to stop only when the previous
state was terminal (`completed`/`failed`). `paused` → `active` is now also silent,
matching resume semantics. The subsequent post-correction operator run passed
361/361 tests; see **Acceptance closeout** above.

## Outstanding items after acceptance

Functional audio integration is accepted. The following items remain open and are
not implied by that acceptance.

1. **Python inference regression rerun.** The existing suite is `unittest`
   discovery under `ai/inference`; prior documented runs report 28 tests. It was
   not rerun for this closeout. From the repository root:

   ```powershell
   .\.venv-openvino\Scripts\python.exe -B -m unittest discover -s ai\inference -p "test_*.py" -v
   ```

2. **Audio licensing evidence verification.** The register and credits are
   metadata, not proof of permission. Archived license text, download
   certificates, screenshots, retrieval dates or other evidence still need
   verification, especially for the Content ID Registered main-menu track.
3. **Hosted runtime verification.** Acceptance was local; hosted deployment,
   origin/CORS behaviour and production asset delivery remain unverified.
4. **Intel integrated GPU performance verification.** Smooth gameplay was accepted
   on the operator setup, but no measured Intel integrated-GPU performance result
   is claimed.
5. **Independent first-time player testing.** The 18 checks were operator
   acceptance checks, not an independent first-time player study.
6. **Audio compression deferred.** The set remains ~33.6 MB, including the 21.4 MB
   forest WAV. Compression was intentionally not attempted in this sprint.
7. **Non-blocking Vite chunk-size warning.** The production build passed, but the
   existing Vite chunk-size advisory remains non-blocking.

## Audio licensing review

Reviewed `docs/assets/AUDIO_REGISTER.md` and `docs/assets/AUDIO_CREDITS.md`.

**Completeness**

- The register documents nine audio assets. Each row includes a file path, source
  URL, creator, license, format, duration and `Integrated` status.
- The credits file matches all nine files and provides creator, source, license and
  voluntary attribution.
- Forest Ambience is CC0. The other eight assets are Pixabay Content License;
  the main-menu track is additionally marked Content ID Registered.

**Concerns**

1. **No archived license evidence found.** I found no license text, download
   certificate, screenshot, transaction record or retrieval date under
   `docs/assets`. Both documents state that the main-menu track's original
   download/license evidence should be retained and explicitly do not assert that
   a certificate is present. That evidence remains unverified.
2. **Public-repository redistribution risk.** All nine audio files are under
   `public/assets/audio` and are served as static assets. If the repository or
   deployed site is public, visitors can download them as standalone files. The
   register and credits both state that Pixabay content must not be redistributed
   or made available as standalone assets. This needs a licensing/distribution
   decision before public release; it is not resolved by this closeout.
3. **Content ID Registered track.** `mainmenu.mp3` is marked Content ID
   Registered. Its original license/download evidence and public-use suitability
   must be verified and retained.
4. **Provenance chain.** Some entries name Freesound creators and separate Pixabay
   uploader accounts. The metadata is internally consistent, but the chain of
   rights is not independently evidenced in the repository.

No license evidence has been invented or confirmed beyond what the two documents
state.

## Merge completion (operator only)

The merge was intentionally left in progress. After acceptance closeout and any
licensing/distribution decision, stage the resolved paths explicitly:

```powershell
git add src/App.tsx src/ForestAmbiencePlayer.tsx src/audio-cues.ts src/audio-cues.test.ts docs/SZ-SPRINT-03A.md
# The 23 contributed files are already staged.
# Leave scripts/inspect-environment-assets.mjs untracked.
git status
git commit
```

Do not use `git add -A` or `git add .` while the inspection script is untracked.
