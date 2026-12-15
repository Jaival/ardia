import { colorRoles } from "../../../../browser/src/components/ui/tokens";
import { parseThemeFile } from "../../../../browser/src/lib/themeFile";
import { setBuiltInTheme, type BuiltInTheme } from "../../../../browser/src/state/config/builtInTheme";
import { MATERIAL3_BACKDROP, MATERIAL3_THEME } from "./themes/material3.theme";
import { WINUI3_BACKDROP, WINUI3_THEME } from "./themes/winui3.theme";

export const LITE_THEMES = {
  winui3: { title: "WinUI 3", theme: WINUI3_THEME, backdrop: WINUI3_BACKDROP },
  material3: { title: "Material 3", theme: MATERIAL3_THEME, backdrop: MATERIAL3_BACKDROP },
} as const;
export type LiteThemeName = keyof typeof LITE_THEMES;
export const DEFAULT_LITE_THEME: LiteThemeName = "winui3";
export const LITE_THEME_KEY = "ardia-lite.theme";

type ThemedRoot = { dataset: Record<string, string | undefined> };
type ThemeStore = Pick<Storage, "getItem" | "setItem">;
type StorageEvents = { addEventListener(type: "storage", listener: (event: { key: string | null }) => void): void; removeEventListener(type: "storage", listener: (event: { key: string | null }) => void): void };

const isLiteTheme = (name: unknown): name is LiteThemeName => typeof name === "string" && Object.hasOwn(LITE_THEMES, name);

function browserStore(): ThemeStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function storedLiteTheme(store: ThemeStore | null = browserStore()): LiteThemeName {
  const name = store?.getItem(LITE_THEME_KEY);
  return isLiteTheme(name) ? name : DEFAULT_LITE_THEME;
}

const listeners = new Set<() => void>();
let current: LiteThemeName | null = null;

export const currentLiteTheme = (): LiteThemeName => current ?? storedLiteTheme();

export function subscribeLiteTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function settle(name: LiteThemeName) {
  if (current === name) return;
  current = name;
  for (const listener of listeners) listener();
}

export function chooseLiteTheme(name: LiteThemeName, store: ThemeStore | null = browserStore()) {
  store?.setItem(LITE_THEME_KEY, name);
  settle(name);
}

export function followStoredLiteTheme(events: StorageEvents, store: ThemeStore | null = browserStore()): () => void {
  const changed = (event: { key: string | null }) => {
    if (event.key === LITE_THEME_KEY || event.key === null) settle(storedLiteTheme(store));
  };
  events.addEventListener("storage", changed);
  return () => events.removeEventListener("storage", changed);
}

export function liteBuiltInTheme(name: LiteThemeName, warn: (problem: string) => void = (problem) => console.warn(`[lite theme] ${problem}`)): BuiltInTheme {
  const parsed = parseThemeFile(`${name} theme`, JSON.stringify(LITE_THEMES[name].theme), colorRoles);
  for (const problem of parsed.problems) warn(problem);
  return { roles: parsed.roles, look: parsed.look };
}

export function markLiteTheme(root: ThemedRoot, name: LiteThemeName) {
  root.dataset.liteTheme = name;
  root.dataset.liteBackdrop = LITE_THEMES[name].backdrop;
}

export function applyLiteTheme(root: ThemedRoot, name: LiteThemeName = currentLiteTheme()) {
  current = name;
  markLiteTheme(root, name);
  setBuiltInTheme(liteBuiltInTheme(name));
}

export function followLiteScheme(root: ThemedRoot, dark: () => boolean, subscribe: (changed: () => void) => () => void): () => void {
  const apply = () => {
    root.dataset.liteScheme = dark() ? "dark" : "light";
  };
  apply();
  return subscribe(apply);
}
