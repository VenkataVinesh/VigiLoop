"use client";

import { useI18n, type MessageKey } from "@/i18n/I18nProvider";

/**
 * "Already clicked or paid?" The steps follow the TCS phishing guide, and the forwarding address is
 * the one antiphishing.ch publishes (both read on 4 December 2026).
 */
const STEPS: MessageKey[] = ["help.card", "help.password", "help.money", "help.attachment", "help.forward"];

const LINKS = [
  { key: "help.linkTcs" as const, href: "https://www.tcs.ch/fr/tests-conseils/conseils/securite-internet/phishing.php" },
  { key: "help.linkNcsc" as const, href: "https://www.report.ncsc.admin.ch/en/" },
];

export function HelpPanel() {
  const { t } = useI18n();
  return (
    <details className="rounded-tcs-lg border border-grey-300 bg-white px-4 py-3">
      <summary className="cursor-pointer font-bold">{t("help.title")}</summary>
      <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-[0.95rem]">
        {STEPS.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
      <ul className="mt-3 flex flex-col gap-1 text-[0.95rem]">
        {LINKS.map((l) => (
          <li key={l.href}>
            <a href={l.href} target="_blank" rel="noreferrer" className="font-bold text-dark-blue underline">
              {t(l.key)}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
