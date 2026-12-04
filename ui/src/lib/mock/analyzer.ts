/**
 * DEMO-MODE ANALYZER — runs in the browser, only when no backend URL is configured.
 *
 * This is a stand-in so the UI can be built and demoed before Venkat's backend exists.
 * It applies a few transparent keyword/URL rules. It does NOT check domain reputation,
 * call Apertus, read screenshots or verify senders — and it says so in every response.
 * The real verdict engine lives in the backend.
 */
export type Category = "payment" | "credentials" | "delivery" | "urgency" | "prize" | "authority";

/** Language-neutral link risk codes; the wording lives in src/i18n/engine/*.json ("risk.*"). */
export type UrlRisk =
  | { code: "ip" | "punycode" | "shortener" | "http" | "subdomains" }
  | { code: "tld"; tld: string };

// Small EN/DE/FR/IT keyword lists. Deliberately simple and visible.
const KEYWORDS: Record<Category, RegExp> = {
  payment:
    /\b(pay|paying|payment|fee|fees|charge|chf|eur|card details|credit card|twint|zahlen|bezahlen|zahlung|gebühr|gebühren|payer|paiement|frais|réglez|régler|pagare|pagamento|tassa|spese|send (me )?(some )?money|geld (schicken|senden|überweisen)|de l'argent|soldi)\b|€/i,
  credentials:
    /\b(password|passcode|pin|log ?in|sign ?in|verify your (account|identity)|one-time code|otp|security code|passwort|kennwort|anmelden|mot de passe|identifiant|connectez-vous|codice|accedi)\b/i,
  delivery:
    /\b(parcel|package|delivery|deliver|shipment|courier|tracking|paket|sendung|zustellung|zustellgebühr|lieferung|colis|livraison|envoi|pacco|consegna|spedizione)\b/i,
  urgency:
    /\b(urgent|urgently|immediately|today|within 24 ?h(ours)?|last chance|final notice|expires?|suspended|blocked|sofort|dringend|heute|innert|letzte|immédiatement|dernier délai|subito|urgente|oggi|entro|my new (phone )?number|neue (handy)?nummer|nouveau numéro|nuovo numero)\b/i,
  prize:
    /\b(won|winner|prize|lottery|reward|gift card|crypto|bitcoin|investment|guaranteed return|free gift|kostenlos|gratis|cadeau|regalo|in omaggio|gewonnen|gewinn|gagné|gagnant|vinto|premio)\b/i,
  authority:
    /\b(police|customs|tax office|bank|court|polizei|zoll|steueramt|douane|dédouanement|gendarmerie|banque|polizia|dogana|banca)\b/i,
};

const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rebrand.ly", "t.ly"]);
const RISKY_TLDS = new Set(["top", "xyz", "icu", "click", "cfd", "sbs", "rest", "zip", "mov"]);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+|00)?\d[\d\s\-/().]{7,}\d/g;
const IBAN_RE = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/g;
const URL_RE = /\b(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(\/[^\s<>"')]*)?/gi;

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
  emailsMasked: number;
  ibansMasked: number;
  languageHint: "en" | "de" | "fr" | "it" | "unknown";
  charCount: number;
}

function registeredDomain(host: string): string {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return host;
  const parts = host.toLowerCase().split(".");
  return parts.slice(-2).join(".");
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
    // Skip things like "CHF 2.95" (no letters in TLD are matched anyway) and duplicates.
    if (seen.has(raw.toLowerCase())) continue;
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

export type FlagKind = Category | "link" | "riskyLink";

export interface FlagSpan {
  start: number;
  end: number;
  kind: FlagKind;
}

/**
 * Where the warning signs are in `text`, using the same rules as `extract()`, so the member can see
 * exactly which words and links were flagged. Runs on the member's own text, in the browser only.
 */
export function flagSpans(text: string): FlagSpan[] {
  const spans: FlagSpan[] = [];
  const emails = [...text.matchAll(new RegExp(EMAIL_RE.source, "gi"))].map((m) => [m.index, m.index + m[0].length]);
  const inEmail = (s: number, e: number) => emails.some(([a, b]) => s < b && e > a);

  for (const m of text.matchAll(new RegExp(URL_RE.source, "gi"))) {
    const start = m.index;
    const end = start + m[0].length;
    if (inEmail(start, end)) continue;
    spans.push({ start, end, kind: urlRisks(m[0], m[1].toLowerCase()).length ? "riskyLink" : "link" });
  }
  for (const c of Object.keys(KEYWORDS) as Category[]) {
    if (c === "delivery") continue; // context, not a warning sign on its own
    for (const m of text.matchAll(new RegExp(KEYWORDS[c].source, "gi"))) {
      const start = m.index;
      const end = start + m[0].length;
      if (!m[0].trim() || spans.some((s) => start < s.end && end > s.start)) continue;
      spans.push({ start, end, kind: c });
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}
