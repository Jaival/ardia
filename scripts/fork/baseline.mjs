#!/usr/bin/env node
// Usage: node scripts/fork/baseline.mjs [--app <dir>] [--launches 5] [--tabs 1,10,30] [--settle 15] [--samples 3] [--port 9335] [--theme <name>] [--out <file.json>]
//
// Measures an assembled Ardia Lite build in a hidden test instance on a scratch copy and a scratch data folder:
//   - time from spawning the launcher to the shell's first paint ("shell painted" in the launch log), first run on a
//     fresh data folder, then warm relaunches on the same folder;
//   - private memory of every app process at each tab count: commit (Private Bytes) and private working set (what
//     Task Manager's Memory column shows), total and per process kind.
// Each tab loads a local page from its own loopback address (127.0.0.N), so every tab is its own site, as on the web.
// --theme stores that Ardia Lite style (winui3, material3) during the first run, so the warm launches and the memory
// runs use it; the first run itself paints the default style.
// --app defaults to %LOCALAPPDATA%\ArdiaLiteDev\ArdiaLite (scripts/fork/run-dev.ps1 assembles it).

import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const brand = JSON.parse(readFileSync(join(here, "brand.json"), "utf8"));
const options = {
  app: join(process.env.LOCALAPPDATA ?? "", "ArdiaLiteDev", "ArdiaLite"),
  launches: "5",
  tabs: "1,10,30",
  settle: "15",
  samples: "3",
  port: "9335",
  theme: "",
  out: "",
};
const argv = process.argv.slice(2);
for (let index = 0; index < argv.length; index++) {
  const flag = argv[index];
  if (flag === "--help" || flag === "-h") {
    console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 13).map((line) => line.replace(/^\/\/ ?/, "")).join("\n"));
    process.exit(0);
  }
  const key = flag.replace(/^--/, "");
  if (!(key in options) || argv[index + 1] === undefined) throw new Error(`baseline: unknown or empty flag ${flag} (see --help)`);
  options[key] = argv[++index];
}
const launches = Number(options.launches);
const tabCounts = options.tabs.split(",").map(Number).sort((a, b) => a - b);
const settleMs = Number(options.settle) * 1000;
const samples = Number(options.samples);
const cdpPort = Number(options.port);
if (![launches, settleMs, samples, cdpPort, ...tabCounts].every((value) => Number.isInteger(value) && value >= 0) || !tabCounts.length) {
  throw new Error("baseline: --launches, --tabs, --settle, --samples and --port take whole numbers");
}
const launcherName = brand.launcher ?? "ArdiaLite.exe";
if (!existsSync(join(options.app, launcherName))) throw new Error(`baseline: ${options.app} has no ${launcherName}; run scripts/fork/run-dev.ps1 first or pass --app`);

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const mb = (bytes) => Math.round(bytes / 1048576);

const scratch = join(tmpdir(), `ardia-lite-baseline-${process.pid}-${Date.now()}`);
const copy = join(scratch, "app");
const data = join(scratch, "data");
mkdirSync(data, { recursive: true });
process.stderr.write(`baseline: copying ${options.app} to ${copy}\n`);
cpSync(options.app, copy, { recursive: true });
writeFileSync(join(copy, "Ardia.test-build"), "");

function processes() {
  const result = spawnSync("pwsh", ["-NoProfile", "-File", join(here, "processes.ps1"), "-Root", copy], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`baseline: processes.ps1 failed: ${result.stderr}`);
  return JSON.parse(result.stdout || "[]");
}

function pageHtml(index) {
  const paragraphs = Array.from({ length: 400 }, (_, row) => `<p>Site ${index}, paragraph ${row}: the quick brown fox jumps over the lazy dog while the page keeps a modest DOM, some script state and a canvas, like an ordinary article.</p>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Baseline ${index}</title></head><body><h1>Baseline page ${index}</h1><canvas id="c" width="640" height="360"></canvas>${paragraphs}<script>
const items = Array.from({ length: 20000 }, (_, i) => ({ id: i, label: "item " + i, tags: ["a", "b", "c"] }));
const context = document.getElementById("c").getContext("2d");
for (let i = 0; i < 200; i++) { context.fillStyle = "hsl(" + (i * 7) % 360 + ",60%,50%)"; context.fillRect((i * 37) % 600, (i * 53) % 320, 40, 40); }
window.baselineReady = items.length;
</script></body></html>`;
}

const maxTabs = Math.max(...tabCounts);
const servers = [];
for (let index = 1; index <= maxTabs; index++) {
  const server = createServer((request, response) => {
    if (request.url !== "/") { response.writeHead(404).end(); return; }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }).end(pageHtml(index));
  });
  await new Promise((done, fail) => server.once("error", fail).listen(0, `127.0.0.${index}`, done));
  servers.push({ server, url: `http://127.0.0.${index}:${server.address().port}/` });
}

