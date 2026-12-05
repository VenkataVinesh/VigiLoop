"use client";

import { useState, type ReactNode } from "react";
import { Users } from "lucide-react";
import { dataChanged, rehearse } from "@/lib/api/client";
import type { Campaign } from "@/lib/api/types";
import { QUEUE_ORDERS, isOpen, sortQueue, type QueueOrder } from "@/lib/queue";
import { useI18n } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { SortSelect } from "./SortSelect";
import { Button } from "./ui";

/** The staff queue: pick the order, and rehearse every open campaign that has no rehearsal yet. */
export function Queue({
  campaigns,
  canRehearse,
  children,
}: {
  campaigns: Campaign[];
  canRehearse: boolean;
  children: (campaign: Campaign) => ReactNode;
}) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [order, setOrder] = useState<QueueOrder>("priority");
  const [openOnly, setOpenOnly] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<unknown>(null);

  const waiting = campaigns.filter((c) => isOpen(c) && c.priority?.at_risk == null);
  const shown = sortQueue(openOnly ? campaigns.filter(isOpen) : campaigns, order);

  /** One after another: the model endpoint rejects bursts. Stops at the first failure. */
  async function rehearseWaiting() {
    const ids = waiting.map((c) => c.campaign_id);
    setError(null);
    try {
      for (const [done, id] of ids.entries()) {
        setProgress({ done, total: ids.length });
        await rehearse(id, { sample: "", allow_domain_lookup: false, warning: null });
        dataChanged();
      }
    } catch (e) {
      setError(e);
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <SortSelect label="queue.sort" prefix="queue.by" options={QUEUE_ORDERS} value={order} onChange={setOrder} />
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} className="size-4" />
          {t("queue.openOnly")}
        </label>
        {canRehearse && (waiting.length > 0 || progress) && (
          <Button variant="secondary" icon={Users} disabled={progress !== null} onClick={rehearseWaiting}>
            {progress
              ? t("queue.rehearsing", { n: progress.done + 1, total: progress.total })
              : t("queue.rehearseAll", { count: waiting.length })}
          </Button>
        )}
      </div>
      {error != null && (
        <p role="alert" className="text-sm font-bold text-red">
          {errorText(error)}
        </p>
      )}
      {shown.map(children)}
    </>
  );
}
