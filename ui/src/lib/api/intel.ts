/**
 * Agency trends (analyst only, backend mode). The wire format is used as is: these screens are new and
 * have no demo-mode twin.
 */
import { http } from "./backend";
import type { LanguageCode } from "./types";

export type Window = "0-3" | "3-12" | "12-24";
export type Confidence = "low" | "medium";

export interface IntelItem {
  id: string;
  title: string;
  link: string;
  published_at: string;
  date_estimated: boolean;
  source: string;
  org: string;
  country: string;
  snapshot: boolean;
  tagged_by: "rules" | "apertus";
}

export interface Trend {
  topic: string;
  kind: "scheme" | "technique";
  code: string;
  /** "technical": news for IT staff (vulnerabilities, malware, leaks), listed after member scams. */
  audience: "members" | "technical";
  count_30d: number;
  count_90d: number;
  baseline_30d: number;
  growth: number;
  /** Agency items per week, oldest first; the last entry is the current week. */
  weekly: number[];
  sources_30d: string[];
  countries_30d: string[];
  countries_90d: string[];
  nearby_countries: string[];
  consumer_share: number;
  shared_reports_90d: number;
  signals: { rising: boolean; spreading: boolean; nearby: boolean; in_switzerland: boolean };
  often_with: { channels: string[]; techniques: string[]; targets: string[] };
  latest: IntelItem[];
}

export interface HorizonEntry {
  id: string;
  kind: "nearby" | "outlook" | "seasonal" | "calendar";
  topics: string[];
  window: Window;
  starts: string | null;
  confidence: Confidence;
  data?: Record<string, unknown>;
  title?: Record<LanguageCode, string>;
  note?: Record<LanguageCode, string>;
  sources?: { title: string; link: string }[];
}

export interface Watch {
  id: string;
  topic: string;
  title: string;
  advice: string;
  keywords: string[];
  status: "prepared" | "published" | "dismissed";
  created_at: string;
  alert_id: string | null;
  matches_total: number;
  matches_48h: number;
  matches_7d: number;
  first_match_at: string | null;
  last_match_at: string | null;
}

export interface SourceStatus {
  id: string;
  name: string;
  org: string;
  country: string;
  language: string;
  kind: "consumer" | "technical" | "mixed";
  home: string;
  status: "ok" | "empty" | "failed" | "timed_out" | "never";
  fetched_at: string | null;
  fetched_items: number;
  new_items: number;
  ms: number | null;
  detail: string;
  stored_items: number;
  newest_item: string | null;
}

export interface IntelOverview {
  trends: Trend[];
  horizon: HorizonEntry[];
  watches: Watch[];
  sources: SourceStatus[];
  items: { total: number; from_snapshot: number; tagged_by_apertus: number; tagged_by_rules: number };
  last_refresh: string | null;
  snapshot: { captured_at: string | null; items: number } | null;
  tagging: { model_enabled: boolean; running: boolean; done: number; total: number; finished_at: string | null };
  refresh_hours: number;
}

export interface WatchDraft {
  title: string;
  advice: string;
  keywords: string[];
  source: "apertus" | "template";
}

const opts = { analyst: true };
const slow = { analyst: true, timeout: 90_000 };

export const intelOverview = () => http<IntelOverview>("/api/v1/intel/overview", undefined, opts);

export const intelRefresh = () => http<{ status: string }>("/api/v1/intel/refresh", {}, { analyst: true, timeout: 60_000 });

export const draftWatch = (topic: string) =>
  http<WatchDraft>(`/api/v1/intel/topics/${encodeURIComponent(topic)}/draft`, {}, slow);

export const prepareWatch = (req: { topic: string; title: string; advice: string; keywords: string[] }) =>
  http<Watch>("/api/v1/intel/watches", req, opts);

/** Publishing also translates the warning, one language after another. */
export const publishWatch = (id: string, req: { title: string; advice: string }) =>
  http<Watch & { translated_to: string[] }>(`/api/v1/intel/watches/${encodeURIComponent(id)}/publish`, req, slow);

export const dismissWatch = (id: string) => http<Watch>(`/api/v1/intel/watches/${encodeURIComponent(id)}/dismiss`, {}, opts);
