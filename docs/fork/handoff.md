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

## Done: step 3 (2026-11-29)
- **Fork CI** `.github/workflows/lite.yml` on pushes and PRs to `nightly`/`stable`: an Ubuntu job (typecheck,
  `test:graph`, host tests in win mode) and a Windows job (`build:win`, `scripts/fork/package.ps1`, the branded
  `installer-check.ps1` install/uninstall, `scripts/fork/smoke.ps1`, installer uploaded as an artifact for 14 days).
  No release is published yet.
- **One packaging script** `scripts/fork/package.ps1 -Out <dir> [-Engine <dir>] [-Version 1.0.0]`: migrator,
  update verifier, shippable `assemble-lite`, branded `dependency-check`, branded `make-installer` →
  `<dir>\ArdiaLite` and `<dir>\installer\ArdiaLite-Setup-x64.exe`. Same steps locally and in CI.
- `scripts/fork/branded.ps1 -Script <name> -Arguments @{...}` runs any `scripts/windows` script from the branded
  copy. `brand.json` now also brands `installer-check.ps1`.
- `scripts/fork/smoke.ps1 -App <dir>`: starts a hidden test copy, fails unless the title is "Ardia Lite" and no
  `ardia.dev` request happens in 40 s.
- **Weekly sync** `.github/workflows/lite-sync.yml` (Mondays, or by hand): mirrors upstream into `main`
  (`merge-upstream`), turns off every workflow that isn't `lite*.yml`, opens a `main` → `nightly` PR. Needs the
  owner's `LITE_SYNC_TOKEN` secret (fine-grained, this repo, Contents + Pull requests + Workflows read/write): the
  built-in token can't push upstream's workflow files, and PRs it opens don't start CI.
