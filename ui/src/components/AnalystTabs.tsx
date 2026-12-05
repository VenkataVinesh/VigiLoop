"use client";

import Link from "next/link";
import { getAnalystToken, setAnalystToken } from "@/lib/api/client";
import { useI18n } from "@/i18n/I18nProvider";
import { Button, cx } from "./ui";

const TABS = [
  { href: "/analyst", key: "analyst.tabs.reports" },
  { href: "/analyst/trends", key: "analyst.tabs.trends" },
] as const;

/** Switches between member reports and agency trends. */
export function AnalystTabs({ active }: { active: "/analyst" | "/analyst/trends" }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("analyst.tabs.label")} className="flex gap-1 border-b border-grey-300">
      {TABS.map(({ href, key }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === active ? "page" : undefined}
          className={cx(
            "-mb-px border-b-3 px-4 py-2.5 font-bold no-underline",
            href === active ? "border-dark-blue text-dark-blue" : "border-transparent text-grey-700 hover:text-dark-blue",
          )}
        >
          {t(key)}
        </Link>
      ))}
    </nav>
  );
}

const inputClass =
  "w-full rounded-tcs-md border border-grey-300 bg-white px-3 py-2 text-base font-light focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]";

/** Demo-only sign-in: the token is kept in this tab's session storage. */
export function AnalystTokenForm({ onSaved }: { onSaved: () => void }) {
  const { t } = useI18n();
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setAnalystToken(String(new FormData(e.currentTarget).get("token") ?? "").trim());
        onSaved();
      }}
    >
      <label className="flex min-w-64 flex-col gap-1 text-sm font-bold">
        {t("analyst.token")}
        <input name="token" type="password" autoComplete="off" defaultValue={getAnalystToken()} className={inputClass} />
      </label>
      <Button type="submit">{t("analyst.signIn")}</Button>
    </form>
  );
}

export { inputClass };
