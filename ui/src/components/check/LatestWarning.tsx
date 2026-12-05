"use client";

import { useCallback } from "react";
import Link from "next/link";
import { BellRing, ChevronRight } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApiData } from "@/lib/useApiData";
import { useI18n } from "@/i18n/I18nProvider";

/** The newest approved warning, so members see it before a message reaches them. Silent if there is none. */
export function LatestWarning() {
  const { t, lang } = useI18n();
  const { state } = useApiData(useCallback(() => api.alerts(lang), [lang]));
  const newest = state.status === "ready" ? state.data[0] : undefined;
  if (!newest) return null;

  return (
    <Link href="/alerts" className="flex items-center gap-3 rounded-tcs-lg border-2 border-tcs-yellow bg-white px-4 py-3 no-underline">
      <BellRing aria-hidden className="size-5 shrink-0 text-grey-900" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold uppercase tracking-wider text-grey-600">{t("latest.title")}</span>
        <span className="block font-bold text-grey-900">{newest.title}</span>
        {/* Observed counts only: what members shared, and later checks the warning actually matched. */}
        <span className="block text-sm text-grey-700">
          {newest.source
            ? t("alerts.fromAgency", { name: newest.source.name })
            : t("alerts.reports", { count: newest.report_count })}
          {!!newest.checks_warned && ` · ${t("alerts.checksWarned", { count: newest.checks_warned })}`}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-grey-600" />
    </Link>
  );
}
