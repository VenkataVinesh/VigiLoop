import type { MessageKey } from "@/i18n/I18nProvider";
import type { LanguageCode } from "@/lib/api/types";

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

const LOCALE: Record<LanguageCode, string> = { en: "en-CH", de: "de-CH", fr: "fr-CH", it: "it-CH" };

/** "scheme:parcel_delivery" → "Parcel and delivery" in the reader's language. */
export function topicLabel(t: T, topic: string): string {
  const [kind, code] = topic.split(":");
  return t(`intel.tag.${kind}.${code}` as MessageKey);
}

export function tagLabel(t: T, kind: "channel" | "technique" | "target", code: string): string {
  return t(`intel.tag.${kind}.${code}` as MessageKey);
}

export function countryName(t: T, lang: LanguageCode, code: string): string {
  if (code === "EU" || code === "INT") return t(`intel.country.${code}` as MessageKey);
  try {
    return new Intl.DisplayNames([LOCALE[lang]], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function formatDay(iso: string, lang: LanguageCode): string {
  return new Intl.DateTimeFormat(LOCALE[lang], { dateStyle: "medium" }).format(new Date(iso));
}

export function formatMonth(yearMonth: string, lang: LanguageCode): string {
  const [year, month] = yearMonth.split("-").map(Number);
  return new Intl.DateTimeFormat(LOCALE[lang], { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

export const formatNumber = (lang: LanguageCode, value: number) =>
  new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: 1 }).format(value);

export const listFormat = (lang: LanguageCode, values: string[]) =>
  new Intl.ListFormat(LOCALE[lang], { style: "long", type: "conjunction" }).format(values);
