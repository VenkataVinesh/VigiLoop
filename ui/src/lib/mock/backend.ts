/**
 * DEMO-MODE BACKEND — implements the proposed /api/v1 contract in the browser (localStorage).
 *
 * Privacy: the raw message text is NEVER stored. Only the minimized fields a report shares
 * (link domains, phone numbers, request pattern, language) are kept, and only after the member opts in.
 * Analyses are kept in memory only (lost on reload), so a report must follow its analysis.
 *
 * Grouping here is a simple, explainable rule (same link domain, or ≥2 shared request
 * categories). It is a placeholder for William's correlation logic, not a replacement.
 */
import type {
  Alert,
  AnalysisRequest,
  AnalysisResponse,
  Campaign,
  CampaignDecisionRequest,
  CampaignListResponse,
  CampaignDecisionResponse,
  EvidenceItem,
  HealthResponse,
  Indicator,
  KeyInfo,
  KeyInfoDecisionRequest,
  KeyInfoListResponse,
  MatchedAlert,
  ReportRequest,
  ReportResponse,
  ScreenshotOcr,
  SubmissionType,
  Verdict,
} from "@/lib/api/types";
import { ApiError } from "@/lib/api/errors";
import { TCS_OFFICIAL, TCS_OFFICIAL_KEYS, keyId } from "@/lib/reference/tcsOfficial";
import { type Category, corePattern, domainsOf, extract, formatPhone, type UrlRisk } from "./analyzer";
import { type EngineKey, type EngineText, engineText, englishText } from "./engineText";

const STORAGE_KEY = "vigiloop.demo.v1";
const CHANGE_EVENT = "vigiloop-demo-change";

interface StoredReport {
  report_id: string;
  analysis_id: string;
  submission_type: SubmissionType;
  language_hint: string;
  domains: string[];
  /** E.164; absent in reports saved before phone numbers were shared. */
  phones?: string[];
  pattern: Category[];
  shared_indicators: Indicator[];
  created_at: string;
}

interface StoredAlert extends Alert {
  match: { domains: string[]; pattern: Category[] };
}

interface StoredDecision {
  decision: "approve" | "reject";
  decided_at: string;
  note?: string;
}

/** An analyst-added negative sample. Positive samples (official TCS contacts) come from lib/reference. */
interface StoredScamEntry {
  added_at: string;
  note?: string;
}

interface DemoState {
  version: 1;
  reports: StoredReport[];
  decisions: Record<string, StoredDecision>;
  alerts: StoredAlert[];
  /** Scam database (negative samples), keyed by key id: "domain:example.com", "phone:+447700900412". */
  scam_db: Record<string, StoredScamEntry>;
}

/** Minimized analysis results kept in memory so the member can opt in to a report. */
interface PendingAnalysis {
  submission_type: SubmissionType;
  language_hint: string;
  domains: string[];
  phones: string[];
  pattern: Category[];
  shareable_indicators: Indicator[];
}
const pending = new Map<string, PendingAnalysis>();

const emptyState = (): DemoState => ({ version: 1, reports: [], decisions: {}, alerts: [], scam_db: {} });

function load(): DemoState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as DemoState;
    if (parsed.version !== 1) return emptyState();
    parsed.scam_db ??= {}; // data saved before the staff portal existed
    return parsed;
  } catch {
    return emptyState();
  }
}

