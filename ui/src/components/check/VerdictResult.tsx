"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { BellRing, FlaskConical, Languages } from "lucide-react";
import type { AnalysisResponse, EvidenceItem, EvidenceStatus } from "@/lib/api/types";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { Badge, type Tone } from "../ui";
import { HelpPanel } from "./HelpPanel";
import { MessageEvidence } from "./MessageEvidence";
import { ResultActions } from "./ResultActions";
import { meterLevel, ScamMeter } from "./ScamMeter";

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
    <li className="flex flex-col items-start gap-1 border-b border-grey-200 py-3 last:border-b-0">
      <Badge tone={STATUS_TONE[item.status]}>{t(`status.${item.status}` as MessageKey)}</Badge>
      <p className="font-bold">{item.label}</p>
      <p className="break-words text-[0.95rem] text-grey-700">{item.detail}</p>
    </li>
  );
}

/**
 * Top to bottom: meter, the one next action (with sharing in `action`), why, the member's own message
 * with warning signs marked, and what could not be checked. Details stay folded.
 * `focusKey` changes once per check, so re-explaining a result in another language does not jump the page.
 */
export function VerdictResult({
  result,
  message,
  focusKey,
  action,
}: {
  result: AnalysisResponse;
  message: string;
  focusKey: number;
  action?: ReactNode;
}) {
  const { t } = useI18n();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  // Move focus to the verdict so screen-reader and keyboard users land on the answer.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focusKey]);

  const level = meterLevel(result);
  const verdictLabel = t(`verdict.${result.verdict}.title` as MessageKey);
  // Anything that did not run, including checks that failed or timed out.
  const missed = result.evidence.filter((e) => e.status !== "observed" && e.status !== "checked");
  const alert = result.matched_alert;

  return (
    <section ref={sectionRef} aria-labelledby="verdict-heading" className="flex scroll-mt-4 flex-col gap-6">
      <h2 id="verdict-heading" ref={headingRef} tabIndex={-1} className="sr-only">
        {verdictLabel}
      </h2>

      <div className="flex flex-col items-center gap-3 text-center">
        <ScamMeter result={result} />
        <p className="max-w-md text-grey-800">{t(`verdict.${result.verdict}.summary` as MessageKey)}</p>
      </div>

      <div className="flex flex-col gap-4 rounded-tcs-lg bg-grey-900 px-5 py-5 text-white">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-tcs-yellow">{t("result.nextAction")}</p>
          <p className="mt-1 text-xl font-bold leading-snug">{result.next_action}</p>
          {result.tip && <p className="mt-2 break-words text-[0.95rem] text-grey-200">{result.tip}</p>}
        </div>
        {alert && (
          <div className="flex items-start gap-2 text-[0.95rem]">
            <BellRing aria-hidden className="mt-0.5 size-5 shrink-0 text-tcs-yellow" />
            <div>
              <p className="font-bold text-tcs-yellow">
                {t(alert.possible ? "result.possibleAlert" : "result.matchedAlert")}: {alert.title}
              </p>
              {alert.reasons.map((r) => (
                <p key={r} className="break-words text-grey-200">
                  {r}
                </p>
              ))}
            </div>
          </div>
        )}
        {action}
      </div>

      <ResultActions
        verdictLabel={level === "known" ? t("meter.known") : verdictLabel}
        nextAction={result.next_action}
        reasons={result.reasons}
      />

      {result.reasons.length > 0 && (
        <div>
          <h3 className="text-xl">{t("result.why")}</h3>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-6">
            {result.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      <MessageEvidence text={message} verdict={result.verdict} />

      <div className="rounded-tcs-lg border border-grey-300 px-4 py-3">
        {(missed.length > 0 || result.limitations.length > 0) && (
          <div className="mb-3 text-[0.95rem]">
            <h3 className="font-sans text-base font-bold">{t("result.notChecked")}</h3>
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-grey-700">
              {missed.map((e) => (
                <li key={e.id}>{e.label}</li>
              ))}
              {result.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        )}
        <details>
          <summary className="cursor-pointer font-bold text-dark-blue">{t("result.details")}</summary>
          <ul className="mt-2">
            {result.evidence.map((e) => (
              <EvidenceRow key={e.id} item={e} />
            ))}
          </ul>
          {result.steps && (
            <>
              <p className="mt-4 font-bold">{t("result.steps")}</p>
              <ol className="mt-1 flex list-decimal flex-col gap-1 pl-5 text-[0.95rem]">
                {result.steps.map((s) => (
                  <li key={s.id}>
                    {s.label}
                    <span className="ml-2 text-grey-600">
                      {s.status === "done" ? `${s.ms} ms` : t(s.status === "failed" ? "status.failed" : "status.not_checked")}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </details>
      </div>

      <HelpPanel />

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
