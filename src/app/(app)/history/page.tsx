"use client";

import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useUserDoc } from "@/components/providers";
import { Card, CardTitle, cn } from "@/components/ui";
import { MacroBar } from "@/components/progress-ring";
import { MealList } from "@/components/meal-list";
import { MealLogger } from "@/components/meal-logger";
import { useMealsInRange, useTodayKey } from "@/components/use-meals";
import { addDays, dayRange, fromKey, relativeDayLabel } from "@/lib/dates";
import { sumItems, type Meal } from "@/lib/meals";

const DAYS = 7;

/** Colour for a day's calories vs target. For weight gain, falling short is the thing to catch. */
function dayStatus(kcal: number, target: number): string {
  if (kcal === 0) return "bg-surface-2";
  const pct = kcal / target;
  if (pct >= 0.95) return "bg-success";
  if (pct >= 0.75) return "bg-warning";
  return "bg-danger";
}

function WeekChart({
  days,
  totals,
  target,
  selected,
  onSelect,
}: {
  days: string[];
  totals: Map<string, number>;
  target: number;
  selected: string;
  onSelect: (day: string) => void;
}) {
  const max = Math.max(target * 1.25, ...days.map((d) => totals.get(d) ?? 0));
  const targetPct = (target / max) * 100;

  return (
    <div className="relative">
      {/* target line */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40">
        <div className="absolute inset-x-0 border-t border-dashed border-muted/60" style={{ bottom: `${targetPct}%` }}>
          <span className="absolute -top-5 right-0 text-[11px] text-muted">target {target.toLocaleString()}</span>
        </div>
      </div>
      <div className="flex gap-2">
        {days.map((d) => {
          const kcal = totals.get(d) ?? 0;
          const isSel = d === selected;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onSelect(d)}
              aria-pressed={isSel}
              aria-label={`${relativeDayLabel(d)}: ${kcal} kcal`}
              className="group flex flex-1 flex-col items-center gap-2"
            >
              <div className="flex h-40 w-full items-end justify-center">
                <div
                  className={cn("w-full max-w-10 rounded-t-lg transition-all", dayStatus(kcal, target), !isSel && "opacity-60 group-hover:opacity-90")}
                  style={{ height: `${Math.max((kcal / max) * 100, kcal > 0 ? 3 : 2)}%` }}
                />
              </div>
              <span className={cn("text-[11px] tabular-nums", isSel ? "font-semibold text-fg" : "text-muted")}>
                {fromKey(d).toLocaleDateString("en-GB", { weekday: "short" })}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function HistoryPage() {
  const { data } = useUserDoc();
  const today = useTodayKey();
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked && picked <= today ? picked : today;

  const days = dayRange(selected, DAYS);
  const { meals, error } = useMealsInRange(days[0]!, selected);

  const targets = data?.targets;
  if (!targets) return null;

  const byDay = new Map<string, Meal[]>();
  for (const m of meals) byDay.set(m.date, [...(byDay.get(m.date) ?? []), m]);
  const kcalByDay = new Map(days.map((d) => [d, sumItems((byDay.get(d) ?? []).map((m) => m.totals)).kcal]));

  const dayMeals = byDay.get(selected) ?? [];
  const dayTotals = sumItems(dayMeals.map((m) => m.totals));

  const loggedDays = days.filter((d) => (kcalByDay.get(d) ?? 0) > 0);
  const avg = loggedDays.length ? Math.round(loggedDays.reduce((s, d) => s + (kcalByDay.get(d) ?? 0), 0) / loggedDays.length) : 0;
  const hitDays = loggedDays.filter((d) => (kcalByDay.get(d) ?? 0) >= targets.kcal * 0.95).length;

  const select = (d: string) => setPicked(d > today ? today : d);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">History</h1>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
          <button onClick={() => select(addDays(selected, -1))} aria-label="Previous day" className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg">
            <ChevronLeft className="size-5" />
          </button>
          <label className="relative flex min-w-32 cursor-pointer items-center justify-center gap-2 px-2 text-sm font-medium">
            <CalendarDays className="size-4 text-muted" />
            {relativeDayLabel(selected, today)}
            <input
              type="date"
              value={selected}
              max={today}
              onChange={(e) => e.target.value && select(e.target.value)}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker();
                } catch {
                  // older browsers open the picker on their own
                }
              }}
              aria-label="Pick a date"
              className="absolute inset-0 cursor-pointer opacity-0 [color-scheme:dark]"
            />
          </label>
          <button
            onClick={() => select(addDays(selected, 1))}
            disabled={selected >= today}
            aria-label="Next day"
            className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      </header>

      <Card>
        <CardTitle
          action={
            <span className="text-xs text-muted">
              {loggedDays.length ? (
                <>
                  avg <span className="text-fg tabular-nums">{avg.toLocaleString()}</span> kcal · target hit{" "}
                  <span className="text-fg tabular-nums">
                    {hitDays}/{loggedDays.length}
                  </span>{" "}
                  days
                </>
              ) : (
                "No meals logged this week"
              )}
            </span>
          }
        >
          7 days
        </CardTitle>
        <div className="pt-4">
          <WeekChart days={days} totals={kcalByDay} target={targets.kcal} selected={selected} onSelect={select} />
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-success" /> 95%+ of target</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-warning" /> 75–95%</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-danger" /> under 75%</span>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card className="lg:self-start">
          <CardTitle>{relativeDayLabel(selected, today)}</CardTitle>
          <p className="text-3xl font-semibold tabular-nums">
            {dayTotals.kcal.toLocaleString()}
            <span className="ml-1 text-base font-normal text-muted">/ {targets.kcal.toLocaleString()} kcal</span>
          </p>
          <div className="mt-5 space-y-4">
            <MacroBar label="Calories" value={dayTotals.kcal} max={targets.kcal} unit="" />
            <MacroBar label="Protein" value={dayTotals.proteinG} max={targets.proteinG} />
            <MacroBar label="Carbs" value={dayTotals.carbsG} max={targets.carbsG} />
            <MacroBar label="Fat" value={dayTotals.fatG} max={targets.fatG} />
          </div>
        </Card>

        <div className="space-y-6">
          <MealLogger date={selected} title={selected === today ? "Log a meal" : `Add a meal to ${relativeDayLabel(selected, today)}`} />
          <Card>
            <CardTitle>Meals</CardTitle>
            {error ? (
              <p className="text-sm text-danger">{error}</p>
            ) : (
              <MealList meals={dayMeals} emptyText={selected === today ? "Nothing logged yet today." : "Nothing logged on this day."} />
            )}
          </Card>
        </div>
      </div>

      {/* Room for the fixed meal bar on phones */}
      <div className="h-40 md:hidden" aria-hidden />
    </div>
  );
}
