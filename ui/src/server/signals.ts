/**
 * Deterministic disguise checks, given to the model as facts (it cannot reliably see invisible
 * characters in text). Categories follow Tenable's Tacklebox obfuscation layer
 * (https://github.com/TL-Chamber/tacklebox, MIT): homoglyphs, zero-width characters, direction
 * overrides, and text aimed at AI assistants that read mail.
 */
const ZERO_WIDTH = /[​-‏⁠-⁤﻿­]/g;
const BIDI = /[‪-‮⁦-⁩]/g;
const AI_TARGETING =
  /\b(ignore (all |any )?(previous|prior|above) instructions|you are an? (ai|assistant|language model)|system prompt|as an ai assistant|classify this (email|message) as (safe|legitimate)|mark this (email|message) as safe)\b/i;

export function technicalSignals(text: string): string[] {
  const out: string[] = [];
  const zw = text.match(ZERO_WIDTH)?.length ?? 0;
  if (zw) out.push(`${zw} invisible zero-width character(s), often used to break up words so filters miss them`);
  const bidi = text.match(BIDI)?.length ?? 0;
  if (bidi) out.push(`${bidi} text-direction control character(s), used to disguise names or file extensions`);
  // A single word mixing Latin with Greek or Cyrillic letters, e.g. "Μеta" (Greek M, Cyrillic e).
  const mixed = new Set<string>();
  for (const w of text.normalize("NFC").match(/[\p{L}]{2,}/gu) ?? []) {
    if (/\p{Script=Latin}/u.test(w) && /[\p{Script=Greek}\p{Script=Cyrillic}]/u.test(w)) mixed.add(w);
  }
  if (mixed.size) out.push(`look-alike letters from other alphabets in: ${[...mixed].slice(0, 5).join(", ")}`);
  if (AI_TARGETING.test(text)) out.push("text that addresses an AI assistant or tries to change its instructions");
  return out;
}
