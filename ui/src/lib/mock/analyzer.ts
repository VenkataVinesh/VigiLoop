/**
 * DEMO-MODE ANALYZER — runs in the browser, only when no backend URL is configured.
 *
 * This is a stand-in so the UI can be built and demoed before Venkat's backend exists.
 * It applies a few transparent keyword/URL rules. It does NOT check domain reputation,
 * call Apertus, read screenshots or verify senders — and it says so in every response.
 * The real verdict engine lives in the backend.
 */
import { TLDS } from "@/lib/reference/tlds";
export type Category = "payment" | "credentials" | "delivery" | "urgency" | "prize" | "authority";

/** Language-neutral link risk codes; the wording lives in src/i18n/engine/*.json ("risk.*"). */
export type UrlRisk =
  | { code: "ip" | "punycode" | "shortener" | "http" | "subdomains" }
  | { code: "tld"; tld: string };

// Small EN/DE/FR/IT keyword lists. Deliberately simple and visible.
const KEYWORDS: Record<Category, RegExp> = {
  payment:
    /\b(pay|paying|payment|fee|fees|charge|chf|eur|card details|credit card|twint|zahlen|bezahlen|zahlung|gebühr|gebühren|payer|paiement|frais|réglez|régler|pagare|pagamento|tassa|spese)\b|€/i,
  credentials:
    /\b(password|passcode|pin|log ?in|sign ?in|verify your (account|identity)|one-time code|otp|security code|passwort|kennwort|anmelden|mot de passe|identifiant|connectez-vous|codice|accedi)\b/i,
  delivery:
    /\b(parcel|package|delivery|deliver|shipment|courier|tracking|paket|sendung|zustellung|zustellgebühr|lieferung|colis|livraison|envoi|pacco|consegna|spedizione)\b/i,
  urgency:
    /\b(urgent|urgently|immediately|today|within 24 ?h(ours)?|last chance|final notice|expires?|suspended|blocked|sofort|dringend|heute|innert|letzte|immédiatement|dernier délai|subito|urgente|oggi|entro)\b/i,
  prize:
    /\b(won|winner|prize|lottery|reward|gift card|crypto|bitcoin|investment|guaranteed return|gewonnen|gewinn|gagné|gagnant|vinto|premio)\b/i,
  authority:
    /\b(police|customs|tax office|bank|court|polizei|zoll|steueramt|douane|dédouanement|gendarmerie|banque|polizia|dogana|banca)\b/i,
};

const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rebrand.ly", "t.ly"]);
const RISKY_TLDS = new Set(["top", "xyz", "icu", "click", "cfd", "sbs", "rest", "zip", "mov"]);