- **Why `test:host` took 30+ minutes:** `browserCommandRoute.test.mjs` hung forever. Its `until` loop had no
  deadline, and it counted `here` replies on its own `BroadcastChannel`, which can hear them before the router
  does; the router then picked no window. Fixed in the test (count on the router's channel, 5 s deadline). Now
  `test:host` (3 modes) takes 80 s, win mode 27 s. Two tests passed a Windows path to `--import`
  (`hostContract`, `nativeSettingsHost`); they pass a `file://` URL now. All three are upstream bug-fix candidates.
- Line endings: this checkout now has `core.autocrlf false` and LF files; CI sets the same. `shellPainted` passes.
- Verified: `test:host` linux/win/mac all pass; `package.ps1` built the installer here (141 MB, "Ardia Lite
  Setup" 1.0.0); smoke passed on the dev and the shippable build. The install check was not run here: this PC
  has upstream Ardia, and the installer uses the same registry names (below). It runs on the clean CI runner.

## Done: step 4 baseline (2026-11-29, ran during step 3)
- `node scripts/fork/baseline.mjs` (`--help`): first paint and private memory at shell only, 1, 10 and 30 tabs in a
  hidden instance. Results and proposed targets: `docs/fork/baseline.md`. Warm first paint 944 ms; 163 / 176 / 353 /
  660 MB private working set. Targets accepted: no tabs ≤ 120 MB, 30 tabs ≤ 550 MB, warm first paint ≤ 700 ms.

## Done: step 5, WinUI 3 with Mica on Windows (2026-11-29)
- **One token file per theme:** `design/tokens/winui3.json` holds Fluent 2 tokens (color per appearance, shape, type,
  elevation, motion) and a `roles` map from upstream's color roles (`apps/browser/src/components/ui/tokens.ts`) to
  those tokens. Roles without a clear Fluent match keep upstream's values.
- **Generator:** `node scripts/fork/themes.mjs [--check]` writes `apps/desktop/src/platform/win/themes/<name>.theme.ts`
  (upstream's theme file format: roles, `type`, `metrics.radius`) and `<name>.vars.css` (`--lite-*` variables, light
  by default, dark under `data-lite-scheme="dark"`). The Compose output for Android comes in step 7.
- **Applied through upstream's own theme pipeline.** New `apps/browser/src/state/config/builtInTheme.ts`. In
  `configFiles.ts`, `readTheme` returns the built-in theme when `config.json` names no theme (2 lines). A user
  theme file still wins over it. Seams `@platform/shellTheme` and `@platform/popoverTheme` (`.win.ts` applies,
  `.desktop.ts` no-op) are called from `shellEntry.tsx` and `popoverEntry.tsx` (one line each).
  `platform/win/liteTheme.ts` holds the theme registry (`LITE_THEMES`), so step 6 adds a second entry and the picker.
- **Glass off, Mica on.** `nativeGlass.win.ts` turns web liquid glass off (the "Glass/Classic" style row hides).
  `windowGlass.win.ts` sends the root `WindowBackdrop` down its native path, which paints nothing. The engine already
  sets `DWMSBT_MAINWINDOW` and a transparent shell, so Mica shows. Floating glass surfaces (peek, floating sidebar)
  get the solid Fluent base color through `platform/win/themes/lite.skin.css`. That file also holds the few
  component skins: font, header buttons, focus ring, scrollbars, menus, popover rows.
- **Mica scheme guard.** The engine sets Mica's light/dark from the system once, at window creation. When the app's
  appearance differs from it (forced in Settings, or the system flips mid-session), the body gets the solid
  `background.base` instead of mismatched Mica.
- Type: Segoe UI Variable Text (falls back to Segoe UI on Windows 10), Cascadia Mono. Body 14, caption 12. Radii 4
  (controls, rows, tiles) and 8 (panels, sheets).
- **Tools:** `scripts/fork/look.mjs` starts a hidden instance and saves light and dark CDP screenshots plus an
  `--eval` result. `--window` adds a real window capture with Mica (`scripts/fork/window-shot.ps1`: raises the
  window without focusing it, copies it from the screen).
- Upstream test edit: `module-graph.test.mjs` "keep the Mac glass out" now also accepts `windowGlass.win.ts`.
- **Verified:** typecheck; `build:win`; host tests win (1356 pass, 0 fail) and linux (1415 pass); `test:graph`
  25/25; `liteTheme.test.mjs` (generated files fresh, theme passes upstream's theme checks, seams). Captures: shell,
  new tab, app menu and settings in light (CDP) and dark (real window with Mica). Light Mica itself wasn't seen:
  this PC runs dark, and the owner's system setting stays untouched.
- **Speed and memory:** interleaved A/B on the same machine, 3 rounds. Theme vs. the same code without the Windows
  seams: warm first paint 1068/1095/1070 ms vs 1197/1127/1176 ms, first run 1.6–2.1 s vs 2.7–3.3 s, shell-only
  private working set 156–158 MB vs 169–175 MB. Dropping the WebGL glass and grain backdrop is the likely cause.
  The full `baseline.mjs` run: 151 / 233 / 337 / 644 MB at shell, 1, 10, 30 tabs; warm first paint 1180 ms. The
  control also reads ~1.17 s today, so the gap to step 4's 944 ms comes from the machine, not the theme.

## Done: step 6, Material 3 Expressive on Windows (2026-11-29, not committed yet)
- **Mockup first** (owner's call): WinUI 3 vs Material 3 in the shell and Settings. Owner picks: seed `#0078D4`, row
  name "Style", keep the pinned-tile shape morph, less round than the mockup, **no pills everywhere**.
- **Tokens:** `design/tokens/material3.json`, M3 tonal-spot roles from seed `#0078D4` (made once with
  `@material/material-color-utilities` in a scratch folder; not a repo dependency), plus a few blends (hover, pressed)
  and fixed warning/success. `"backdrop": "solid"`. Shape: 12 (rows, tabs, controls, tiles, toolbar), 16 (panels,
  active pinned tile), 20 (sheets). Only the switch track stays round. Type: Roboto Flex, body 14. Motion: M3 standard
  and emphasized curves, 100–400 ms, no overshoot.
- **Generator:** a token file's `skin` map names its tokens for the `--lite-*` variables `lite.skin.css` reads, so
  every theme answers the same names (WinUI 3 output unchanged). `shape.tileActive` → `--lite-radius-tile-active`.
- **Roboto Flex** bundled: `platform/win/themes/fonts/RobotoFlex-latin.woff2` (85 KB, latin, wght + opsz axes, OFL
  in `OFL.txt` beside it). It loads only when Material 3 is on.
- **Choice and live switch:** `liteTheme.ts` keeps the choice in `localStorage["ardia-lite.theme"]` (every
  `chrome://ardia` window shares it); `chooseLiteTheme` stores it and tells this window, a `storage` event tells
  the others. The shell re-applies with `applyLiteTheme` + `reconcileConfig(false)`; popovers re-mark the root.
  Unknown or missing value → WinUI 3 (the Windows default).
- **Picker:** new `apps/browser/src/components/settings/panes/lookRows.ts` (a registry, null on Mac and Linux) and 3
  lines in `Appearance.tsx` render it under "Theme". `platform/win/LiteThemePicker.tsx` registers from
  `shellTheme.win.ts`: "Style", WinUI 3 / Material 3 picture choices. Not in Settings search yet (would need an
  upstream row in `appearanceRows.ts`).
- **Solid backdrop:** body and glass-base surfaces get `background.base` (surfaceContainer); tint and grain hidden.
  The Mica guard only acts under `mica`.
- **Pinned tiles:** desktop `TileFace.tsx` `FlatTile` (1 line) tags `data-lite-tile` (rest/hover/pressed/active) and
  `data-lite-selected`. Under Material 3 the skin gives tonal fills and morphs the active tile 12 → 16 px with the
  standard curve. Note: that `FlatTile` hard-codes its colors, so the theme roles for pinned tiles never reached it.
- **Tools:** `look.mjs --theme <name>` and `baseline.mjs --theme <name>` (stored during the first run; the first run
  itself paints the default).
- **Verified:** typecheck; `build:win`; host tests win 1360/0 and linux 1415/0; `test:graph` 25/25;
  `liteTheme.test.mjs` 8/8 (both themes pass upstream's checks, stored choice, cross-window event, no corner over
  20). Hidden instance: Material 3 persists across reload, solid body `#EDEDF4` / `#1D2024`, Roboto Flex loaded;
  clicking "Material 3" in Settings switched the open shell live (selected tab secondaryContainer, 12 px); pinned
  tiles 12 px resting / primaryContainer active. Captures: shell light (CDP) and dark (real window).
- **Speed and memory:** interleaved A/B, same build, 3 rounds, 1 tab. Shell private working set 151–154 MB in both,
  1 tab 177–191 MB in both. Warm paint round 1: WinUI 3 1105–1418 ms, Material 3 1071–1408 ms; rounds 2–3 were noisy
  for both (1.0–3.8 s). No measurable difference. Full `baseline.mjs --theme material3`: 151 / 160 / 332 / 642 MB at
  shell, 1, 10, 30 tabs; warm first paint median 1170 ms.
- **Not done:** light-mode real window capture of Material 3 (this PC runs dark); NTP chips and the Go button stay
  capsules (upstream shape, both themes).
- **Conventions check (`apps/browser` test) has 3 violations from steps 2 and 5**, not covered by `lite.yml`:
  imports in `NewTabExtras.tsx` and `General.tsx` (the step-2 `upstreamServices` guards) and a bare sleep in
  `window-shot.ps1`. Fix them and add `src/conventions.test.mjs` to the fork CI.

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
- Glass shows up in 126 shared UI files (31 in `apps/desktop/src`). On Windows, two seams turn it all off (step 5).
- **No route to the Windows accent color without an engine change.** CSS `AccentColor` gives Chromium's fixed
  `#0075FF`, even with `--enable-features=CSSSystemAccentColor`. `chrome://theme/colors.css` doesn't load in the
  shell, and no `ArdiaShell.*` call reads `HKCUSoftwareMicrosoftWindowsDWMAccentColor`. Step 5 uses Fluent's
  default accent `#0078D4`.
- CDP screenshots draw a transparent shell as white; only a screen capture of the window shows Mica.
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
- **Side by side with upstream Ardia.** The installer still writes `ArdiaHTM`, `StartMenuInternet\Ardia`,
  `RegisteredApplications\Ardia` and the `Ardia WebUI` login item, because the engine reads those names. Installing
  Ardia Lite next to upstream Ardia takes over its browser registration, and uninstalling removes it. Same fix as
  the data folder: same-length patches or our own engine.
- **Updates before any release.** A shippable build carries upstream's `windows-update.pem` and update code, so it
  would look for and trust upstream's updates. The release step must point it at our feed and key first.

- **System accent color.** Needs an engine host call (e.g. `ArdiaShell.systemAccent` reading the DWM accent, plus an
  event on change). Then `liteTheme.ts` derives the `accent.*` tokens from it at startup. This is the first engine
  change the fork would need; bundle it with the data-folder engine build if that option is chosen.
- **Motion tokens** reach only the desktop CSS. RN motion (`components/ui/motion.ts`) isn't part of the theme file
  format, so controls keep upstream's motion (already press-first, no overshoot).

## Next: Windows polish (Android on hold)
The owner paused Android (steps 7 and 8) until the Windows build is finished. Work the open items above first.

### Done: Settings window follows the Lite theme (2026-11-29, not committed yet)
- No upstream edit. `platform/win/liteSettingsWindow.ts` (called from `shellTheme.win.ts`) points upstream's
  `settingsColors` `windowFill` and `sidebarDivider` at `var(--lite-settings-window)` / `var(--lite-settings-divider)`
  (react-native-web passes `var()` colors through). The CSS variables switch with `data-lite-theme` and
  `data-lite-scheme`, so the Style picker and light/dark change the open window live, no re-render.
- Token files gained skin names `settings.content`, `settings.sidebar`, `settings.divider`. WinUI 3:
  `background.base` / `stroke.divider`. Material 3: content `surface`, sidebar `surfaceContainer` (same as the
  shell), divider `outlineVariant`; cards stay `surfaceContainerLow`.
- `lite.skin.css`: under Mica the fill, the sidebar's VisualEffect and the utility window's body are transparent,
  so Mica shows as in the shell; the same scheme guard (app appearance ≠ system) switches them to the solid
  `settings.*` colors. Under Material 3 they are always solid.
- `look.mjs --settings` opens Settings (Ctrl+,) and captures that window (`settings-<scheme>.png`,
  `settings-window.png` with `--window`).
- Verified: typecheck; `build:win`; `liteTheme.test.mjs` 9/9; host tests win 1361/0; `test:graph` 25/25. Hidden
  instance: WinUI 3 light fill `#F3F3F3` (guard), dark transparent over Mica; Material 3 light `#F8F9FF`/sidebar
  `#EDEDF4`, dark `#111318`/`#1D2024`; clicking Style › Material 3 inside Settings switched its fill at once.
- Not covered: the Import window keeps upstream's `importColors.windowFill` (same fix would apply).

## Later: step 7
Material 3 Expressive on Android (`FORK.md` › Design): extend `scripts/fork/themes.mjs` to write Compose values from
`design/tokens/material3.json` (Material You dynamic color on Android 12+, the token palette as fallback), and make it
the Android default.
