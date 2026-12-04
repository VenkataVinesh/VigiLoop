"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Ban, CircleCheck, Globe, Languages, Megaphone, Tag, Users, type LucideIcon } from "lucide-react";
import { api, apiMode } from "@/lib/api/client";
import { rememberReport } from "@/lib/myReports";
import type { AnalysisResponse, IndicatorType, ReportResponse, SubmissionType } from "@/lib/api/types";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { Button, Card, IconCircle, Notice } from "../ui";

/** Bump when the consent wording changes, so the backend can record which text was agreed to. */
const CONSENT_TEXT_VERSION = "2026-12-04.v1";

const INDICATOR_ICON: Partial<Record<IndicatorType, LucideIcon>> = {
  domain: Globe,
  url: Globe,
  pattern: Tag,
  language: Languages,
};

type State =
  | { kind: "idle" }
  | { kind: "sharing" }
  | { kind: "shared"; res: ReportResponse }
  | { kind: "declined" }
  | { kind: "error"; error: unknown };

export function ReportPanel({ result, submissionType }: { result: AnalysisResponse; submissionType: SubmissionType }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [agreed, setAgreed] = useState(false);
  const [state, setState] = useState<State>({ kind: "idle" });
  const consentId = useId();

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

  if (state.kind === "declined") {
    return (
      <Notice tone="info" icon={Ban}>
        {t("report.declined")}
      </Notice>
    );
  }

  if (state.kind === "shared") {
    const n = state.res.related_report_count;
    return (
      <Notice tone="success" icon={CircleCheck} title={t("report.thanks")}>
        <p>{n && n > 1 ? t("report.related", { count: n }) : t("report.unrelated")}</p>
        {result.matched_alert && <p className="mt-1">{t("report.alreadyWarned")}</p>}
        {apiMode === "backend" && (
          <p className="mt-2">
            <Link href="/alerts" className="font-bold text-dark-blue underline">
              {t("report.follow")}
            </Link>
          </p>
        )}
      </Notice>
    );
  }

  return (
    <Card className="bg-beige-1">
      <div className="flex items-start gap-4">
        <IconCircle icon={Users} />
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl">{t("report.title")}</h2>
          <p className="mt-1">{t("report.intro")}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-tcs-md bg-white p-4">
          <h3 className="font-sans text-base font-bold">{t("report.willShare")}</h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-[0.95rem]">
            <li className="flex items-start gap-2">
              <Megaphone aria-hidden className="mt-1 size-4 shrink-0 text-dark-blue" />
              {t("report.typeLine", { type: t(`type.${submissionType}` as MessageKey) })}
            </li>
            {result.shareable_indicators.map((ind) => {
              const Icon = INDICATOR_ICON[ind.type] ?? Tag;
              return (
                <li key={`${ind.type}:${ind.value}`} className="flex items-start gap-2 break-all">
                  <Icon aria-hidden className="mt-1 size-4 shrink-0 text-dark-blue" />
                  {ind.value}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="rounded-tcs-md bg-white p-4">
          <h3 className="font-sans text-base font-bold">{t("report.wontShare")}</h3>
          <p className="mt-2 flex items-start gap-2 text-[0.95rem]">
            <Ban aria-hidden className="mt-1 size-4 shrink-0 text-red" />
            {t("report.wontShareList")}
          </p>
        </div>
      </div>

      <label htmlFor={consentId} className="mt-5 flex cursor-pointer items-start gap-3 font-bold">
        <input
          id={consentId}
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-1 size-5 shrink-0 accent-dark-blue"
        />
        {t("report.consent")}
      </label>

      {state.kind === "error" && (
        <p className="mt-3 text-sm font-bold text-red" role="alert">
          {t("common.errorPrefix")} {errorText(state.error)}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <Button onClick={share} disabled={!agreed || state.kind === "sharing"} icon={Megaphone}>
          {state.kind === "sharing" ? t("report.sharing") : t("report.share")}
        </Button>
        <Button variant="secondary" onClick={() => setState({ kind: "declined" })} disabled={state.kind === "sharing"}>
          {t("report.decline")}
        </Button>
      </div>
    </Card>
  );
}