const engineArgs = (log) => ["--ardia-shell=webui", `--log-file=${log}`, "--no-default-browser-check", "--disable-background-networking", "--disable-component-update"];
const engineEnv = { ...process.env, ARDIA_BACKGROUND: "1", ARDIA_DATA_DIR: data, ARDIA_REMOTE_DEBUGGING_PORT: String(cdpPort) };
delete engineEnv.ARDIA_SWITCHES;
delete engineEnv.ARDIA_INSTANCE;

async function cdpJson(path) {
  const response = await fetch(`http://127.0.0.1:${cdpPort}${path}`, { signal: AbortSignal.timeout(2000) });
  return response.json();
}

async function quit() {
  try {
    const { webSocketDebuggerUrl } = await cdpJson("/json/version");
    const socket = new WebSocket(webSocketDebuggerUrl);
    await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
    socket.send(JSON.stringify({ id: 1, method: "Browser.close" }));
    await pause(500);
    socket.close();
  } catch {}
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && processes().length) await pause(500);
  const left = processes();
  if (left.length) {
    process.stderr.write(`baseline: ${left.length} processes outlived Browser.close; stopping them\n`);
    for (const { pid } of left) spawnSync("taskkill", ["/F", "/T", "/PID", String(pid)]);
    await pause(1000);
  }
}

async function launch(label) {
  const log = join(scratch, `launch-${label}.log`);
  const started = performance.now();
  spawn(join(copy, launcherName), engineArgs(log), { env: engineEnv, detached: true, stdio: "ignore" }).unref();
  const deadline = started + 90000;
  while (performance.now() < deadline) {
    if (existsSync(log) && readFileSync(log, "utf8").includes("shell painted")) return Math.round(performance.now() - started);
    await pause(2);
  }
  throw new Error(`baseline: no "shell painted" in ${log} within 90 s`);
}

class Shell {
  static async connect() {
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      try {
        const shell = (await cdpJson("/json")).find((target) => target.type === "page" && target.url.startsWith("chrome://ardia"));
        if (shell) {
          const socket = new WebSocket(shell.webSocketDebuggerUrl);
          await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error("socket")); });
          const instance = new Shell(socket);
          await instance.until("Boolean(globalThis.ardiaLinux?.store && globalThis.__ardiaHost?.bootstrap?.windowId)", 30000);
          return instance;
        }
      } catch {}
      await pause(250);
    }
    throw new Error("baseline: the shell's debugger target never came up");
  }

  constructor(socket) {
    this.socket = socket;
    this.lastId = 0;
    this.pending = new Map();
    socket.onmessage = ({ data: text }) => {
      const message = JSON.parse(text);
      this.pending.get(message.id)?.(message);
      this.pending.delete(message.id);
    };
  }

  async eval(expression) {
    const id = ++this.lastId;
    const reply = await new Promise((done) => {
      this.pending.set(id, done);
      this.socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    if (reply.result?.exceptionDetails) throw new Error(`baseline: shell eval failed: ${reply.result.exceptionDetails.exception?.description ?? expression}`);
    return reply.result?.result?.value;
  }

  state(body) {
    return this.eval(`(() => { const s = ardiaLinux.store.getState(); const windowId = __ardiaHost.bootstrap.windowId; ${body} })()`);
  }

  async until(expression, timeout) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await this.eval(expression).catch(() => false)) return;
      await pause(250);
    }
    throw new Error(`baseline: timed out waiting for ${expression}`);
  }

  close() {
    this.socket.close();
  }
}

async function loadedPages(count) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const pages = (await cdpJson("/json")).filter((target) => target.type === "page" && /^http:\/\/127\.0\.0\.\d+:\d+\/$/.test(target.url));
    if (pages.length >= count) return pages.length;
    await pause(500);
  }
  throw new Error(`baseline: ${count} local pages never all showed up as debugger targets`);
}

