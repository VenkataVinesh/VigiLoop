/**
 * Backend mode: translates between the UI's types (types.ts) and the FastAPI wire format.
 * Screens only ever see UI types.
 */
import { ApiError, type ApiErrorCode } from "./errors";
import type {
  Alert,
  AnalysisRequest,
  AnalysisResponse,
  Campaign,
  CampaignDecisionRequest,
  CampaignListResponse,
  EvidenceItem,
  Indicator,
  KeyInfoList,
  LanguageCode,
  Rehearsal,
  ReportRequest,
  ReportResponse,
  ReportStatus,
  Trend,
  Step,
  Verdict,
  WarningDraft,
} from "./types";

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") || "";

const TIMEOUT_MS = 30_000;
/** A check with lookups and the model may wait out a rate limit. */
const CHECK_TIMEOUT_MS = 60_000;
/** Approval translates the warning into three languages before answering. */
const SLOW_TIMEOUT_MS = 90_000;

const TOKEN_KEY = "vigiloop.analystToken";
export const getAnalystToken = () => (typeof window === "undefined" ? "" : window.sessionStorage.getItem(TOKEN_KEY) ?? "");
export const setAnalystToken = (token: string) => window.sessionStorage.setItem(TOKEN_KEY, token);

const CODES: Record<string, ApiErrorCode> = {
  CONSENT_REQUIRED: "consent_required",
  ANALYSIS_NOT_FOUND: "check_expired",
  CAMPAIGN_NOT_FOUND: "campaign_not_found",
  INVALID_TRANSITION: "already_decided",
  UNAUTHORIZED: "analyst_token",
  ANALYST_NOT_CONFIGURED: "analyst_token",
};

/** Shared by the backend-only screens (see intel.ts). */
export async function http<T>(path: string, body?: unknown, { analyst = false, timeout = TIMEOUT_MS } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", ...(analyst ? { "X-Analyst-Token": getAnalystToken() } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (e) {
    const timedOut = e instanceof DOMException && e.name === "TimeoutError";
    throw timedOut
      ? new ApiError("timeout", "The service took too long to answer.")
      : new ApiError("unreachable", "The service could not be reached.");
  }
  if (!res.ok) {
    const error = (await res.json().catch(() => null))?.error;
    throw new ApiError(CODES[error?.code] ?? "http", error?.message ?? res.statusText, res.status);
  }
  return (await res.json()) as T;
}

interface WireAnalysis {
  analysis_id: string;
  verdict: Verdict;
  reasons: string[];
  next_action: string;
  tip: string | null;
  unverified: string[];
  evidence: { id: string; label: string; status: EvidenceItem["status"]; description: string; source: string }[];
  shareable_indicators: Indicator[];
  matched_alerts: { id: string; title: string; reasons: string[]; possible: boolean }[];
  steps: Step[];
  display_language: LanguageCode;
  model_status: "not_run" | "success" | "invalid_output" | "failed" | "timed_out";
}

export async function analyze(req: AnalysisRequest): Promise<AnalysisResponse> {
  const wire = await http<WireAnalysis>("/api/v1/analyses", {
    channel: req.submission_type,
    text: req.content,
    response_language: req.language,
    allow_external_model: req.allow_ai ?? false,
    allow_domain_lookup: req.allow_domain_lookup ?? false,
    screenshot_ocr: req.screenshot_ocr,
    repeat: req.repeat ?? false,
  }, { timeout: CHECK_TIMEOUT_MS });
  const match = wire.matched_alerts[0];
  const translated = wire.display_language === req.language;
  return {
    analysis_id: wire.analysis_id,
    verdict: wire.verdict,
    reasons: [...new Set(wire.reasons)],
    next_action: wire.next_action,
    tip: wire.tip,
    limitations: wire.unverified,
    evidence: wire.evidence.map((e) => ({ ...e, detail: e.description, source: e.source as EvidenceItem["source"] })),
    shareable_indicators: wire.shareable_indicators,
    matched_alert: match ? { alert_id: match.id, title: match.title, reasons: match.reasons, possible: match.possible } : null,
    steps: wire.steps,
    model_unanswered: ["invalid_output", "failed", "timed_out"].includes(wire.model_status),
    language: wire.display_language,
    translation:
      req.language === "en"
        ? { provider: "none", status: "not_needed" }
        : { provider: translated ? "apertus" : "none", status: translated ? "translated" : "unavailable" },
    created_at: new Date().toISOString(),
    engine: "backend",
  };
}