function save(state: DemoState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Subscribe to demo-data changes (same tab and other tabs). Returns an unsubscribe fn. */
export function onDemoDataChange(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && cb();
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function resetDemoData() {
  pending.clear();
  save(emptyState());
}

const id = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
const now = () => new Date().toISOString();
/** Short pause so loading states are visible. Not reported as a measured latency anywhere. */
const pause = () => new Promise((r) => setTimeout(r, 350));

function intersect<T>(a: T[], b: T[]): T[] {
  return a.filter((x) => b.includes(x));
}

// ---------------------------------------------------------------- localized text helpers

const catLabel = (T: EngineText, c: Category) => T.t(`cat.${c}` as EngineKey);
const patternText = (T: EngineText, cats: Category[]) => cats.map((c) => catLabel(T, c)).join(" + ");
const riskText = (T: EngineText, r: UrlRisk) =>
  r.code === "tld" ? T.t("risk.tld", { tld: r.tld }) : T.t(`risk.${r.code}` as EngineKey);

function patternIndicator(T: EngineText, categories: Category[]): Indicator | null {
  const core = corePattern(categories);
  return core.length ? { type: "pattern", value: T.t("share.pattern", { categories: patternText(T, core) }) } : null;
}

// ---------------------------------------------------------------- alerts lookup

function matchAlert(
  T: EngineText,
  domains: string[],
  pattern: Category[],
  hasContact: boolean,
  alerts: StoredAlert[],
): MatchedAlert | null {
  for (const alert of alerts) {
    const reasons: string[] = [];
    const sharedDomains = intersect(domains, alert.match.domains);
    if (sharedDomains.length) reasons.push(T.t("match.domain", { domains: sharedDomains.join(", ") }));
    const alertCore = corePattern(alert.match.pattern);
    if (hasContact && alertCore.length >= 2 && alertCore.every((c) => pattern.includes(c))) {
      reasons.push(T.t("match.pattern", { pattern: patternText(T, alertCore) }));
    }
    // The alert title is the analyst's own wording and is shown as written.
    if (reasons.length) return { alert_id: alert.alert_id, title: alert.title, reasons };
  }
  return null;
}

// ---------------------------------------------------------------- key information + scam database

interface KeyRef {
  id: string;
  type: "domain" | "phone";
  value: string;
}

/** Key information of one report: its link domains and phone numbers. No wording or patterns. */
function keyRefs(domains: string[], phones: string[] = []): KeyRef[] {
  return [
    ...domains.map((d): KeyRef => ({ id: keyId("domain", d), type: "domain", value: d })),
    ...phones.map((p): KeyRef => ({ id: keyId("phone", p), type: "phone", value: p })),
  ];
}

const displayValue = (k: { type: "domain" | "phone"; value: string }) => (k.type === "phone" ? formatPhone(k.value) : k.value);

/** Does this message contain a domain or phone number that an analyst put in the scam database? */
function matchKnownScam(T: EngineText, domains: string[], phones: string[], state: DemoState): MatchedAlert | null {
  for (const k of keyRefs(domains, phones)) {
    if (!state.scam_db[k.id]) continue;
    const shown = displayValue(k);
    const reason = k.type === "domain" ? T.t("match.knownDomain", { domains: shown }) : T.t("match.knownPhone", { phone: shown });
    return { alert_id: k.id, title: shown, reasons: [reason] };
  }
  return null;
}

// ---------------------------------------------------------------- analyses

/** How the screenshot's text was obtained, as reported by the member's device. */
function ocrEvidence(T: EngineText, ocr: ScreenshotOcr | undefined): EvidenceItem {
  const base = { id: "ocr", label: T.t("ev.ocr.label"), source: "ocr" as const };
  switch (ocr?.status) {
    case "read":
      return {
        ...base,
        status: "checked",
        detail: T.t(ocr.edited_by_member ? "ev.ocr.readEdited" : "ev.ocr.read", { confidence: ocr.confidence ?? "?" }),
      };
    case "no_text":
      return { ...base, status: "failed", detail: T.t("ev.ocr.noText") };
    case "failed":
      return { ...base, status: "failed", detail: T.t("ev.ocr.failed") };
    default:
      return { ...base, status: "not_checked", detail: T.t("ev.ocr.detail") };
  }
}

export async function analyze(req: AnalysisRequest): Promise<AnalysisResponse> {
  await pause();
  const T = engineText(req.language);
  const state = load();
  const ex = extract(req.content);
  const domains = domainsOf(ex);
  const cats = ex.categories;
  const has = (c: Category) => cats.includes(c);
  const hasLink = ex.urls.length > 0;
  const hasContact = hasLink || ex.longNumbersMasked > 0 || ex.phones.length > 0;
  const riskyUrls = ex.urls.filter((u) => u.risks.length > 0);
  const known = matchKnownScam(T, domains, ex.phones, state);
  const matched = matchAlert(T, domains, corePattern(cats), hasContact, state.alerts) ?? known;

  // ---- verdict policy (transparent, evidence-limited; independent of language) ----
  const reasons: string[] = [];
  let verdict: Verdict;
  const asksMoneyOrSecrets = has("payment") || has("credentials");

  if (matched) {
    verdict = "suspicious";
    reasons.push(T.t(matched === known ? "reason.knownScam" : "reason.matchedAlert", { title: matched.title }));
  } else if (asksMoneyOrSecrets && hasContact) {
    verdict = "suspicious";
  } else if (has("urgency") && asksMoneyOrSecrets) {
    verdict = "suspicious";
  } else if (riskyUrls.length > 0 || asksMoneyOrSecrets || has("prize") || (has("authority") && hasContact)) {
    verdict = "uncertain";
  } else if (ex.charCount < 15) {
    verdict = "uncertain";
    reasons.push(T.t("reason.littleText"));
  } else {
    verdict = "no_indicators_detected";
  }

  if (has("payment")) reasons.push(T.t("reason.payment"));
  if (has("credentials")) reasons.push(T.t("reason.credentials"));
  if (has("urgency")) reasons.push(T.t("reason.urgency"));
  if (has("prize")) reasons.push(T.t("reason.prize"));
  if (has("authority")) reasons.push(T.t("reason.authority"));
  if (has("delivery") && has("payment")) reasons.push(T.t("reason.parcelFee"));
  for (const u of riskyUrls) {
    reasons.push(T.t("reason.riskyUrl", { host: u.host, risks: u.risks.map((r) => riskText(T, r)).join(` ${T.t("join.and")} `) }));
  }
  if (verdict === "no_indicators_detected") reasons.push(T.t("reason.none"));

  // ---- scam meter (PROPOSED field): a transparent sum of the same observed signals ----
  const signalPoints =
    (matched ? 45 : 0) +
    (has("credentials") ? 25 : 0) +
    (has("payment") ? 20 : 0) +
    (has("urgency") ? 10 : 0) +
    (has("prize") ? 10 : 0) +
    (has("authority") ? 5 : 0) +
    Math.min(riskyUrls.length * 10, 20) +
    (asksMoneyOrSecrets && hasContact ? 10 : 0);
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
  const scam_score =
    verdict === "uncertain"
      ? null // "can't judge yet": no needle
      : verdict === "suspicious"
        ? clamp(signalPoints, 31, 97)
        : clamp(5 + signalPoints + (hasLink ? 10 : 0) + (has("delivery") ? 5 : 0), 3, 29);

  const next_action =
    verdict === "suspicious" && has("credentials")
      ? T.t("next.credentials")
      : verdict === "suspicious"
        ? T.t("next.suspicious")
        : verdict === "uncertain"
          ? T.t("next.uncertain")
          : T.t("next.none");

  // ---- evidence (every line says what actually happened) ----
  const evidence: EvidenceItem[] = [
    {
      id: "links",
      label: T.t("ev.links.label"),
      status: hasLink ? "observed" : "checked",
      detail: hasLink ? T.t("ev.links.found", { count: ex.urls.length, domains: domains.join(", ") }) : T.t("ev.links.none"),
      source: "deterministic",
    },
    {
      id: "link_patterns",
      label: T.t("ev.linkRisks.label"),
      status: !hasLink ? "not_checked" : riskyUrls.length ? "observed" : "checked",
      detail: !hasLink
        ? T.t("ev.linkRisks.noLinks")
        : riskyUrls.length
          ? riskyUrls.map((u) => `${u.host}: ${u.risks.map((r) => riskText(T, r)).join("; ")}`).join(" · ")
          : T.t("ev.linkRisks.clean"),
      source: "deterministic",
    },
    ...(["payment", "credentials", "urgency", "authority", "prize"] as Category[]).map(
      (c): EvidenceItem => ({
        id: `kw_${c}`,
        label: T.t("ev.keyword.label", { category: catLabel(T, c) }),
        status: has(c) ? "observed" : "checked",
        detail: has(c) ? T.t("ev.keyword.found") : T.t("ev.keyword.notFound"),
        source: "deterministic",
      }),
    ),
    {
      id: "alerts",
      label: T.t("ev.alerts.label"),
      status: "checked",
      detail: matched ? T.t("ev.alerts.match", { title: matched.title }) : T.t("ev.alerts.noMatch", { count: state.alerts.length }),
      source: "alert_lookup",
    },
    {
      id: "reputation",
      label: T.t("ev.reputation.label"),
      status: "not_checked",
      detail: T.t("ev.reputation.detail"),
      source: "reputation",
    },
    {
      id: "model",
      label: T.t("ev.model.label"),
      status: "not_checked",
      detail: T.t("ev.model.detail"),
      source: "model",
    },
    ...(req.has_screenshot ? [ocrEvidence(T, req.screenshot_ocr)] : []),
    {
      id: "privacy",
      label: T.t("ev.privacy.label"),
      status: "checked",
      detail:
        ex.emailsMasked + ex.longNumbersMasked + ex.ibansMasked > 0
          ? T.t("ev.privacy.removed", { emails: ex.emailsMasked, numbers: ex.longNumbersMasked, ibans: ex.ibansMasked })
          : T.t("ev.privacy.none"),
      source: "privacy",
    },
  ];

  // Items already shown as "not_checked" evidence are not repeated here.
  const limitations = [T.t("lim.sender"), T.t("lim.keywords")];
  if (req.screenshot_ocr?.status === "read") limitations.push(T.t("lim.screenshot"));

  // Shown to the member before consent, so it uses their language too.
  const shareable: Indicator[] = [
    ...domains.map((d): Indicator => ({ type: "domain", value: d })),
    ...ex.phones.map((p): Indicator => ({ type: "phone", value: formatPhone(p) })),
  ];
  const pat = patternIndicator(T, cats);
  if (pat) shareable.push(pat);
  if (ex.languageHint !== "unknown") shareable.push({ type: "language", value: T.t(`lang.${ex.languageHint}` as EngineKey) });

  const analysis_id = id("ana");
  pending.set(analysis_id, {
    submission_type: req.submission_type,
    language_hint: ex.languageHint,
    domains,
    phones: ex.phones,
    pattern: corePattern(cats),
    shareable_indicators: shareable,
  });

  return {
    analysis_id,
    verdict,
    scam_score,
    reasons,
    next_action,
    limitations,
    evidence,
    shareable_indicators: shareable,
    matched_alert: matched,
    language: T.lang,
    translation:
      req.language === "en"
        ? { provider: "none", status: "not_needed" }
        : T.lang === req.language
          ? { provider: "apertus", status: "translated", detail: T.t("translation.demo") }
          : { provider: "none", status: "unavailable", detail: "No Apertus translation has been generated for this language yet." },
    created_at: now(),
    engine: "mock",
  };
}

// ---------------------------------------------------------------- reports + grouping

function related(a: StoredReport, b: StoredReport): boolean {
  if (intersect(a.domains, b.domains).length > 0) return true;
  return intersect(a.pattern, b.pattern).length >= 2;
}

/** Union-find style grouping of reports into clusters (≥2 reports = candidate campaign). */
function clusters(reports: StoredReport[]): StoredReport[][] {
  const sorted = [...reports].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const groups: StoredReport[][] = [];
  for (const r of sorted) {
    const hits = groups.filter((g) => g.some((x) => related(x, r)));
    if (hits.length === 0) {
      groups.push([r]);
    } else {
      const merged = [...hits.flat(), r];
      for (const h of hits) groups.splice(groups.indexOf(h), 1);
      groups.push(merged.sort((a, b) => a.created_at.localeCompare(b.created_at)));
    }
  }
  return groups;
}

const CHANNEL_LABEL: Record<SubmissionType, string> = {
  email: "Email",
  sms: "SMS",
  whatsapp_paste: "WhatsApp",
  url: "Link",
  screenshot: "Screenshot",
  call_description: "Phone call",
};

/** Analyst-facing: written in English (the analyst view has no language parameter yet). */
function toCampaign(group: StoredReport[], state: DemoState): Campaign {
  const campaign_id = `cmp_${group[0].report_id.slice(4)}`;
  const n = group.length;
  const reasons: string[] = [];

  const domainCounts = new Map<string, number>();
  group.forEach((r) => r.domains.forEach((d) => domainCounts.set(d, (domainCounts.get(d) ?? 0) + 1)));
  const sharedDomains = [...domainCounts].filter(([, c]) => c >= 2);
  for (const [d, c] of sharedDomains) reasons.push(`${c} of ${n} reports link to the same website: ${d}`);

  const common = group.map((r) => r.pattern).reduce((acc, p) => intersect(acc, p));
  if (common.length) reasons.push(`All ${n} reports mention ${patternText(englishText, common)}`);

  const channels = [...new Set(group.map((r) => r.submission_type))];
  if (channels.length > 1) reasons.push(`Arrived through ${channels.length} channels: ${channels.map((c) => CHANNEL_LABEL[c]).join(", ")}`);

  const languages = [...new Set(group.map((r) => r.language_hint).filter((l) => l !== "unknown"))];
  if (languages.length > 1) reasons.push(`Written in ${languages.length} languages: ${languages.map((l) => l.toUpperCase()).join(", ")}`);

  const indicators: Indicator[] = sharedDomains.map(([d]) => ({ type: "domain", value: d }));
  const pat = patternIndicator(englishText, common);
  if (pat) indicators.push(pat);
  // Domains seen only once still help members recognise the wave.
  for (const [d, c] of domainCounts) if (c < 2) indicators.push({ type: "domain", value: d });

  const isParcelFee = common.includes("delivery") && common.includes("payment");
  const draft_alert = isParcelFee
    ? {
        title: "Fake parcel messages asking for a small fee",
        advice:
          "Do not click the link or pay. If you are expecting a parcel, check it in the carrier's official app or on a website you type in yourself.",
      }
    : {
        title: `Messages asking for ${common.map((c) => catLabel(englishText, c)).join(" and ") || "action"}`,
        advice: "Do not click links, call back or pay. Contact the organisation through a channel you already know.",
      };

  const decision = state.decisions[campaign_id];
  return {
    campaign_id,
    status: decision ? (decision.decision === "approve" ? "approved" : "rejected") : "candidate",
    title: draft_alert.title,
    report_count: n,
    first_seen: group[0].created_at,
    last_seen: group[n - 1].created_at,
    shared_indicators: indicators,
    reasons,
    channels,
    languages,
    draft_alert,
  };
}

export async function report(req: ReportRequest): Promise<ReportResponse> {
  await pause();
  if (!req.consent?.share_minimized_report) throw new ApiError("consent_required", "Consent is required to share a report.");
  const a = pending.get(req.analysis_id);
  if (!a) throw new ApiError("check_expired", "This check has expired. Please run it again before sharing.");

  const state = load();
  const stored: StoredReport = {
    report_id: id("rep"),
    analysis_id: req.analysis_id,
    submission_type: a.submission_type,
    language_hint: a.language_hint,
    domains: a.domains,
    phones: a.phones,
    pattern: a.pattern,
    shared_indicators: a.shareable_indicators,
    created_at: now(),
  };
  state.reports.push(stored);

  // Keep approved alerts' report counts in step with their (growing) clusters.
  const groups = clusters(state.reports);
  const mine = groups.find((g) => g.some((r) => r.report_id === stored.report_id))!;
  const campaign = mine.length >= 2 ? toCampaign(mine, state) : null;
  if (campaign) {
    const alert = state.alerts.find((x) => x.campaign_id === campaign.campaign_id);
    if (alert) alert.report_count = campaign.report_count;
  }
  save(state);
  pending.delete(req.analysis_id);

  return {
    report_id: stored.report_id,
    shared_indicators: stored.shared_indicators,
    related_report_count: campaign ? campaign.report_count : null,
    candidate_campaign_id: campaign ? campaign.campaign_id : null,
  };
}

// ---------------------------------------------------------------- campaigns + alerts

export async function listCampaigns(): Promise<CampaignListResponse> {
  await pause();
  const state = load();
  const groups = clusters(state.reports);
  const campaigns = groups.filter((g) => g.length >= 2).map((g) => toCampaign(g, state));
  campaigns.sort((a, b) => b.last_seen.localeCompare(a.last_seen));
  return { campaigns, unclustered_reports: groups.filter((g) => g.length < 2).length };
}

export async function decide(campaignId: string, req: CampaignDecisionRequest): Promise<CampaignDecisionResponse> {
  await pause();
  const state = load();
  const group = clusters(state.reports).find((g) => g.length >= 2 && toCampaign(g, state).campaign_id === campaignId);
  if (!group) throw new ApiError("campaign_not_found", "Campaign not found.");
  if (state.decisions[campaignId]) throw new ApiError("already_decided", "This campaign has already been decided.");
  if (req.decision === "approve" && (!req.alert?.title.trim() || !req.alert?.advice.trim())) {
    throw new ApiError("approval_fields_required", "A warning title and advice are required to approve.");
  }

  state.decisions[campaignId] = { decision: req.decision, decided_at: now(), note: req.analyst_note };
  const campaign = toCampaign(group, state);

  let alert: StoredAlert | null = null;
  if (req.decision === "approve" && req.alert) {
    alert = {
      alert_id: id("alr"),
      campaign_id: campaignId,
      title: req.alert.title.trim(),
      advice: req.alert.advice.trim(),
      indicators: campaign.shared_indicators,
      approved_at: now(),
      approved_by: "Demo analyst (no login)",
      report_count: campaign.report_count,
      match: {
        domains: [...new Set(group.flatMap((r) => r.domains))],
        pattern: group.map((r) => r.pattern).reduce((acc, p) => intersect(acc, p)),
      },
    };
    state.alerts.push(alert);
  }
  save(state);
  return { campaign, alert: alert ? stripMatch(alert) : null };
}

function stripMatch(a: StoredAlert): Alert {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { match, ...rest } = a;
  return rest;
}

export async function listAlerts(): Promise<Alert[]> {
  await pause();
  return load()
    .alerts.map(stripMatch)
    .sort((a, b) => b.approved_at.localeCompare(a.approved_at));
}

// ---------------------------------------------------------------- staff portal: key information

/**
 * Analyst-facing (English). Every domain and phone number from shared reports, plus every database entry:
 * official TCS contacts (positive samples) and analyst-added scam entries (negative samples).
 */
export async function listKeyInfo(): Promise<KeyInfoListResponse> {
  await pause();
  const state = load();
  const byId = new Map<string, { ref: KeyRef; reports: StoredReport[] }>();
  const entry = (ref: KeyRef) => byId.get(ref.id) ?? byId.set(ref.id, { ref, reports: [] }).get(ref.id)!;

  for (const r of state.reports) for (const ref of keyRefs(r.domains, r.phones)) entry(ref).reports.push(r);
  for (const o of TCS_OFFICIAL) entry({ id: keyId(o.type, o.value), type: o.type, value: o.value });
  for (const id of Object.keys(state.scam_db)) {
    const [type, value] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)] as ["domain" | "phone", string];
    entry({ id, type, value });
  }

  const items: KeyInfo[] = [...byId.values()].map(({ ref, reports }) => {
    const sorted = [...reports].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const official = TCS_OFFICIAL.find((o) => keyId(o.type, o.value) === ref.id);
    const scam = state.scam_db[ref.id];
    return {
      key_id: ref.id,
      type: ref.type,
      value: displayValue(ref),
      label: official ? "official" : scam ? "scam" : null,
      description: official?.description,
      source_url: official?.source_url,
      added_at: scam?.added_at,
      analyst_note: scam?.note,
      report_count: sorted.length,
      last_seen: sorted[0]?.created_at,
      channels: [...new Set(sorted.map((r) => r.submission_type))],
      languages: [...new Set(sorted.map((r) => r.language_hint).filter((l) => l !== "unknown"))],
      reports: sorted.map((r) => ({
        report_id: r.report_id,
        submission_type: r.submission_type,
        language: r.language_hint,
        created_at: r.created_at,
        other_indicators: keyRefs(r.domains, r.phones)
          .filter((k) => k.id !== ref.id)
          .map((k): Indicator => ({ type: k.type, value: displayValue(k) })),
      })),
    };
  });
  return { items };
}

