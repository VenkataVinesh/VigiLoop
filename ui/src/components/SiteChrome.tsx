"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FlaskConical, Globe, Languages } from "lucide-react";
import { apiMode } from "@/lib/api/client";
import type { LanguageCode } from "@/lib/api/types";
import { LANGUAGES, useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { cx } from "./ui";

const NAV: { href: string; key: MessageKey }[] = [
  { href: "/", key: "nav.check" },
  { href: "/alerts", key: "nav.alerts" },
  { href: "/analyst", key: "nav.analyst" },
];

function LanguagePicker() {
  const { lang, setLang, t } = useI18n();
  return (
    <label className="inline-flex items-center gap-2 text-sm font-bold text-grey-700">
      <Globe aria-hidden className="size-4" />
      <select
        aria-label={t("lang.label")}
        value={lang}
        onChange={(e) => setLang(e.target.value as LanguageCode)}
        className="rounded-tcs-md border border-grey-300 bg-white px-2 py-1 font-bold text-grey-900"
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
      <div className="border-b border-grey-200 bg-grey-100">
        <div className="mx-auto flex h-10 max-w-6xl items-center justify-end gap-4 px-5">
          <LanguagePicker />
        </div>
      </div>

      <header className="sticky top-0 z-20 border-b border-grey-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3">
          <Link href="/" className="flex items-center gap-3" aria-label={`${t("app.name")} – ${t("nav.check")}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand PNG, see design system note on SVG <img> rendering */}
            <img src="/brand/tcs_logo_online_rgb_left_2024_220px.png" alt="TCS" className="h-11 w-auto" />
            <span className="flex flex-col leading-tight">
              <span className="font-slab text-xl font-bold text-grey-900">{t("app.name")}</span>
              <span className="text-xs text-grey-600">{t("app.tagline")}</span>
            </span>
          </Link>
          <nav aria-label={t("nav.menu")} className="flex flex-1 flex-wrap gap-x-6 gap-y-1">
            {NAV.map(({ href, key }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "border-b-[3px] pb-1 font-bold no-underline transition-colors",
                    active ? "border-tcs-yellow text-dark-blue" : "border-transparent text-grey-800 hover:text-dark-blue",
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
        <div className="border-b border-orange/40 bg-warning-bg">
          <p className="mx-auto flex max-w-6xl items-start gap-2 px-5 py-2 text-sm text-grey-900">
            <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0 text-orange-text" />
            <span>{t("demo.banner")}</span>
          </p>
        </div>
      )}

      {translationState !== "source" && (
        <div className="border-b border-grey-200 bg-bluegrey-1">
          <p className="mx-auto flex max-w-6xl items-start gap-2 px-5 py-2 text-sm text-grey-900">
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
    <footer className="mt-16 border-t border-grey-200 bg-grey-100">
      <div className="mx-auto max-w-6xl px-5 py-6 text-sm text-grey-600">
        <p>{t("footer.disclaimer", {})}</p>
      </div>
    </footer>
  );
}
