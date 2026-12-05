"use client";

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import {
  AudioLines,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  ImageIcon,
  Lock,
  Mail,
  Phone,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { api, apiMode, resetDemoData, seedDemoData } from "@/lib/api/client";
import type { StoredAttachment } from "@/lib/mock/attachments";
import type { KeyInfo, KeyInfoReport, LanguageCode, SubmissionType } from "@/lib/api/types";
import { formatDateTime, useApiData } from "@/lib/useApiData";
import { LANGUAGES, useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { Dialog } from "../Dialog";
import { Button, cx } from "../ui";
import { copyRich, copyText, emailLogoSrc, warningEmail, warningEmailHtml } from "./warningEmail";

type Section = "review" | "scam" | "official";
const sectionOf = (i: KeyInfo): Section => (i.label === "scam" ? "scam" : i.label === "official" ? "official" : "review");

/** Status colours: icon in a tinted circle (TCS icon-in-circle pattern), no coloured edges. */
const TONE: Record<Section, { circle: string; dot: string; text: string }> = {
  review: { circle: "bg-bluegrey-1 text-dark-blue", dot: "bg-dark-blue", text: "text-dark-blue" },
  scam: { circle: "bg-danger-bg text-red", dot: "bg-red", text: "text-red" },
  official: { circle: "bg-success-bg text-dark-green", dot: "bg-dark-green", text: "text-dark-green" },
};

const byActivity = (a: KeyInfo, b: KeyInfo) =>
  b.report_count - a.report_count || (b.last_seen ?? "").localeCompare(a.last_seen ?? "") || a.value.localeCompare(b.value);

export function StaffPortal() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const fetcher = useCallback(() => api.keyInfo(), []);
  const { state, reload } = useApiData(fetcher);
  const [seeding, setSeeding] = useState(false);
  const [openReport, setOpenReport] = useState<{ report: KeyInfoReport; item: KeyInfo } | null>(null);
  const [emailFor, setEmailFor] = useState<KeyInfo | null>(null);

  const items = state.status === "ready" ? state.data.items : [];
  const group = (s: Section) => items.filter((i) => sectionOf(i) === s).sort(byActivity);
  const sections: Record<Section, KeyInfo[]> = { review: group("review"), scam: group("scam"), official: group("official") };
  const rowProps = { onOpenReport: (report: KeyInfoReport, item: KeyInfo) => setOpenReport({ report, item }), onEmail: setEmailFor };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10 px-5 py-12">
      <header>
        <h1 className="text-4xl text-grey-900">{t("staff.title")}</h1>
        <p className="mt-2 text-lg text-grey-600">{t("staff.subtitle")}</p>
        <p className="mt-4 flex items-start gap-1.5 text-xs text-grey-500">
          <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t("staff.demoAuth")} {t("staff.privacy")}
          </span>
        </p>
      </header>

      {state.status === "loading" && <p className="text-grey-600">{t("common.loading")}</p>}
      {state.status === "error" && (
        <div className="flex flex-col items-start gap-3">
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
        <>
          <dl className="grid grid-cols-3 gap-3">
            {(["review", "scam", "official"] as Section[]).map((s) => (
              <div key={s} className="rounded-tcs-xl bg-grey-100 px-4 py-4">
                <dt className="flex items-center gap-1.5 text-xs font-bold text-grey-600">
                  <span aria-hidden className={cx("size-2 rounded-full", TONE[s].dot)} />
                  {t(`staff.section.${s}` as MessageKey)}
                </dt>
                <dd className={cx("mt-1 font-slab text-3xl font-bold", TONE[s].text)}>{sections[s].length}</dd>
              </div>
            ))}
          </dl>

          {(["review", "scam", "official"] as Section[]).map((sec) => (
            <SectionBlock
              key={sec}
              title={t(`staff.section.${sec}` as MessageKey)}
              items={sections[sec]}
              empty={sec === "official" ? "" : t(`staff.empty.${sec}` as MessageKey)}
              defaultOpen={sec !== "official"}
              render={(i) => <KeyInfoRow key={i.key_id} item={i} {...rowProps} />}
            />
          ))}
        </>
      )}

      {apiMode === "mock" && (
        <div className="flex flex-wrap gap-2 border-t border-grey-200 pt-4">
          <Button
            variant="ghost"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              await seedDemoData();
              setSeeding(false);
            }}
            className="min-h-9 px-3 text-sm"
          >
            {seeding ? t("common.loading") : t("staff.seed")}
          </Button>
          <Button
            variant="ghost"
            icon={RotateCcw}
            onClick={() => window.confirm(t("staff.resetConfirm")) && resetDemoData()}
            className="min-h-9 px-3 text-sm"
          >
            {t("staff.reset")}
          </Button>
        </div>
      )}

      <ReportDialog open={openReport} onClose={() => setOpenReport(null)} />
      <EmailDialog item={emailFor} onClose={() => setEmailFor(null)} />
    </div>
  );
}

