/**
 * Verdict Engine (server PoC), following the architecture:
 *
 *   text -> key info (link domains, phone numbers) -> TCS DB
 *     scam entry (negative sample)          -> suspicious ("very likely a scam")
 *     all brand-owned official contacts     -> pass, worded "no warning signs found" (never "safe")
 *     otherwise                             -> mask personal data -> LLM (Claude) -> verdict
 *   no LLM key, or the model call fails     -> the transparent rules engine (evidence-only fallback)
 *
 * Shared reports (with consent) feed the staff portal; analysts turn confirmed key info into negative
 * samples, which the DB step then matches for every later check.
 */
import { randomBytes } from "node:crypto";
import type {
  AnalysisRequest,
  AnalysisResponse,
  EvidenceItem,
  Highlight,
  KeyInfo,
  KeyInfoDecisionRequest,
  ReportResponse,
  Verdict,
} from "@/lib/api/types";
import { analyze as rulesAnalyze } from "@/lib/mock/backend";
import {
  type Category,
  EMAIL_RE,
  IBAN_RE,
  URL_RE,
  corePattern,
  domainsOf,
  extract,
  findPhones,
  flagSpans,
  isWebAddress,
  registeredDomain,
} from "@/lib/mock/analyzer";
import { engineText } from "@/lib/mock/engineText";
import { type SourceReport, buildKeyInfo, displayValue, keyRefs } from "@/lib/keyInfo";
import { OFFICIAL_KEYS, PASS_KEYS, keyId, officialEntry } from "@/lib/reference/officialContacts";
import { MODEL, assess, llmConfigured } from "./llm";
import { technicalSignals } from "./signals";
import { readDb, saveFile, writeDb } from "./store";

