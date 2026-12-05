"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  Check,
  ClipboardList,
  Globe,
  Info,
  Network,
  Pause,
  RefreshCw,
  ShieldUser,
  Sparkles,
  Tag,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { ApiError, api, apiMode, dataChanged, draftWarning, getAnalystToken, resetDemoData, setAnalystToken } from "@/lib/api/client";
import type { Campaign, CampaignStatus } from "@/lib/api/types";
import { formatDateTime, useApiData } from "@/lib/useApiData";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { AnalystTabs } from "./AnalystTabs";
import { Queue } from "./Queue";
import { Rehearsal } from "./Rehearsal";
import { StaffList } from "./StaffList";
import { Badge, Button, Card, IconCircle, Notice, type Tone } from "./ui";

const STATUS_TONE: Record<CampaignStatus, Tone> = { candidate: "orange", held: "blue", approved: "green", rejected: "neutral" };

const inputClass =
  "w-full rounded-tcs-md border border-grey-300 bg-white px-3 py-2 text-base font-light focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]";

function CampaignCard({ c }: { c: Campaign }) {
  const { t, lang } = useI18n();
  const [title, setTitle] = useState(c.draft_alert.title);
  const [advice, setAdvice] = useState(c.draft_alert.advice);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [draftSource, setDraftSource] = useState<"apertus" | "template" | null>(null);
  const errorText = useErrorText();
  const [error, setError] = useState<unknown>(null);
  const ids = { title: useId(), advice: useId(), note: useId() };

  /** Apertus proposes the wording; only the analyst's approval publishes anything. */
  async function draft() {
    setBusy(true);
    setError(null);
    try {
      const d = await draftWarning(c.campaign_id);
      setTitle(d.title);
      setAdvice(d.advice);
      setDraftSource(d.source);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function decide(decision: "approve" | "reject" | "hold") {
    if (decision === "approve" && (!title.trim() || !advice.trim())) {
      setError(new ApiError("approval_fields_required", "Title and advice are required."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.decide(c.campaign_id, {
        decision,
        analyst_note: note.trim() || undefined,
        alert: decision === "approve" ? { title, advice } : undefined,
      });
      // The list reloads through onDataChange.
      dataChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-4">
          <IconCircle icon={Network} className="bg-light-blue text-white" />
          <div>
            <h2 className="text-2xl">{c.title}</h2>
            <p className="text-sm text-grey-600">
              {t("analyst.seen", { first: formatDateTime(c.first_seen, lang), last: formatDateTime(c.last_seen, lang) })}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="blue">{t("analyst.reports", { count: c.report_count })}</Badge>
          {c.recent_reports !== undefined && <Badge tone="neutral">{t("queue.recent", { count: c.recent_reports })}</Badge>}
          <Badge tone={STATUS_TONE[c.status]}>{t(`analyst.status.${c.status}` as MessageKey)}</Badge>
        </div>
      </div>

      {c.priority && (
        <p className="text-sm">
          <span className="font-bold">{t("priority.score", { score: c.priority.score })} </span>
          {c.priority.at_risk === null
            ? t("priority.unrehearsed", { reports: c.priority.report_points })
            : t("priority.rehearsed", {
                reports: c.priority.report_points,
                points: c.priority.rehearsal_points,
                risk: c.priority.at_risk,
                total: c.priority.answered ?? 0,
              })}
        </p>
      )}

      <div>
        <h3 className="font-sans text-base font-bold">{t("analyst.why")}</h3>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-6">
          {c.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="mt-2 flex items-start gap-2 text-sm text-grey-600">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("analyst.caveat")}
        </p>
      </div>

      <div>
        <h3 className="font-sans text-base font-bold">{t("analyst.indicators")}</h3>
        <ul className="mt-2 flex flex-wrap gap-2">
          {c.shared_indicators.map((ind) => (
            <li key={`${ind.type}:${ind.value}`}>
              <Badge tone="neutral">
                {ind.type === "domain" ? <Globe aria-hidden className="size-3.5" /> : <Tag aria-hidden className="size-3.5" />}
                {ind.value}
              </Badge>
            </li>
          ))}
        </ul>
      </div>

      {c.status === "candidate" || c.status === "held" ? (
        <div className="flex flex-col gap-3 rounded-tcs-lg bg-beige-1 p-4">
          <h3 className="font-sans text-base font-bold">{t("analyst.draft")}</h3>
          {apiMode === "backend" && (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" icon={Sparkles} disabled={busy} onClick={draft}>
                {busy ? t("common.loading") : t("analyst.aiDraft")}
              </Button>
              <span aria-live="polite" className="text-sm text-grey-700">
                {draftSource && t(draftSource === "apertus" ? "analyst.aiDraftDone" : "analyst.aiDraftFallback")}
              </span>
            </div>
          )}
          {apiMode === "backend" && (
            <Rehearsal
              campaignId={c.campaign_id}
              draft={title === c.draft_alert.title && advice === c.draft_alert.advice ? null : { title, advice }}
              onUseWording={(w) => {
                setTitle(w.title);
                setAdvice(w.advice);
                setDraftSource(null);
              }}
            />
          )}
          <label htmlFor={ids.title} className="text-sm font-bold">
            {t("analyst.draftTitle")}
          </label>
          <input id={ids.title} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
          <label htmlFor={ids.advice} className="text-sm font-bold">
            {t("analyst.draftAdvice")}
          </label>
          <textarea id={ids.advice} value={advice} onChange={(e) => setAdvice(e.target.value)} rows={3} className={inputClass} />
          <label htmlFor={ids.note} className="text-sm font-bold">
            {t("analyst.note")}
          </label>
          <input id={ids.note} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
          {error != null && (
            <p role="alert" className="text-sm font-bold text-red">
              {errorText(error)}
            </p>
          )}
          <div className="flex flex-wrap gap-3 pt-1">
            <Button icon={Check} disabled={busy} onClick={() => decide("approve")}>
              {t("analyst.approve")}
            </Button>
            {c.status === "candidate" && (
              <Button variant="secondary" icon={Pause} disabled={busy} onClick={() => decide("hold")}>
                {t("analyst.hold")}
              </Button>
            )}
            <Button variant="secondary" icon={X} disabled={busy} onClick={() => decide("reject")}>
              {t("analyst.reject")}
            </Button>
          </div>
        </div>
      ) : c.status === "approved" ? (
        <Notice tone="success" icon={Check}>
          <Link href="/alerts" className="font-bold text-dark-blue underline">
            {t("analyst.status.approved")} → {t("nav.alerts")}
          </Link>
        </Notice>
      ) : null}
    </Card>
  );
}

export function AnalystReview() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const { state, reload } = useApiData(api.campaigns);

  return (
    <>
      <section className="bg-beige-1">
        <div className="mx-auto flex max-w-5xl items-start gap-5 px-5 py-10">
          <IconCircle icon={ClipboardList} size="lg" />
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-dark-blue">{t("analyst.eyebrow")}</p>
            <h1 className="mt-1 text-4xl">{t("analyst.title")}</h1>
            <p className="mt-2 max-w-3xl text-lg">{t("analyst.subtitle")}</p>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-5 py-8">
        {apiMode === "backend" && <AnalystTabs active="/analyst" />}
        {apiMode === "mock" && (
          <Notice tone="warning" icon={ShieldUser}>
            {t("analyst.demoAuth")}
          </Notice>
        )}

        {apiMode === "backend" && (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setAnalystToken(String(new FormData(e.currentTarget).get("token") ?? "").trim());
              reload();
            }}
          >
            <label className="flex min-w-64 flex-col gap-1 text-sm font-bold">
              {t("analyst.token")}
              <input name="token" type="password" autoComplete="off" defaultValue={getAnalystToken()} className={inputClass} />
            </label>
            <Button type="submit">{t("analyst.signIn")}</Button>
          </form>
        )}

        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" icon={RefreshCw} onClick={reload}>
            {t("analyst.refresh")}
          </Button>
          {apiMode === "mock" && (
            <Button
              variant="ghost"
              icon={Trash2}
              onClick={() => {
                if (window.confirm(t("analyst.resetConfirm"))) resetDemoData();
              }}
            >
              {t("analyst.reset")}
            </Button>
          )}
        </div>

        <div aria-live="polite" className="flex flex-col gap-5">
          {state.status === "loading" && <p className="text-grey-600">{t("common.loading")}</p>}
          {state.status === "error" && (
            <Notice tone="danger" icon={TriangleAlert} title={t("common.errorPrefix")}>
              {errorText(state.error)}
            </Notice>
          )}
          {state.status === "ready" && (
            <>
              {state.data.campaigns.length === 0 && <Card className="text-center text-grey-700">{t("analyst.empty")}</Card>}
              {state.data.campaigns.length > 0 && (
                <Queue campaigns={state.data.campaigns} canRehearse={apiMode === "backend"}>
                  {(c) => <CampaignCard key={c.campaign_id} c={c} />}
                </Queue>
              )}
              {state.data.unclustered_reports > 0 && (
                <p className="text-sm text-grey-600">{t("analyst.unclustered", { count: state.data.unclustered_reports })}</p>
              )}
              {apiMode === "backend" && <StaffList />}
            </>
          )}
        </div>
      </div>
    </>
  );
}
