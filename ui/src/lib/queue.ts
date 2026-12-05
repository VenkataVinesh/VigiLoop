import type { Campaign, KeyInfoItem } from "@/lib/api/types";

export const QUEUE_ORDERS = ["priority", "reports", "recent", "newest", "waiting", "exposure"] as const;
export type QueueOrder = (typeof QUEUE_ORDERS)[number];

export const LIST_ORDERS = ["reports", "newest", "listed"] as const;
export type ListOrder = (typeof LIST_ORDERS)[number];

export const isOpen = (c: Campaign) => c.status === "candidate" || c.status === "held";

const score = (c: Campaign) => c.priority?.score ?? c.report_count;
/** Share of synthetic members at risk; campaigns without a rehearsal come last. */
const exposure = (c: Campaign) => (c.priority?.answered ? (c.priority.at_risk ?? 0) / c.priority.answered : -1);
const time = (iso: string) => Date.parse(iso) || 0;

const compare: Record<QueueOrder, (a: Campaign, b: Campaign) => number> = {
  priority: () => 0,
  reports: (a, b) => b.report_count - a.report_count,
  recent: (a, b) => (b.recent_reports ?? 0) - (a.recent_reports ?? 0),
  newest: (a, b) => time(b.last_seen) - time(a.last_seen),
  waiting: (a, b) => time(a.first_seen) - time(b.first_seen),
  exposure: (a, b) => exposure(b) - exposure(a),
};

/** Open work always comes first; the chosen order applies within it, with the priority score breaking ties. */
export function sortQueue(campaigns: Campaign[], order: QueueOrder): Campaign[] {
  return [...campaigns].sort(
    (a, b) => Number(isOpen(b)) - Number(isOpen(a)) || compare[order](a, b) || score(b) - score(a),
  );
}

export function sortList(items: KeyInfoItem[], order: ListOrder): KeyInfoItem[] {
  return [...items].sort(
    (a, b) =>
      (order === "newest" ? time(b.last_seen) - time(a.last_seen) : 0) ||
      (order === "listed" ? Number(b.listed) - Number(a.listed) : 0) ||
      b.report_count - a.report_count,
  );
}
