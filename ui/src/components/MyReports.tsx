"use client";

import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { apiMode, reportStatus } from "@/lib/api/client";
import type { ReportStatus } from "@/lib/api/types";
import { myReportIds } from "@/lib/myReports";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { Card, IconCircle } from "./ui";

/** What became of the reports shared from this browser: the reason to report again. */
export function MyReports() {
  const { t, lang } = useI18n();
  const [reports, setReports] = useState<ReportStatus[]>([]);

  useEffect(() => {
    if (apiMode !== "backend") return;
    let cancelled = false;
    // A report the service no longer knows (e.g. after a reset) is simply not listed.
    Promise.allSettled(myReportIds().map((id) => reportStatus(id, lang))).then((results) => {
      if (cancelled) return;
      const found = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      // Several reports in one published wave are shown once.
      setReports([...new Map(found.map((r) => [r.alert?.id ?? r.report_id, r])).values()]);
    });
    return () => {
      cancelled = true;
    };
  }, [lang]);

  if (!reports.length) return null;
  return (
    <Card className="bg-beige-1">
      <div className="flex items-start gap-4">
        <IconCircle icon={Megaphone} />
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl">{t("mine.title")}</h2>
          <ul className="mt-3 flex flex-col gap-3">
            {reports.map((r) => (
              <li key={r.report_id} className="rounded-tcs-md bg-white p-3">
                <p className="font-bold">{t(`mine.${r.status}` as MessageKey)}</p>
                {r.alert && <p className="text-[0.95rem]">{r.alert.title}</p>}
                <p className="text-sm text-grey-700">
                  {t("mine.related", { count: r.related_report_count })}
                  {r.status === "warning_published" && ` · ${t("alerts.checksWarned", { count: r.checks_warned })}`}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
