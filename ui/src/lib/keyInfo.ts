/**
 * Key information (link domains, phone numbers) of shared reports and the database built on it:
 * official contacts (positive samples) and analyst-confirmed scam entries (negative samples).
 * Shared by the in-browser demo backend and the server backend, so both list the same thing.
 */
import type { Indicator, KeyInfo, SubmissionType } from "@/lib/api/types";
import { type Category, corePattern, formatPhone } from "@/lib/mock/analyzer";
import { OFFICIAL_CONTACTS, keyId } from "@/lib/reference/officialContacts";

export interface KeyRef {
  id: string;
  type: "domain" | "phone";
  value: string;
}

/** The minimized fields a shared report keeps. Never message text. */
export interface SourceReport {
  report_id: string;
  submission_type: SubmissionType;
  language_hint: string;
  created_at: string;
  domains: string[];
  phones?: string[];
  pattern: Category[];
  attachment?: { kind: "screenshot" | "recording"; mime: string; name: string };
}

export interface ScamEntry {
  added_at: string;
  note?: string;
}

/** Key information of one report: its link domains and phone numbers. No wording or patterns. */
export function keyRefs(domains: string[], phones: string[] = []): KeyRef[] {
  return [
    ...domains.map((d): KeyRef => ({ id: keyId("domain", d), type: "domain", value: d })),
    ...phones.map((p): KeyRef => ({ id: keyId("phone", p), type: "phone", value: p })),
  ];
}

export const displayValue = (k: { type: "domain" | "phone"; value: string }) => (k.type === "phone" ? formatPhone(k.value) : k.value);

export const parseKeyId = (id: string): KeyRef => {
  const at = id.indexOf(":");
  return { id, type: id.slice(0, at) as "domain" | "phone", value: id.slice(at + 1) };
};

/** Request kinds (urgency excluded) that appear in at least half of the reports. */
function commonCategories(reports: SourceReport[]): Category[] {
  const counts = new Map<Category, number>();
  for (const r of reports) for (const c of corePattern(r.pattern)) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts].filter(([, n]) => n * 2 >= reports.length).map(([c]) => c);
}

/**
 * Analyst-facing list (English): every domain and phone number from shared reports, plus every database
 * entry, official (positive) and scam (negative), each with the reports it appears in.
 */
export function buildKeyInfo(reports: SourceReport[], scamDb: Record<string, ScamEntry>): KeyInfo[] {
  const byId = new Map<string, { ref: KeyRef; reports: SourceReport[] }>();
  const entry = (ref: KeyRef) => byId.get(ref.id) ?? byId.set(ref.id, { ref, reports: [] }).get(ref.id)!;

  for (const r of reports) for (const ref of keyRefs(r.domains, r.phones)) entry(ref).reports.push(r);
  for (const o of OFFICIAL_CONTACTS) entry({ id: keyId(o.type, o.value), type: o.type, value: o.value });
  for (const id of Object.keys(scamDb)) entry(parseKeyId(id));

  return [...byId.values()].map(({ ref, reports: linked }) => {
    const sorted = [...linked].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const official = OFFICIAL_CONTACTS.find((o) => keyId(o.type, o.value) === ref.id);
    const scam = scamDb[ref.id];
    return {
      key_id: ref.id,
      type: ref.type,
      value: displayValue(ref),
      label: official ? "official" : scam ? "scam" : null,
      // "UBS" rather than "UBS: UBS": name the organisation only when the description does not start with it.
      description: official
        ? official.description.toLowerCase().startsWith(official.org.toLowerCase())
          ? official.description
          : `${official.org}: ${official.description}`
        : undefined,
      source_url: official?.source_url,
      added_at: scam?.added_at,
      analyst_note: scam?.note,
      report_count: sorted.length,
      last_seen: sorted[0]?.created_at,
      channels: [...new Set(sorted.map((r) => r.submission_type))],
      request_categories: commonCategories(sorted),
      languages: [...new Set(sorted.map((r) => r.language_hint).filter((l) => l !== "unknown"))],
      reports: sorted.map((r) => ({
        report_id: r.report_id,
        submission_type: r.submission_type,
        language: r.language_hint,
        created_at: r.created_at,
        attachment: r.attachment ? { kind: r.attachment.kind, mime: r.attachment.mime } : null,
        other_indicators: keyRefs(r.domains, r.phones)
          .filter((k) => k.id !== ref.id)
          .map((k): Indicator => ({ type: k.type, value: displayValue(k) })),
      })),
    };
  });
}
