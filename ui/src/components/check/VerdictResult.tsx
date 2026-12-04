"use client";

import { useEffect, useRef } from "react";
import {
  ArrowRight,
  BellRing,
  CircleHelp,
  CircleSlash,
  FlaskConical,
  Languages,
  ScanSearch,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import type { AnalysisResponse, EvidenceItem, EvidenceStatus, Verdict } from "@/lib/api/types";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { Badge, Card, IconCircle, Notice, type Tone } from "../ui";

/**
 * Verdict styling. "no_indicators_detected" is deliberately blue, not green:
 * the UI must never suggest a message is "safe".
 */
const VERDICT_STYLE: Record<Verdict, { band: string; circle: string; icon: LucideIcon }> = {
  suspicious: { band: "bg-red text-white", circle: "bg-white text-red", icon: ShieldAlert },
  uncertain: { band: "bg-orange text-grey-900", circle: "bg-white text-orange-text", icon: CircleHelp },
  no_indicators_detected: { band: "bg-dark-blue text-white", circle: "bg-white text-dark-blue", icon: ScanSearch },
};

const STATUS_TONE: Record<EvidenceStatus, Tone> = {
  observed: "orange",
  checked: "blue",
  not_checked: "neutral",
  failed: "red",
  timed_out: "neutral",
};

function EvidenceRow({ item }: { item: EvidenceItem }) {
  const { t } = useI18n();
  return (
    <li className="flex flex-col gap-1 border-b border-grey-200 py-3 last:border-b-0 sm:flex-row sm:items-start sm:gap-4">
      <div className="sm:w-28 sm:shrink-0">
        <Badge tone={STATUS_TONE[item.status]}>{t(`status.${item.status}` as MessageKey)}</Badge>
      </div>
      <div className="min-w-0">
        <p className="font-bold">{item.label}</p>
        <p className="break-words text-[0.95rem] text-grey-700">{item.detail}</p>
      </div>
    </li>
  );
}

/** `focusKey` changes once per check, so re-explaining a result in another language does not jump the page. */
export function VerdictResult({ result, focusKey }: { result: AnalysisResponse; focusKey: number }) {
  const { t } = useI18n();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const style = VERDICT_STYLE[result.verdict];

  // Move focus to the verdict so screen-reader and keyboard users land on the answer.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focusKey]);

  const checked = result.evidence.filter((e) => e.status !== "not_checked");
  const notChecked = result.evidence.filter((e) => e.status === "not_checked");

  return (
    <section ref={sectionRef} aria-labelledby="verdict-heading" className="flex scroll-mt-28 flex-col gap-5">
      {/* Verdict band */}
      <div className={`flex items-center gap-4 rounded-tcs-xl p-6 ${style.band}`}>
        <IconCircle icon={style.icon} size="lg" className={style.circle} />
        <div>
          <h2 id="verdict-heading" ref={headingRef} tabIndex={-1} className="text-3xl outline-none">
            {t(`verdict.${result.verdict}.title` as MessageKey)}
          </h2>
          <p className="mt-1 text-lg">{t(`verdict.${result.verdict}.summary` as MessageKey)}</p>
        </div>
      </div>

      {/* Exactly one next action, biggest text on the page */}
      <Card className="border-2 border-tcs-yellow bg-white">
        <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-grey-600">
          <ArrowRight aria-hidden className="size-4" />
          {t("result.nextAction")}
        </p>
        <p className="mt-2 text-xl font-bold leading-snug text-grey-900">{result.next_action}</p>
        {result.tip && <p className="mt-2 break-words text-[0.95rem] text-grey-700">{result.tip}</p>}
      </Card>

      {result.matched_alert && (
        <Notice
          tone="danger"
          icon={BellRing}
          title={`${t(result.matched_alert.possible ? "result.possibleAlert" : "result.matchedAlert")}: ${result.matched_alert.title}`}
        >
          <ul className="mt-1 list-disc pl-5">
            {result.matched_alert.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Notice>
      )}

      {result.reasons.length > 0 && (
        <Card>
          <h3 className="text-xl">{t("result.why")}</h3>
          <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-6">
            {result.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h3 className="text-xl">{t("result.checked")}</h3>
        <ul className="mt-2">
          {checked.map((e) => (
            <EvidenceRow key={e.id} item={e} />
          ))}
        </ul>
      </Card>

      {(notChecked.length > 0 || result.limitations.length > 0) && (
        <Card className="bg-grey-100">
          <h3 className="flex items-center gap-2 text-xl">
            <CircleSlash aria-hidden className="size-5 text-grey-600" />
            {t("result.notChecked")}
          </h3>
          <ul className="mt-2">
            {notChecked.map((e) => (
              <EvidenceRow key={e.id} item={e} />
            ))}
          </ul>
          {result.limitations.length > 0 && (
            <ul className="mt-3 flex list-disc flex-col gap-1 pl-6 text-[0.95rem] text-grey-700">
              {result.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {result.steps && (
        <details className="rounded-tcs-lg border border-grey-200 bg-white p-4">
          <summary className="cursor-pointer font-bold">{t("result.steps")}</summary>
          <ol className="mt-3 flex list-decimal flex-col gap-1.5 pl-6 text-[0.95rem]">
            {result.steps.map((s) => (
              <li key={s.id}>
                {s.label}
                <span className="ml-2 text-grey-600">
                  {s.status === "done" ? `${s.ms} ms` : t(s.status === "failed" ? "status.failed" : "status.not_checked")}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}

      <div className="flex flex-col gap-2 text-sm text-grey-600">
        <p>{t("result.disclaimer")}</p>
        {result.translation.status === "translated" && (
          <p className="flex items-start gap-2">
            <Languages aria-hidden className="mt-1 size-4 shrink-0" />
            <span>{result.translation.detail ?? t("result.translatedBy")}</span>
          </p>
        )}
        {(result.translation.status === "unavailable" || result.translation.status === "failed") && (
          <p className="flex items-center gap-2">
            <Languages aria-hidden className="size-4" />
            {t("result.translationUnavailable", { detail: result.translation.detail ?? "" })}
          </p>
        )}
        {result.engine === "mock" && (
          <p className="flex items-center gap-2">
            <FlaskConical aria-hidden className="size-4" /> {t("result.engine.mock")}
          </p>
        )}
      </div>
    </section>
  );
}
