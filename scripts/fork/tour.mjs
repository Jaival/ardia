#!/usr/bin/env node
// Usage: node scripts/fork/tour.mjs [--app <dir>] [--out <dir>] [--port 9337] [--theme <name>] [--scheme light|dark|both] [--only <stop,...>] [--keep]
//
// Starts an assembled Ardia Lite build as a hidden test instance on a scratch data folder and captures every surface
// the UI revamp covers, one PNG per stop and scheme, into <out>/<stop>-<scheme>.png: the shell, the app menu, a tab's
// context menu, the sidebar menu, the URL bar menu, the command bar, the find bar, the downloads popover, the history page,
// every Settings pane and the import window. A menu drawn in its own popover window is captured from that window. A
// stop that can't be reached is reported and skipped; the run fails only when the shell never comes up.
// --only takes a comma list of stop names. --scheme picks the emulated prefers-color-scheme (default both).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    app: { type: "string", default: join(process.env.LOCALAPPDATA ?? "", "ArdiaLiteDev", "ArdiaLite") },
    out: { type: "string", default: join(tmpdir(), "ardia-lite-tour") },
    port: { type: "string", default: "9337" },
    theme: { type: "string" },
    scheme: { type: "string", default: "both" },
    only: { type: "string" },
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
if (!existsSync(launcher)) throw new Error(`tour: no ${launcher}; run scripts/fork/run-dev.ps1 first`);
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "ardia-lite-tour-data-"));
const port = Number(values.port);
const schemes = values.scheme === "both" ? ["light", "dark"] : [values.scheme];
const only = values.only ? new Set(values.only.split(",")) : null;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const env = { ...process.env, ARDIA_BACKGROUND: "1", ARDIA_DATA_DIR: data, ARDIA_REMOTE_DEBUGGING_PORT: String(port) };
delete env.ARDIA_SWITCHES;
delete env.ARDIA_INSTANCE;
const child = spawn(launcher, ["--ardia-shell=webui", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update"], { env, detached: true, stdio: "ignore" });
child.unref();

async function targets() {
  return (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(2000) })).json();
}

async function waitTarget(match, seconds) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    try {
      const found = (await targets()).find(match);
      if (found) return found;
    } catch {}
    await pause(300);
  }
  return null;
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
    const timer = setTimeout(() => fail(new Error(`tour: ${method} timed out`)), 20_000);
    pending.set(id, (message) => {
      clearTimeout(timer);
      if (message.error) fail(new Error(`tour: ${method}: ${message.error.message}`));
      else done(message.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
  return new Promise((done, fail) => {
    socket.onopen = () => done({ send, close: () => socket.close() });
    socket.onerror = () => fail(new Error("tour: debugger socket did not open"));
  });
}

async function evaluate(page, expression) {
  const result = await page.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? "evaluate failed");
  return result.result.value;
}

async function centerOf(page, finder) {
  return evaluate(page, `(() => { const element = (${finder})(); if (!element) return null; element.scrollIntoView({ block: "center" }); const box = element.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; })()`);
}

async function click(page, finder, button = "left") {
  const point = await centerOf(page, finder);
  if (!point) return false;
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
  for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...point, button, clickCount: 1 });
  return true;
}

async function key(page, keyName, code, keyCode, modifiers = 0) {
  for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, modifiers, key: keyName, code, windowsVirtualKeyCode: keyCode });
}

const byLabel = (label) => `() => document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)})`;
const byText = (text, scope = "body") => `() => [...document.querySelectorAll(${JSON.stringify(`${scope} *`)})].find((element) => element.childElementCount === 0 && element.textContent.trim() === ${JSON.stringify(text)})`;
const firstTab = byText("New Tab");

async function shoot(page, name, scheme) {
  const { data: png } = await page.send("Page.captureScreenshot", { format: "png" });
  const file = join(out, `${name}-${scheme}.png`);
  writeFileSync(file, Buffer.from(png, "base64"));
  console.log(`${name} ${scheme}: ${file}`);
}

async function setScheme(page, scheme) {
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
}

async function openMenu(shell, shellId, open) {
  const before = new Set((await targets()).map((target) => target.id));
  if (!(await open())) return null;
  await pause(700);
  const inPage = await evaluate(shell, `!!document.querySelector(".ardia-menu, [role=menu]")`);
  if (inPage) return { page: shell, popover: false };
  const popover = await waitTarget((target) => !before.has(target.id) && target.id !== shellId && target.url.includes("popover"), 3);
  if (!popover) return null;
  const page = await connect(popover.webSocketDebuggerUrl);
  await page.send("Runtime.enable");
  await pause(400);
  return { page, popover: true };
}

