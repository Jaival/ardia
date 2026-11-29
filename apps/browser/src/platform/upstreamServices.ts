export type ReportSource = "menu" | "check_in";
export type OffSiteReport = (windowId: string | null, source: ReportSource) => void;

let offSiteReport: OffSiteReport | null = null;

export const usesUpstreamServices = () => offSiteReport === null;

export function turnOffUpstreamServices(reportOffSite: OffSiteReport) {
  offSiteReport = reportOffSite;
}

export function reportedOffSite(windowId: string | null, source: ReportSource): boolean {
  if (!offSiteReport) return false;
  offSiteReport(windowId, source);
  return true;
}
