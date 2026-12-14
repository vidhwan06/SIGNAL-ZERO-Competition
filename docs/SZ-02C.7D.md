# SZ-02C.7D — AURA Vision visual feedback and development HUD cleanup

## Changes

Operator acceptance completed: production gameplay inference, snapshot-box alignment, static snapshot annotations while the drone moves, empty-terrain scans, restart clearing, service restart recovery, and Python regression tests were confirmed. These are operator-reported outcomes; this implementation session did not rerun those checks.

- Dataset pilot and live feasibility capture tools remain implemented but are now hidden by default. In development, add `?devtools=1` to the Vite URL to reveal them; they are never enabled in a production build.
- Investigated the export control: source contains one `RE-EXPORT EXISTING FOLDER` control, not duplicated instances. No legitimate dataset action was removed.
- Positioned AURA below the top-right telemetry with a compact dark green/gold reconnaissance panel. Existing gameplay advisory/objective layout and `src/style.css` are preserved; new styling lives in `src/aura-vision.css`.
- Snapshot review is collapsed by default. Expanding shows the captured scan image and only the actual returned detections, with class and confidence labels. SVG uses the response's source width/height viewBox; the snapshot container follows the same aspect ratio, so boxes scale with the image. Detections remain tied to the snapshot, never to the moving live camera.
- The panel distinguishes scanning, results, no structures, unavailable, and error statuses; reports actual inference latency and actual execution devices from the response. It does not invent detection values.

## Manual acceptance

From the repository root, start the already accepted local service:

```powershell
& .\.venv-openvino\Scripts\python.exe .\ai\inference\local_service.py --model .\runs\aura-vision-openvino\pilot-seed-422-clean --port 8765
```

In a second terminal:

```powershell
npm run dev
```

Open the printed localhost URL (usually `http://localhost:5173`). For optional development tools, append `?devtools=1`.

- [ ] Normal URL shows no dataset pilot or live feasibility panel; `?devtools=1` reveals both.
- [ ] Only one re-export-existing-folder control is visible when development tools are enabled.
- [ ] Normal gameplay telemetry, objective/advisory, and control areas remain unobstructed at desktop and narrow viewport sizes.
- [ ] Trigger an accepted scan at a visible building, expand snapshot review, and verify the box tracks that snapshot image and label/confidence match the actual result.
- [ ] Collapse/reopen snapshot; confirm inference latency and execution device remain visible and actual.
- [ ] Check empty, scanning, service-unavailable, and error states are visually distinct.
- [ ] Confirm no box appears anchored to the live camera during drone movement.

## Verification

Static source inspection found one re-export button. Automated browser/build tests were not run in this environment; manual acceptance remains pending. The pre-existing `src/style.css` working-tree changes were left untouched.

## Changed files

- `src/App.tsx` — dev-tools query gate and compact expandable scan snapshot with response-coordinate SVG boxes.
- `src/aura-vision.css` — scoped visual styling.
- `docs/SZ-02C.7D.md` — implementation and manual acceptance checklist.
