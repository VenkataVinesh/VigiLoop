"use client";

import { useState } from "react";
import { Check, Globe, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { addTrend, dataChanged, decideTrend, draftAdvisory, refreshTrends, trends } from "@/lib/api/client";
import type { Trend } from "@/lib/api/types";
import { useApiData } from "@/lib/useApiData";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { Badge, Button, Card } from "./ui";

const inputClass =
  "w-full rounded-tcs-md border border-grey-300 bg-white px-3 py-2 text-base font-light focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]";

/** Runs one action at a time and reports its error next to the buttons that caused it. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function Item({ item }: { item: Trend }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const { busy, error, run } = useAction();
  const [draft, setDraft] = useState<{ title: string; advice: string } | null>(null);

  return (
    <li className="flex flex-col gap-2 py-4">
      <p className="font-bold">{item.title}</p>
      <p className="text-sm text-grey-600">
        {item.source} ·{" "}
        <a href={item.url} target="_blank" rel="noreferrer noopener" className="font-bold text-dark-blue underline">
          {t("alerts.readSource")}
        </a>
      </p>
      {item.summary && <p className="line-clamp-3 text-sm">{item.summary}</p>}
      {item.status === "published" ? (
        <div>
          <Badge tone="green">{t("trend.published")}</Badge>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            icon={Sparkles}
            disabled={busy}
            onClick={() => run(async () => setDraft(await draftAdvisory(item.id)))}
          >
            {t("trend.draft")}
          </Button>
          <Button
            variant="ghost"
            icon={X}
            disabled={busy}
            onClick={() =>
              run(async () => {
                await decideTrend(item.id, "dismiss");
                dataChanged();
              })
            }
          >
            {t("trend.dismiss")}
          </Button>
        </div>
      )}
      {draft && item.status === "new" && (
        <div className="flex flex-col gap-2 rounded-tcs-md bg-beige-1 p-3">
          <label className="flex flex-col gap-1 text-sm font-bold">
            {t("trend.adviceTitle")}
            <input className={inputClass} maxLength={120} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold">
            {t("trend.adviceText")}
            <textarea className={inputClass} rows={3} maxLength={500} value={draft.advice} onChange={(e) => setDraft({ ...draft, advice: e.target.value })} />
          </label>
          <div>
            <Button
              icon={Check}
              disabled={busy || draft.title.trim().length < 3 || draft.advice.trim().length < 3}
              onClick={() =>
                run(async () => {
                  await decideTrend(item.id, "publish", { title: draft.title, advice: draft.advice });
                  dataChanged();
                })
              }
            >
              {t("trend.publish")}
            </Button>
          </div>
        </div>
      )}
      <p aria-live="polite" className="text-sm text-grey-700">
        {busy && t("common.loading")}
      </p>
      {error != null && (
        <p role="alert" className="text-sm font-bold text-red">
          {errorText(error)}
        </p>
      )}
    </li>
  );
}

/** Announcements from other agencies, from which only an analyst can publish a heads-up. */
export function TrendWatch() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const { state } = useApiData(trends);
  const { busy, error, run } = useAction();
  const [outcome, setOutcome] = useState("");

  if (state.status !== "ready") return null;

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-2xl">{t("trend.title")}</h2>
      <p className="text-sm text-grey-700">{t("trend.intro", { feeds: state.data.feeds.join(", ") })}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          icon={RefreshCw}
          disabled={busy}
          onClick={() =>
            run(async () => {
              const result = await refreshTrends();
              setOutcome(
                t("trend.refreshed", { count: result.added }) +
                  (result.failed.length ? ` ${t("trend.failed", { names: result.failed.join(", ") })}` : ""),
              );
              dataChanged();
            })
          }
        >
          {t("trend.refresh")}
        </Button>
        <span aria-live="polite" className="text-sm text-grey-700">
          {busy ? t("common.loading") : outcome}
        </span>
      </div>
      {error != null && (
        <p role="alert" className="text-sm font-bold text-red">
          {errorText(error)}
        </p>
      )}

      <details>
        <summary className="cursor-pointer text-sm font-bold text-dark-blue">{t("trend.manual")}</summary>
        <form
          className="mt-2 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const field = (name: string) => String(new FormData(form).get(name) ?? "").trim();
            run(async () => {
              await addTrend({ source: field("source"), title: field("title"), url: field("url"), summary: field("summary") });
              form.reset();
              dataChanged();
            });
          }}
        >
          {(["source", "title", "url"] as const).map((name) => (
            <label key={name} className="flex flex-col gap-1 text-sm font-bold">
              {t(`trend.${{ source: "source", title: "headline", url: "link" }[name]}` as MessageKey)}
              <input name={name} required type={name === "url" ? "url" : "text"} minLength={name === "title" ? 5 : 2} className={inputClass} />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-sm font-bold">
            {t("trend.summary")}
            <textarea name="summary" rows={3} maxLength={4000} className={inputClass} />
          </label>
          <div>
            <Button type="submit" icon={Plus} disabled={busy}>
              {t("trend.add")}
            </Button>
          </div>
        </form>
      </details>

      {state.data.items.length === 0 ? (
        <p className="flex items-center gap-2 text-grey-600">
          <Globe aria-hidden className="size-4" />
          {t("trend.empty")}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-grey-200">
          {state.data.items.map((item) => (
            <Item key={item.id} item={item} />
          ))}
        </ul>
      )}
    </Card>
  );
}
