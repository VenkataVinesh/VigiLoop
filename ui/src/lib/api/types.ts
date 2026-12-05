/**
 * VigiLoop UI types. backend.ts translates between these and the FastAPI wire format, so a contract
 * change touches these two files.
 */

export type Verdict = "suspicious" | "uncertain" | "no_indicators_detected";

/** Status of a single piece of evidence. Never invent a status that did not happen. */
export type EvidenceStatus = "observed" | "checked" | "not_checked" | "failed" | "timed_out";

export type SubmissionType =
  | "email"
  | "sms"
  | "whatsapp_paste"
  | "url"
  | "screenshot"
  | "call_description";

export type LanguageCode = "en" | "de" | "fr" | "it";

export type EvidenceSource =
  | "deterministic"
  | "alert_lookup"
  | "reputation"
  | "model"
  | "ocr"
  | "privacy";

export interface EvidenceItem {
  id: string;
  label: string;
  status: EvidenceStatus;
  /** Plain-language detail, already redacted. */
  detail: string;
  source: EvidenceSource;
}

export type IndicatorType = "url" | "domain" | "phone" | "email" | "iban" | "pattern" | "language";

export interface Indicator {
  type: IndicatorType;
  /** Display form; personal data must already be masked by the backend. */
  value: string;
}

export interface MatchedAlert {
  alert_id: string;
  title: string;
  /** Why this message matches the approved warning. */
  reasons: string[];
  /** Only the AI model judged a resemblance; no web address or wording repeated. */
  possible?: boolean;
}

/** One stage of the investigation with its measured duration (backend mode). */
export interface Step {
  id: string;
  label: string;
  status: "done" | "skipped" | "failed";
  ms: number;
}

// ---------- GET /api/v1/reports/{id} ----------

export interface ReportStatus {
  report_id: string;
  status: "waiting" | "under_review" | "warning_published" | "not_published";
  related_report_count: number;
  alert: { id: string; title: string } | null;
  /** Observed count of later checks that matched the published warning. */
  checks_warned: number;
}

// ---------- POST /api/v1/campaigns/{id}/draft ----------

export interface WarningDraft {
  title: string;
  advice: string;
  source: "apertus" | "template";
}

export interface TranslationInfo {
  /** Who produced the member-facing text in `language`. */
  provider: "apertus" | "none";
  /** "unavailable" = requested language could not be produced; text is in `language` instead. */
  status: "not_needed" | "translated" | "unavailable" | "failed";
  detail?: string;
}

// ---------- POST /api/v1/analyses ----------

/**
 * PROPOSED (new): how the text of a screenshot was obtained. Text recognition runs on the member's
 * device (Tesseract.js); the image itself is never sent, only `content`.
 */
export interface ScreenshotOcr {
  engine: "tesseract.js";
  /** read: text found · no_text: nothing readable · failed: recognition did not run */
  status: "read" | "no_text" | "failed";
  /** Mean recognition confidence, 0–100 (only when status is "read"). */
  confidence?: number;
  /** True if the member changed the recognised text before checking. */
  edited_by_member: boolean;
}

export interface AnalysisRequest {
  submission_type: SubmissionType;
  /** Text typed/pasted by the member; for screenshots, the text read on the device, as checked by the member. */
  content: string;
  /** Member's preferred language for explanations (Apertus translation on the backend). */
  language: LanguageCode;
  /** True when the member attached a screenshot. The image itself is never sent. */
  has_screenshot?: boolean;
  /** Present when has_screenshot is true and on-device text recognition was attempted. */
  screenshot_ocr?: ScreenshotOcr;
  /** Member's consent to let Apertus read a masked copy. Separate from sharing a report. */
  allow_ai?: boolean;
  /** Member's consent to send link domains to the public registration directory. */
  allow_domain_lookup?: boolean;
  /** The same message explained again (language switch): not counted twice. */
  repeat?: boolean;
}

export interface AnalysisResponse {
  analysis_id: string;
  verdict: Verdict;
  /** Why the verdict was reached — short, plain-language sentences. */
  reasons: string[];
  /** Exactly one practical next action. */
  next_action: string;
  /** What could not be checked or what limits this assessment. */
  limitations: string[];
  evidence: EvidenceItem[];
  /** Minimized indicators that WOULD be shared if the member opts in to a report. */
  shareable_indicators: Indicator[];
  matched_alert: MatchedAlert | null;
  tip?: string | null;
  steps?: Step[];
  /** Language the reasons/next_action are written in. */
  language: LanguageCode;
  translation: TranslationInfo;
  created_at: string;
  /** "mock" = synthetic in-browser demo; "backend" = real API. */
  engine: "mock" | "backend";
  /** The AI reading was allowed but gave no usable answer (backend mode). */
  model_unanswered?: boolean;
}

