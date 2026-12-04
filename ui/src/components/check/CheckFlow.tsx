"use client";

import { useEffect, useState } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { api, apiMode } from "@/lib/api/client";
import type { AnalysisResponse, LanguageCode } from "@/lib/api/types";
import { useI18n } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { Button, Notice } from "../ui";
import { CheckForm, type CheckFormValue } from "./CheckForm";
import { DeeperCheck } from "./DeeperCheck";
import { LatestWarning } from "./LatestWarning";
import { ShareButton } from "./ReportPanel";
import { VerdictResult } from "./VerdictResult";

type State =
  | { kind: "form"; busy: boolean; error: unknown }
  | {
      kind: "result";
      result: AnalysisResponse;
      /** Kept in memory only while the result is open, so a language switch can re-explain it. Never stored. */
      input: CheckFormValue;
      /** Language the result was requested in. */
      lang: LanguageCode;
      /** One per check: stays the same when the result is re-explained in another language. */
      checkId: number;
    };

export function CheckFlow() {
  const { t, lang } = useI18n();
  const errorText = useErrorText();
  const [state, setState] = useState<State>({ kind: "form", busy: false, error: null });
  // Bumping the key remounts the form, which clears the text the member pasted.
  const [formKey, setFormKey] = useState(0);

  const analyze = (v: CheckFormValue, language: LanguageCode, repeat = false) =>
    api.analyze({
      allow_ai: v.allowAi,
      allow_domain_lookup: v.allowLookup,
      repeat,
      submission_type: v.type,
      content: v.content,
      language,
      has_screenshot: v.hasScreenshot,
      screenshot_ocr: v.ocr,
    });

  async function run(v: CheckFormValue) {
    setState({ kind: "form", busy: true, error: null });
    try {
      const result = await analyze(v, lang);
      setState({ kind: "result", result, input: v, lang, checkId: Date.now() });
    } catch (e) {
      setState({ kind: "form", busy: false, error: e });
    }
  }

  /** Same message again with both optional checks allowed. A repeat, so warning counts are not inflated. */
  async function runDeeper(v: CheckFormValue) {
    const input = { ...v, allowAi: true, allowLookup: true };
    const result = await analyze(input, lang, true);
    setState({ kind: "result", result, input, lang, checkId: Date.now() });
  }

  const canGoDeeper =
    apiMode === "backend" &&
    state.kind === "result" &&
    state.result.verdict !== "suspicious" &&
    (!(state.input.allowAi && state.input.allowLookup) ||
      // Allowed, but the model did not answer: offer another try.
      state.result.model_unanswered === true);

  // The member switched language while a result is open: run the same check again so the
  // explanation is in the new language too, instead of mixing languages on one screen.
  const staleResult = state.kind === "result" && state.lang !== lang ? state : null;
  useEffect(() => {
    if (!staleResult) return;
    let cancelled = false;
    analyze(staleResult.input, lang, true).then(
      (result) => !cancelled && setState({ ...staleResult, result, lang }),
      // Keep the earlier result; it is still correct, only in the earlier language.
      () => !cancelled && setState({ ...staleResult, lang }),
    );
    return () => {
      cancelled = true;
    };
  }, [staleResult, lang]);

  function reset() {
    setFormKey((k) => k + 1);
    setState({ kind: "form", busy: false, error: null });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 px-5 py-10 sm:py-14">
      {state.kind === "form" ? (
        <>
          <header>
            <h1 className="text-3xl text-grey-900 sm:text-4xl">{t("check.title")}</h1>
            <p className="mt-1 text-grey-600">{t("check.subtitle")}</p>
          </header>
          {state.error != null && (
            <Notice tone="danger" icon={TriangleAlert} title={t("error.title")}>
              <p>{t("error.body")}</p>
              <p className="mt-1 text-sm text-grey-700">{errorText(state.error)}</p>
            </Notice>
          )}
          {/* Keep the form mounted while busy so the member's text survives an error. */}
          <CheckForm key={formKey} busy={state.busy} onSubmit={run} />
          <LatestWarning />
        </>
      ) : (
        <>
          <VerdictResult
            result={state.result}
            message={state.input.content}
            focusKey={state.checkId}
            action={
              <>
                {canGoDeeper && <DeeperCheck key={`deeper-${state.checkId}`} onRun={() => runDeeper(state.input)} />}
                <ShareButton key={state.checkId} result={state.result} submissionType={state.input.type} />
              </>
            }
          />
          <Button variant="secondary" size="lg" icon={RotateCcw} onClick={reset} className="w-full">
            {t("check.again")}
          </Button>
        </>
      )}
    </div>
  );
}
