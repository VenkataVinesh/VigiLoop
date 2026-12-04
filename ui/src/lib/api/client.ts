/**
 * Single entry point for all backend calls.
 *
 * - NEXT_PUBLIC_API_BASE_URL unset  → demo mode: the in-browser mock (src/lib/mock), clearly labelled.
 * - NEXT_PUBLIC_API_BASE_URL set    → real backend (Venkat's FastAPI), e.g. http://localhost:8000
 *
 * The UI never falls back silently from the backend to the mock: if the backend fails,
 * the member sees an error, not a made-up verdict.
 */
import * as mock from "@/lib/mock/backend";
import { ApiError } from "./errors";
import type {
  Alert,
  AnalysisRequest,
  AnalysisResponse,
  CampaignDecisionRequest,
  CampaignDecisionResponse,
  CampaignListResponse,
  HealthResponse,
  KeyInfo,
  KeyInfoDecisionRequest,
  KeyInfoListResponse,
  ReportRequest,
  ReportResponse,
} from "./types";

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") || "";
export const apiMode: "mock" | "backend" = BASE ? "backend" : "mock";

const TIMEOUT_MS = 20_000;

export { ApiError } from "./errors";

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof DOMException && e.name === "TimeoutError";
    throw timedOut
      ? new ApiError("timeout", "The service took too long to answer.")
      : new ApiError("unreachable", "The service could not be reached.");
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body?.detail === "string" ? body.detail : detail;
    } catch {
      /* non-JSON error body */
    }
    // `detail` is the backend's own text (English unless the backend localises it).
    throw new ApiError("http", detail, res.status);
  }
  return (await res.json()) as T;
}

const post = <T>(path: string, body: unknown) => http<T>(path, { method: "POST", body: JSON.stringify(body) });

export const api = {
  analyze(req: AnalysisRequest): Promise<AnalysisResponse> {
    return apiMode === "mock" ? mock.analyze(req) : post("/api/v1/analyses", req);
  },
  report(req: ReportRequest): Promise<ReportResponse> {
    return apiMode === "mock" ? mock.report(req) : post("/api/v1/reports", req);
  },
  campaigns(): Promise<CampaignListResponse> {
    return apiMode === "mock" ? mock.listCampaigns() : http("/api/v1/campaigns");
  },
  decide(campaignId: string, req: CampaignDecisionRequest): Promise<CampaignDecisionResponse> {
    return apiMode === "mock"
      ? mock.decide(campaignId, req)
      : post(`/api/v1/campaigns/${encodeURIComponent(campaignId)}/decisions`, req);
  },
  alerts(): Promise<Alert[]> {
    return apiMode === "mock" ? mock.listAlerts() : http("/api/v1/alerts");
  },
  /** PROPOSED (staff portal). */
  keyInfo(): Promise<KeyInfoListResponse> {
    return apiMode === "mock" ? mock.listKeyInfo() : http("/api/v1/key-info");
  },
  /** PROPOSED (staff portal). */
  decideKeyInfo(keyId: string, req: KeyInfoDecisionRequest): Promise<KeyInfo> {
    return apiMode === "mock"
      ? mock.decideKeyInfo(keyId, req)
      : post(`/api/v1/key-info/${encodeURIComponent(keyId)}/decisions`, req);
  },
  health(): Promise<HealthResponse> {
    return apiMode === "mock" ? mock.health() : http("/health");
  },
};

/** Subscribe to data changes. Demo mode: instant. Backend mode: no push channel yet → no-op. */
export function onDataChange(cb: () => void): () => void {
  return apiMode === "mock" ? mock.onDemoDataChange(cb) : () => {};
}

/** Demo only: report the synthetic examples (except those meant for after a decision). */
export const seedDemoData = async () => {
  if (apiMode !== "mock") return;
  const { DEMO_EXAMPLES } = await import("@/lib/demo/examples");
  await mock.seedDemoReports(DEMO_EXAMPLES.filter((e) => !e.afterApproval && !e.asScreenshot));
};

export const resetDemoData = () => {
  if (apiMode === "mock") mock.resetDemoData();
};