// ---------- POST /api/v1/reports ----------

export interface ReportRequest {
  analysis_id: string;
  consent: {
    share_minimized_report: true;
    consent_text_version: string;
  };
}

export interface ReportResponse {
  report_id: string;
  /** Exactly what was stored for the community. */
  shared_indicators: Indicator[];
  /** Observed count of reports currently grouped with this one (including it). Null if not grouped. */
  related_report_count: number | null;
  candidate_campaign_id: string | null;
}

// ---------- GET /api/v1/campaigns ----------

export type PersonaAction = "ignore" | "check" | "engage" | "comply";

/** Imagined reactions of synthetic personas: an aid to the analyst's judgement, not a measurement. */
export interface Rehearsal {
  answered: number;
  counts: Record<PersonaAction, number>;
  age_bands: { band: string; answered: number; at_risk: number }[];
  at_risk: number;
  still_at_risk: number;
  /** The same exposed group asked again without any warning; null when not run. */
  control_at_risk: number | null;
  priority: "high" | "medium" | "low";
  warning: { title: string; advice: string; source: "analyst" | "apertus" | "template" | "rewritten" } | null;
  address_findings: string[];
  published_overlap: string[];
  personas: {
    id: string;
    age_band: string;
    profile: string;
    action: PersonaAction;
    reason: string;
    after_warning: PersonaAction | null;
  }[];
  steps: { id: string; status: "done" | "skipped" | "failed"; count?: number; answered?: number; remaining?: number }[];
}

/** One address, number or account that members reported, for the staff list. */
export interface KeyInfoItem {
  indicator: string;
  type: "domain" | "phone" | "iban";
  value: string;
  report_count: number;
  first_seen: string;
  last_seen: string;
  listed: boolean;
}

export interface KeyInfoList {
  items: KeyInfoItem[];
  official_domains: string[];
}

export interface Trend {
  id: string;
  source: string;
  title: string;
  url: string;
  summary: string;
  published: string;
  status: "new" | "published";
}

export type CampaignStatus = "candidate" | "held" | "approved" | "rejected";

export interface Campaign {
  /** Backend only: reports received in the last 24 hours. */
  recent_reports?: number;
  /** Backend only: why this campaign sits where it does in the queue. */
  priority?: { score: number; report_points: number; rehearsal_points: number; at_risk: number | null; answered: number | null };
  campaign_id: string;
  status: CampaignStatus;
  title: string;
  report_count: number;
  first_seen: string;
  last_seen: string;
  shared_indicators: Indicator[];
  /** Why these reports are grouped together. */
  reasons: string[];
  channels: SubmissionType[];
  languages: string[];
  /** Pre-filled warning text the analyst can edit before approving. */
  draft_alert: { title: string; advice: string };
}

export interface CampaignListResponse {
  campaigns: Campaign[];
  /** Observed count of reports not (yet) grouped with any other report. */
  unclustered_reports: number;
}

// ---------- POST /api/v1/campaigns/{id}/decisions ----------

export interface CampaignDecisionRequest {
  decision: "approve" | "reject" | "hold";
  analyst_note?: string;
  /** Required when approving: the member-facing warning text. */
  alert?: { title: string; advice: string };
}

export interface CampaignDecisionResponse {
  campaign: Campaign;
  alert: Alert | null;
}

// ---------- GET /api/v1/alerts ----------

export interface Alert {
  /** Set for a heads-up based on another agency's announcement. */
  source?: { name: string; url: string } | null;
  alert_id: string;
  campaign_id: string;
  title: string;
  advice: string;
  indicators: Indicator[];
  approved_at: string;
  /** In the hackathon this is a demo analyst, not an authenticated TCS user. */
  approved_by: string;
  report_count: number;
  machine_translated?: boolean;
  checks_warned?: number;
  /** "agency_trend": prepared from security-agency news before reports arrived, then published by an analyst. */
  origin?: "agency_trend" | "member_reports";
}

// ---------- GET /health ----------

export interface HealthResponse {
  status: "ok" | "degraded";
  engine: "mock" | "backend";
  /** Optional per-dependency status, e.g. { apertus: "not_checked" }. */
  dependencies?: Record<string, EvidenceStatus | "ok">;
}
