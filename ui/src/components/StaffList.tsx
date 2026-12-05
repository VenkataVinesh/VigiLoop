"use client";

import { useState } from "react";
import { Ban, Undo2 } from "lucide-react";
import { dataChanged, decideKeyInfo, keyInfo } from "@/lib/api/client";
import type { KeyInfoItem } from "@/lib/api/types";
import { useApiData } from "@/lib/useApiData";
import { LIST_ORDERS, sortList, type ListOrder } from "@/lib/queue";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { SortSelect } from "./SortSelect";
import { Badge, Button, Card } from "./ui";

/** What members reported, ranked, with the analyst's scam list. */
export function StaffList() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const { state } = useApiData(keyInfo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [order, setOrder] = useState<ListOrder>("reports");

  async function change(item: KeyInfoItem) {
    if (!item.listed && !window.confirm(`${t("staff.confirm")}\n${item.value}`)) return;
    setBusy(true);
    setError(null);
    try {
      await decideKeyInfo(item.indicator, item.listed ? "remove" : "add");
      dataChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (state.status !== "ready") return null;
  const { items, official_domains } = state.data;

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-2xl">{t("staff.title")}</h2>
      <p className="text-sm text-grey-700">{t("staff.intro")}</p>
      {error != null && (
        <p role="alert" className="text-sm font-bold text-red">
          {errorText(error)}
        </p>
      )}
      {items.length === 0 ? (
        <p className="text-grey-600">{t("staff.empty")}</p>
      ) : (
        <>
        <SortSelect label="queue.sort" prefix="staff.by" options={LIST_ORDERS} value={order} onChange={setOrder} />
        <ul className="flex flex-col divide-y divide-grey-200">
          {sortList(items, order).map((item) => (
            <li key={item.indicator} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="break-all font-bold">{item.value}</p>
                <p className="text-sm text-grey-600">{t(`staff.${item.type}` as MessageKey)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone="blue">{t("analyst.reports", { count: item.report_count })}</Badge>
                {item.listed && <Badge tone="red">{t("staff.listed")}</Badge>}
                <Button variant="secondary" icon={item.listed ? Undo2 : Ban} disabled={busy} onClick={() => change(item)}>
                  {t(item.listed ? "staff.remove" : "staff.add")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        </>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-bold text-dark-blue">
          {t("staff.official", { count: official_domains.length })}
        </summary>
        <p className="mt-2 text-sm text-grey-700">{official_domains.join(", ")}</p>
      </details>
    </Card>
  );
}
