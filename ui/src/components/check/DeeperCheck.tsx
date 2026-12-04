"use client";

import { useState } from "react";
import { ScanSearch } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { buttonClass } from "../ui";

/**
 * Offered when a result is not "warning signs found" and an optional check was left off.
 * The text above the button says what leaves VigiLoop; pressing it is the consent for both checks.
 */
export function DeeperCheck({ onRun }: { onRun: () => Promise<void> }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [state, setState] = useState<{ busy: boolean; error: unknown }>({ busy: false, error: null });

  async function run() {
    setState({ busy: true, error: null });
    try {
      await onRun();
    } catch (error) {
      setState({ busy: false, error });
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-grey-700 pt-3">
      <p className="text-sm text-grey-200">{t("deeper.hint")}</p>
      <button type="button" onClick={run} disabled={state.busy} className={buttonClass("brand", "md", "w-full sm:w-fit")}>
        <ScanSearch aria-hidden className="size-5 shrink-0" />
        {t(state.busy ? "check.submitting" : "deeper.button")}
      </button>
      {state.error != null && (
        <p role="alert" className="text-sm font-bold text-tcs-yellow">
          {t("deeper.failed")} {errorText(state.error)}
        </p>
      )}
    </div>
  );
}
