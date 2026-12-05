"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";

const BAR = 12;
const GAP = 2;
const HEIGHT = 44;
const RECENT_WEEKS = 4; // the 30-day window the trend counts, in the accent colour

/** Bar with a 4px rounded top, square on the baseline. */
function barPath(x: number, h: number): string {
  const y = HEIGHT - h;
  const r = Math.min(4, h, BAR / 2);
  return `M${x},${HEIGHT} V${y + r} Q${x},${y} ${x + r},${y} H${x + BAR - r} Q${x + BAR},${y} ${x + BAR},${y + r} V${HEIGHT} Z`;
}

/** Twelve weekly counts of agency items for one trend: older weeks recessive, the last four in the accent. */
export function WeeklyBars({ weekly }: { weekly: number[] }) {
  const { t } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...weekly);
  const width = weekly.length * (BAR + GAP) - GAP;
  const label = (i: number) => {
    const weeksAgo = weekly.length - 1 - i;
    return weeksAgo === 0
      ? t("intel.trend.thisWeek", { count: weekly[i] })
      : t("intel.trend.week", { week: i + 1, count: weekly[i] });
  };

  return (
    <figure className="m-0">
      <figcaption className="text-xs text-grey-700">{t("intel.trend.chart")}</figcaption>
      <div className="relative mt-1 w-fit">
        <svg
          width={width}
          height={HEIGHT + 1}
          viewBox={`0 0 ${width} ${HEIGHT + 1}`}
          aria-hidden
          className="block overflow-visible"
          onMouseLeave={() => setHover(null)}
        >
          <line x1={0} x2={width} y1={HEIGHT + 0.5} y2={HEIGHT + 0.5} className="stroke-grey-300" strokeWidth={1} />
          {weekly.map((count, i) => {
            const x = i * (BAR + GAP);
            const h = count ? Math.max(3, (count / max) * (HEIGHT - 4)) : 0;
            const recent = i >= weekly.length - RECENT_WEEKS;
            return (
              <g key={i} onMouseEnter={() => setHover(i)}>
                {h > 0 && (
                  <path
                    d={barPath(x, h)}
                    className={recent ? "fill-dark-blue" : "fill-grey-500"}
                    opacity={hover === null || hover === i ? 1 : 0.55}
                  />
                )}
                {/* Hit target taller and wider than the bar. */}
                <rect x={x - GAP / 2} y={0} width={BAR + GAP} height={HEIGHT + 1} fill="transparent" />
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <span
            className="pointer-events-none absolute -top-7 z-10 whitespace-nowrap rounded-tcs-md bg-grey-900 px-2 py-1 text-xs text-white"
            style={{ left: Math.min(hover * (BAR + GAP), width - 60) }}
          >
            {label(hover)}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-grey-600">{t("intel.trend.chartKey")}</p>
      <table className="sr-only">
        <caption>{t("intel.trend.chart")}</caption>
        <tbody>
          {weekly.map((count, i) => (
            <tr key={i}>
              <td>{label(i)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
