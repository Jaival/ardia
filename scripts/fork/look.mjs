#!/usr/bin/env node
// Usage: node scripts/fork/look.mjs [--app <dir>] [--out <dir>] [--port 9336] [--settle 6] [--theme <name>] [--eval <expression>] [--window] [--settings] [--keep]
//
// Starts an assembled Ardia Lite build as a hidden test instance on a scratch data folder, then for light and dark
// (prefers-color-scheme emulated over CDP) saves a screenshot of the shell to <out>/shell-<scheme>.png and prints
// what --eval returns in each scheme. Mica comes from the window manager, so a CDP screenshot shows the page's own
// pixels only: a transparent shell reads as white there. --window also saves <out>/window.png, the window as the screen
// shows it with Mica, in the system's own light or dark (scripts/fork/window-shot.ps1; it raises the window without
// focusing it). --theme stores that Ardia Lite style (winui3, material3) and reloads the shell before the captures.
// --settings opens Settings (Ctrl+,) and captures that window instead of the shell, to <out>/settings-<scheme>.png and
// <out>/settings-window.png. --keep leaves the instance running. Extra engine switches come from LOOK_EXTRA_ARGS.
// --app defaults to %LOCALAPPDATA%\ArdiaLiteDev\ArdiaLite (scripts/fork/run-dev.ps1 assembles it).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    app: { type: "string", default: join(process.env.LOCALAPPDATA ?? "", "ArdiaLiteDev", "ArdiaLite") },
    out: { type: "string", default: join(tmpdir(), "ardia-lite-look") },
    port: { type: "string", default: "9336" },
    settle: { type: "string", default: "6" },
    eval: { type: "string" },
    theme: { type: "string" },
    window: { type: "boolean", default: false },
    settings: { type: "boolean", default: false },
    keep: { type: "boolean", default: false },
    help: { type: "boolean", default: false },
  },
});
if (values.help) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1).filter((line) => line.startsWith("//")).map((line) => line.replace(/^\/\/ ?/, "")).join("\n"));
  process.exit(0);
}

const app = resolve(values.app);
const launcher = join(app, "ArdiaLite.exe");
if (!existsSync(launcher)) throw new Error(`look: no ${launcher}; run scripts/fork/run-dev.ps1 first`);
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "ardia-lite-look-data-"));
const port = Number(values.port);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const env = { ...process.env, ARDIA_BACKGROUND: "1", ARDIA_DATA_DIR: data, ARDIA_REMOTE_DEBUGGING_PORT: String(port) };
delete env.ARDIA_SWITCHES;
delete env.ARDIA_INSTANCE;
const child = spawn(launcher, ["--ardia-shell=webui", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", ...(process.env.LOOK_EXTRA_ARGS ? process.env.LOOK_EXTRA_ARGS.split(" ") : [])], { env, detached: true, stdio: "ignore" });
child.unref();

async function ardiaTarget(skip = new Set(), seconds = 90) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(2000) })).json();
      const found = targets.find((target) => target.type === "page" && target.url.startsWith("chrome://ardia") && !target.url.includes("popover") && !skip.has(target.id));
      if (found) return found;
    } catch {}
    await pause(500);
  }
  throw new Error(`look: no ${skip.size ? "new " : ""}chrome://ardia page on port ${port} within ${seconds} s`);
}

function connect(url) {
  const socket = new WebSocket(url);
  let lastId = 0;
  const pending = new Map();
  socket.onmessage = ({ data: raw }) => {
    const message = JSON.parse(raw);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  };
  const send = (method, params = {}) => new Promise((done, fail) => {
    const id = ++lastId;
    const timer = setTimeout(() => fail(new Error(`look: ${method} timed out`)), 20_000);
    pending.set(id, (message) => {
      clearTimeout(timer);
      if (message.error) fail(new Error(`look: ${method}: ${message.error.message}`));
      else done(message.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
  return new Promise((done, fail) => {
    socket.onopen = () => done({ send, close: () => socket.close() });
    socket.onerror = () => fail(new Error("look: the shell's debugger socket did not open"));
  });
}

async function quit() {
  try {
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(2000) })).json();
    const browser = await connect(webSocketDebuggerUrl);
    browser.send("Browser.close").catch(() => {});
    await pause(1500);
    browser.close();
  } catch {}
  if (child.pid) spawnSync("taskkill", ["/T", "/PID", String(child.pid)], { stdio: "ignore" });
}

try {
  const shellPage = await ardiaTarget();
  const shell = await connect(shellPage.webSocketDebuggerUrl);
  await shell.send("Runtime.enable");
  await pause(Number(values.settle) * 1000);
  if (values.theme) {
    await shell.send("Runtime.evaluate", { expression: `localStorage.setItem("ardia-lite.theme", ${JSON.stringify(values.theme)})` });
    await shell.send("Page.reload");
    await pause(Number(values.settle) * 1000);
  }
  let page = shell;
  if (values.settings) {
    for (const type of ["rawKeyDown", "keyUp"]) await shell.send("Input.dispatchKeyEvent", { type, modifiers: 2, key: ",", code: "Comma", windowsVirtualKeyCode: 188 });
    page = await connect((await ardiaTarget(new Set([shellPage.id]), 30)).webSocketDebuggerUrl);
    await page.send("Runtime.enable");
    await pause(Number(values.settle) * 1000);
  }
  const prefix = values.settings ? "settings" : "shell";
  for (const scheme of ["light", "dark"]) {
    await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    await pause(1500);
    const { data: png } = await page.send("Page.captureScreenshot", { format: "png" });
    const file = join(out, `${prefix}-${scheme}.png`);
    writeFileSync(file, Buffer.from(png, "base64"));
    console.log(`${scheme}: ${file}`);
    if (values.eval) {
      const result = await page.send("Runtime.evaluate", { expression: values.eval, awaitPromise: true, returnByValue: true });
      console.log(`${scheme} eval: ${JSON.stringify(result.exceptionDetails ? result.exceptionDetails.exception?.description : result.result.value)}`);
    }
  }
  if (values.window) {
    await page.send("Emulation.setEmulatedMedia", { features: [] });
    await pause(1500);
    const shot = spawnSync("pwsh", ["-NoProfile", "-File", fileURLToPath(new URL("./window-shot.ps1", import.meta.url)), "-ProcessId", String(child.pid), "-Out", join(out, `${values.settings ? "settings-" : ""}window.png`)], { encoding: "utf8", timeout: 30_000 });
    console.log((shot.stdout || shot.stderr || "window-shot: no output").trim());
  }
  if (page !== shell) page.close();
  shell.close();
} finally {
  if (!values.keep) await quit();
}
