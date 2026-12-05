/**
 * VigiLoop API types — PROPOSED by the UI (Ebrima), NOT yet agreed with the backend (Venkat).
 *
 * Endpoints come from PROJECT_CONTEXT.md §E. Field names below are the UI's proposal;
 * replace them with docs/API_CONTRACT.md once it is agreed. Keep this the single place
 * where the wire format is defined so a contract change touches one file.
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

/**
 * PROPOSED (new): how a phone-call recording was turned into text. The UI server sends the recording to
 * ElevenLabs Speech-to-Text; only the resulting text (checked by the member) is in `content`.
 */
export interface AudioTranscript {
  engine: "elevenlabs";
  /** ElevenLabs model, e.g. "scribe_v2"; "demo" for a synthetic transcript without a recording. */
  model: string;
  /** transcribed · no_text: nothing recognisable · failed: transcription did not run · demo: synthetic */
  status: "transcribed" | "no_text" | "failed" | "demo";
  /** Language ElevenLabs detected (ISO 639), when transcribed. */
  language_code?: string;
  /** True if the member changed the text before checking. */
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
  /** PROPOSED: present for phone calls when a recording was added. */
  audio_transcript?: AudioTranscript;
}

export interface Highlight {
  start: number;
  end: number;
  kind: string;
}

export interface AnalysisResponse {
  analysis_id: string;
  verdict: Verdict;
  /**
   * PROPOSED (new, not yet agreed with the backend): position of the needle on the TCS scam meter,
   * 0–100. Must agree with `verdict`: no_indicators_detected < 30, suspicious ≥ 30, uncertain → null
   * ("can't judge yet": the meter shows no needle). Absent or null = the engine gives no number.
   */
  scam_score?: number | null;
  /** PROPOSED: which step of the Verdict Engine decided (server backend only). */
  engine_path?: "db_scam" | "key_info" | "llm" | "rules" | "rules_fallback";
  /**
   * PROPOSED: where to mark the member's own message, as character offsets into the text that was
   * checked. kind "official" is shown in green, every other kind in red; kind names a flag.* label.
   */
  highlights?: Highlight[];
  /** PROPOSED: how many of the message's domains / phone numbers / senders the database vouches for. */
  key_info_match?: { official: number; total: number };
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
  /** Language the reasons/next_action are written in. */
  language: LanguageCode;
  translation: TranslationInfo;
  created_at: string;
  /** "mock" = synthetic in-browser demo; "backend" = real API. */
  engine: "mock" | "backend";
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

export type CampaignStatus = "candidate" | "approved" | "rejected";

export interface Campaign {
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
  decision: "approve" | "reject";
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
  alert_id: string;
  campaign_id: string;
  title: string;
  advice: string;
  indicators: Indicator[];
  approved_at: string;
  /** In the hackathon this is a demo analyst, not an authenticated TCS user. */
  approved_by: string;
  report_count: number;
}

// ---------- GET /health ----------

export interface HealthResponse {
  status: "ok" | "degraded";
  engine: "mock" | "backend";
  /** Optional per-dependency status, e.g. { apertus: "not_checked" }. */
  dependencies?: Record<string, EvidenceStatus | "ok">;
}

// ---------- GET /api/v1/key-info  ·  POST /api/v1/key-info/{id}/decisions ----------
// PROPOSED (new, staff portal). Not yet agreed with the backend.
// Key information = concrete identifiers only (link domains, phone numbers), never wording or patterns,
// and never message text. The database holds positive samples (official TCS contacts, from TCS's own
// pages) and negative samples (scam entries added by analysts).

export type KeyInfoType = "domain" | "phone";
/** official = positive sample (verified TCS contact) · scam = negative sample. */
export type KeyInfoLabel = "official" | "scam";

export interface KeyInfoReport {
  report_id: string;
  submission_type: SubmissionType;
  /** Detected language of the reported message, or "unknown". */
  language: string;
  created_at: string;
  /** PROPOSED: the original screenshot or recording the member shared, if any (fetch it separately). */
  attachment: { kind: "screenshot" | "recording"; mime: string } | null;
  /** The other key information shared in the same report. */
  other_indicators: Indicator[];
}

export interface KeyInfo {
  /** "domain:tcs.ch", "phone:+41800140140" */
  key_id: string;
  type: KeyInfoType;
  /** Display form (phone numbers grouped for reading). */
  value: string;
  /** null = not in the database. */
  label: KeyInfoLabel | null;
  /** Official entries: what it is, and the TCS page it was taken from. */
  description?: string;
  source_url?: string;
  /** Scam entries: when an analyst added it, and their note. */
  added_at?: string;
  analyst_note?: string;
  report_count: number;
  last_seen?: string;
  channels: SubmissionType[];
  /** What the linked reports ask for, e.g. ["delivery", "payment"]: the kinds seen in at least half of them. */
  request_categories: string[];
  languages: string[];
  /** Member reports that contain it, newest first. */
  reports: KeyInfoReport[];
}

export interface KeyInfoListResponse {
  items: KeyInfo[];
}

export interface KeyInfoDecisionRequest {
  /** Add to the database as a negative sample: later checks that contain it are flagged. */
  decision: "add_scam";
  analyst_note?: string;
}
