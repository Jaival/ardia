# Step 4 baseline (2026-11-29)

The numbers every later memory and speed change is measured against. Raw data: [`baseline.json`](baseline.json).

## How it was measured
`node scripts/fork/baseline.mjs --launches 6 --out docs/fork/baseline.json` (`--help` lists the flags) on the build
`scripts/fork/run-dev.ps1` assembles (step 2: upstream UI at `e7a498954` branded as Ardia Lite, upstream's prebuilt
x64 engine, Chromium 158.0.8127.88). The script runs a hidden test instance on a scratch copy and scratch data folder.

- **First paint:** time from spawning `ArdiaLite.exe` to the engine's "shell painted" log line (the shell's
  `ArdiaShell.shellPainted`, sent two frames after the first window commit). Includes the launcher's relaunch into
  the WebUI profile. First run is a fresh data folder; warm runs relaunch on the same folder. OS file cache is warm.
- **Memory:** every process whose executable is in the app copy, 15 s after the last tab loaded, median of 3 samples
  2 s apart. Private working set = Task Manager's "Memory" column; private bytes = committed private memory.
- **Tabs:** each tab loads a local page (400 paragraphs, a canvas, ~20k small JS objects) from its own loopback
  address, so each tab is its own site and gets its own renderer, as on the real web.

Machine: Intel Core i7-14700HX, 32 GB, Windows 11 Home 26300, idle (0% CPU before the run).

## Results

| State | Processes | Private working set | Private bytes |
|---|---|---|---|
| Shell only (start page) | 8 | 163 MB | 344 MB |
| 1 tab | 9 | 176 MB | 406 MB |
| 10 tabs | 18 | 353 MB | 678 MB |
| 30 tabs | 38 | 660 MB | 1240 MB |

First paint: first run **2538 ms**, warm median **944 ms** (916, 1073, 944, 983, 926).

### Where the memory goes (private working set / private bytes, MB)

| Kind | Shell only | 1 tab | 10 tabs | 30 tabs |
|---|---|---|---|---|
| Renderers | 2× 84 / 109 | 3× 88 / 123 | 12× 256 / 384 | 32× 538 / 884 |
| GPU | 37 / 160 | 41 / 203 | 44 / 206 | 45 / 244 |
| Browser | 29 / 41 | 34 / 45 | 41 / 52 | 62 / 75 |
| Network, storage, 2× crashpad | 12 / 35 | 12 / 35 | 13 / 35 | 15 / 38 |

### What it says
- **The shell is the biggest fixed cost.** Its two renderers (likely the `chrome://ardia` UI and the first tab's start page) hold
  ~84 MB before any tab. That's the first target: it is ours (the shared UI), not Chromium's.
- **Each tab costs ~16 MB working set / ~25 MB commit** on these pages (not yet compared with Edge or Chrome). Gains here likely come
  from engine settings (discarding, renderer sharing), not the UI.
- **GPU commit grows with tabs** (160 → 244 MB) while its working set stays ~45 MB.
- **Warm start ~0.95 s to first paint**, with the launcher relaunch inside it. First run adds ~1.6 s (profile
  creation; not broken down yet).

## Targets (step 9, accepted by the owner 2026-11-29)
- Shell only: 163 → **≤ 120 MB** private working set (shell renderers 84 → ~45 MB).
- 30 tabs: 660 → **≤ 550 MB**.
- Warm first paint: 944 → **≤ 700 ms**.

## Not covered yet
- Real sites (variable, network-bound); the local pages keep runs comparable.
- A cold OS file cache (needs a reboot between runs).
- Side-by-side with Edge or Chrome on the same pages.
- Android.
