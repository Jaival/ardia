# Ardia Lite handoff

Read `FORK.md` first: it holds every decision. This note is the state of the work.

## Done: step 1 (2026-11-29)
- Fork `Jaival/ardia`, branches `main` (upstream mirror), `nightly` (default), `stable`. No other branches, no tags.
  Remote `upstream` = `ardia-browser/ardia`, set to fetch no tags.
- `FORK.md` loaded from `CLAUDE.md`; mattpocock skills enabled in `.claude/settings.json`.
- README note at the top: a thankful fork, not a competitor.
- Local Windows dev build works: `pwsh scripts/fork/run-dev.ps1` fetches the pinned x64 engine into `%LOCALAPPDATA%\ArdiaLiteDev`
  (outside the repo) on first run, builds `--mode win`, assembles a test build and starts it with a scratch
  `ARDIA_DATA_DIR` and CDP on port 9333. `-Rebuild` rebuilds the UI.

## Done: step 2, except the data folder (2026-11-29)
- **Branding without editing upstream scripts.** `scripts/fork/assemble-lite.ps1` copies `scripts/windows` to a
  temp folder, applies `scripts/fork/brand.json` (exact strings with expected counts; it fails when upstream changes
  one), runs the copied `assemble-webui.ps1`, then patches engine strings (`brand.json` `engine`, now empty).
  Result: `ArdiaLite.exe`, version info "Ardia Lite", window title "Ardia Lite". The installer rules (app id
  `dev.jaival.ardialite`, `Programs\Ardia Lite`, `ArdiaLite-Setup-<cpu>.exe`, shortcuts, display names) are in
  `brand.json` and apply cleanly, but no installer was built yet: that is step 3 (fork CI). `installer-check.ps1`
  is not branded yet either.
- **Upstream services off on Windows.** Seam `@platform/upstreamServices` (`.win.ts` turns them off,
  `.desktop.ts` keeps upstream for Linux; the Mac app never calls it). The flag lives in
  `apps/browser/src/platform/upstreamServices.ts`; one-line guards read it in `telemetry/transport.ts` (no post,
  dry-run log only), `killSwitchesLaunch.ts`, `report/actions.ts` (reports open the fork's GitHub bug form),
  the onboarding "crash" question, the NTP telemetry ask and the Settings share toggle. The Windows engine never
  served `switches.json` anyway. Test: `apps/desktop/src/platform/win/upstreamServices.test.mjs`.
- Verified: typecheck, `build:win`, the touched host tests in win mode, `run-dev.ps1 -Rebuild` over CDP (title
  "Ardia Lite", no `ardia.dev` request in 95 s, past the 30 s daily ping).

## Facts learned
- Machine: Windows 11 x64, Node 26 (repo asks for 24, works), pnpm 12.21.0 installed globally (no corepack).
- `typecheck`, `build:win` and `test:graph` (25/25, ~100 s) pass on upstream `e7a498954`.
- `test:host` (`linux win mac`) ran over 30 minutes and was stopped after 66 passes. Two upstream tests fail on this
  machine: "over native glass the backdrop draws the Mac app's WindowTreatmentView…" and "each profile page's
  backdrop takes that page's own appearance…". Both are glass tests, so step 5 may make them moot; step 3 finds why
  the run is slow.
- `shellPainted.test.mjs` "the first window commit announces the paint…" fails here because the checkout has CRLF
  line endings and the test's regex reads `webui_host_calls.cc` with `\n`. Step 3: fix the line endings
  (`.gitattributes` or `core.autocrlf false`) rather than the test.
- Glass shows up in 126 shared UI files (31 in `apps/desktop/src`).
- The phone app already depends on `@expo/ui` (Jetpack Compose on Android).
- **Names compiled into the prebuilt engine:** data folder `Ardia WebUI` (`chrome.dll`: data folder, start-at-login
  value, test-gate real-folder list), `Ardia WebUI\Chromium` (`chrome_elf.dll`, `notification_helper.exe`), app id
  `Ardia.Browser`, ProgIDs `ArdiaHTM`/`ArdiaPDF`, `StartMenuInternet\Ardia`. The launcher name is free.
- **Patching an engine string only works at the same length.** The compiler keeps each constant's length beside it:
  `Ardia Lite` (10 chars) for `Ardia WebUI` (11) made Chromium's profile `…\Ardia Lite` (cut at a NUL) and the
  start failed. An 11-char name (`ArdiaLiteUI`) started cleanly with the right layout. `brand.ps1` now refuses a
  name of another length.
- `ARDIA_DATA_DIR` works outside test instances too (no test powers), but the shell then counts as an isolated
  instance, so a wrapper launcher is not a fix.

## Open decisions
- **Data folder.** `%LOCALAPPDATA%\Ardia Lite` can't come from the prebuilt engine. Options:
  1. An 11-char name patched in at assembly, e.g. `ArdiaLiteUI` (tested, works; set the three `engine` rows in
     `brand.json` and restore the installer's `#define LoginItemName` rule to the same name).
  2. Our own engine with a fork patch for the folder (exact name, also lets the app id and ProgIDs change), at the
     cost of a Windows engine build.
  3. Keep `Ardia WebUI` until then: shares the profile with an installed upstream Ardia (this PC has one).
  Until decided, builds keep upstream's folder; dev runs use a scratch `ARDIA_DATA_DIR`, and nothing ships yet.
- App id: `dev.jaival.ardialite` is the installer id only; Windows sees `Ardia.Browser` until our own engine.
- Memory and start-time targets wait for the step 4 baseline.

## Next: step 3
Fork CI and faster checks: build the branded installer with the copied `make-installer.ps1`, brand
`installer-check.ps1`, fix the CRLF test failure, and find why `test:host` is slow.
