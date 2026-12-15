import "./win/themes/winui3.vars.css";
import "./win/themes/material3.vars.css";
import "./win/themes/lite.skin.css";
import { useBrowser } from "../../../browser/src/state/browser/store";
import { reconcileConfig } from "../../../browser/src/state/config/configFiles";
import { addPlatformLookRows } from "../../../browser/src/components/settings/panes/lookRows";
import { applyLiteTheme, currentLiteTheme, followLiteScheme, followStoredLiteTheme, subscribeLiteTheme } from "./win/liteTheme";
import { LiteThemePicker } from "./win/LiteThemePicker";
import { themeSettingsWindow } from "./win/liteSettingsWindow";

export function applyShellTheme() {
  const root = document.documentElement;
  root.dataset.liteWindowScheme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  applyLiteTheme(root);
  themeSettingsWindow();
  addPlatformLookRows(LiteThemePicker);
  followStoredLiteTheme(window);
  subscribeLiteTheme(() => {
    applyLiteTheme(root, currentLiteTheme());
    reconcileConfig(false);
  });
  followLiteScheme(root, () => useBrowser.getState().ui.appDark, (changed) => useBrowser.subscribeTo(["ui"], (next, previous) => next.ui.appDark !== previous.ui.appDark && changed()));
}
