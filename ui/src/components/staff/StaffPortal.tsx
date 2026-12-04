"use client";

import { useCallback, useId, useState } from "react";
import { Database, ExternalLink, Globe, Lock, Phone, RotateCcw, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { api, apiMode, resetDemoData, seedDemoData } from "@/lib/api/client";
import type { KeyInfo, SubmissionType } from "@/lib/api/types";
import { formatDateTime, useApiData } from "@/lib/useApiData";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { Button, cx } from "../ui";

/** Not-yet-classified first (they need a decision), then scam (negative), then official (positive). */
const ORDER = { none: 0, scam: 1, official: 2 } as const;
const rank = (i: KeyInfo) => ORDER[i.label ?? "none"];

const STYLE = {
  official: { row: "border-l-dark-green bg-success-bg/60", chip: "bg-dark-green text-white", icon: ShieldCheck },
  scam: { row: "border-l-red bg-danger-bg/60", chip: "bg-red text-white", icon: ShieldAlert },
  none: { row: "border-l-grey-300 bg-white", chip: "bg-grey-200 text-grey-800", icon: null },
} as const;

export function StaffPortal() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const fetcher = useCallback(() => api.keyInfo(), []);
  const { state, reload } = useApiData(fetcher);
  const [seeding, setSeeding] = useState(false);

  const items =
    state.status === "ready"
      ? [...state.data.items].sort(
          (a, b) =>
            rank(a) - rank(b) ||
            b.report_count - a.report_count ||
            (b.last_seen ?? "").localeCompare(a.last_seen ?? "") ||
            a.type.localeCompare(b.type),
        )
      : [];
  const count = (l: KeyInfo["label"]) => items.filter((i) => i.label === l).length;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-10">
      <header>
        <h1 className="text-3xl text-grey-900">{t("staff.title")}</h1>
        <p className="mt-1 text-grey-600">{t("staff.subtitle")}</p>
        <p className="mt-3 flex items-start gap-1.5 text-xs text-grey-600">
          <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t("staff.demoAuth")} {t("staff.privacy")}
          </span>
        </p>
      </header>

      {state.status === "ready" && (
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-bold">
          <span className="flex items-center gap-1.5 text-grey-700">
            <span aria-hidden className="size-2.5 rounded-full bg-grey-400" />
            {t("staff.summary.none", { count: count(null) })}
          </span>
          <span className="flex items-center gap-1.5 text-red">
            <span aria-hidden className="size-2.5 rounded-full bg-red" />
            {t("staff.summary.scam", { count: count("scam") })}
          </span>
          <span className="flex items-center gap-1.5 text-dark-green">
            <span aria-hidden className="size-2.5 rounded-full bg-dark-green" />
            {t("staff.summary.official", { count: count("official") })}
          </span>
        </p>
      )}

      {state.status === "loading" && <p className="text-grey-600">{t("common.loading")}</p>}
      {state.status === "error" && (
        <div className="flex flex-col items-start gap-2">
          <p className="flex items-center gap-2 font-bold text-red">
            <TriangleAlert aria-hidden className="size-5" />
            {errorText(state.error)}
          </p>
          <Button variant="secondary" onClick={reload}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {state.status === "ready" && (
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <KeyInfoRow key={i.key_id} item={i} />
          ))}
        </ul>
      )}

      {apiMode === "mock" && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-grey-200 pt-4">
          <Button
            variant="ghost"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              await seedDemoData();
              setSeeding(false);
            }}
          >
            {seeding ? t("common.loading") : t("staff.seed")}
          </Button>
          <Button variant="ghost" icon={RotateCcw} onClick={() => window.confirm(t("staff.resetConfirm")) && resetDemoData()}>
            {t("staff.reset")}
          </Button>
        </div>
      )}
    </div>
  );
}

