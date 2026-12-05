"use client";

import type { AnalysisResponse } from "@/lib/api/types";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";

/**
 * TCS scam meter (challenge brief, "a scam meter that shows how sure we are").
 * The score is placed on the TCS bands by the kind of evidence, and moves within its band with the
 * number of warning signs found. It is a score, not a measured probability. "Can't judge yet" has no
 * needle and no number. The meter never says "safe".
 */
export type MeterLevel = "none" | "suspicious" | "known" | "unknown";

export function meterLevel({ verdict, matched_alert }: Pick<AnalysisResponse, "verdict" | "matched_alert">): MeterLevel {
  if (verdict === "uncertain") return "unknown";
  if (verdict === "no_indicators_detected") return "none";
  // Only a repeated web address or wording counts; an AI "looks like" match stays one level lower.
  return matched_alert && !matched_alert.possible ? "known" : "suspicious";
}

const BANDS: { level: Exclude<MeterLevel, "unknown">; from: number; to: number; color: string }[] = [
  { level: "none", from: 0, to: 29, color: "var(--bluegrey-3)" },
  { level: "suspicious", from: 31, to: 69, color: "var(--tcs-yellow)" },
  { level: "known", from: 71, to: 100, color: "var(--orange)" },
];

/** No indications 10; suspicious 40–65; repeat of an approved warning 80–95. */
export function meterScore(result: Pick<AnalysisResponse, "verdict" | "matched_alert" | "reasons">): number | null {
  const level = meterLevel(result);
  const signs = Math.max(1, result.reasons.filter((r) => !r.startsWith("Apertus:")).length);
  if (level === "none") return 10;
  if (level === "suspicious") return Math.min(65, 40 + 5 * (signs - 1));
  if (level === "known") return Math.min(95, 80 + 5 * (signs - 1));
  return null;
}

const CX = 120;
const CY = 114;
const R = 92;
const STROKE = 22;

/** Point on the arc for a value 0–100 (0 = left, 100 = right). */
function point(value: number, radius = R) {
  const a = Math.PI * (1 - value / 100);
  return { x: CX + radius * Math.cos(a), y: CY - radius * Math.sin(a) };
}

function arc(from: number, to: number) {
  const s = point(from);
  const e = point(to);
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${R} ${R} 0 0 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

export function ScamMeter({ result }: { result: AnalysisResponse }) {
  const { t } = useI18n();
  const level = meterLevel(result);
  const score = meterScore(result);
  const tip = score === null ? null : point(score, R - STROKE / 2 - 8);

  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="0 0 240 128" className="w-full max-w-xs" aria-hidden>
        {BANDS.map((b) => (
          <path
            key={b.level}
            d={arc(b.from, b.to)}
            fill="none"
            stroke={b.color}
            strokeWidth={STROKE}
            opacity={b.level === level ? 1 : 0.3}
          />
        ))}
        {tip ? (
          <>
            <line x1={CX} y1={CY} x2={tip.x} y2={tip.y} stroke="var(--grey-900)" strokeWidth={5} strokeLinecap="round" />
            <circle cx={CX} cy={CY} r={10} fill="var(--grey-900)" />
            <circle cx={CX} cy={CY} r={4} fill="var(--tcs-yellow)" />
          </>
        ) : (
          <text x={CX} y={CY - 6} textAnchor="middle" fontSize="48" fontWeight="700" fill="var(--grey-600)">
            ?
          </text>
        )}
      </svg>
      <figcaption className="mt-1 text-center">
        <span className="sr-only">{t("meter.name")}: </span>
        <span className="block font-slab text-2xl font-bold text-grey-900">
          {score === null ? "" : `${score}% · `}
          {t(`meter.${level}` as MessageKey)}
        </span>
        <span className="block text-xs text-grey-600">{t("meter.note")}</span>
      </figcaption>
    </figure>
  );
}
