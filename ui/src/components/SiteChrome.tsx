"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FlaskConical, Globe, Languages } from "lucide-react";
import { apiMode } from "@/lib/api/client";
import type { LanguageCode } from "@/lib/api/types";
import { LANGUAGES, useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { cx } from "./ui";

/** Members have two places. The analyst screen is staff-only and linked from the footer. */
const NAV: { href: string; key: MessageKey }[] = [
  { href: "/", key: "nav.check" },
  { href: "/alerts", key: "nav.alerts" },
];

function LanguagePicker() {
  const { lang, setLang, t } = useI18n();
  return (
    <label className="inline-flex items-center gap-1.5 text-sm font-bold text-grey-700">
      <Globe aria-hidden className="size-4" />
      <select
        aria-label={t("lang.label")}
        value={lang}
        onChange={(e) => setLang(e.target.value as LanguageCode)}
        className="min-h-9 rounded-tcs-md border border-grey-300 bg-white px-2 text-sm font-bold text-grey-900"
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
  const pathname = usePathname();
  const { t, lang, translationState } = useI18n();
  const langName = LANGUAGES.find((l) => l.code === lang)?.name ?? lang;

  return (
    <>
      <header className="border-b border-grey-200 bg-white">
        <div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2.5">
          <Link href="/" className="flex items-center gap-2.5 no-underline" aria-label={t("app.name")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand PNG */}
            <img src="/brand/tcs_logo_online_rgb_round_2024_110px.png" alt="TCS" className="size-8" />
            <span className="font-slab text-lg font-bold text-grey-900">{t("app.name")}</span>
          </Link>
          <LanguagePicker />
          <nav aria-label={t("nav.menu")} className="flex w-full gap-6">
            {NAV.map(({ href, key }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "border-b-[3px] py-1 font-bold no-underline",
                    active ? "border-tcs-yellow text-grey-900" : "border-transparent text-grey-600 hover:text-grey-900",
                  )}
                >
                  {t(key)}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {apiMode === "mock" && (
        <div className="bg-warning-bg">
          <p className="mx-auto flex max-w-xl items-start gap-2 px-5 py-1.5 text-xs text-grey-900">
            <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0 text-orange-text" />
            <span>{t("demo.banner")}</span>
          </p>
        </div>
      )}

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
      <div className="mx-auto flex max-w-xl flex-col gap-2 px-5 py-5 text-xs text-grey-600">
        <p>{t("footer.disclaimer", {})}</p>
        <Link href="/analyst" className="w-fit py-1 font-bold text-grey-700 underline">
          {t("nav.analyst")}
        </Link>
      </div>
    </footer>
  );
}
