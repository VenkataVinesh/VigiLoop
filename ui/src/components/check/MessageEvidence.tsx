"use client";

import { Fragment, useMemo } from "react";
import type { Verdict } from "@/lib/api/types";
import { flagSpans, type FlagKind } from "@/lib/mock/analyzer";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";

/**
 * The member's own message (text read from their screenshot), with the warning signs in red.
 * Shown only in this browser; never stored or sent anywhere by this component.
 */
export function MessageEvidence({ text, verdict }: { text: string; verdict: Verdict }) {
  const { t } = useI18n();
  const spans = useMemo(
    // A plain link is only a problem when the message also shows warning signs.
    () => flagSpans(text).filter((s) => s.kind !== "link" || verdict !== "no_indicators_detected"),
    [text, verdict],
  );

  // "CHF 2.95 fee" reads as one warning sign, not three: join neighbours of a kind across figures.
  const joined: typeof spans = [];
  for (const s of spans) {
    const last = joined.at(-1);
    if (last && last.kind === s.kind && /^[\s\d.,'’-]*(\p{L}+\s)?$/u.test(text.slice(last.end, s.start))) {
      joined[joined.length - 1] = { ...last, end: s.end };
    } else joined.push(s);
  }

  const parts: { text: string; kind?: FlagKind }[] = [];
  let at = 0;
  for (const s of joined) {
    if (s.start > at) parts.push({ text: text.slice(at, s.start) });
    parts.push({ text: text.slice(s.start, s.end), kind: s.kind });
    at = s.end;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });

  return (
    <section aria-labelledby="evidence-heading" className="flex flex-col gap-2">
      <h2 id="evidence-heading" className="font-sans text-xs font-bold uppercase tracking-wider text-grey-600">
        {t("evidence.title")}
      </h2>
      <p className="whitespace-pre-wrap break-words rounded-tcs-lg bg-grey-100 px-5 py-4 text-[0.95rem] leading-relaxed text-grey-900">
        {parts.map((p, i) =>
          p.kind ? (
            <mark
              key={i}
              title={t(`flag.${p.kind}` as MessageKey)}
              className="rounded-sm bg-danger-bg px-0.5 font-bold text-red underline decoration-red/50 underline-offset-2"
            >
              {p.text}
              <span className="sr-only"> ({t(`flag.${p.kind}` as MessageKey)})</span>
            </mark>
          ) : (
            <Fragment key={i}>{p.text}</Fragment>
          ),
        )}
      </p>
      {spans.length > 0 && <p className="text-xs text-grey-600">{t("evidence.legend")}</p>}
    </section>
  );
}