async function closeMenu(shell, menu) {
  await key(menu.page, "Escape", "Escape", 27);
  if (menu.popover) menu.page.close();
  await key(shell, "Escape", "Escape", 27);
  await pause(400);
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

const skipped = [];
const wanted = (name) => !only || only.has(name);

try {
  const shellTarget = await waitTarget((target) => target.type === "page" && target.url.startsWith("chrome://ardia") && !target.url.includes("popover"), 90);
  if (!shellTarget) throw new Error(`tour: no chrome://ardia page on port ${port} within 90 s`);
  const shell = await connect(shellTarget.webSocketDebuggerUrl);
  await shell.send("Runtime.enable");
  await pause(6000);
  if (values.theme) {
    await evaluate(shell, `localStorage.setItem("ardia-lite.theme", ${JSON.stringify(values.theme)})`);
    await shell.send("Page.reload");
    await pause(6000);
  }

  const menus = [
    ["app-menu", () => click(shell, byLabel("Menu"))],
    ["tab-menu", () => click(shell, firstTab, "right")],
    ["sidebar-menu", async () => {
      const tab = await centerOf(shell, firstTab);
      if (!tab) return false;
      const spot = { x: tab.x, y: Math.round(innerHeightGuess * 0.6) };
      await shell.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...spot });
      for (const type of ["mousePressed", "mouseReleased"]) await shell.send("Input.dispatchMouseEvent", { type, ...spot, button: "right", clickCount: 1 });
      return true;
    }],
    ["downloads-menu", () => click(shell, `() => document.querySelector('[data-testid="ardia-downloads-button"]')`, "right")],
  ];
  const innerHeightGuess = await evaluate(shell, "innerHeight");

  for (const scheme of schemes) {
    await setScheme(shell, scheme);
    await pause(800);
    if (wanted("shell")) await shoot(shell, "shell", scheme);
    for (const [name, open] of menus) {
      if (!wanted(name)) continue;
      const menu = await openMenu(shell, shellTarget.id, open);
      if (!menu) { skipped.push(`${name} ${scheme}`); continue; }
      await setScheme(menu.page, scheme);
      await pause(300);
      await shoot(menu.page, name, scheme);
      await closeMenu(shell, menu);
    }
    if (wanted("command-bar")) {
      await key(shell, "l", "KeyL", 76, 2);
      await pause(900);
      await shoot(shell, "command-bar", scheme);
      await key(shell, "Escape", "Escape", 27);
      await pause(500);
    }
    if (wanted("find-bar")) {
      await key(shell, "f", "KeyF", 70, 2);
      await pause(900);
      await shoot(shell, "find-bar", scheme);
      await key(shell, "Escape", "Escape", 27);
      await pause(500);
    }
    if (wanted("downloads-popover")) {
      await key(shell, "j", "KeyJ", 74, 2);
      await pause(1200);
      await shoot(shell, "downloads-popover", scheme);
      await key(shell, "Escape", "Escape", 27);
      await pause(600);
    }
    if (wanted("history-page")) {
      await key(shell, "t", "KeyT", 84, 2);
      await pause(800);
      await key(shell, "Escape", "Escape", 27);
      await key(shell, "h", "KeyH", 72, 2);
      await pause(1500);
      await shoot(shell, "history-page", scheme);
      await key(shell, "w", "KeyW", 87, 2);
      await pause(800);
    }
  }

  const panes = ["General", "Profiles", "Tabs", "Appearance", "Automations", "Plugins", "Shortcuts", "Advanced"];
  const paneStops = panes.map((pane) => `settings-${pane.toLowerCase()}`);
  if (paneStops.some(wanted)) {
    const before = new Set((await targets()).map((target) => target.id));
    await key(shell, ",", "Comma", 188, 2);
    const settingsTarget = await waitTarget((target) => !before.has(target.id) && target.type === "page" && target.url.startsWith("chrome://ardia") && !target.url.includes("popover"), 30);
    if (!settingsTarget) skipped.push("settings window");
    else {
      const settings = await connect(settingsTarget.webSocketDebuggerUrl);
      await settings.send("Runtime.enable");
      await pause(4000);
      for (const pane of panes) {
        const stop = `settings-${pane.toLowerCase()}`;
        if (!wanted(stop)) continue;
        if (!(await click(settings, byText(pane)))) { skipped.push(stop); continue; }
        await pause(1200);
        for (const scheme of schemes) {
          await setScheme(settings, scheme);
          await pause(600);
          await shoot(settings, stop, scheme);
        }
      }
      settings.close();
    }
  }
  shell.close();
  if (skipped.length) console.log(`skipped: ${skipped.join(", ")}`);
} finally {
  if (!values.keep) await quit();
}
