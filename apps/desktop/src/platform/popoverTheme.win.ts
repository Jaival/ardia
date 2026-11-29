import "./win/themes/winui3.vars.css";
import "./win/themes/lite.skin.css";
import { DEFAULT_LITE_THEME, followLiteScheme } from "./win/liteTheme";

export function applyPopoverTheme() {
  const root = document.documentElement;
  root.dataset.liteTheme = DEFAULT_LITE_THEME;
  const query = matchMedia("(prefers-color-scheme: dark)");
  followLiteScheme(root, () => query.matches, (changed) => {
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  });
}
