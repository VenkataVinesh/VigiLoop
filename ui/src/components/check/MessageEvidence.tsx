"use client";

import { Fragment, useMemo } from "react";
import type { Highlight, Verdict } from "@/lib/api/types";
import { flagSpans, type FlagKind } from "@/lib/mock/analyzer";
import { OFFICIAL_KEYS } from "@/lib/reference/officialContacts";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";

/**
 * The member's own message (text read from their screenshot), marked in three colours:
 * red for key information the TCS database does not know (website, phone number, sender address),
 * green for an official contact, yellow for warning signs in the wording.
 * Green marks one link or number, never the whole message.
 * Shown only in this browser; never stored or sent anywhere by this component.
 */
const KEY_INFO = new Set(["link", "riskyLink", "phone", "sender"]);
const tone = (kind: string) => (kind === "official" ? "official" : KEY_INFO.has(kind) ? "keyInfo" : "wording");
const MARK_CLASS = {
  official: "bg-success-bg text-dark-green decoration-dark-green/50",
  keyInfo: "bg-danger-bg text-red decoration-red/50",
  wording: "bg-tcs-yellow/45 text-grey-900 decoration-orange",
} as const;
/** `marks`: the server's highlights (model-flagged phrases + key information); without them, the local rules mark. */
export function MessageEvidence({ text, verdict, marks }: { text: string; verdict: Verdict; marks?: Highlight[] }) {
  const { t } = useI18n();
  const spans = useMemo(
    // A plain link or number is only a problem when the message also shows warning signs.
    () =>
      (marks ?? flagSpans(text, OFFICIAL_KEYS)).filter(
        (s) => !["link", "phone", "sender"].includes(s.kind) || verdict !== "no_indicators_detected",
      ),
    [text, verdict, marks],
  );

  const parts: { text: string; kind?: FlagKind | string }[] = [];
  let at = 0;
  for (const s of spans) {
    if (s.start > at) parts.push({ text: text.slice(at, s.start) });
    parts.push({ text: text.slice(s.start, s.end), kind: s.kind });
    at = s.end;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });

  return (
    <section aria-labelledby="evidence-heading" className="flex flex-col gap-2">
      <h2 id="evidence-heading" className="font-sans text-sm font-bold text-grey-600">
        {t("evidence.title")}
      </h2>
      <p className="whitespace-pre-wrap break-words rounded-[20px] bg-grey-100 px-6 py-5 text-base leading-relaxed text-grey-900">
        {parts.map((p, i) =>
          p.kind ? (
            <mark
              key={i}
              title={t(`flag.${p.kind}` as MessageKey)}
              className={`rounded-sm px-0.5 font-bold underline underline-offset-2 ${MARK_CLASS[tone(p.kind)]}`}
            >
              {p.text}
              <span className="sr-only"> ({t(`flag.${p.kind}` as MessageKey)})</span>
            </mark>
          ) : (
            <Fragment key={i}>{p.text}</Fragment>
          ),
        )}
      </p>
      {spans.length > 0 && (
        <p className="text-xs text-grey-600">
          {[
            spans.some((s) => tone(s.kind) === "keyInfo") && t("evidence.legend"),
            spans.some((s) => tone(s.kind) === "wording") && t("evidence.legendWording"),
            spans.some((s) => tone(s.kind) === "official") && t("evidence.legendOfficial"),
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      )}
    </section>
  );
}
