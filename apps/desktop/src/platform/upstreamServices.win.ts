import { systemInfo } from "../../../browser/src/platform/app";
import { turnOffUpstreamServices } from "../../../browser/src/platform/upstreamServices";
import { openUrls } from "../../../browser/src/state/browser/actions";
import { useBrowser } from "../../../browser/src/state/browser/store";
import { diagnostics } from "../../../browser/src/state/commands/appCommands";
import { BUG_FORM_URL, LINUX_REPORT_TEMPLATE, bugFormPage } from "../reportProblem";

export const LITE_PRODUCT_NAME = "Ardia Lite";
export const LITE_BUG_FORM_URL = "https://github.com/Jaival/ardia/issues/new";

export function liteBugFormPage(body: string, version: string, osBuild: string) {
  const page = bugFormPage(body, version, osBuild);
  return { ...page, url: LITE_BUG_FORM_URL + page.url.slice(BUG_FORM_URL.length) };
}

async function openLiteBugForm(windowId: string | null) {
  const s = useBrowser.getState();
  const target = [windowId, ...s.windowOrder].find((id) => !!id && !!s.windows[id] && s.windows[id]!.kind !== "small");
  if (!target) return;
  const info = systemInfo();
  const { url } = liteBugFormPage(`${LINUX_REPORT_TEMPLATE}${await diagnostics()}`, info.appVersion, info.osBuild);
  openUrls([url], target);
}

export function applyUpstreamServices() {
  document.title = LITE_PRODUCT_NAME;
  turnOffUpstreamServices((windowId) => void openLiteBugForm(windowId));
}
