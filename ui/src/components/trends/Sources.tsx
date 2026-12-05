"use client";

import type { SourceStatus } from "@/lib/api/intel";
import { formatDateTime } from "@/lib/useApiData";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { Badge, Card, type Tone } from "../ui";
import { countryName, formatDay } from "./labels";

const STATUS_TONE: Record<SourceStatus["status"], Tone> = {
  ok: "green",
  empty: "neutral",
  failed: "red",
  timed_out: "orange",
  never: "neutral",
};

export function Sources({ sources }: { sources: SourceStatus[] }) {
  const { t, lang } = useI18n();
  return (
    <section aria-labelledby="sources-title" className="flex flex-col gap-4">
      <div>
        <h2 id="sources-title" className="text-2xl">
          {t("intel.sources.title")}
        </h2>
        <p className="mt-1 max-w-3xl text-grey-700">{t("intel.sources.subtitle")}</p>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-grey-100 text-grey-800">
            <tr>
              <th scope="col" className="px-4 py-2.5">{t("intel.source.col.source")}</th>
              <th scope="col" className="px-4 py-2.5">{t("intel.source.col.kind")}</th>
              <th scope="col" className="px-4 py-2.5">{t("intel.source.col.status")}</th>
              <th scope="col" className="px-4 py-2.5">{t("intel.source.col.items")}</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((s) => (
              <tr key={s.id} className="border-t border-grey-200 align-top">
                <td className="px-4 py-2.5">
                  <a href={s.home} target="_blank" rel="noopener noreferrer" className="font-bold text-dark-blue underline">
                    {s.name}
                  </a>
                  <span className="block text-grey-600">
                    {s.org} · {countryName(t, lang, s.country)}
                  </span>
                </td>
                <td className="px-4 py-2.5">{t(`intel.source.kind.${s.kind}` as MessageKey)}</td>
                <td className="px-4 py-2.5">
                  <Badge tone={STATUS_TONE[s.status]}>{t(`intel.source.status.${s.status}` as MessageKey)}</Badge>
                  {s.fetched_at && <span className="mt-1 block text-grey-600">{formatDateTime(s.fetched_at, lang)}</span>}
                  {s.detail && <span className="block text-grey-600">{s.detail}</span>}
                </td>
                <td className="px-4 py-2.5">
                  {t("intel.source.stored", { count: s.stored_items })}
                  {s.newest_item && <span className="block text-grey-600">{t("intel.source.newest", { date: formatDay(s.newest_item, lang) })}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-sm text-grey-600">{t("intel.sources.missing")}</p>
    </section>
  );
}