export class EngineError extends Error {
  constructor(
    public code: string,
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------- privacy masking (before the LLM)

/** Longest text sent to the model; longer emails are cut and the evidence says so. */
const MAX_MODEL_CHARS = 20_000;

/** Links become their domain; email addresses, account numbers, phone numbers and long numbers are masked. */
export function maskForModel(text: string): { masked: string; cut: boolean } {
  let t = text.normalize("NFC");
  t = t.replace(new RegExp(EMAIL_RE.source, "gi"), "[email]");
  t = t.replace(new RegExp(IBAN_RE.source, "g"), "[iban]");
  t = t.replace(new RegExp(URL_RE.source, "gi"), (m: string, host: string) =>
    isWebAddress(m, host) ? `[link: ${registeredDomain(host.toLowerCase())}]` : m,
  );
  for (const p of findPhones(t).reverse()) t = `${t.slice(0, p.start)}[phone]${t.slice(p.end)}`;
  t = t.replace(/\d[\d .'/-]{5,}\d/g, (m) => (m.replace(/\D/g, "").length >= 6 ? "[number]" : m));
  const cut = t.length > MAX_MODEL_CHARS;
  return { masked: cut ? t.slice(0, MAX_MODEL_CHARS) : t, cut };
}

// ---------------------------------------------------------------- analyses

/** Minimized fields kept in memory between a check and the member's decision to share it. */
interface Pending {
  submission_type: AnalysisRequest["submission_type"];
  language_hint: string;
  domains: string[];
  phones: string[];
  pattern: Category[];
  created: number;
}
const pending = new Map<string, Pending>();
const PENDING_TTL_MS = 60 * 60 * 1000;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

/** Verdict for a score on the TCS meter: below 30 no indications, otherwise suspicious. */
const verdictOf = (score: number): Verdict => (score < 30 ? "no_indicators_detected" : "suspicious");

/**
 * Sender domains from header lines ("From: … <x@domain>", also Von/De/Da/Absender). Only header lines,
 * so an address the member's own message mentions in its body is not treated as the sender.
 */
function senderDomains(text: string): string[] {
  const out = new Set<string>();
  const lines = text.split(/\r?\n/).slice(0, 16);
  for (const [n, line] of lines.slice(0, 15).entries()) {
    const m = /^\s*(from|von|de|da|absender|expéditeur|mittente)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    // In screenshots OCR often puts "Name" and "<address>" on separate lines.
    const field = new RegExp(EMAIL_RE.source, "i").test(m[2]) ? m[2] : `${m[2]} ${lines[n + 1] ?? ""}`;
    for (const e of field.matchAll(new RegExp(EMAIL_RE.source, "gi"))) {
      out.add(registeredDomain(e[0].split("@")[1].toLowerCase()));
    }
  }
  return [...out];
}

/** Result of the semantic check (Claude, or the rules without a key). */
interface Semantic {
  verdict: Verdict;
  /** Meter position; null for "can't judge yet". */
  score: number | null;
  reasons: string[];
  next_action: string;
  path: "llm" | "rules" | "rules_fallback";
  /** Phrases the model marked (only when the model ran). */
  flagged?: { quote: string; signal: string }[];
}

/** Model signals -> flag.* labels the UI shows on a red mark. */
const SIGNAL_FLAG: Record<string, string> = {
  asks_for_payment: "payment",
  asks_for_credentials: "credentials",
  urgency_or_threat: "urgency",
  impersonation: "impersonation",
  link_not_matching_sender: "linkMismatch",
  prize_or_investment: "prize",
  unusual_payment_method: "payment",
  asks_for_personal_data: "personalData",
};

/** Find a quoted phrase in the original text, tolerating case and whitespace differences. */
function locate(text: string, quote: string): { start: number; end: number } | null {
  const q = quote.trim();
  if (q.length < 3 || /\[(link|phone|email|iban|number)/i.test(q)) return null;
  const exact = text.indexOf(q);
  if (exact >= 0) return { start: exact, end: exact + q.length };
  const pattern = q.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const m = new RegExp(pattern, "iu").exec(text);
  return m ? { start: m.index, end: m.index + m[0].length } : null;
}

/**
 * Marks for the member's message. Key information (links, phone numbers, sender addresses): green when an
 * official, brand-owned contact, red when the database does not know it. Wording: the phrases the model
 * flagged (shown in yellow); without the model, the rules' keyword marks stand in.
 */
function highlights(text: string, sem: Semantic | null, senders: string[]): Highlight[] {
  const all = flagSpans(text, PASS_KEYS);
  const keyInfo: Highlight[] = all.filter((s) => ["link", "riskyLink", "phone", "official"].includes(s.kind));
  // Sender addresses: each address in the text whose domain is a sender domain.
  for (const m of text.matchAll(new RegExp(EMAIL_RE.source, "gi"))) {
    const domain = registeredDomain(m[0].split("@")[1].toLowerCase());
    if (!senders.includes(domain)) continue;
    keyInfo.push({ start: m.index, end: m.index + m[0].length, kind: PASS_KEYS.has(keyId("domain", domain)) ? "official" : "sender" });
  }
  const words: Highlight[] = sem?.flagged
    ? sem.flagged.flatMap((f) => {
        const at = locate(text, f.quote);
        return at ? [{ ...at, kind: SIGNAL_FLAG[f.signal] ?? "impersonation" }] : [];
      })
    : all.filter((s) => !keyInfo.includes(s));
  const out: Highlight[] = [];
  for (const h of [...keyInfo, ...words]) if (!out.some((o) => h.start < o.end && h.end > o.start)) out.push(h);
  return out.sort((a, b) => a.start - b.start);
}

/**
 * `semantic: false` switches the semantic check off (Claude and the rules stand-in): only the database
 * and the key-information ratio decide. For benchmarking; members always get the full check.
 */
export async function analyze(req: AnalysisRequest, opts: { semantic?: boolean } = {}): Promise<AnalysisResponse> {
  const semanticOn = opts.semantic !== false;
  if (!req.content?.trim()) throw new EngineError("bad_request", 400, "content is required");
  const T = engineText(req.language);
  // The rules engine also provides the shareable indicators and the evidence list.
  const rules = await rulesAnalyze(req);
  const ex = extract(req.content);
  const domains = domainsOf(ex);
  // Key information: link domains, phone numbers, and for emails the sender domain.
  const senders = senderDomains(req.content);
  const refs = keyRefs([...new Set([...domains, ...senders])], ex.phones);
  const db = readDb();
  const evidence: EvidenceItem[] = rules.evidence.filter((e) => e.id !== "model" && e.id !== "alerts");
  let out: AnalysisResponse = { ...rules, engine: "backend", evidence };

  // ---- 1. Key information against the TCS database
  const scamHits = refs.filter((r) => db.scam_db[r.id]);
  const vouched = refs.filter((r) => PASS_KEYS.has(r.id)); // official and brand-owned
  out.key_info_match = { official: vouched.length, total: refs.length };
  evidence.push({
    id: "database",
    label: "TCS database",
    status: refs.length ? "checked" : "not_checked",
    detail: refs.length
      ? `${refs.length} domain(s) / phone number(s): ${scamHits.length} in the scam database, ${vouched.length} official.`
      : "No link, phone number or sender to look up.",
    source: "alert_lookup",
  });

  if (scamHits.length) {
    // Negative sample: an analyst confirmed this exact domain or number as a scam. Nothing can lower this.
    const k = scamHits[0];
    const shown = displayValue(k);
    const why = k.type === "domain" ? T.t("match.knownDomain", { domains: shown }) : T.t("match.knownPhone", { phone: shown });
    out = {
      ...out,
      verdict: "suspicious",
      scam_score: 92,
      reasons: [T.t("reason.knownScam", { title: shown })],
      next_action: T.t("next.suspicious"),
      matched_alert: { alert_id: k.id, title: shown, reasons: [why] },
      engine_path: "db_scam",
      highlights: highlights(req.content, null, senders),
    };
    evidence.push({ id: "model", label: "AI reading", status: "not_checked", detail: "Not needed: the scam database already matched.", source: "model" });
  } else if (!refs.length) {
    // No key information to check: the semantic check decides, in either direction.
    const sem = semanticOn ? await semanticCheck(req, refs, new Set(senders), rules, evidence) : null;
    if (!sem) evidence.push({ id: "model", label: "AI reading", status: "not_checked", detail: "Semantic check switched off.", source: "model" });
    const verdict: Verdict = sem?.verdict ?? "uncertain";
    out = {
      ...out,
      verdict,
      scam_score: sem?.score ?? null,
      reasons: [T.t("reason.noKeyInfo"), ...(sem?.reasons ?? [])].slice(0, 4),
      next_action: sem?.next_action ?? T.t("next.uncertain"),
      matched_alert: null,
      engine_path: sem?.path ?? "key_info",
      highlights: highlights(req.content, sem, senders),
    };
  } else {
    // Base score from how much of the key information the database vouches for.
    const base = clamp(60 - (50 * vouched.length) / refs.length, 10, 60);
    const baseReason =
      vouched.length === refs.length
        ? T.t("reason.officialOnly", { orgs: [...new Set(vouched.map((r) => officialEntry(r.id)!.org))].join(", ") })
        : vouched.length === 0
          ? T.t("reason.keyNoneOfficial", { count: refs.length })
          : T.t("reason.keyPartOfficial", { matched: vouched.length, count: refs.length });

    // Semantic check: may only move the result towards "suspicious", never back.
    const sem = semanticOn ? await semanticCheck(req, refs, new Set(senders), rules, evidence) : null;
    if (!sem) evidence.push({ id: "model", label: "AI reading", status: "not_checked", detail: "Semantic check switched off.", source: "model" });
    const raised = !!sem && sem.verdict === "suspicious" && sem.score !== null && sem.score > base;
    const score = raised ? sem.score! : base;
    const verdict = verdictOf(score);
    out = {
      ...out,
      verdict,
      scam_score: score,
      reasons: [baseReason, ...(raised ? sem.reasons : [])].slice(0, 4),
      next_action: raised ? sem.next_action : verdict === "suspicious" ? T.t("next.suspicious") : T.t("next.none"),
      matched_alert: null,
      engine_path: raised ? sem.path : "key_info",
      highlights: highlights(req.content, sem, senders),
    };
  }

  // Keep only what a report may share, until the member decides.
  // The sender domain is key information too: share it with the link domains, and say so.
  const sharedDomains = [...new Set([...domains, ...senders])];
  const listed = new Set(out.shareable_indicators.filter((i) => i.type === "domain").map((i) => i.value));
  const extra = senders.filter((d) => !listed.has(d)).map((value) => ({ type: "domain" as const, value }));
  if (extra.length) {
    const at = out.shareable_indicators.findIndex((i) => i.type !== "domain" && i.type !== "phone");
    const list = [...out.shareable_indicators];
    list.splice(at < 0 ? list.length : at, 0, ...extra);
    out = { ...out, shareable_indicators: list };
  }
  const now = Date.now();
  for (const [id, p] of pending) if (now - p.created > PENDING_TTL_MS) pending.delete(id);
  pending.set(out.analysis_id, {
    submission_type: req.submission_type,
    language_hint: ex.languageHint,
    domains: sharedDomains,
    phones: ex.phones,
    pattern: corePattern(ex.categories),
    created: now,
  });
  return out;
}

/**
 * Claude reads the masked text; without a key (or if the call fails) the rules stand in. The caller
 * decides how much the answer may change: with key information it can only raise the risk.
 */
async function semanticCheck(
  req: AnalysisRequest,
  refs: ReturnType<typeof keyRefs>,
  senders: ReadonlySet<string>,
  rules: AnalysisResponse,
  evidence: EvidenceItem[],
): Promise<Semantic> {
  const fromRules = (path: Semantic["path"]): Semantic => ({
    verdict: rules.verdict,
    score: rules.scam_score ?? null,
    reasons: rules.reasons.slice(0, 2),
    next_action: rules.next_action,
    path,
  });

  if (!llmConfigured()) {
    evidence.push({ id: "model", label: "AI reading", status: "not_checked", detail: "No model key configured; the rules stood in.", source: "model" });
    return fromRules("rules");
  }
  const { masked, cut } = maskForModel(req.content);
  const keyInfo = refs.map((r) => {
    const o = officialEntry(r.id);
    const role = r.type === "phone" ? "phone number" : senders.has(r.value) ? "sender domain" : "link domain";
    const known = o
      ? o.user_content
        ? `platform of ${o.org} where anyone can publish, proves nothing`
        : `official contact of ${o.org}`
      : "not in the TCS database";
    return `${role}: ${displayValue(r)} (${known})`;
  });
  const signals = technicalSignals(req.content);
  try {
    const a = await assess({ maskedText: masked, channel: req.submission_type, language: req.language, keyInfo, technicalSignals: signals });
    evidence.push({
      id: "model",
      label: "AI reading",
      status: "checked",
      detail: `${MODEL} read the masked text${cut ? " (shortened to the first 20,000 characters)" : ""}: ${a.assessment}. Signals: ${a.signals.join(", ") || "none"}.`,
      source: "model",
    });
    const verdict: Verdict =
      a.assessment === "scam_likely" || a.assessment === "suspicious" ? "suspicious" : a.assessment === "uncertain" ? "uncertain" : "no_indicators_detected";
    const score =
      verdict === "uncertain"
        ? null
        : verdict === "no_indicators_detected"
          ? clamp(a.scam_score, 1, 29)
          : a.assessment === "scam_likely"
            ? clamp(a.scam_score, 70, 99)
            : clamp(a.scam_score, 30, 69);
    return {
      verdict,
      score,
      reasons: a.reasons.slice(0, 3),
      next_action: a.next_action,
      path: "llm",
      flagged: a.flagged.slice(0, 8).map((f) => ({ quote: f.quote.slice(0, 200), signal: f.signal })),
    };
  } catch (e) {
    console.warn("[engine] model call failed; the rules stand in", e instanceof Error ? e.message : e);
    evidence.push({ id: "model", label: "AI reading", status: "failed", detail: "The model could not be reached; the rules stood in.", source: "model" });
    return fromRules("rules_fallback");
  }
}

// ---------------------------------------------------------------- reports (community)

export function report(
  analysisId: string,
  consent: boolean,
  file?: { kind: "screenshot" | "recording"; data: Buffer; mime: string; name: string },
): ReportResponse {
  if (!consent) throw new EngineError("consent_required", 400, "Consent is required to share a report.");
  const p = pending.get(analysisId);
  if (!p) throw new EngineError("check_expired", 404, "This check has expired. Please run it again before sharing.");
  pending.delete(analysisId);

  const db = readDb();
  const stored: SourceReport = {
    report_id: `rep_${randomBytes(6).toString("hex")}`,
    submission_type: p.submission_type,
    language_hint: p.language_hint,
    created_at: new Date().toISOString(),
    domains: p.domains,
    phones: p.phones,
    pattern: p.pattern,
  };
  if (file) {
    saveFile(stored.report_id, file.data);
    stored.attachment = { kind: file.kind, mime: file.mime, name: file.name };
  }
  db.reports.push(stored);
  writeDb(db);

  // "Confirmed by multiple users": how many shared reports contain the same key information.
  const mine = new Set(keyRefs(stored.domains, stored.phones).map((k) => k.id));
  const related = db.reports.filter((r) => keyRefs(r.domains, r.phones).some((k) => mine.has(k.id))).length;
  return { report_id: stored.report_id, shared_indicators: [], related_report_count: mine.size ? related : null, candidate_campaign_id: null };
}

export function reportAttachment(reportId: string) {
  return readDb().reports.find((r) => r.report_id === reportId)?.attachment ?? null;
}

// ---------------------------------------------------------------- staff portal

export function listKeyInfo(): KeyInfo[] {
  const db = readDb();
  return buildKeyInfo(db.reports, db.scam_db);
}

export function decideKeyInfo(id: string, req: KeyInfoDecisionRequest): KeyInfo {
  if (OFFICIAL_KEYS.has(id)) throw new EngineError("official_entry", 409, "This is an official contact and cannot be marked as a scam.");
  const db = readDb();
  if (!db.reports.some((r) => keyRefs(r.domains, r.phones).some((k) => k.id === id))) {
    throw new EngineError("indicator_not_found", 404, "This information is no longer in any report.");
  }
  if (db.scam_db[id]) throw new EngineError("already_decided", 409, "This is already in the scam database.");
  if (req.decision !== "add_scam") throw new EngineError("bad_request", 400, "Unknown decision.");
  db.scam_db[id] = { added_at: new Date().toISOString(), note: req.analyst_note?.trim().slice(0, 300) || undefined };
  writeDb(db);
  return buildKeyInfo(db.reports, db.scam_db).find((i) => i.key_id === id)!;
}