function summarize(rows) {
  const byKind = {};
  for (const row of rows) {
    const kind = (byKind[row.kind] ??= { count: 0, privateBytes: 0, privateWorkingSet: 0 });
    kind.count++;
    kind.privateBytes += row.privateBytes;
    kind.privateWorkingSet += row.privateWorkingSet;
  }
  return {
    processes: rows.length,
    privateBytes: rows.reduce((sum, row) => sum + row.privateBytes, 0),
    privateWorkingSet: rows.reduce((sum, row) => sum + row.privateWorkingSet, 0),
    byKind,
  };
}

async function measureMemory(label) {
  await pause(settleMs);
  const taken = [];
  for (let sample = 0; sample < samples; sample++) {
    if (sample) await pause(2000);
    taken.push(summarize(processes()));
  }
  const middle = median(taken.map((sample) => sample.privateWorkingSet));
  const chosen = taken.find((sample) => sample.privateWorkingSet === middle) ?? taken[0];
  process.stderr.write(`baseline: ${label}: ${chosen.processes} processes, private working set ${mb(chosen.privateWorkingSet)} MB, private bytes ${mb(chosen.privateBytes)} MB\n`);
  return chosen;
}

const result = {
  measuredAt: new Date().toISOString(),
  build: existsSync(join(options.app, "Ardia.build.json")) ? JSON.parse(readFileSync(join(options.app, "Ardia.build.json"), "utf8")) : null,
  machine: spawnSync("pwsh", ["-NoProfile", "-Command", "$c = Get-CimInstance Win32_Processor | Select-Object -First 1; $o = Get-CimInstance Win32_OperatingSystem; \"$($c.Name.Trim()) | $([math]::Round($o.TotalVisibleMemorySize / 1MB)) GB | $($o.Caption) $($o.BuildNumber)\""], { encoding: "utf8" }).stdout.trim(),
  settings: { launches, tabCounts, settleSeconds: settleMs / 1000, samples, theme: options.theme || null },
  firstPaint: { firstRunMs: null, warmMs: [], warmMedianMs: null },
  memory: {},
};

try {
  for (let run = 0; run < launches; run++) {
    const label = run === 0 ? "first-run" : `warm-${run}`;
    const ms = await launch(label);
    process.stderr.write(`baseline: ${label}: shell painted after ${ms} ms\n`);
    if (run === 0) result.firstPaint.firstRunMs = ms;
    else result.firstPaint.warmMs.push(ms);
    await pause(3000);
    if (run === 0 && options.theme) {
      const first = await Shell.connect();
      await first.eval(`localStorage.setItem("ardia-lite.theme", ${JSON.stringify(options.theme)})`);
      first.close();
    }
    await quit();
  }
  if (result.firstPaint.warmMs.length) result.firstPaint.warmMedianMs = median(result.firstPaint.warmMs);

  await launch("memory");
  const shell = await Shell.connect();
  result.memory.shellOnly = await measureMemory("shell only");
  let open = 0;
  for (const count of tabCounts) {
    while (open < count) {
      const url = servers[open].url;
      if (open === 0) {
        const active = await shell.state("const w = s.windows[windowId]; return w?.activeTabIds?.[w.profileId] ?? null;");
        if (active) await shell.state(`s.navigate(${JSON.stringify(active)}, ${JSON.stringify(url)}); return true;`);
        else await shell.state(`return s.newTab(windowId, { url: ${JSON.stringify(url)} });`);
      } else {
        await shell.state(`return s.newTab(windowId, { url: ${JSON.stringify(url)} });`);
      }
      open++;
    }
    await loadedPages(count);
    result.memory[`tabs${count}`] = await measureMemory(`${count} tabs`);
  }
  shell.close();
  await quit();
} finally {
  for (const { server } of servers) server.close();
  for (let attempt = 0; attempt < 30; attempt++) {
    try { rmSync(scratch, { recursive: true, force: true }); break; } catch { await pause(500); }
  }
}

const table = ["", "| State | Processes | Private working set | Private bytes |", "|---|---|---|---|"];
for (const [label, value] of Object.entries(result.memory)) table.push(`| ${label} | ${value.processes} | ${mb(value.privateWorkingSet)} MB | ${mb(value.privateBytes)} MB |`);
table.push("", `First paint: first run ${result.firstPaint.firstRunMs} ms, warm median ${result.firstPaint.warmMedianMs} ms (${result.firstPaint.warmMs.join(", ")})`);
console.log(table.join("\n"));
if (options.out) {
  writeFileSync(options.out, `${JSON.stringify(result, null, 2)}\n`);
  process.stderr.write(`baseline: wrote ${options.out}\n`);
}
