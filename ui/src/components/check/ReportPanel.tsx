"use client";

import { useState } from "react";
import { CircleCheck, Megaphone } from "lucide-react";
import { api } from "@/lib/api/client";
import type { AnalysisResponse, ReportResponse, SubmissionType } from "@/lib/api/types";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { buttonClass } from "../ui";

/**
 * Bump when the consent wording changes, so the backend can record which text was agreed to.
 * v2: pressing the share button is the consent; the line under it says exactly what is shared.
 */
const CONSENT_TEXT_VERSION = "2026-12-04.v2-button";

type State = { kind: "idle" } | { kind: "sharing" } | { kind: "shared"; res: ReportResponse } | { kind: "error"; error: unknown };

/** One-click community report, shown inside the "What to do now" box. */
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
      setState({ kind: "shared", res });
    } catch (e) {
      setState({ kind: "error", error: e });
    }
  }

  if (state.kind === "shared") {
    const n = state.res.related_report_count;
    return (
      <p role="status" className="flex items-start gap-2 text-[0.95rem]">
        <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-tcs-yellow" />
        <span>
          <span className="font-bold">{t("share.done")}</span>{" "}
          {n && n > 1 ? t("report.related", { count: n }) : t("report.unrelated")}
          {result.matched_alert && ` ${t("report.alreadyWarned")}`}
        </span>
      </p>
    );
  }

  // Exactly what pressing the button shares.
  const items = [t(`type.${submissionType}` as MessageKey), ...result.shareable_indicators.map((i) => i.value)].join(" · ");

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={share}
        disabled={state.kind === "sharing"}
        className={buttonClass("brand", "md", "w-full sm:w-fit")}
      >
        <Megaphone aria-hidden className="size-5 shrink-0" />
        {state.kind === "sharing" ? t("report.sharing") : t("share.button")}
      </button>
      <p className="text-xs leading-snug text-grey-300">{t("share.what", { items })}</p>
      {state.kind === "error" && (
        <p role="alert" className="text-sm font-bold text-tcs-yellow">
          {t("common.errorPrefix")} {errorText(state.error)}
        </p>
      )}
    </div>
  );
}
