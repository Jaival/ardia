# FORK.md

This checkout is **Ardia Lite**, a personal fork of `ardia-browser/ardia` kept by `Jaival`. These rules come after
`AGENTS.md`. Where the two disagree, this file wins.

## Goals
- Less memory, more speed, better UX.
- No glass. Two themes, both on both platforms: **WinUI 3** (Fluent 2, with Mica) and **Material 3 Expressive**.
  The user picks one in settings; Windows defaults to WinUI 3, Android to Material 3 Expressive.
- Take every upstream change without a fight.
- Fast builds and checks.

## Platforms
- Ship **Windows x64** and **Android**. ARM64 Windows comes later.
- Leave the Mac and iPhone code as upstream has it: don't delete, don't port, don't verify there.
- Keep upstream's prebuilt Windows engine (`scripts/windows/engine/prebuilt.json`). Build our own only when a
  measurement shows the engine is the problem.

## Branches
- `main` mirrors `upstream/main` exactly. Never commit to it.
- `nightly` is the default branch and holds all fork work. Upstream reaches it by a merge commit from `main`
  (weekly sync PR), never a rebase. Every push to it replaces the rolling `nightly` GitHub pre-release.
- `stable` takes `nightly` by merge when it's ready to ship. A `vX.Y.Z-beta.N` tag on `stable` publishes a beta
  pre-release; a `vX.Y.Z` tag publishes the release and updates the feed. Versions are our own, from `1.0.0`.
- The fork carries only these three branches and only its own tags. Never push upstream's branches or tags to it:
  `upstream` is set to fetch no tags, and an upstream `v*` tag would collide with ours. No `git push --tags`.

## Staying mergeable
- Add, don't edit. Put fork code in new files: `@platform/<name>.win.ts` seams, new components, new scripts under
  `scripts/fork/`. Edit a shared upstream file only when no seam reaches it, and keep that hunk small.
- Never reformat, reorder or rename upstream code.
- A fix that isn't fork-specific also goes upstream as a bug-fix PR (one problem, an issue labelled `bug`), so the
  fork carries less.
- Keep upstream's code style, the no-comments rule included.

## Design
- One token file per theme (color, shape, type, elevation, motion). A generator writes the CSS for Windows and the
  Compose values for Android. Layouts stay upstream's; themes change tokens and a few component skins.
- Glass is switched off behind the Windows seams, not deleted from shared files.
- Color follows the system: the Windows accent color, Material You on Android. Light and dark follow the system.
- Fonts: Segoe UI Variable (WinUI 3), Roboto Flex (Material 3; bundled on Windows).
- Mica only under WinUI 3. Material 3 uses solid tonal surfaces.
- Motion: controls used all day answer on the press with springs that don't overshoot. Expressive bounce only for
  rare, larger moves (a sheet, onboarding).
- Dia parity rows in `docs/dia-feature-parity.md` are upstream's goal, not ours.

## Product
- Name **Ardia Lite**, app id `dev.jaival.ardialite`, data folder `%LOCALAPPDATA%\Ardia Lite`, `ArdiaLite.exe`.
- No upstream services: telemetry (`ardia.dev/otel`), feedback upload (`ardia.dev/api/feedback`) and remote switches
  (`ardia.dev/switches.json`) are off in our builds.
- Updates come from our own feed on `Jaival/ardia` GitHub Releases, signed with our own key. Android ships as an APK
  on GitHub Releases. Signing keys live only in GitHub Actions secrets and the owner's offline backup.
- License: GPL-3.0 as distributed, like upstream.
- Every release records the upstream it's built on: the upstream app version (`scripts/windows/project-version.ps1`),
  the upstream commit (`git merge-base <tag> main`), the engine release and Chromium version
  (`scripts/windows/engine/prebuilt.json`) and the upstream Android version (`apps/phone/app.json`). CI writes them at
  the top of the GitHub release text ("Based on Ardia 0.2.49 (`e7a4989`), engine Chromium 158.0.8127.88", linking
  upstream's commit and release), in a `lite-base.json` release asset, and in `Ardia.build.json`; Settings › About
  shows "Based on Ardia <version>". The version itself stays plain (`1.0.0`, no `+ardia.*` build metadata).

## What in AGENTS.md doesn't apply
- The owner is `Jaival`, not `mantrakp04`.
- The fleet (`mbp1`, `mbp2`, `mini`, `msi`) doesn't exist. Work runs on this Windows 11 x64 PC.
- Upstream's release flow, nightly channel, TestFlight, site deploys, Bonzai, the vouch gate, `run-ci`, the team
  lists and issue claiming are upstream's.
- Codex review is optional.
- "Instrument what you ship": telemetry is off in our builds. Add no telemetry events or "What's Sent" copy;
  leave upstream's existing events as they are.
- "Orchestrate" and "Watch the agents": the owner's global rules decide subagents. The main thread does the work;
  `sonnet-worker` only for three or more independent tasks, `check-runner` for long check output. No Opus
  implementation agents, no `rsync` scratch copies, no 30-minute agent checks.
- Mac test steps (`open -g`, LaunchServices, `lsregister`, `pmset`, `scripts/agent/build-app`, `engine-build`):
  on Windows, run a hidden test copy with `scripts/fork/smoke.ps1 -App <dir>` (sets `ARDIA_BACKGROUND=1` and a
  scratch `ARDIA_DATA_DIR`), or `pwsh scripts/fork/run-dev.ps1` when the owner wants to see it. Never start a
  build on the default profile.
- Safety hooks run for both Bash and PowerShell. `scripts/fork/guard-kill-win` adds the Windows kill commands
  (`taskkill /IM`, `Stop-Process -Name`) to upstream's guards.
- Upstream's `release`, `stats` and `elevenlabs` skills, and mattpocock's `diagnosing-bugs` and `research` (the
  owner's `debug-loop` and `research-note` cover them), are off through `skillOverrides` in `.claude/settings.json`.

## Checks
Narrowest first; the full set runs in CI on the fork (`.github/workflows/lite.yml`). Check out with LF line
endings (`git config core.autocrlf false`): some tests read sources and expect `\n`.
- `pnpm -C apps/desktop typecheck`
- `pnpm -C apps/desktop build:win`
- `pnpm -C apps/desktop exec node scripts/host-tests.mjs win` (or only the test files a change touches)
- `pnpm -C apps/desktop test:graph`

## Agent skills

### Issue tracker

GitHub Issues on the fork, `Jaival/ardia` (never upstream). See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` and `docs/adr/`, created when first needed. See `docs/agents/domain.md`.

## Order of work
1. Branches, skills, this file.
2. Rename to Ardia Lite; upstream services off.
3. Fork CI and faster checks.
4. Baseline: private memory of all app processes at 1, 10 and 30 tabs; time to the shell's first paint.
5. WinUI 3 with Mica on Windows.
6. Material 3 Expressive on Windows.
7. Material 3 Expressive on Android.
8. Fluent on Android.
9. Memory work against the baseline's targets.
