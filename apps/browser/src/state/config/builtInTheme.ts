import type { ThemeRoles } from "../../lib/themeFile";
import type { LookBlocks } from "../../lib/themeLook";

export type BuiltInTheme = { roles: ThemeRoles | null; look: LookBlocks | null };

let builtIn: BuiltInTheme | null = null;

export const builtInTheme = (): BuiltInTheme | null => builtIn;

export function setBuiltInTheme(theme: BuiltInTheme | null) {
  builtIn = theme;
}
