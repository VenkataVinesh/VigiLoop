"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { BellRing } from "lucide-react";
import type { AnalysisResponse } from "@/lib/api/types";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { ScamMeter } from "./ScamMeter";

/**
 * Meter, then the one next action (with the share button in `action`).
 * `focusKey` changes once per check, so re-explaining a result in another language does not jump the page.
 */
export function VerdictResult({ result, focusKey, action }: { result: AnalysisResponse; focusKey: number; action?: ReactNode }) {
  const { t } = useI18n();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  // Move focus to the verdict so screen-reader and keyboard users land on the answer.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focusKey]);

  return (
    <section ref={sectionRef} aria-labelledby="verdict-heading" className="flex scroll-mt-24 flex-col gap-8">
      <h2 id="verdict-heading" ref={headingRef} tabIndex={-1} className="sr-only">
        {t(`verdict.${result.verdict}.title` as MessageKey)}
      </h2>

      <div className="flex flex-col items-center gap-3 text-center">
        <ScamMeter verdict={result.verdict} score={result.scam_score} />
        <p className="max-w-md text-lg text-grey-600">{t(`verdict.${result.verdict}.summary` as MessageKey)}</p>
      </div>

      <div className="flex flex-col gap-5 rounded-[20px] bg-grey-900 px-6 py-6 text-white shadow-tcs-lg">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-tcs-yellow">{t("result.nextAction")}</p>
          <p className="mt-2 text-xl font-bold leading-snug">{result.next_action}</p>
        </div>
        {result.matched_alert && (
          <p className="flex items-start gap-2 text-[0.95rem] font-bold text-tcs-yellow">
            <BellRing aria-hidden className="mt-0.5 size-5 shrink-0" />
            {t("result.matchedAlert")}: {result.matched_alert.title}
          </p>
        )}
        {action}
      </div>
    </section>
  );
}