export async function report(req: ReportRequest): Promise<ReportResponse> {
  const wire = await http<{ report_id: string; related_report_count: number; candidate_campaign_ids: string[] }>(
    "/api/v1/reports",
    { analysis_id: req.analysis_id, consent: true, consent_text_version: req.consent.consent_text_version },
  );
  return {
    report_id: wire.report_id,
    shared_indicators: [],
    related_report_count: wire.related_report_count,
    candidate_campaign_id: wire.candidate_campaign_ids[0] ?? null,
  };
}

export const reportStatus = (reportId: string, language: LanguageCode) =>
  http<ReportStatus>(`/api/v1/reports/${encodeURIComponent(reportId)}?language=${language}`);

interface WireCampaign {
  id: string;
  status: "candidate" | "held" | "approved" | "rejected";
  title: string;
  report_count: number;
  recent_reports: number;
  priority: Campaign["priority"];
  first_seen: string;
  last_seen: string;
  shared_indicators: Indicator[];
  reasons: string[];
  channels: AnalysisRequest["submission_type"][];
  draft_alert: { title: string; advice: string };
}

export async function campaigns(): Promise<CampaignListResponse> {
  const wire = await http<{ campaigns: WireCampaign[]; unclustered_reports: number }>("/api/v1/campaigns", undefined, {
    analyst: true,
  });
  return {
    unclustered_reports: wire.unclustered_reports,
    campaigns: wire.campaigns.map(({ id, status, ...rest }) => ({
      ...rest,
      campaign_id: id,
      status,
      languages: [],
    })),
  };
}

export const draftWarning = (campaignId: string) =>
  http<WarningDraft>(`/api/v1/campaigns/${encodeURIComponent(campaignId)}/draft`, {}, { analyst: true, timeout: SLOW_TIMEOUT_MS });

export const rehearse = (
  campaignId: string,
  req: { sample: string; allow_domain_lookup: boolean; warning: { title: string; advice: string } | null },
) =>
  // Several model calls, one after another.
  http<Rehearsal>(`/api/v1/campaigns/${encodeURIComponent(campaignId)}/rehearsal`, req, { analyst: true, timeout: 200_000 });

export const keyInfo = () => http<KeyInfoList>("/api/v1/key-info", undefined, { analyst: true });

export const decideKeyInfo = (indicator: string, action: "add" | "remove") =>
  http<unknown>("/api/v1/key-info/decisions", { indicator, action }, { analyst: true });

export const trends = () =>
  http<{ club: string; feeds: string[]; items: Trend[] }>("/api/v1/trends", undefined, { analyst: true });

export const addTrend = (item: { source: string; title: string; url: string; summary: string }) =>
  http<{ id: string | null }>("/api/v1/trends", item, { analyst: true });

export const refreshTrends = () =>
  http<{ added: number; failed: string[] }>("/api/v1/trends/refresh", {}, { analyst: true, timeout: SLOW_TIMEOUT_MS });

export const draftAdvisory = (id: string) =>
  http<WarningDraft>(`/api/v1/trends/${encodeURIComponent(id)}/draft`, {}, { analyst: true, timeout: SLOW_TIMEOUT_MS });

export const decideTrend = (id: string, decision: "publish" | "dismiss", alert?: { title: string; advice: string }) =>
  http<unknown>(`/api/v1/trends/${encodeURIComponent(id)}/decisions`, { decision, alert }, { analyst: true, timeout: SLOW_TIMEOUT_MS });

export const decide = (campaignId: string, req: CampaignDecisionRequest) =>
  http<unknown>(
    `/api/v1/campaigns/${encodeURIComponent(campaignId)}/decisions`,
    { decision: req.decision, reason: req.analyst_note ?? "", alert: req.alert },
    { analyst: true, timeout: SLOW_TIMEOUT_MS },
  );

interface WireAlert extends Omit<Alert, "alert_id" | "indicators"> {
  id: string;
  shared_indicators: Indicator[];
}

export async function alerts(language: LanguageCode): Promise<Alert[]> {
  const wire = await http<{ alerts: WireAlert[] }>(`/api/v1/alerts?language=${language}`);
  return wire.alerts.map((a) => ({ ...a, alert_id: a.id, indicators: a.shared_indicators }));
}
