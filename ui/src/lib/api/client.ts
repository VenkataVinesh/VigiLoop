/**
 * Single entry point for all backend calls.
 *
 * - NEXT_PUBLIC_API_BASE_URL unset  → demo mode: the in-browser mock (src/lib/mock), clearly labelled.
 * - NEXT_PUBLIC_API_BASE_URL set    → real backend (Venkat's FastAPI), e.g. http://localhost:8000
 *
 * The UI never falls back silently from the backend to the mock: if the backend fails,
 * the member sees an error, not a made-up verdict.
 */
import * as remote from "./backend";
import * as mock from "@/lib/mock/backend";
import type {
  Alert,
  AnalysisRequest,
  AnalysisResponse,
  CampaignDecisionRequest,
  CampaignListResponse,
  LanguageCode,
  ReportRequest,
  ReportResponse,
} from "./types";

export const apiMode: "mock" | "backend" = process.env.NEXT_PUBLIC_API_BASE_URL ? "backend" : "mock";

export { ApiError } from "./errors";
/** Backend-only features: the screens hide them in demo mode. */
export { addTrend, decideKeyInfo, decideTrend, draftAdvisory, refreshTrends, trends, draftWarning, getAnalystToken, keyInfo, rehearse, reportStatus, setAnalystToken } from "./backend";

export const api = {
  analyze(req: AnalysisRequest): Promise<AnalysisResponse> {
    return apiMode === "mock" ? mock.analyze(req) : remote.analyze(req);
  },
  report(req: ReportRequest): Promise<ReportResponse> {
    return apiMode === "mock" ? mock.report(req) : remote.report(req);
  },
  campaigns(): Promise<CampaignListResponse> {
    return apiMode === "mock" ? mock.listCampaigns() : remote.campaigns();
  },
  decide(campaignId: string, req: CampaignDecisionRequest): Promise<unknown> {
    return apiMode === "mock" ? mock.decide(campaignId, req) : remote.decide(campaignId, req);
  },
  alerts(language: LanguageCode): Promise<Alert[]> {
    return apiMode === "mock" ? mock.listAlerts() : remote.alerts(language);
  },
};

const listeners = new Set<() => void>();
/** Tell open screens to reload after a change made from this tab (backend mode has no push channel). */
export const dataChanged = () => listeners.forEach((cb) => cb());

/** Subscribe to data changes. */
export function onDataChange(cb: () => void): () => void {
  if (apiMode === "mock") return mock.onDemoDataChange(cb);
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

export const resetDemoData = () => {
  if (apiMode === "mock") mock.resetDemoData();
};
