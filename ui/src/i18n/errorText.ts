"use client";

import { ApiError, type ApiErrorCode } from "@/lib/api/errors";
import { type MessageKey, useI18n } from "./I18nProvider";

const KEY: Record<Exclude<ApiErrorCode, "http">, MessageKey> = {
  timeout: "apiError.timeout",
  unreachable: "apiError.unreachable",
  consent_required: "apiError.consentRequired",
  check_expired: "apiError.checkExpired",
  campaign_not_found: "apiError.campaignNotFound",
  already_decided: "apiError.alreadyDecided",
  approval_fields_required: "analyst.required",
  indicator_not_found: "apiError.indicatorNotFound",
  official_entry: "apiError.officialEntry",
};

/**
 * Returns a function that turns a caught error into text in the current language.
 * Translate at render time (keep the error, not its text, in state) so the text follows a language switch.
 * A backend's own error detail is appended as sent: the UI cannot translate free text.
 */
export function useErrorText(): (error: unknown) => string {
  const { t } = useI18n();
  return (error) => {
    if (!(error instanceof ApiError)) return t("apiError.unexpected");
    if (error.code === "http") {
      const text = t("apiError.http", { status: error.status ?? "?" });
      return error.message ? `${text} ${error.message}` : text;
    }
    return t(KEY[error.code]);
  };
}
