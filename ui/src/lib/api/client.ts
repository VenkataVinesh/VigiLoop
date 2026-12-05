/**
 * Single entry point for all backend calls.
 *
 * - nothing set                      → demo mode: the in-browser mock (src/lib/mock), clearly labelled.
 * - NEXT_PUBLIC_API_MODE=server      → this app's own server (src/server, routes under /api/v1): the
 *                                      Verdict Engine with the TCS database and Claude.
 * - NEXT_PUBLIC_API_BASE_URL set     → an external backend at that address, e.g. http://localhost:8000
 *
 * The UI never falls back silently from the backend to the mock: if the backend fails,
 * the member sees an error, not a made-up verdict.
 */
import * as mock from "@/lib/mock/backend";
import type { StoredAttachment } from "@/lib/mock/attachments";
import { ApiError, type ApiErrorCode } from "./errors";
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
const OWN_SERVER = !BASE && process.env.NEXT_PUBLIC_API_MODE === "server";
export const apiMode: "mock" | "backend" = BASE || OWN_SERVER ? "backend" : "mock";
/** Whether a report can carry the original screenshot or recording (the demo and this app's own server). */
export const supportsAttachments = apiMode === "mock" || OWN_SERVER;

/** Error codes the server sends as { error: { code } } that the UI has its own text for. */
const KNOWN_CODES: ApiErrorCode[] = ["consent_required", "check_expired", "already_decided", "indicator_not_found", "official_entry"];

/** The model step can take a while on long emails. */
const TIMEOUT_MS = 60_000;

export { ApiError } from "./errors";

async function http<T>(path: string, init?: RequestInit, multipart = false): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: multipart ? (init?.headers ?? {}) : { "Content-Type": "application/json", ...(init?.headers ?? {}) },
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
    let code: string | undefined;
    try {
      const body = await res.json();
      detail = typeof body?.detail === "string" ? body.detail : (body?.error?.message ?? detail);
      code = body?.error?.code;
    } catch {
      /* non-JSON error body */
    }
    if (code && (KNOWN_CODES as string[]).includes(code)) throw new ApiError(code as ApiErrorCode, detail, res.status);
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
  /** `attachment` is only shared where it is supported (see `supportsAttachments`). */
  async report(req: ReportRequest, attachment?: StoredAttachment): Promise<ReportResponse> {
    if (apiMode === "mock") return mock.report(req, attachment);
    let res: ReportResponse;
    if (attachment && supportsAttachments) {
      const form = new FormData();
      form.set("request", JSON.stringify(req));
      form.set("file", attachment.blob, attachment.name);
      // No Content-Type header: the browser sets the multipart boundary.
      res = await http<ReportResponse>("/api/v1/reports", { method: "POST", body: form, headers: {} }, true);
    } else {
      res = await post<ReportResponse>("/api/v1/reports", req);
    }
    dataChanged();
    return res;
  },
  /** PROPOSED (staff portal): the original file shared with a report, or null. */
  async reportAttachment(reportId: string): Promise<StoredAttachment | null> {
    if (apiMode === "mock") return mock.reportAttachment(reportId);
    if (!supportsAttachments) return null;
    const res = await fetch(`${BASE}/api/v1/reports/${encodeURIComponent(reportId)}/attachment`);
    if (!res.ok) return null;
    const kind = res.headers.get("X-Attachment-Kind") === "recording" ? "recording" : "screenshot";
    return { kind, blob: await res.blob(), name: kind };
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
  async decideKeyInfo(keyId: string, req: KeyInfoDecisionRequest): Promise<KeyInfo> {
    if (apiMode === "mock") return mock.decideKeyInfo(keyId, req);
    const res = await post<KeyInfo>(`/api/v1/key-info/${encodeURIComponent(keyId)}/decisions`, req);
    dataChanged();
    return res;
  },
  health(): Promise<HealthResponse> {
    return apiMode === "mock" ? mock.health() : http("/health");
  },
};

const listeners = new Set<() => void>();
/** Tell open screens to reload after a change made from this tab (backend mode has no push channel). */
function dataChanged() {
  listeners.forEach((cb) => cb());
}

/** Subscribe to data changes. Demo mode: instant, across tabs. Backend mode: changes made in this tab. */
export function onDataChange(cb: () => void): () => void {
  if (apiMode === "mock") return mock.onDemoDataChange(cb);
  listeners.add(cb);
  return () => void listeners.delete(cb);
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
