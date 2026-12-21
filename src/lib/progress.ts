import { addDays, daysBetween } from "./dates";
import { KCAL_PER_KG } from "./targets";
import type { Goal } from "./types";

/** One weigh-in. Stored at users/{uid}/weights/{date}: one per day, a new one replaces the old. */
export interface WeighIn {
  date: string;
  kg: number;
}

/** Days of data the target check looks at. */
export const CHECK_WINDOW_DAYS = 21;
/** Minimum gap between two target adjustments. */
export const ADJUST_COOLDOWN_DAYS = 14;
/** Gap between actual and planned rate (kg/week) still counted as on track. */
const ON_TRACK_MARGIN = 0.1;
/** Biggest single adjustment, and biggest total calibration. */
const MAX_STEP_KCAL = 250;
export const MAX_CALIBRATION_KCAL = 800;

/** Average of weigh-ins in the `days` days ending on `date`; null when there are none. */
export function trailingAverage(weights: WeighIn[], date: string, days = 7): number | null {
  const from = addDays(date, -(days - 1));
  const inRange = weights.filter((w) => w.date >= from && w.date <= date);
  if (inRange.length === 0) return null;
  return inRange.reduce((s, w) => s + w.kg, 0) / inRange.length;
}

export interface WeekSummary {
  start: string;
  end: string;
  avgKg: number | null;
  weighIns: number;
}

/** `count` 7-day blocks ending today, oldest first. */
export function weeklySummaries(weights: WeighIn[], today: string, count: number): WeekSummary[] {
  return Array.from({ length: count }, (_, i) => {
    const end = addDays(today, -7 * (count - 1 - i));
    const start = addDays(end, -6);
    const inWeek = weights.filter((w) => w.date >= start && w.date <= end);
    return {
      start,
      end,
      weighIns: inWeek.length,
      avgKg: inWeek.length ? inWeek.reduce((s, w) => s + w.kg, 0) / inWeek.length : null,
    };
  });
}

/**
 * Trend in kg/week from a least-squares line through the weigh-ins between from and to.
 * A straight-line fit is much less jumpy than comparing two single days.
 */
export function trendPerWeek(weights: WeighIn[], from: string, to: string): { perWeek: number; n: number; spanDays: number } | null {
  const pts = weights.filter((w) => w.date >= from && w.date <= to).map((w) => ({ x: daysBetween(from, w.date), y: w.kg }));
  if (pts.length < 2) return null;
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  if (sxx === 0) return null;
  const slope = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx;
  const xs = pts.map((p) => p.x);
  return { perWeek: slope * 7, n, spanDays: Math.max(...xs) - Math.min(...xs) };
}

export type Assessment =
  | { status: "need-weights"; weighIns: number; spanDays: number; expectedPerWeek: number }
  | { status: "need-meals"; loggedDays: number; perWeek: number; expectedPerWeek: number }
  | { status: "on-track" | "recently-adjusted"; perWeek: number; expectedPerWeek: number; avgIntake: number; daysUntilCheck?: number }
  | { status: "eat-target-first"; perWeek: number; expectedPerWeek: number; avgIntake: number; direction: "more" | "less" }
  | { status: "adjust"; perWeek: number; expectedPerWeek: number; avgIntake: number; suggestionKcal: number };

/**
 * Compares the real weight trend over the last 3 weeks with the plan and suggests a change.
 * It only suggests changing the target when you've actually been eating close to it;
 * otherwise the fix is to eat the target, not to move it.
 */
export function assessTarget(input: {
  weights: WeighIn[];
  /** kcal eaten per day (YYYY-MM-DD → kcal), only days with something logged */
  dailyKcal: Map<string, number>;
  today: string;
  targetKcal: number;
  goal: Goal;
  paceKgPerWeek: number;
  lastCalibratedOn?: string;
}): Assessment {
  const { weights, dailyKcal, today, targetKcal, goal } = input;
  const expectedPerWeek = goal === "gain" ? input.paceKgPerWeek : goal === "lose" ? -input.paceKgPerWeek : 0;
  const from = addDays(today, -(CHECK_WINDOW_DAYS - 1));

  const trend = trendPerWeek(weights, from, today);
  if (!trend || trend.n < 4 || trend.spanDays < 10) {
    return {
      status: "need-weights",
      weighIns: trend?.n ?? weights.filter((w) => w.date >= from).length,
      spanDays: trend?.spanDays ?? 0,
      expectedPerWeek,
    };
  }
  const perWeek = Math.round(trend.perWeek * 100) / 100 || 0;

  const logged = [...dailyKcal.entries()].filter(([d, k]) => d >= from && d <= today && k > 0);
  if (logged.length < 7) return { status: "need-meals", loggedDays: logged.length, perWeek, expectedPerWeek };
  const avgIntake = Math.round(logged.reduce((s, [, k]) => s + k, 0) / logged.length);

  const gap = trend.perWeek - expectedPerWeek; // negative: weight is lower than planned
  if (Math.abs(gap) <= ON_TRACK_MARGIN) return { status: "on-track", perWeek, expectedPerWeek, avgIntake };

  const adherence = avgIntake / targetKcal;
  if (gap < 0 && adherence < 0.9) return { status: "eat-target-first", perWeek, expectedPerWeek, avgIntake, direction: "more" };
  if (gap > 0 && adherence > 1.1) return { status: "eat-target-first", perWeek, expectedPerWeek, avgIntake, direction: "less" };

  if (input.lastCalibratedOn) {
    const since = daysBetween(input.lastCalibratedOn, today);
    if (since < ADJUST_COOLDOWN_DAYS) {
      return { status: "recently-adjusted", perWeek, expectedPerWeek, avgIntake, daysUntilCheck: ADJUST_COOLDOWN_DAYS - since };
    }
  }

  // Energy needed to close the gap: kg/week × 7,700 kcal/kg ÷ 7 days, in steps of 50, capped per step.
  const raw = (-gap * KCAL_PER_KG) / 7;
  const size = Math.min(MAX_STEP_KCAL, Math.max(100, Math.round(Math.abs(raw) / 50) * 50));
  return { status: "adjust", perWeek, expectedPerWeek, avgIntake, suggestionKcal: Math.sign(raw) * size };
}
