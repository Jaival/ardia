#!/usr/bin/env node
// Usage: node scripts/fork/themes.mjs [--check]
//
// Generates each Ardia Lite theme from its token file in design/tokens/<name>.json:
//   apps/desktop/src/platform/win/themes/<name>.theme.ts  upstream's theme file format (colour roles per appearance,
//                                                          type and corner radii), applied as the built-in theme
//   apps/desktop/src/platform/win/themes/<name>.vars.css  the same tokens as CSS custom properties (--lite-*) for the
//                                                          desktop CSS, light by default, dark under data-lite-scheme;
//                                                          a token file's "skin" map names its tokens for the variables
//                                                          lite.skin.css reads, so every theme answers the same names
// --check writes nothing and fails when a generated file differs from what the tokens give.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const tokensDir = join(root, "design", "tokens");
const outDir = join(root, "apps", "desktop", "src", "platform", "win", "themes");
const check = process.argv.includes("--check");
if (process.argv.includes("--help")) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1).filter((line) => line.startsWith("//")).map((line) => line.replace(/^\/\/ ?/, "")).join("\n"));
  process.exit(0);
}

const MODES = ["light", "dark"];
const varName = (token) => `--lite-${token.replace(/\./g, "-").replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

function resolveRole(tokens, mode, role, ref) {
  const one = (name) => {
    const value = tokens.color[mode][name];
    if (value === undefined) throw new Error(`themes: ${tokens.name}: role ${role} names ${name}, which ${mode} doesn't define`);
    return value;
  };
  return Array.isArray(ref) ? ref.map(one) : one(ref);
}

function themeFile(tokens) {
  const theme = {};
  for (const mode of MODES) {
    const roles = {};
    for (const [role, ref] of Object.entries(tokens.roles)) roles[role] = resolveRole(tokens, mode, role, ref);
    Object.assign(roles, tokens.numbers?.[mode] ?? {});
    theme[mode] = roles;
  }
  theme.type = { family: tokens.type.family, mono: tokens.type.mono, sizes: tokens.type.sizes, weights: tokens.type.weights };
  theme.metrics = { radius: tokens.shape.radius };
  return theme;
}

function themeModule(tokens) {
  const constant = tokens.name.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
  return `export const ${constant}_THEME = ${JSON.stringify(themeFile(tokens), null, 2)};\n\nexport const ${constant}_BACKDROP = ${JSON.stringify(tokens.backdrop)};\n`;
}

function varsCss(tokens) {
  const scope = `:root[data-lite-theme="${tokens.name}"]`;
  const block = (selector, entries) => `${selector} {\n${entries.map(([name, value]) => `  ${name}: ${value};`).join("\n")}\n}\n`;
  const shared = [
    ["--lite-font", tokens.type.family],
    ["--lite-font-display", tokens.type.display],
    ["--lite-font-mono", tokens.type.mono],
    ["--lite-font-size-body", `${tokens.type.sizes.body}px`],
    ["--lite-font-size-caption", `${tokens.type.sizes.caption}px`],
    ["--lite-radius-control", `${tokens.shape.control}px`],
    ["--lite-radius-overlay", `${tokens.shape.overlay}px`],
    ...(tokens.shape.tileActive === undefined ? [] : [["--lite-radius-tile-active", `${tokens.shape.tileActive}px`]]),
    ...Object.entries(tokens.motion.duration).map(([name, ms]) => [`--lite-duration-${name}`, `${ms}ms`]),
    ...Object.entries(tokens.motion.curve).map(([name, curve]) => [varName(`curve.${name}`), curve]),
  ];
  const mode = (name) => [
    ["color-scheme", name],
    ...Object.entries(tokens.color[name]).map(([token, value]) => [varName(token), value]),
    ...Object.entries(tokens.skin ?? {}).map(([skin, ref]) => [varName(skin), resolveRole(tokens, name, `skin ${skin}`, ref)]),
    ...Object.entries(tokens.elevation[name]).map(([level, shadow]) => [varName(`elevation.${level}`), shadow]),
  ];
  return [block(scope, [...shared, ...mode("light")]), block(`${scope}[data-lite-scheme="dark"]`, mode("dark"))].join("\n");
}

let stale = 0;
for (const file of readdirSync(tokensDir).filter((name) => name.endsWith(".json")).sort()) {
  const tokens = JSON.parse(readFileSync(join(tokensDir, file), "utf8"));
  if (`${tokens.name}.json` !== file) throw new Error(`themes: ${file} names itself ${tokens.name}`);
  for (const mode of MODES) {
    const missing = Object.keys(tokens.color.light).filter((token) => !(token in tokens.color[mode]));
    if (missing.length) throw new Error(`themes: ${file}: ${mode} lacks ${missing.join(", ")}`);
  }
  const outputs = [
    [join(outDir, `${tokens.name}.theme.ts`), themeModule(tokens)],
    [join(outDir, `${tokens.name}.vars.css`), varsCss(tokens)],
  ];
  for (const [path, text] of outputs) {
    let current = null;
    try {
      current = readFileSync(path, "utf8");
    } catch {}
    if (current === text) continue;
    if (check) {
      console.error(`themes: ${path} is stale; run node scripts/fork/themes.mjs`);
      stale++;
    } else {
      writeFileSync(path, text);
      console.log(`themes: wrote ${path}`);
    }
  }
}
if (stale) process.exit(1);
