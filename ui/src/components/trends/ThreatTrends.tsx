"use client";

import { useEffect, useState } from "react";
import { Archive, Radar, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { ApiError, apiMode } from "@/lib/api/client";
import { intelOverview, intelRefresh } from "@/lib/api/intel";
import { formatDateTime, useApiData } from "@/lib/useApiData";
import { useI18n } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { AnalystTabs, AnalystTokenForm } from "../AnalystTabs";
import { Button, Card, IconCircle, Notice } from "../ui";
import { Horizon } from "./Horizon";
import { Sources } from "./Sources";
import { TrendCard } from "./TrendCard";
import { Watches } from "./Watches";

function Header() {
  const { t } = useI18n();
  return (
    <section className="bg-beige-1">
      <div className="mx-auto flex max-w-6xl items-start gap-5 px-5 py-10">
        <IconCircle icon={Radar} size="lg" />
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-dark-blue">{t("analyst.eyebrow")}</p>
          <h1 className="mt-1 text-4xl">{t("intel.title")}</h1>
          <p className="mt-2 max-w-3xl text-lg">{t("intel.subtitle")}</p>
        </div>
      </div>
    </section>
  );
}

export function ThreatTrends() {
  const { t, lang } = useI18n();
  const errorText = useErrorText();
  const { state, reload } = useApiData(intelOverview);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<unknown>(null);

  // While Apertus tags new items in the background, check again every few seconds.
  const tagging = state.status === "ready" && state.data.tagging.running;
  useEffect(() => {
    if (!tagging) return;
    const timer = window.setTimeout(reload, 5000);
    return () => window.clearTimeout(timer);
  }, [tagging, state, reload]);

  async function refresh() {
    setRefreshing(true);
    setRefreshError(null);
    try {
      await intelRefresh();
      reload();
    } catch (e) {
      setRefreshError(e);
    } finally {
      setRefreshing(false);
    }
  }

  if (apiMode === "mock") {
    return (
      <>
        <Header />
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-5 py-8">
          <AnalystTabs active="/analyst/trends" />
          <Notice tone="info" icon={Radar}>
            {t("intel.demoOnly")}
          </Notice>
        </div>
      </>
    );
  }

  const needsToken = state.status === "error" && state.error instanceof ApiError && state.error.code === "analyst_token";

  return (
    <>
      <Header />
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-8">
        <AnalystTabs active="/analyst/trends" />
        {needsToken && <AnalystTokenForm onSaved={reload} />}

        <div aria-live="polite">
          {state.status === "loading" && <p className="text-grey-600">{t("common.loading")}</p>}
          {state.status === "error" && (
            <Notice tone="danger" icon={TriangleAlert} title={t("common.errorPrefix")}>
              {errorText(state.error)}
            </Notice>
          )}
        </div>

        {state.status === "ready" && (
          <>
            <Card className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  <p className="font-bold">
                    {state.data.last_refresh
                      ? t("intel.lastRefresh", { date: formatDateTime(state.data.last_refresh, lang) })
                      : t("intel.never")}
                    {" · "}
                    {t("intel.counts", { total: state.data.items.total, sources: state.data.sources.length })}
                  </p>
                  <p className="text-grey-700">
                    {state.data.refresh_hours > 0
                      ? t("intel.schedule", { hours: state.data.refresh_hours })
                      : t("intel.scheduleOff")}
                  </p>
                  <p className="text-grey-700">
                    {t("intel.taggedBy", { model: state.data.items.tagged_by_apertus, rules: state.data.items.tagged_by_rules })}
                  </p>
                </div>
                <Button variant="secondary" icon={RefreshCw} disabled={refreshing} onClick={refresh}>
                  {refreshing ? t("intel.refreshing") : t("intel.refresh")}
                </Button>
              </div>
              {state.data.tagging.running && (
                <p className="flex items-center gap-2 text-sm text-dark-blue">
                  <Sparkles aria-hidden className="size-4" />
                  {t("intel.tagging", { done: state.data.tagging.done, total: state.data.tagging.total })}
                </p>
              )}
              {!state.data.tagging.model_enabled && <p className="text-sm text-grey-600">{t("intel.taggingOff")}</p>}
              {state.data.items.from_snapshot > 0 && state.data.snapshot?.captured_at && (
                <p className="flex items-center gap-2 text-sm text-grey-700">
                  <Archive aria-hidden className="size-4" />
                  {t("intel.snapshotNote", {
                    count: state.data.items.from_snapshot,
                    date: formatDateTime(state.data.snapshot.captured_at, lang),
                  })}
                </p>
              )}
              {refreshError != null && (
                <p role="alert" className="text-sm font-bold text-red">
                  {errorText(refreshError)}
                </p>
              )}
              <p className="text-sm text-grey-600">{t("intel.untrusted")}</p>
            </Card>

            <Watches watches={state.data.watches} />

            <section aria-labelledby="trends-title" className="flex flex-col gap-4">
              <div>
                <h2 id="trends-title" className="text-2xl">
                  {t("intel.trends.title")}
                </h2>
                <p className="mt-1 max-w-3xl text-grey-700">{t("intel.trends.subtitle")}</p>
              </div>
              {state.data.trends.length === 0 ? (
                <p className="text-grey-700">{t("intel.trends.empty")}</p>
              ) : (
                <div className="grid gap-5 lg:grid-cols-2">
                  {state.data.trends.map((trend) => (
                    <TrendCard
                      key={trend.topic}
                      trend={trend}
                      prepared={state.data.watches.some((w) => w.topic === trend.topic && w.status !== "dismissed")}
                    />
                  ))}
                </div>
              )}
            </section>

            <Horizon entries={state.data.horizon} />
            <Sources sources={state.data.sources} />
          </>
        )}
      </div>
    </>
  );
}
