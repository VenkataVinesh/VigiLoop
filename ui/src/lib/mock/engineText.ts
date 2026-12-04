/**
 * Sentences the DEMO engine shows to members, in the language the member asked for.
 * English (src/i18n/engine/en.json) is the source; DE/FR/IT are generated in advance by
 * Apertus via `npm run translate:ui`. The member's message is never sent to Apertus here.
 */
import type { LanguageCode } from "@/lib/api/types";
import { format, type Vars } from "@/i18n/format";
import en from "@/i18n/engine/en.json";
import de from "@/i18n/engine/de.json";
import fr from "@/i18n/engine/fr.json";
import it from "@/i18n/engine/it.json";

export type EngineKey = keyof typeof en;

const generated: Record<Exclude<LanguageCode, "en">, { messages: Partial<Record<string, string>> }> = { de, fr, it };

export interface EngineText {
  /** Language the sentences are actually written in. */
  lang: LanguageCode;
  t: (key: EngineKey, vars?: Vars) => string;
}

/** Returns text in `requested` if Apertus output exists for it, otherwise English. */
export function engineText(requested: LanguageCode): EngineText {
  const loc = requested === "en" ? null : generated[requested];
  const available = !!loc && Object.keys(loc.messages).length > 0;
  return {
    lang: available ? requested : "en",
    t: (key, vars) => format((available ? loc!.messages[key] : undefined) ?? en[key], vars),
  };
}

export const englishText = engineText("en");
