"use client";

import { useId, useState } from "react";
import { ExternalLink, FileWarning, Sparkles, X } from "lucide-react";
import { draftWatch, prepareWatch, type Trend } from "@/lib/api/intel";
import { dataChanged } from "@/lib/api/client";
import { useI18n } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { inputClass } from "../AnalystTabs";
import { Badge, Button, Card } from "../ui";
import { countryName, formatDay, formatNumber, tagLabel, topicLabel } from "./labels";
import { WeeklyBars } from "./WeeklyBars";

function PrepareForm({ topic, onClose }: { topic: string; onClose: () => void }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [title, setTitle] = useState("");
  const [advice, setAdvice] = useState("");
  const [words, setWords] = useState("");
  const [source, setSource] = useState<"apertus" | "template" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [needWords, setNeedWords] = useState(false);
  const ids = { title: useId(), advice: useId(), words: useId(), hint: useId() };

  async function draft() {
    setBusy(true);
    setError(null);
    try {
      const d = await draftWatch(topic);
      setTitle(d.title);
      setAdvice(d.advice);
      setWords(d.keywords.join(", "));
      setSource(d.source);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const keywords = words.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
    if (keywords.length < 2 || !title.trim() || !advice.trim()) {
      setNeedWords(true);
      return;
    }
    setNeedWords(false);
    setBusy(true);
    setError(null);
    try {
      await prepareWatch({ topic, title, advice, keywords });
      dataChanged();
      onClose();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-tcs-lg bg-beige-1 p-4">
      <div className="flex items-start justify-between gap-3">
        <h4 className="font-sans text-base font-bold">{t("intel.prepare.title")}</h4>
        <Button variant="ghost" icon={X} onClick={onClose}>
          {t("intel.prepare.cancel")}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" icon={Sparkles} disabled={busy} onClick={draft}>
          {busy ? t("common.loading") : t("intel.prepare.draft")}
        </Button>
        <span aria-live="polite" className="text-sm text-grey-700">
          {source && t(source === "apertus" ? "intel.prepare.drafted" : "intel.prepare.template")}
        </span>
      </div>
      <label htmlFor={ids.title} className="text-sm font-bold">
        {t("analyst.draftTitle")}
      </label>
      <input id={ids.title} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      <label htmlFor={ids.advice} className="text-sm font-bold">
        {t("analyst.draftAdvice")}
      </label>
      <textarea id={ids.advice} value={advice} onChange={(e) => setAdvice(e.target.value)} rows={3} className={inputClass} />
      <label htmlFor={ids.words} className="text-sm font-bold">
        {t("intel.prepare.words")}
      </label>
      <textarea
        id={ids.words}
        aria-describedby={ids.hint}
        value={words}
        onChange={(e) => setWords(e.target.value)}
        rows={2}
        className={inputClass}
      />
      <p id={ids.hint} className="text-sm text-grey-700">
        {t("intel.prepare.wordsHint")}
      </p>
      {(needWords || error != null) && (
        <p role="alert" className="text-sm font-bold text-red">
          {needWords ? t("intel.prepare.needWords") : errorText(error)}
        </p>
      )}
      <div>
        <Button icon={FileWarning} disabled={busy} onClick={save}>
          {t("intel.prepare.save")}
        </Button>
      </div>
    </div>
  );
}

export function TrendCard({ trend, prepared }: { trend: Trend; prepared: boolean }) {
  const { t, lang } = useI18n();
  const [preparing, setPreparing] = useState(false);
  const s = trend.signals;
  const others = [
    ...trend.often_with.channels.map((c) => tagLabel(t, "channel", c)),
    ...trend.often_with.techniques.map((c) => tagLabel(t, "technique", c)),
  ];

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-grey-600">
            {t(trend.kind === "scheme" ? "intel.kind.scheme" : "intel.kind.technique")}
          </p>
          <h3 className="mt-0.5 text-xl">{topicLabel(t, trend.topic)}</h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {s.rising && <Badge tone="orange">{t("intel.signal.rising")}</Badge>}
          {s.spreading && <Badge tone="blue">{t("intel.signal.spreading")}</Badge>}
          {s.nearby && <Badge tone="yellow">{t("intel.signal.nearby")}</Badge>}
          {s.in_switzerland && <Badge tone="neutral">{t("intel.signal.inSwitzerland")}</Badge>}
          {trend.audience === "technical" && <Badge tone="neutral">{t("intel.audience.technical")}</Badge>}
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-sans text-3xl font-bold text-grey-900">{trend.count_30d}</p>
          <p className="text-sm text-grey-700">{t("intel.trend.count30")}</p>
          <p className="text-sm text-grey-600">{t("intel.trend.baseline", { baseline: formatNumber(lang, trend.baseline_30d) })}</p>
        </div>
        <WeeklyBars weekly={trend.weekly} />
      </div>

      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="font-bold">{t("intel.trend.sources")}</dt>
        <dd>{trend.sources_30d.join(" · ") || "–"}</dd>
        <dt className="font-bold">{t("intel.trend.countries")}</dt>
        <dd>{trend.countries_90d.map((c) => countryName(t, lang, c)).join(", ") || "–"}</dd>
        {others.length > 0 && (
          <>
            <dt className="font-bold">{t("intel.trend.oftenWith")}</dt>
            <dd>{others.join(", ")}</dd>
          </>
        )}
        {trend.shared_reports_90d > 0 && (
          <>
            <dt className="font-bold">VigiLoop</dt>
            <dd>{t("intel.trend.shared", { count: trend.shared_reports_90d })}</dd>
          </>
        )}
      </dl>

      <div>
        <h4 className="font-sans text-sm font-bold">{t("intel.trend.latest")}</h4>
        <ul className="mt-1.5 flex flex-col gap-1.5">
          {trend.latest.map((item) => (
            <li key={item.id} className="text-sm">
              <a href={item.link} target="_blank" rel="noopener noreferrer nofollow" className="font-bold text-dark-blue underline">
                {item.title}
                <ExternalLink aria-hidden className="ml-1 inline size-3.5" />
              </a>
              <span className="block text-grey-600">
                {item.org || item.source} · {countryName(t, lang, item.country)} ·{" "}
                {item.date_estimated ? t("intel.item.dateEstimated", { date: formatDay(item.published_at, lang) }) : formatDay(item.published_at, lang)}
                {" · "}
                {t(item.tagged_by === "apertus" ? "intel.item.apertus" : "intel.item.rules")}
                {item.snapshot && <> · {t("intel.item.snapshot")}</>}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {preparing ? (
        <PrepareForm topic={trend.topic} onClose={() => setPreparing(false)} />
      ) : prepared ? (
        <p className="text-sm font-bold text-dark-green">{t("intel.trend.alreadyPrepared")}</p>
      ) : (
        <div>
          <Button variant="secondary" icon={FileWarning} onClick={() => setPreparing(true)}>
            {t("intel.trend.prepare")}
          </Button>
        </div>
      )}
    </Card>
  );
}