/** Rows per page: each row can expand to show its reports, so ten keep a page about one screen tall. */
const PAGE_SIZE = 10;

/** A collapsible, paginated section of the list. */
function SectionBlock({
  title,
  items,
  empty,
  defaultOpen,
  render,
}: {
  title: string;
  items: KeyInfo[];
  empty: string;
  defaultOpen: boolean;
  render: (item: KeyInfo) => ReactNode;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  const [page, setPage] = useState(0);
  const listId = useId();
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  // The list can shrink (an item moves to another section): stay on a page that exists.
  const current = Math.min(page, pages - 1);
  const first = current * PAGE_SIZE;
  const shown = items.slice(first, first + PAGE_SIZE);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-sans text-sm font-bold">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-grey-600 transition-colors hover:text-grey-900"
        >
          <ChevronRight aria-hidden className={cx("size-4 transition-transform duration-200", open && "rotate-90")} />
          {title}
          <span className="rounded-full bg-grey-100 px-2 py-0.5 text-xs text-grey-700">{items.length}</span>
        </button>
      </h2>
      {open && (
        <div id={listId} className="flex flex-col gap-3">
          {items.length === 0 ? (
            <p className="rounded-tcs-xl border border-dashed border-grey-300 px-5 py-6 text-center text-sm text-grey-500">{empty}</p>
          ) : (
            <ul className="divide-y divide-grey-200 overflow-hidden rounded-tcs-xl border border-grey-200 bg-white">{shown.map(render)}</ul>
          )}
          {pages > 1 && (
            <nav aria-label={t("staff.pages", { title })} className="flex items-center justify-end gap-1 text-sm text-grey-600">
              <span className="mr-2">
                {t("staff.range", { from: first + 1, to: first + shown.length, total: items.length })}
              </span>
              <button
                type="button"
                onClick={() => setPage(current - 1)}
                disabled={current === 0}
                aria-label={t("staff.prev")}
                className="inline-flex size-9 items-center justify-center rounded-full transition-colors hover:bg-grey-100 disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <ChevronLeft aria-hidden className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => setPage(current + 1)}
                disabled={current >= pages - 1}
                aria-label={t("staff.next")}
                className="inline-flex size-9 items-center justify-center rounded-full transition-colors hover:bg-grey-100 disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <ChevronRight aria-hidden className="size-5" />
              </button>
            </nav>
          )}
        </div>
      )}
    </section>
  );
}

