"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { BellRing, Check, Send, X } from "lucide-react";
import { dismissWatch, publishWatch, type Watch } from "@/lib/api/intel";
import { dataChanged } from "@/lib/api/client";
import { formatDateTime } from "@/lib/useApiData";
import { useI18n } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { inputClass } from "../AnalystTabs";
import { Badge, Button, Card, Notice } from "../ui";
import { topicLabel } from "./labels";

function WatchCard({ w }: { w: Watch }) {
  const { t, lang } = useI18n();
  const errorText = useErrorText();
  const [title, setTitle] = useState(w.title);
  const [advice, setAdvice] = useState(w.advice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ids = { title: useId(), advice: useId() };

  async function act(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      dataChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-grey-600">{topicLabel(t, w.topic)}</p>
          <h3 className="mt-0.5 text-xl">{w.title}</h3>
        </div>
        <Badge tone={w.status === "published" ? "green" : "blue"}>
          {t(w.status === "published" ? "intel.watch.published" : "intel.watch.prepared")}
        </Badge>
      </div>

      {w.matches_48h > 0 ? (
        <Notice tone="warning" icon={BellRing} title={t("intel.watch.arrived", { count: w.matches_48h })}>
          {t("intel.watch.matches", { total: w.matches_total, date: formatDateTime(w.last_match_at!, lang) })}
        </Notice>
      ) : (
        <p className="text-sm text-grey-700">
          {w.matches_total > 0
            ? t("intel.watch.matches", { total: w.matches_total, date: formatDateTime(w.last_match_at!, lang) })
            : t("intel.watch.noMatches")}
        </p>
      )}

      <div>
        <p className="text-sm font-bold">{t("intel.watch.words")}</p>
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {w.keywords.map((k) => (
            <li key={k}>
              <Badge tone="neutral">{k}</Badge>
            </li>
          ))}
        </ul>
      </div>

      {w.status === "prepared" ? (
        <div className="flex flex-col gap-3 rounded-tcs-lg bg-beige-1 p-4">
          <label htmlFor={ids.title} className="text-sm font-bold">
            {t("analyst.draftTitle")}
          </label>
          <input id={ids.title} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
          <label htmlFor={ids.advice} className="text-sm font-bold">
            {t("analyst.draftAdvice")}
          </label>
          <textarea id={ids.advice} value={advice} onChange={(e) => setAdvice(e.target.value)} rows={3} className={inputClass} />
          {error != null && (
            <p role="alert" className="text-sm font-bold text-red">
              {errorText(error)}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button icon={Send} disabled={busy || !title.trim() || !advice.trim()} onClick={() => act(() => publishWatch(w.id, { title, advice }))}>
              {busy ? t("intel.watch.publishing") : t("intel.watch.publish")}
            </Button>
            <Button variant="secondary" icon={X} disabled={busy} onClick={() => act(() => dismissWatch(w.id))}>
              {t("intel.watch.dismiss")}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p>{w.advice}</p>
          <Notice tone="success" icon={Check}>
            <Link href="/alerts" className="font-bold text-dark-blue underline">
              {t("intel.watch.toWarnings")}
            </Link>
          </Notice>
        </>
      )}
    </Card>
  );
}

export function Watches({ watches }: { watches: Watch[] }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="watches-title" className="flex flex-col gap-4">
      <div>
        <h2 id="watches-title" className="text-2xl">
          {t("intel.watches.title")}
        </h2>
        <p className="mt-1 max-w-3xl text-grey-700">{t("intel.watches.subtitle")}</p>
      </div>
      {watches.length === 0 ? (
        <p className="text-grey-700">{t("intel.watches.empty")}</p>
      ) : (
        watches.map((w) => <WatchCard key={w.id} w={w} />)
      )}
    </section>
  );
}
