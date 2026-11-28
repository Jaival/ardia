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

## Facts learned
- Machine: Windows 11 x64, Node 26 (repo asks for 24, works), pnpm 12.21.0 installed globally (no corepack).
- `typecheck`, `build:win` and `test:graph` (25/25, ~100 s) pass on upstream `e7a498954`.
- `test:host` (`linux win mac`) ran over 30 minutes and was stopped after 66 passes. Two upstream tests fail on this
  machine: "over native glass the backdrop draws the Mac app's WindowTreatmentView…" and "each profile page's
  backdrop takes that page's own appearance…". Both are glass tests, so step 5 may make them moot; step 3 finds why
  the run is slow.
- Glass shows up in 126 shared UI files (31 in `apps/desktop/src`).
- Upstream services the app calls: `ardia.dev/otel/v1/logs` (telemetry), `ardia.dev/api/feedback` (feedback upload),
  `ardia.dev/switches.json` (remote switches).
- The phone app already depends on `@expo/ui` (Jetpack Compose on Android).

## Next: step 2
Rename to Ardia Lite (`dev.jaival.ardialite`, `%LOCALAPPDATA%\Ardia Lite`, `ArdiaLite.exe`) and turn the three
upstream services off. Keep upstream files untouched where a seam or a build-time setting can do it
(`scripts/windows/shell-layout.ps1` names the launcher and folders; the engine reads the data folder, so check
`docs/windows.md` "Test instances" and `EngineApi.h` before changing it).

## Open decisions
- Memory and start-time targets wait for the step 4 baseline.
