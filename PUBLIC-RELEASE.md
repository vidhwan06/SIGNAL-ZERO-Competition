# SIGNAL ZERO — Public Competition Release

This is the public competition release candidate. The source tree contains application source, the representative OpenVINO IR, selected trained checkpoint and training/data/evaluation materials; `Windows-x64/` contains `SIGNAL-ZERO.exe`, portable runtime and game. Public audio comprises nine CC0 assets and no menu soundtrack. When publishing the Windows download, place the public Corresponding Source repository URL alongside it; that URL is pending public repository publication.

## Validation status

Verified operator results recorded in `docs/PUBLIC-RELEASE-CHECKSUMS.json`: 877 candidate publication files; largest individual file 20.41 MiB; selected trained checkpoint hash verified; dataset contains 150 images and 150 labels (105/25/20); all 600 image, label and original-capture files match the original; all four OpenVINO model manifest hashes match. Nine CC0 audio assets are included, with no menu soundtrack. The Windows ZIP is 153.64 MiB with 3,100 files verified; extracted executable smoke test passed. These are operator-reported checks, not rerun in this documentation-only correction.

The ZIP smoke test establishes executable launch only; it does not establish clean-machine compatibility or repeat the full mission/inference acceptance.

## Remaining redistribution review

Remaining limitations: comprehensive runtime/model redistribution compliance has not been concluded; fresh-clone reproduction is not verified; privacy review was targeted, not comprehensive; clean-machine compatibility is unverified. Contributor consent was previously obtained. Review CC BY 4.0 vegetation and all bundled runtime/model obligations; licence files alone are not clearance. Do not publish private repository history. Keep the source repository URL with the Windows download once it exists.

The build script uses local Node/npm and local source/package paths. It makes no network requests, pushes, deployments or uploads. It refuses to overwrite existing generated outputs.

## Publication commands (manual; do not run until cleared)

### Clean GitHub source repository

Open PowerShell in `source/`. This intentionally starts a new clean public repository, not a push of the private repository's history:

```powershell
cd <release-root>\source
git init -b main
git add -A
git add -f model
git commit -m "Prepare SIGNAL ZERO public competition release"
gh repo create <OWNER>/signal-zero --public --source . --remote origin --push
```

Review staged files and `git status` before committing. Confirm the exact contributor consent and AGPL Corresponding Source obligations before making the repository public.

### Vercel static frontend

The site build uses `source/package.json`, `source/package-lock.json`, `source/vercel.json`, and output `source/dist` when built. For a Vercel project whose root is `source/`, configure install `npm ci`, build `npm.cmd run build`, output `dist`, then run manually:

```powershell
cd <release-root>\source
npx vercel link
npx vercel deploy --prod
```

This release script does not deploy. Hosted mode does not include or contact local OpenVINO.

### Windows ZIP / GitHub release asset

The Windows download listing/release notes must provide a direct URL to the public Corresponding Source repository beside the ZIP download. Do not publish the Windows asset until that repository is available and all remaining reviews are complete. Once published and cleared, attach the ZIP manually or with GitHub CLI:

```powershell
gh release create v1.0.0 .\SIGNAL-ZERO-Windows-x64.zip --title "SIGNAL ZERO v1.0.0" --notes-file .\PUBLIC-RELEASE.md
```

The command above is an instruction only and has not been run. Do not upload until runtime redistribution and other remaining review items are cleared.
