import { settingsColors } from "../../../../browser/src/components/settings/tokens";

export const LITE_SETTINGS_FILL = "var(--lite-settings-window)";
export const LITE_SETTINGS_DIVIDER = "var(--lite-settings-divider)";

type SettingsLook = { windowFill: string; sidebarDivider: string };

export function themeSettingsWindow(colors: { dark: SettingsLook; light: SettingsLook } = settingsColors) {
  for (const look of [colors.dark, colors.light]) Object.assign(look, { windowFill: LITE_SETTINGS_FILL, sidebarDivider: LITE_SETTINGS_DIVIDER });
}
