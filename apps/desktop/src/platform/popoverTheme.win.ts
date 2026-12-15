import "./win/themes/winui3.vars.css";
import "./win/themes/material3.vars.css";
import "./win/themes/lite.skin.css";
import { currentLiteTheme, followLiteScheme, followStoredLiteTheme, markLiteTheme, subscribeLiteTheme } from "./win/liteTheme";

export function applyPopoverTheme() {
  const root = document.documentElement;
  markLiteTheme(root, currentLiteTheme());
  followStoredLiteTheme(window);
  subscribeLiteTheme(() => markLiteTheme(root, currentLiteTheme()));
  const query = matchMedia("(prefers-color-scheme: dark)");
  followLiteScheme(root, () => query.matches, (changed) => {
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  });
}