function KeyInfoRow({ item: i }: { item: KeyInfo }) {
  const { t, lang } = useI18n();
  const errorText = useErrorText();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const noteId = useId();
  const style = STYLE[i.label ?? "none"];
  const TypeIcon = i.type === "domain" ? Globe : Phone;
  const LabelIcon = style.icon;
  const channel = (c: SubmissionType) => t(`type.${c}` as MessageKey);

  async function addScam() {
    setBusy(true);
    setError(null);
    try {
      // The list reloads itself through the demo-data change event (backend: on next refresh).
      await api.decideKeyInfo(i.key_id, { decision: "add_scam", analyst_note: note || undefined });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={cx("flex flex-col gap-2 rounded-tcs-md border border-grey-200 border-l-4 px-4 py-3", style.row)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <TypeIcon aria-label={t(`staff.type.${i.type}` as MessageKey)} className="size-4 shrink-0 text-grey-600" />
        <span className="min-w-0 break-all font-mono text-[0.95rem] font-bold text-grey-900">{i.value}</span>
        <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold", style.chip)}>
          {LabelIcon && <LabelIcon aria-hidden className="size-3.5" />}
          {t(`staff.label.${i.label ?? "none"}` as MessageKey)}
        </span>
        <span className="ml-auto text-xs font-bold text-grey-600">
          {i.report_count === 0
            ? t("staff.noReports")
            : i.report_count === 1
              ? t("staff.oneReport")
              : t("staff.reports", { count: i.report_count })}
        </span>
      </div>

      {(i.description || i.added_at || i.report_count > 0) && (
        <p className="text-sm text-grey-700">
          {i.description && (
            <>
              {i.description}
              {i.source_url && (
                <a href={i.source_url} target="_blank" rel="noreferrer" className="ml-1.5 inline-flex items-center gap-0.5 text-dark-green underline">
                  {t("staff.source")}
                  <ExternalLink aria-hidden className="size-3" />
                </a>
              )}
            </>
          )}
          {i.added_at && (
            <span className="text-red">
              {t("staff.addedOn", { date: formatDateTime(i.added_at, lang) })}
              {i.analyst_note && ` · “${i.analyst_note}”`}
            </span>
          )}
          {i.report_count > 0 && (
            <span className="block text-grey-600">
              {i.channels.map(channel).join(", ")}
              {i.languages.length > 0 && ` · ${i.languages.map((l) => l.toUpperCase()).join(", ")}`}
              {i.last_seen && ` · ${t("staff.lastSeen", { date: formatDateTime(i.last_seen, lang) })}`}
            </span>
          )}
        </p>
      )}

      {i.reports.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-bold text-dark-blue">
            {t("staff.linkedReports")} ({i.reports.length})
          </summary>
          <ul className="mt-2 flex flex-col divide-y divide-grey-200 rounded-tcs-md border border-grey-200 bg-white">
            {i.reports.map((r) => (
              <li key={r.report_id} className="flex flex-col gap-0.5 px-3 py-2">
                <p>
                  <span className="font-bold">{channel(r.submission_type)}</span>
                  {r.language !== "unknown" && ` · ${r.language.toUpperCase()}`}
                  {` · ${formatDateTime(r.created_at, lang)}`}
                  <span className="ml-2 font-mono text-xs text-grey-500">{r.report_id}</span>
                </p>
                <p className="text-grey-600">
                  {t("staff.alsoIn")}{" "}
                  {r.other_indicators.length ? (
                    <span className="font-mono">{r.other_indicators.map((o) => o.value).join(" · ")}</span>
                  ) : (
                    t("staff.nothingElse")
                  )}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}

      {i.label === null && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={noteId} className="sr-only">
            {t("staff.note")}
          </label>
          <input
            id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("staff.note")}
            className="min-w-0 flex-1 rounded-tcs-md border border-grey-300 bg-white px-3 py-1.5 text-sm focus:border-dark-blue focus:outline-none"
          />
          <Button icon={Database} disabled={busy} onClick={addScam} className="min-h-9 bg-red px-4 text-sm hover:bg-red/90">
            {busy ? t("common.loading") : t("staff.add")}
          </Button>
          {error != null && (
            <p role="alert" className="w-full text-sm font-bold text-red">
              {t("common.errorPrefix")} {errorText(error)}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
