"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { addDays, daysBetween, shortDate } from "@/lib/dates";
import { trailingAverage, type WeighIn } from "@/lib/progress";
import type { Plan } from "@/lib/types";

const HEIGHT = 260;
const M = { top: 14, right: 14, bottom: 28, left: 44 };

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceStep(span: number) {
  if (span <= 2) return 0.5;
  if (span <= 6) return 1;
  if (span <= 15) return 2;
  return 5;
}

/**
 * Weigh-ins (dots), their 7-day average (solid accent line) and the planned path (dashed).
 * Each series has its own mark shape, so it reads without relying on colour.
 */
export function WeightChart({
  weights,
  from,
  to,
  plan,
  expectedPerWeek,
}: {
  weights: WeighIn[];
  from: string;
  to: string;
  plan?: Plan;
  expectedPerWeek: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);

  const visible = weights.filter((w) => w.date >= from && w.date <= to);
  const avg = visible.map((w) => ({ date: w.date, kg: trailingAverage(weights, w.date) ?? w.kg }));

  const planAt = (date: string) => (plan ? plan.startWeightKg + (expectedPerWeek / 7) * daysBetween(plan.startDate, date) : null);
  const planFrom = plan && plan.startDate > from ? plan.startDate : from;
  const planLine = plan && planFrom <= to ? [planFrom, to].map((d) => ({ date: d, kg: planAt(d)! })) : [];

  const values = [...visible.map((w) => w.kg), ...avg.map((a) => a.kg), ...planLine.map((p) => p.kg)];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = niceStep(hi - lo + 1);
  const yMin = Math.floor((lo - 0.3) / step) * step;
  const yMax = Math.ceil((hi + 0.3) / step) * step;
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + 1e-9; v += step) ticks.push(Math.round(v * 10) / 10);

  const spanDays = Math.max(daysBetween(from, to), 1);
  const innerW = Math.max(width - M.left - M.right, 10);
  const innerH = HEIGHT - M.top - M.bottom;
  const x = (date: string) => M.left + (daysBetween(from, date) / spanDays) * innerW;
  const y = (kg: number) => M.top + (1 - (kg - yMin) / (yMax - yMin || 1)) * innerH;
  const path = (pts: { date: string; kg: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.kg).toFixed(1)}`).join(" ");

  const xTicks = Array.from({ length: 5 }, (_, i) => addDays(from, Math.round((spanDays * i) / 4)));

  function onMove(e: PointerEvent<SVGRectElement>) {
    if (visible.length === 0) return;
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = visible[0]!;
    for (const w of visible) if (Math.abs(x(w.date) - px) < Math.abs(x(best.date) - px)) best = w;
    setHover(best.date);
  }

  const hw = hover ? visible.find((w) => w.date === hover) : undefined;
  const ha = hover ? avg.find((a) => a.date === hover) : undefined;
  const hp = hover ? planAt(hover) : null;
  const tipLeft = hw ? Math.min(Math.max(x(hw.date) - 80, 0), Math.max(width - 160, 0)) : 0;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-muted" /> Weigh-ins
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-accent" /> 7-day average
        </span>
        {planLine.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-fg/50" /> Plan ({expectedPerWeek > 0 ? "+" : ""}
            {expectedPerWeek} kg/week)
          </span>
        )}
      </div>

      <div ref={ref} className="relative">
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label="Weight over time" className="block select-none">
            {/* grid + y labels */}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
                <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--muted)" className="tabular-nums">
                  {Number.isInteger(t) ? t : t.toFixed(1)}
                </text>
              </g>
            ))}
            {/* x labels */}
            {xTicks.map((d, i) => (
              <text
                key={d + i}
                x={x(d)}
                y={HEIGHT - 8}
                fontSize={11}
                fill="var(--muted)"
                textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}
              >
                {shortDate(d)}
              </text>
            ))}

            {planLine.length === 2 && (
              <path d={path(planLine)} fill="none" stroke="var(--fg)" strokeOpacity={0.5} strokeWidth={1.5} strokeDasharray="5 5" />
            )}
            {avg.length > 1 && (
              <path d={path(avg)} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            )}
            {visible.map((w) => (
              <circle
                key={w.date}
                cx={x(w.date)}
                cy={y(w.kg)}
                r={hover === w.date ? 5.5 : 4}
                fill={hover === w.date ? "var(--fg)" : "var(--muted)"}
                stroke="var(--surface)"
                strokeWidth={2}
              />
            ))}

            {hw && (
              <line x1={x(hw.date)} x2={x(hw.date)} y1={M.top} y2={HEIGHT - M.bottom} stroke="var(--muted)" strokeWidth={1} strokeOpacity={0.6} pointerEvents="none" />
            )}

            {/* hit area larger than the marks */}
            <rect
              x={M.left - 10}
              y={0}
              width={innerW + 20}
              height={HEIGHT}
              fill="transparent"
              onPointerMove={onMove}
              onPointerDown={onMove}
              onPointerLeave={() => setHover(null)}
            />
          </svg>
        )}

        {hw && (
          <div
            className="pointer-events-none absolute top-0 w-40 rounded-xl border border-line bg-surface-2 p-2.5 text-xs shadow-lg"
            style={{ left: tipLeft }}
          >
            <p className="mb-1 font-medium text-fg">{shortDate(hw.date)}</p>
            <p className="flex justify-between text-muted">
              Weighed <span className="tabular-nums text-fg">{hw.kg.toFixed(1)} kg</span>
            </p>
            {ha && (
              <p className="flex justify-between text-muted">
                7-day avg <span className="tabular-nums text-fg">{ha.kg.toFixed(1)} kg</span>
              </p>
            )}
            {hp !== null && hw.date >= (plan?.startDate ?? "") && (
              <p className="flex justify-between text-muted">
                Plan <span className="tabular-nums text-fg">{hp.toFixed(1)} kg</span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