export async function decideKeyInfo(keyIdToAdd: string, req: KeyInfoDecisionRequest): Promise<KeyInfo> {
  await pause();
  const state = load();
  if (TCS_OFFICIAL_KEYS.has(keyIdToAdd)) {
    throw new ApiError("official_entry", "This is an official TCS contact and cannot be marked as a scam.");
  }
  if (!state.reports.some((r) => keyRefs(r.domains, r.phones).some((k) => k.id === keyIdToAdd))) {
    throw new ApiError("indicator_not_found", "This information is no longer in any report.");
  }
  if (state.scam_db[keyIdToAdd]) throw new ApiError("already_decided", "This is already in the scam database.");
  if (req.decision === "add_scam") {
    state.scam_db[keyIdToAdd] = { added_at: now(), note: req.analyst_note?.trim() || undefined };
  }
  save(state);
  const { items } = await listKeyInfo();
  return items.find((i) => i.key_id === keyIdToAdd)!;
}

export async function health(): Promise<HealthResponse> {
  return {
    status: "ok",
    engine: "mock",
    dependencies: { reputation: "not_checked", apertus: "not_checked", ocr: "not_checked" },
  };
}

/**
 * Demo only: share the synthetic examples as if members had checked and reported them, so the staff
 * portal has something to show. Goes through the same analyze → report path as a member would.
 */
export async function seedDemoReports(examples: { content: string; type: SubmissionType }[]) {
  for (const ex of examples) {
    const a = await analyze({ submission_type: ex.type, content: ex.content, language: "en" });
    await report({ analysis_id: a.analysis_id, consent: { share_minimized_report: true, consent_text_version: "demo-seed" } });
  }
}