function KeyInfoRow({
  item: i,
  onOpenReport,
  onEmail,
}: {
  item: KeyInfo;
  onOpenReport: (r: KeyInfoReport, item: KeyInfo) => void;
  onEmail: (item: KeyInfo) => void;
}) {
  const { t, lang } = useI18n();
  const errorText = useErrorText();
  const [confirming, setConfirming] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const noteId = useId();
  const section = sectionOf(i);
  const TypeIcon = i.type === "domain" ? Globe : Phone;
  const channel = (c: SubmissionType) => t(`type.${c}` as MessageKey);
  const reportsLabel =
    i.report_count === 1 ? t("staff.oneReport") : t("staff.reports", { count: i.report_count });

  async function addScam() {
    setBusy(true);
    setError(null);
    try {
      // The list reloads itself through the demo-data change event.
      await api.decideKeyInfo(i.key_id, { decision: "add_scam", analyst_note: note || undefined });
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  const meta = [
    t(`staff.type.${i.type}` as MessageKey),
    section === "official" ? (t(`official.${i.key_id}` as MessageKey) ?? i.description) : null,
    i.report_count > 0 ? i.channels.map(channel).join(", ") : null,
    i.last_seen ? t("staff.lastSeen", { date: formatDateTime(i.last_seen, lang) }) : null,
    i.added_at ? t("staff.addedOn", { date: formatDateTime(i.added_at, lang) }) : null,
  ].filter(Boolean);

  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      {/* On a phone the action drops below the value, so long domains keep their width. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className={cx("inline-flex size-10 shrink-0 items-center justify-center rounded-full", TONE[section].circle)}>
          {section === "scam" ? (
            <ShieldAlert aria-hidden className="size-5" strokeWidth={1.75} />
          ) : section === "official" ? (
            <ShieldCheck aria-hidden className="size-5" strokeWidth={1.75} />
          ) : (
            <TypeIcon aria-hidden className="size-5" strokeWidth={1.75} />
          )}
        </span>
        <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-0">
          <p className="break-all font-bold text-grey-900">{i.value}</p>
          <p className="text-sm text-grey-600">
            {meta.join(" · ")}
            {i.source_url && (
              <a
                href={i.source_url}
                target="_blank"
                rel="noreferrer"
                className="ml-1.5 inline-flex items-center gap-0.5 text-dark-blue underline-offset-2 hover:underline"
              >
                {t("staff.source")}
                <ExternalLink aria-hidden className="size-3" />
              </a>
            )}
          </p>
          {i.analyst_note && <p className="mt-0.5 text-sm text-grey-700">“{i.analyst_note}”</p>}
        </div>
        <div className="shrink-0 empty:hidden max-sm:ml-14">
          {section === "review" && !confirming && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="rounded-full border border-red/40 px-4 py-1.5 text-sm font-bold text-red transition-colors hover:bg-danger-bg"
            >
              {t("staff.markScam")}
            </button>
          )}
          {section === "scam" && (
            <button
              type="button"
              onClick={() => onEmail(i)}
              className="inline-flex items-center gap-1.5 rounded-full bg-dark-blue px-4 py-1.5 text-sm font-bold text-white transition-colors hover:bg-dark-blue-hover"
            >
              <Mail aria-hidden className="size-4" />
              {t("staff.warningEmail")}
            </button>
          )}
        </div>
      </div>

      {confirming && (
        <div className="ml-14 flex flex-wrap items-center gap-2 rounded-tcs-lg bg-danger-bg/60 p-3">
          <label htmlFor={noteId} className="sr-only">
            {t("staff.note")}
          </label>
          <input
            id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("staff.note")}
            autoFocus
            className="min-w-0 flex-1 rounded-tcs-md border border-grey-300 bg-white px-3 py-1.5 text-sm focus:border-dark-blue focus:outline-none"
          />
          <button
            type="button"
            disabled={busy}
            onClick={addScam}
            className="rounded-full bg-red px-4 py-1.5 text-sm font-bold text-white transition-colors hover:bg-red/90 disabled:opacity-60"
          >
            {busy ? t("common.loading") : t("staff.confirmScam")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirming(false)}
            className="rounded-full px-3 py-1.5 text-sm font-bold text-grey-700 hover:bg-white/70"
          >
            {t("staff.cancel")}
          </button>
          {error != null && (
            <p role="alert" className="w-full text-sm font-bold text-red">
              {t("common.errorPrefix")} {errorText(error)}
            </p>
          )}
        </div>
      )}

      {i.reports.length > 0 && (
        <div className="ml-14">
          <button
            type="button"
            aria-expanded={showReports}
            onClick={() => setShowReports((v) => !v)}
            className="inline-flex items-center gap-1 text-sm font-bold text-dark-blue"
          >
            {reportsLabel}
            <ChevronDown aria-hidden className={cx("size-4 transition-transform", showReports && "rotate-180")} />
          </button>
          {showReports && (
            <ul className="mt-2 divide-y divide-grey-200 overflow-hidden rounded-tcs-lg bg-grey-100">
              {i.reports.map((r) => {
                const FileIcon = r.attachment?.kind === "recording" ? AudioLines : r.attachment ? ImageIcon : FileText;
                return (
                  <li key={r.report_id}>
                    <button
                      type="button"
                      onClick={() => onOpenReport(r, i)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-grey-200"
                    >
                      <FileIcon aria-hidden className="size-4 shrink-0 text-grey-600" />
                      <span className="flex-1">
                        <span className="font-bold">{channel(r.submission_type)}</span>
                        {r.language !== "unknown" && ` · ${r.language.toUpperCase()}`}
                        <span className="text-grey-600"> · {formatDateTime(r.created_at, lang)}</span>
                      </span>
                      <ChevronRight aria-hidden className="size-4 text-grey-500" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

/** One member report: its original screenshot or recording, so staff can verify it. */
function ReportDialog({ open, onClose }: { open: { report: KeyInfoReport; item: KeyInfo } | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  // The shared file and a local URL to show it, for the report currently open.
  const [file, setFile] = useState<{ id: string; data: StoredAttachment | null; url: string | null } | null>(null);
  const report = open?.report;

  useEffect(() => {
    if (!report?.attachment) return;
    let cancelled = false;
    api.reportAttachment(report.report_id).then(
      (data) => {
        if (!cancelled) setFile({ id: report.report_id, data, url: data ? URL.createObjectURL(data.blob) : null });
      },
      () => !cancelled && setFile({ id: report.report_id, data: null, url: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [report]);
  // Release the previous file's URL when another report is opened or the portal closes.
  useEffect(() => () => void (file?.url && URL.revokeObjectURL(file.url)), [file]);

  const current = file && report && file.id === report.report_id ? file : null;
  const data = current?.data ?? null;
  const url = current?.url ?? null;
  const loading = !!report?.attachment && (!file || file.id !== report.report_id);
  const keyInfo = report ? [open!.item.value, ...report.other_indicators.map((o) => o.value)] : [];

  return (
    <Dialog
      open={!!report}
      onClose={onClose}
      title={t("staff.report.title")}
      subtitle={
        report &&
        [
          t(`type.${report.submission_type}` as MessageKey),
          report.language !== "unknown" ? report.language.toUpperCase() : null,
          formatDateTime(report.created_at, lang),
        ]
          .filter(Boolean)
          .join(" · ")
      }
    >
      {report && (
        <div className="flex flex-col gap-5">
          <div className="overflow-hidden rounded-tcs-lg bg-grey-100">
            {loading ? (
              <p className="px-4 py-10 text-center text-sm text-grey-600">{t("common.loading")}</p>
            ) : data && url ? (
              data.kind === "recording" ? (
                <div className="flex items-center gap-3 px-4 py-4">
                  <AudioLines aria-hidden className="size-5 shrink-0 text-grey-600" />
                  <audio controls src={url} className="h-10 min-w-0 flex-1" aria-label={t("staff.report.recording")} />
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- local blob of the shared file
                <img src={url} alt={t("staff.report.screenshot")} className="mx-auto max-h-[55vh] w-auto" />
              )
            ) : (
              <p className="px-4 py-10 text-center text-sm text-grey-600">{t("staff.report.noFile")}</p>
            )}
          </div>

          <div>
            <p className="text-xs font-bold text-grey-600">{t("staff.report.keyInfo")}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {keyInfo.map((v, n) => (
                <li
                  key={v}
                  className={cx(
                    "break-all rounded-full px-3 py-1 text-sm font-bold",
                    n === 0 ? "bg-grey-900 text-white" : "bg-grey-100 text-grey-800",
                  )}
                >
                  {v}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-grey-500">
            {t("staff.report.verify")} <span className="font-mono">{report.report_id}</span>
          </p>
        </div>
      )}
    </Dialog>
  );
}

/** Formal member warning for a confirmed scam, in the chosen language, ready to copy. Nothing is sent. */
function EmailDialog({ item, onClose }: { item: KeyInfo | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  const [mailLang, setMailLang] = useState<LanguageCode>(lang);
  const [copied, setCopied] = useState<null | "subject" | "body">(null);
  const [logo, setLogo] = useState<string | null>(null);
  const email = item ? warningEmail(item, mailLang) : null;
  const html = item && logo ? warningEmailHtml(item, mailLang, logo) : null;

  useEffect(() => {
    if (!item || logo) return;
    emailLogoSrc().then(setLogo, () => setLogo(""));
  }, [item, logo]);

  async function copy(what: "subject" | "body") {
    if (!email) return;
    const ok =
      what === "subject" ? await copyText(email.subject) : html ? await copyRich(html, email.body) : await copyText(email.body);
    if (ok) {
      setCopied(what);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 1800);
    }
  }

  return (
    <Dialog open={!!item} onClose={onClose} title={t("staff.email.title")} subtitle={item?.value}>
      {email && (
        <div className="flex flex-col gap-4">
          {/* Segmented control: email language, independent of the page language */}
          <div role="radiogroup" aria-label={t("email.language")} className="inline-flex w-fit rounded-full bg-grey-100 p-1">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                role="radio"
                aria-checked={mailLang === l.code}
                onClick={() => setMailLang(l.code)}
                className={cx(
                  "rounded-full px-3.5 py-1 text-sm font-bold transition-colors",
                  mailLang === l.code ? "bg-white text-grey-900 shadow-tcs-sm" : "text-grey-600 hover:text-grey-900",
                )}
              >
                {l.code.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-tcs-lg border border-grey-200">
            <div className="flex items-center gap-3 border-b border-grey-200 bg-grey-100/60 px-4 py-2.5">
              <span className="text-xs font-bold text-grey-600">{t("staff.email.subject")}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-bold">{email.subject}</span>
              <button
                type="button"
                onClick={() => copy("subject")}
                aria-label={t("staff.email.copySubject")}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-grey-600 hover:bg-grey-200"
              >
                {copied === "subject" ? <Check aria-hidden className="size-4 text-dark-green" /> : <Copy aria-hidden className="size-4" />}
              </button>
            </div>
            {/* Exactly what is copied: the formatted email, isolated from the page (no scripts). */}
            {html ? (
              <iframe
                title={t("staff.email.preview")}
                sandbox=""
                srcDoc={`<!doctype html><html><body style="margin:0">${html}</body></html>`}
                className="block h-[45vh] w-full bg-grey-100"
              />
            ) : (
              <pre className="max-h-[45vh] overflow-y-auto whitespace-pre-wrap px-4 py-3 font-sans text-[0.95rem] leading-relaxed text-grey-900">
                {email.body}
              </pre>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => copy("body")}
              className={cx(
                "inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-bold text-white transition-colors",
                copied === "body" ? "bg-dark-green" : "bg-dark-blue hover:bg-dark-blue-hover",
              )}
            >
              {copied === "body" ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
              <span aria-live="polite">{copied === "body" ? t("staff.email.copied") : t("staff.email.copy")}</span>
            </button>
            <p className="text-xs text-grey-500">{t("staff.email.hint")}</p>
          </div>
        </div>
      )}
    </Dialog>
  );
}
