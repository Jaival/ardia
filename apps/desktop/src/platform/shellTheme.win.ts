import "./win/themes/winui3.vars.css";
import "./win/themes/lite.skin.css";
import { useBrowser } from "../../../browser/src/state/browser/store";
import { applyLiteTheme, followLiteScheme } from "./win/liteTheme";

export function applyShellTheme() {
  const root = document.documentElement;
  root.dataset.liteWindowScheme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  applyLiteTheme(root);
  followLiteScheme(root, () => useBrowser.getState().ui.appDark, (changed) => useBrowser.subscribeTo(["ui"], (next, previous) => next.ui.appDark !== previous.ui.appDark && changed()));
}