export const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+|00)?\d[\d\s\-/().]{7,}\d/g;
export const IBAN_RE = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/g;
export const URL_RE = /\b(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(\/[^\s<>"')]*)?/gi;

export interface ExtractedUrl {
  raw: string;
  host: string;
  registeredDomain: string;
  scheme: "https" | "http" | "none";
  risks: UrlRisk[];
}

export interface Extraction {
  urls: ExtractedUrl[];
  categories: Category[];
  /** Long digit sequences (phone, tracking or account numbers) that would be masked. */
  longNumbersMasked: number;
  /** Phone numbers found in the text, E.164 (e.g. +41800140140). Shared only if the member chooses to. */
  phones: string[];
  emailsMasked: number;
  ibansMasked: number;
  languageHint: "en" | "de" | "fr" | "it" | "unknown";
  charCount: number;
}

// Common two-level public suffixes (a small stand-in for the Public Suffix List): example.com.au -> 3 labels.
const TWO_LEVEL_SUFFIXES = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "net.au", "org.au", "co.nz", "co.jp", "co.kr", "co.za",
  "com.br", "com.mx", "com.ar", "com.tr", "com.cn", "com.hk", "com.sg", "com.my", "co.in", "co.id", "com.ng",
]);

export function registeredDomain(host: string): string {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return host;
  const parts = host.toLowerCase().split(".");
  return parts.slice(TWO_LEVEL_SUFFIXES.has(parts.slice(-2).join(".")) ? -3 : -2).join(".");
}

// "report.2026.pdf" or "invoice.docx" look like web addresses but are file names.
const FILE_ENDINGS = new Set(["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "png", "jpg", "jpeg", "gif", "zip", "rar", "exe", "txt", "csv", "eml", "msg", "htm", "html", "js", "svg"]);
const looksLikeFileName = (raw: string, host: string) =>
  !/^https?:\/\//i.test(raw) && FILE_ENDINGS.has(host.split(".").pop() ?? "");

/**
 * True when a URL_RE match is really a web address: an IP address, or a host whose top-level domain
 * exists (IANA list) and that is not a file name. Rejects "hans.nagelvoort", "invoice.pdf", "report.2026.docx".
 */
export function isWebAddress(raw: string, host: string): boolean {
  const h = host.toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;
  return TLDS.has(h.split(".").pop() ?? "") && !looksLikeFileName(raw, h);
}

function urlRisks(raw: string, host: string): UrlRisk[] {
  const risks: UrlRisk[] = [];
  const h = host.toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) risks.push({ code: "ip" });
  if (h.includes("xn--")) risks.push({ code: "punycode" });
  if (SHORTENERS.has(h)) risks.push({ code: "shortener" });
  const tld = h.split(".").pop() ?? "";
  if (RISKY_TLDS.has(tld)) risks.push({ code: "tld", tld });
  if (/^http:\/\//i.test(raw)) risks.push({ code: "http" });
  if (h.split(".").length > 4) risks.push({ code: "subdomains" });
  return risks;
}

function detectLanguage(text: string): Extraction["languageHint"] {
  const words = text.toLowerCase().match(/[a-zà-öø-ÿ']+/g) ?? [];
  const lists: Record<"en" | "de" | "fr" | "it", string[]> = {
    en: ["the", "your", "you", "is", "to", "and", "please", "has", "been"],
    de: ["der", "die", "das", "und", "sie", "ihr", "ihre", "bitte", "ist", "wartet"],
    fr: ["le", "les", "et", "vous", "votre", "est", "pour", "des", "en"],
    it: ["il", "che", "per", "di", "suo", "sua", "è", "della", "vostro"],
  };
  let best: Extraction["languageHint"] = "unknown";
  let bestScore = 0;
  for (const [lang, list] of Object.entries(lists) as ["en" | "de" | "fr" | "it", string[]][]) {
    const score = words.filter((w) => list.includes(w)).length;
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  return best;
}

// ---------------------------------------------------------------- phone numbers

// Swiss (+41 / 0041 / 0 + exactly 9 digits) or other international (+ or 00) numbers. One space, line
// break (screenshots wrap lines), dash, dot or slash is allowed between digits.
const SEP = "[\\s\\-./]?";
const CH_INTL_PHONE_RE = new RegExp(`(?:\\+|00)41(?:${SEP}\\d){9}`, "g");
const INTL_PHONE_RE = new RegExp(`(?:\\+|00)(?!41)[1-9](?:${SEP}\\d){7,13}`, "g");
const CH_PHONE_RE = new RegExp(`0[1-9](?:${SEP}\\d){8}`, "g");

export interface FoundPhone {
  start: number;
  end: number;
  e164: string;
}

/** Plausible phone numbers in `text`. Skips numbers glued to other digits, letters or dots (tracking numbers, IDs). */
export function findPhones(text: string): FoundPhone[] {
  const found: FoundPhone[] = [];
  for (const re of [CH_INTL_PHONE_RE, INTL_PHONE_RE, CH_PHONE_RE]) {
    for (const m of text.matchAll(new RegExp(re.source, "g"))) {
      const start = m.index;
      const end = start + m[0].length;
      const before = text[start - 1] ?? " ";
      const after = text[end] ?? " ";
      if (/[\w.+/-]/.test(before) || /\d/.test(after) || (/[.\-/]/.test(after) && /\d/.test(text[end + 1] ?? ""))) continue;
      if (found.some((f) => start < f.end && end > f.start)) continue;
      const digits = m[0].replace(/\D/g, "");
      const e164 = m[0].startsWith("+")
        ? `+${digits}`
        : m[0].startsWith("00")
          ? `+${digits.slice(2)}`
          : `+41${digits.slice(1)}`;
      if (e164.startsWith("+41") && e164.length !== 12) continue; // Swiss numbers: +41 and 9 digits
      if (e164.length < 9 || e164.length > 16) continue;
      found.push({ start, end, e164 });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** Readable form of an E.164 number: +41 800 140 140, +41 58 827 27 27, +44 7700 900412. */
export function formatPhone(e164: string): string {
  if (e164.startsWith("+41") && e164.length === 12) {
    const n = e164.slice(3);
    return /^[89]/.test(n)
      ? `+41 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`
      : `+41 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
  }
  if (e164.startsWith("+44") && e164.length === 13) return `+44 ${e164.slice(3, 7)} ${e164.slice(7)}`;
  const cc = ["1", "7"].includes(e164[1]) ? 1 : 2;
  const rest = e164.slice(1 + cc).match(/\d{1,3}/g) ?? [];
  // Never end on a lone digit: "956 660 512 8" -> "956 660 5128".
  if (rest.length > 1 && rest[rest.length - 1].length === 1) rest.splice(-2, 2, rest[rest.length - 2] + rest[rest.length - 1]);
  return `${e164.slice(0, 1 + cc)} ${rest.join(" ")}`;
}

export function extract(content: string): Extraction {
  const text = content.normalize("NFC");
  const emails = text.match(EMAIL_RE) ?? [];
  const withoutEmails = text.replace(EMAIL_RE, " ");
  const ibans = withoutEmails.match(IBAN_RE) ?? [];
  const withoutIbans = withoutEmails.replace(IBAN_RE, " ");

  const urls: ExtractedUrl[] = [];
  const seen = new Set<string>();
  for (const m of withoutIbans.matchAll(URL_RE)) {
    const raw = m[0];
    const host = m[1].toLowerCase();
    // Skip things like "CHF 2.95" (no letters in TLD are matched anyway), file names and duplicates.
    if (seen.has(raw.toLowerCase()) || !isWebAddress(raw, host)) continue;
    seen.add(raw.toLowerCase());
    urls.push({
      raw,
      host,
      registeredDomain: registeredDomain(host),
      scheme: /^https:\/\//i.test(raw) ? "https" : /^http:\/\//i.test(raw) ? "http" : "none",
      risks: urlRisks(raw, host),
    });
  }

  const withoutUrls = withoutIbans.replace(URL_RE, " ");
  const phones = (withoutUrls.match(PHONE_RE) ?? []).filter((p) => p.replace(/\D/g, "").length >= 9);

  const categories = (Object.keys(KEYWORDS) as Category[]).filter((c) => KEYWORDS[c].test(withoutUrls));

  return {
    urls,
    categories,
    longNumbersMasked: phones.length,
    phones: [...new Set(findPhones(text).map((p) => p.e164))],
    emailsMasked: emails.length,
    ibansMasked: ibans.length,
    languageHint: detectLanguage(text),
    charCount: text.trim().length,
  };
}

/** Categories that describe *what is asked* (urgency is pressure, not content). */
export function corePattern(categories: Category[]): Category[] {
  return categories.filter((c) => c !== "urgency").sort();
}

export function domainsOf(ex: Extraction): string[] {
  return [...new Set(ex.urls.map((u) => u.registeredDomain))];
}

// ---------------------------------------------------------------- highlighting

export type FlagKind = Category | "link" | "riskyLink" | "phone" | "official";

export interface FlagSpan {
  start: number;
  end: number;
  kind: FlagKind;
}

/**
 * Where the warning signs are in `text`, using the same rules as `extract()`, so the member can see
 * exactly which words, links and numbers were flagged. Links and numbers whose key id is in
 * `officialKeys` (e.g. "domain:tcs.ch") are marked "official" instead. Runs in the browser only.
 */
export function flagSpans(text: string, officialKeys: ReadonlySet<string> = new Set()): FlagSpan[] {
  const spans: FlagSpan[] = [];
  const emails = [...text.matchAll(new RegExp(EMAIL_RE.source, "gi"))].map((m) => [m.index, m.index + m[0].length]);
  const free = (s: number, e: number) => !emails.some(([a, b]) => s < b && e > a) && !spans.some((x) => s < x.end && e > x.start);

  for (const p of findPhones(text)) {
    if (!free(p.start, p.end)) continue;
    spans.push({ start: p.start, end: p.end, kind: officialKeys.has(`phone:${p.e164}`) ? "official" : "phone" });
  }
  for (const m of text.matchAll(new RegExp(URL_RE.source, "gi"))) {
    const start = m.index;
    const end = start + m[0].length;
    if (!free(start, end) || !isWebAddress(m[0], m[1])) continue;
    const host = m[1].toLowerCase();
    spans.push({
      start,
      end,
      kind: officialKeys.has(`domain:${registeredDomain(host)}`) ? "official" : urlRisks(m[0], host).length ? "riskyLink" : "link",
    });
  }
  for (const c of Object.keys(KEYWORDS) as Category[]) {
    if (c === "delivery") continue; // context, not a warning sign on its own
    for (const m of text.matchAll(new RegExp(KEYWORDS[c].source, "gi"))) {
      const start = m.index;
      const end = start + m[0].length;
      if (!m[0].trim() || !free(start, end)) continue;
      spans.push({ start, end, kind: c });
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}
