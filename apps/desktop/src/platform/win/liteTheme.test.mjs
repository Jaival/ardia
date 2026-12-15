import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { applyLiteTheme, chooseLiteTheme, currentLiteTheme, DEFAULT_LITE_THEME, followLiteScheme, followStoredLiteTheme, LITE_THEME_KEY, LITE_THEMES, liteBuiltInTheme, storedLiteTheme, subscribeLiteTheme } from "./liteTheme.ts";
import { builtInTheme, setBuiltInTheme } from "../../../../browser/src/state/config/builtInTheme.ts";
import { colorRoles } from "../../../../browser/src/components/ui/tokens.ts";
import { resolveLook } from "../../../../browser/src/lib/themeLook.ts";
import { NATIVE_GLASS_PLATFORM } from "@platform/nativeGlass";
import { behindWindowGlassAvailable, nativeWindowBackdrop } from "@platform/windowGlass";
import { glassAppearanceSupported } from "../../liquidGlassSupport.ts";

const repo = fileURLToPath(new URL("../../../../../", import.meta.url));

test("the generated theme files match the token files", () => {
  const run = spawnSync(process.execPath, ["scripts/fork/themes.mjs", "--check"], { cwd: repo, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
});

for (const name of Object.keys(LITE_THEMES)) {
  test(`${name} passes upstream's theme file checks with no problem and sets every role it names`, () => {
    const problems = [];
    const theme = liteBuiltInTheme(name, (problem) => problems.push(problem));
    assert.deepEqual(problems, []);
    for (const mode of ["light", "dark"]) {
      const roles = Object.keys(theme.roles[mode]);
      assert.ok(roles.length > 60, `${mode} sets ${roles.length} roles`);
      for (const role of roles) assert.ok(Object.hasOwn(colorRoles[mode], role), `${mode}.${role} is an upstream role`);
    }
    const tokens = JSON.parse(readFileSync(new URL(`../../../../../design/tokens/${name}.json`, import.meta.url), "utf8"));
    const look = resolveLook(theme.look);
    assert.equal(look.family, tokens.type.family);
    assert.equal(look.radii.control, tokens.shape.radius.control);
    assert.equal(look.radii.panel, tokens.shape.radius.panel);
  });
}

test("applying the Windows theme marks the root and makes it the built-in theme; the scheme follows the app", () => {
  setBuiltInTheme(null);
  const root = { dataset: {} };
  applyLiteTheme(root);
  assert.equal(root.dataset.liteTheme, "winui3");
  assert.equal(root.dataset.liteBackdrop, "mica");
  assert.equal(builtInTheme()?.roles?.dark.accent, LITE_THEMES.winui3.theme.dark.accent);
  let dark = false;
  let changed = () => {};
  followLiteScheme(root, () => dark, (listener) => ((changed = listener), () => {}));
  assert.equal(root.dataset.liteScheme, "light");
  dark = true;
  changed();
  assert.equal(root.dataset.liteScheme, "dark");
  setBuiltInTheme(null);
});

test("Windows draws no web glass and leaves the root backdrop to the window's Mica", () => {
  assert.equal(NATIVE_GLASS_PLATFORM, true);
  assert.equal(glassAppearanceSupported({ bootstrap: {} }, () => true), false);
  assert.equal(behindWindowGlassAvailable(), true);
  assert.equal(nativeWindowBackdrop(), true);
});

const memoryStore = (entries = {}) => ({ getItem: (key) => entries[key] ?? null, setItem: (key, value) => void (entries[key] = value), entries });

test("Windows starts on WinUI 3, and a stored or unknown choice is read safely", () => {
  assert.equal(DEFAULT_LITE_THEME, "winui3");
  assert.equal(storedLiteTheme(memoryStore()), "winui3");
  assert.equal(storedLiteTheme(memoryStore({ [LITE_THEME_KEY]: "material3" })), "material3");
  assert.equal(storedLiteTheme(memoryStore({ [LITE_THEME_KEY]: "toString" })), "winui3");
  assert.equal(storedLiteTheme(null), "winui3");
});

test("Material 3 has a solid backdrop and keeps every corner short of a pill", () => {
  assert.equal(LITE_THEMES.material3.backdrop, "solid");
  for (const [shape, corner] of Object.entries(LITE_THEMES.material3.theme.metrics.radius)) assert.ok(corner <= 20, `${shape} ${corner}`);
});

test("choosing a style stores it and tells this window; another window's choice arrives as a storage event", () => {
  setBuiltInTheme(null);
  const root = { dataset: {} };
  applyLiteTheme(root, "winui3");
  const store = memoryStore();
  let heard = 0;
  const stop = subscribeLiteTheme(() => heard++);
  chooseLiteTheme("material3", store);
  assert.equal(store.entries[LITE_THEME_KEY], "material3");
  assert.equal(currentLiteTheme(), "material3");
  assert.equal(heard, 1);
  chooseLiteTheme("material3", store);
  assert.equal(heard, 1);
  let storage = () => {};
  followStoredLiteTheme({ addEventListener: (_type, listener) => (storage = listener), removeEventListener: () => {} }, store);
  store.setItem(LITE_THEME_KEY, "winui3");
  storage({ key: "something.else" });
  assert.equal(heard, 1);
  storage({ key: LITE_THEME_KEY });
  assert.equal(currentLiteTheme(), "winui3");
  assert.equal(heard, 2);
  applyLiteTheme(root, "material3");
  assert.equal(root.dataset.liteBackdrop, "solid");
  assert.equal(builtInTheme()?.roles?.light.accent, LITE_THEMES.material3.theme.light.accent);
  stop();
  setBuiltInTheme(null);
});

test("the Settings window's fill and divider follow the Lite theme's variables, which every theme defines", async () => {
  const { LITE_SETTINGS_DIVIDER, LITE_SETTINGS_FILL, themeSettingsWindow } = await import("./liteSettingsWindow.ts");
  const colors = { dark: { windowFill: "#1E1E1E", sidebarDivider: "x", miniWindow: "#2A2A2C" }, light: { windowFill: "#F2F2F2", sidebarDivider: "y", miniWindow: "#E9E9EB" } };
  themeSettingsWindow(colors);
  for (const mode of ["dark", "light"]) {
    assert.equal(colors[mode].windowFill, LITE_SETTINGS_FILL);
    assert.equal(colors[mode].sidebarDivider, LITE_SETTINGS_DIVIDER);
  }
  assert.equal(colors.dark.miniWindow, "#2A2A2C");
  const skin = readFileSync(new URL("./themes/lite.skin.css", import.meta.url), "utf8");
  for (const name of ["--lite-settings-window", "--lite-settings-pane"]) assert.match(skin, new RegExp(`${name}:`));
  for (const name of Object.keys(LITE_THEMES)) {
    const vars = readFileSync(new URL(`./themes/${name}.vars.css`, import.meta.url), "utf8");
    for (const variable of ["--lite-settings-content", "--lite-settings-sidebar", "--lite-settings-divider"]) assert.equal(vars.split(`${variable}:`).length, 3, `${name} sets ${variable} in light and dark`);
  }
});
