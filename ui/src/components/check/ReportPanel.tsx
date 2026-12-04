"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheck, Megaphone } from "lucide-react";
import { api, apiMode } from "@/lib/api/client";
import { rememberReport } from "@/lib/myReports";
import type { AnalysisResponse, ReportResponse, SubmissionType } from "@/lib/api/types";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { buttonClass } from "../ui";

/**
 * Bump when the consent wording changes, so the backend can record which text was agreed to.
 * v3: the list of shared items sits above the button, and the button itself says "Agree and share".
 */
const CONSENT_TEXT_VERSION = "2026-12-04.v3-button";

type State = { kind: "idle" } | { kind: "sharing" } | { kind: "shared"; res: ReportResponse } | { kind: "error"; error: unknown };

/** One-step community report, shown inside the "What to do now" box. */
export function ShareButton({ result, submissionType }: { result: AnalysisResponse; submissionType: SubmissionType }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [state, setState] = useState<State>({ kind: "idle" });

  async function share() {
    setState({ kind: "sharing" });
    try {
      const res = await api.report({
        analysis_id: result.analysis_id,
        consent: { share_minimized_report: true, consent_text_version: CONSENT_TEXT_VERSION },
      });
      if (apiMode === "backend") rememberReport(res.report_id);
      setState({ kind: "shared", res });
    } catch (e) {
      setState({ kind: "error", error: e });
    }
  }

  if (state.kind === "shared") {
    const n = state.res.related_report_count;
    return (
      <div role="status" className="flex items-start gap-2 border-t border-grey-700 pt-3">
        <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-tcs-yellow" />
        <div className="text-[0.95rem]">
          <p>
            <span className="font-bold">{t("share.done")}</span> {n && n > 1 ? t("report.related", { count: n }) : t("report.unrelated")}
            {result.matched_alert && ` ${t("report.alreadyWarned")}`}
          </p>
          <Link href="/alerts" className="font-bold text-tcs-yellow underline">
            {t("report.follow")}
          </Link>
        </div>
      </div>
    );
  }

  // Exactly what pressing the button shares.
  const items = [t(`type.${submissionType}` as MessageKey), ...result.shareable_indicators.map((i) => i.value)];

  return (
    <div className="flex flex-col gap-2 border-t border-grey-700 pt-3">
      <p className="font-bold">{t("report.title")}</p>
      <p className="text-sm text-grey-200">{t("share.what")}</p>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item} className="break-all rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold">
            {item}
          </li>
        ))}
      </ul>
      <p className="text-sm text-grey-200">{t("report.wontShareList")}</p>
      <button type="button" onClick={share} disabled={state.kind === "sharing"} className={buttonClass("brand", "md", "w-full sm:w-fit")}>
        <Megaphone aria-hidden className="size-5 shrink-0" />
        {state.kind === "sharing" ? t("report.sharing") : t("share.button")}
      </button>
      {state.kind === "error" && (
        <p role="alert" className="text-sm font-bold text-tcs-yellow">
          {t("common.errorPrefix")} {errorText(state.error)}
        </p>
      )}
    </div>
  );
}
