"use client";

import Link from "next/link";
import { Globe, Languages } from "lucide-react";
import type { LanguageCode } from "@/lib/api/types";
import { LANGUAGES, useI18n } from "@/i18n/I18nProvider";


function LanguagePicker() {
  const { lang, setLang, t } = useI18n();
  return (
    <label className="inline-flex items-center gap-1.5 text-sm font-bold text-grey-700">
      <Globe aria-hidden className="size-4" />
      <select
        aria-label={t("lang.label")}
        value={lang}
        onChange={(e) => setLang(e.target.value as LanguageCode)}
        className="rounded-tcs-md border border-grey-300 bg-white px-2 py-0.5 text-sm font-bold text-grey-900"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SiteHeader() {
  const { t, lang, translationState } = useI18n();
  const langName = LANGUAGES.find((l) => l.code === lang)?.name ?? lang;

  return (
    <>
      <header className="border-b border-grey-200 bg-white">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4 px-5 py-2.5">
          <Link href="/" className="flex items-center gap-2.5" aria-label={t("app.name")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand PNG */}
            <img src="/brand/tcs_logo_online_rgb_round_2024_110px.png" alt="TCS" className="size-8" />
            <span className="font-slab text-lg font-bold text-grey-900">{t("app.name")}</span>
          </Link>
          <LanguagePicker />
        </div>
      </header>

      {translationState !== "source" && (
        <div className="bg-bluegrey-1">
          <p className="mx-auto flex max-w-xl items-start gap-2 px-5 py-1.5 text-xs text-grey-800">
            <Languages aria-hidden className="mt-0.5 size-4 shrink-0 text-dark-blue" />
            <span>
              {translationState === "missing" ? t("i18n.notTranslated", { language: langName }) : t("i18n.machineTranslated")}
            </span>
          </p>
        </div>
      )}
    </>
  );
}

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="mt-10 border-t border-grey-200">
      <div className="mx-auto max-w-xl px-5 py-5 text-xs text-grey-500">
        <p>{t("footer.disclaimer", {})}</p>
      </div>
    </footer>
  );
}
