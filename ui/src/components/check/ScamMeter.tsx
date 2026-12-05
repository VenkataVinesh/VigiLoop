"use client";

import type { Verdict } from "@/lib/api/types";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";

/**
 * TCS scam meter (challenge brief, "a scam meter that shows how sure we are"):
 * 0–30 no indications found · 30–70 suspicious · 70–100 very likely a scam · can't judge yet = no needle.
 * The meter never says "safe".
 */
export type MeterLevel = "none" | "suspicious" | "likely" | "unknown";

export function meterLevel(verdict: Verdict, score: number | null | undefined): MeterLevel {
  if (verdict === "uncertain") return "unknown";
  if (verdict === "no_indicators_detected") return "none";
  return score != null && score >= 70 ? "likely" : "suspicious";
}

const BANDS: { level: Exclude<MeterLevel, "unknown">; from: number; to: number; color: string }[] = [
  { level: "none", from: 0, to: 30, color: "var(--bluegrey-2)" },
  { level: "suspicious", from: 30, to: 70, color: "var(--tcs-yellow)" },
  { level: "likely", from: 70, to: 100, color: "var(--orange)" },
];

const CX = 120;
const CY = 120;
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

export function ScamMeter({ verdict, score }: { verdict: Verdict; score: number | null | undefined }) {
  const { t } = useI18n();
  const level = meterLevel(verdict, score);
  const hasNeedle = level !== "unknown" && score != null;
  const value = hasNeedle ? Math.min(100, Math.max(0, score)) : null;
  const label = t(`meter.${level}` as MessageKey);
  const tip = value != null ? point(value, R - STROKE / 2 - 8) : null;

  return (
    <figure
      role="img"
      aria-label={`${t("meter.name")}: ${value != null ? `${value}%, ` : ""}${label}`}
      className="flex flex-col items-center"
    >
      <svg viewBox="0 0 240 140" className="w-full max-w-xs" aria-hidden>
        {BANDS.map((b) => {
          // Without a needle, the band that matches the verdict is the only one in full colour.
          const dim = !hasNeedle && b.level !== level;
          return (
            <path
              key={b.level}
              d={arc(b.from + (b.from ? 1 : 0), b.to - (b.to < 100 ? 1 : 0))}
              fill="none"
              stroke={b.color}
              strokeWidth={STROKE}
              opacity={dim ? 0.3 : 1}
            />
          );
        })}
        {tip && (
          <>
            <line
              x1={CX}
              y1={CY}
              x2={tip.x}
              y2={tip.y}
              stroke="var(--grey-900)"
              strokeWidth={5}
              strokeLinecap="round"
              className="transition-all duration-700"
            />
            <circle cx={CX} cy={CY} r={10} fill="var(--grey-900)" />
            <circle cx={CX} cy={CY} r={4} fill="var(--tcs-yellow)" />
          </>
        )}
        {level === "unknown" && (
          <text x={CX} y={CY - 8} textAnchor="middle" fontSize="44" fontWeight="700" fill="var(--grey-600)">
            ?
          </text>
        )}
        <text x={CX - R} y={CY + 18} textAnchor="middle" fontSize="11" fill="var(--grey-600)">
          0%
        </text>
        <text x={CX + R} y={CY + 18} textAnchor="middle" fontSize="11" fill="var(--grey-600)">
          100%
        </text>
      </svg>
      <figcaption className="-mt-1 text-center">
        {value != null && <span className="block font-slab text-5xl font-bold tracking-tight text-grey-900">{value}%</span>}
        <span className="mt-1 block text-2xl font-bold text-grey-900">{label}</span>
      </figcaption>
    </figure>
  );
}
