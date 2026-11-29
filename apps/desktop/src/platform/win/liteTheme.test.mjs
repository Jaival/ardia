import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { applyLiteTheme, followLiteScheme, LITE_THEMES, liteBuiltInTheme } from "./liteTheme.ts";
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
    const look = resolveLook(theme.look);
    assert.match(look.family ?? "", /Segoe UI/);
    assert.equal(look.radii.control, 4);
    assert.equal(look.radii.panel, 8);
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
