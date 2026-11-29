import { colorRoles } from "../../../../browser/src/components/ui/tokens";
import { parseThemeFile } from "../../../../browser/src/lib/themeFile";
import { setBuiltInTheme, type BuiltInTheme } from "../../../../browser/src/state/config/builtInTheme";
import { WINUI3_BACKDROP, WINUI3_THEME } from "./themes/winui3.theme";

export const LITE_THEMES = { winui3: { theme: WINUI3_THEME, backdrop: WINUI3_BACKDROP } } as const;
export type LiteThemeName = keyof typeof LITE_THEMES;
export const DEFAULT_LITE_THEME: LiteThemeName = "winui3";

type ThemedRoot = { dataset: Record<string, string | undefined> };

export function liteBuiltInTheme(name: LiteThemeName, warn: (problem: string) => void = (problem) => console.warn(`[lite theme] ${problem}`)): BuiltInTheme {
  const parsed = parseThemeFile(`${name} theme`, JSON.stringify(LITE_THEMES[name].theme), colorRoles);
  for (const problem of parsed.problems) warn(problem);
  return { roles: parsed.roles, look: parsed.look };
}

export function applyLiteTheme(root: ThemedRoot, name: LiteThemeName = DEFAULT_LITE_THEME) {
  root.dataset.liteTheme = name;
  root.dataset.liteBackdrop = LITE_THEMES[name].backdrop;
  setBuiltInTheme(liteBuiltInTheme(name));
}

export function followLiteScheme(root: ThemedRoot, dark: () => boolean, subscribe: (changed: () => void) => () => void): () => void {
  const apply = () => {
    root.dataset.liteScheme = dark() ? "dark" : "light";
  };
  apply();
  return subscribe(apply);
}
