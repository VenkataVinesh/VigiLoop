"use client";

import { BellRing, Globe, Tag, TriangleAlert, Users } from "lucide-react";
import { api } from "@/lib/api/client";
import { formatDateTime, useApiData } from "@/lib/useApiData";
import { useI18n } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { Badge, Button, Card, IconCircle, Notice } from "./ui";

export function AlertsFeed() {
  const { t, lang } = useI18n();
  const errorText = useErrorText();
  const { state, reload } = useApiData(api.alerts);

  return (
    <>
      <section className="bg-bluegrey-1">
        <div className="mx-auto flex max-w-4xl items-start gap-5 px-5 py-10">
          <IconCircle icon={BellRing} size="lg" />
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-dark-blue">{t("alerts.eyebrow")}</p>
            <h1 className="mt-1 text-4xl">{t("alerts.title")}</h1>
            <p className="mt-2 max-w-2xl text-lg">{t("alerts.subtitle")}</p>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-4xl flex-col gap-5 px-5 py-8" aria-live="polite">
        {state.status === "loading" && <p className="text-grey-600">{t("common.loading")}</p>}

        {state.status === "error" && (
          <Notice tone="danger" icon={TriangleAlert} title={t("common.errorPrefix")}>
            <p>{errorText(state.error)}</p>
            <Button variant="secondary" className="mt-2" onClick={reload}>
              {t("common.retry")}
            </Button>
          </Notice>
        )}

        {state.status === "ready" && state.data.length === 0 && (
          <Card className="text-center text-grey-700">{t("alerts.empty")}</Card>
        )}

        {state.status === "ready" &&
          state.data.map((a) => (
            <Card key={a.alert_id} className="border-l-4 border-l-red">
              <div className="flex items-start gap-4">
                <IconCircle icon={TriangleAlert} className="bg-danger-bg text-red" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-2xl">{a.title}</h2>
                  <p className="mt-2 text-lg">{a.advice}</p>

                  {a.indicators.length > 0 && (
                    <div className="mt-4">
                      <p className="text-sm font-bold text-grey-700">{t("alerts.lookFor")}</p>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {a.indicators.map((ind) => (
                          <li key={`${ind.type}:${ind.value}`}>
                            <Badge tone={ind.type === "domain" ? "red" : "neutral"}>
                              {ind.type === "domain" ? <Globe aria-hidden className="size-3.5" /> : <Tag aria-hidden className="size-3.5" />}
                              {ind.value}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-grey-600">
                    <span>{t("alerts.approvedOn", { date: formatDateTime(a.approved_at, lang) })}</span>
                    <span className="inline-flex items-center gap-1">
                      <Users aria-hidden className="size-4" />
                      {t("alerts.reports", { count: a.report_count })}
                    </span>
                    <span>{t("alerts.approvedBy", { who: a.approved_by })}</span>
                  </p>
                </div>
              </div>
            </Card>
          ))}
      </div>
    </>
  );
}
