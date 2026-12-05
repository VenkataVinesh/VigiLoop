"use client";

import { CalendarClock, ExternalLink, Info } from "lucide-react";
import type { HorizonEntry, Window } from "@/lib/api/intel";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { Badge, Card } from "../ui";
import { countryName, formatDay, formatMonth, formatNumber, listFormat, topicLabel } from "./labels";

const WINDOWS: Window[] = ["0-3", "3-12", "12-24"];

function Basis({ entry }: { entry: HorizonEntry }) {
  const { t, lang } = useI18n();
  const d = (entry.data ?? {}) as Record<string, unknown>;
  switch (entry.kind) {
    case "nearby":
      return t("intel.horizon.nearby", {
        count: Number(d.count_30d),
        countries: listFormat(lang, (d.countries as string[]).map((c) => countryName(t, lang, c))),
      });
    case "outlook":
      return t("intel.horizon.outlook", { count: Number(d.reports), sources: (d.sources as string[]).join(", ") });
    case "seasonal":
      return t("intel.horizon.seasonal", {
        count: Number(d.peak_count),
        month: formatMonth(String(d.peak_month), lang),
        average: formatNumber(lang, Number(d.monthly_average)),
      });
    default:
      return entry.note?.[lang] ?? entry.note?.en ?? "";
  }
}

function EntryRow({ entry }: { entry: HorizonEntry }) {
  const { t, lang } = useI18n();
  const heading =
    entry.kind === "calendar" && entry.title
      ? entry.title[lang] ?? entry.title.en
      : entry.topics.map((topic) => topicLabel(t, topic)).join(" · ");
  return (
    <li className="flex flex-col gap-1.5 border-t border-grey-200 py-3 first:border-t-0">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral">{t(`intel.horizon.kind.${entry.kind}` as MessageKey)}</Badge>
        <Badge tone={entry.confidence === "medium" ? "blue" : "neutral"}>
          {t(`intel.horizon.confidence.${entry.confidence}` as MessageKey)}
        </Badge>
        <span className="text-sm text-grey-600">
          {entry.starts ? t("intel.horizon.starts", { date: formatDay(entry.starts, lang) }) : entry.kind === "calendar" ? t("intel.horizon.dateUnknown") : ""}
        </span>
      </div>
      <p className="font-bold">{heading}</p>
      {entry.kind === "calendar" && (
        <p className="text-sm text-grey-700">{entry.topics.map((topic) => topicLabel(t, topic)).join(" · ")}</p>
      )}
      <p className="text-sm">
        <Basis entry={entry} />
      </p>
      {!!entry.sources?.length && (
        <ul className="flex flex-col gap-0.5 text-sm">
          {entry.sources.map((s) => (
            <li key={s.link}>
              <a href={s.link} target="_blank" rel="noopener noreferrer nofollow" className="text-dark-blue underline">
                {s.title}
                <ExternalLink aria-hidden className="ml-1 inline size-3.5" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function Horizon({ entries }: { entries: HorizonEntry[] }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="horizon-title" className="flex flex-col gap-4">
      <div>
        <h2 id="horizon-title" className="text-2xl">
          {t("intel.horizon.title")}
        </h2>
        <p className="mt-1 flex max-w-3xl items-start gap-2 text-grey-700">
          <Info aria-hidden className="mt-1 size-4 shrink-0" />
          {t("intel.horizon.subtitle")}
        </p>
      </div>
      {entries.length === 0 && <p className="text-grey-700">{t("intel.horizon.empty")}</p>}
      <div className="grid gap-4 lg:grid-cols-3">
        {WINDOWS.map((w) => {
          const list = entries.filter((e) => e.window === w);
          return (
            <Card key={w} className="p-5">
              <h3 className="flex items-center gap-2 font-sans text-lg font-bold">
                <CalendarClock aria-hidden className="size-5 text-dark-blue" />
                {t(`intel.horizon.window.${w}` as MessageKey)}
              </h3>
              {list.length === 0 ? (
                <p className="mt-2 text-sm text-grey-600">{t("intel.horizon.empty")}</p>
              ) : (
                <ul className="mt-1">
                  {list.map((e) => (
                    <EntryRow key={e.id} entry={e} />
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
