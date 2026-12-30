"use client";

import { useAuth, useUserDoc } from "@/components/providers";
import { SPECIAL_PERSON, isSpecial } from "@/lib/special";
import { Card, CardTitle } from "@/components/ui";
import { MacroBar, ProgressRing } from "@/components/progress-ring";
import { useRef, useState } from "react";
import { MealLogger, type MealLoggerHandle } from "@/components/meal-logger";
import { GAP_CARD_FROM_HOUR, GAP_MIN_KCAL, GapCard } from "@/components/gap-card";
import { MealList } from "@/components/meal-list";
import { WeightLog } from "@/components/weight-log";
import { Celebration } from "@/components/celebration";
import { useMealsForDate, useTodayKey } from "@/components/use-meals";
import { greeting, prettyDate } from "@/lib/dates";
import { sumItems } from "@/lib/meals";
import { GOALS } from "@/lib/targets";

export default function TodayPage() {
  const { user } = useAuth();
  const { data } = useUserDoc();
  const special = isSpecial(user?.uid);
  const date = useTodayKey();
  const { meals, error: mealsError } = useMealsForDate(date);
  const logger = useRef<MealLoggerHandle>(null);
  const [showIdeas, setShowIdeas] = useState(false);

  const profile = data?.profile;
  const targets = data?.targets;
  if (!profile || !targets) return null;

  const eaten = sumItems(meals.map((m) => m.totals));
  const remaining = targets.kcal - eaten.kcal;
  const over = remaining < 0;
  const gapWorthShowing = remaining >= GAP_MIN_KCAL;
  const evening = new Date().getHours() >= GAP_CARD_FROM_HOUR;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-muted">{prettyDate()}</p>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          {greeting()}
          {special ? (
            <>
              , {SPECIAL_PERSON.name} <span className="text-[#ec4899]" aria-hidden>❤</span>
            </>
          ) : profile.name ? (
            `, ${profile.name}`
          ) : (
            ""
          )}
        </h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Calories + macros, weigh-in */}
        <div className="space-y-6 lg:self-start">
        <Card>
          <CardTitle>Calories</CardTitle>
          <ProgressRing value={eaten.kcal} max={targets.kcal} size={220}>
            <span className="text-4xl font-semibold tabular-nums">{Math.abs(remaining).toLocaleString()}</span>
            <span className="text-sm text-muted">{over ? "kcal over target" : "kcal left"}</span>
          </ProgressRing>
          {gapWorthShowing && !evening && !showIdeas && (
            <div className="mt-2 text-center">
              <button onClick={() => setShowIdeas(true)} className="text-xs font-medium text-accent hover:underline">
                Ideas to reach your target
              </button>
            </div>
          )}
          <p className="mt-4 text-center text-sm text-muted">
            <span className="text-fg tabular-nums">{eaten.kcal.toLocaleString()}</span> eaten of{" "}
            <span className="text-fg tabular-nums">{targets.kcal.toLocaleString()}</span> kcal
          </p>

          <div className="mt-6 space-y-4">
            <MacroBar label="Protein" value={eaten.proteinG} max={targets.proteinG} />
            <MacroBar label="Carbs" value={eaten.carbsG} max={targets.carbsG} />
            <MacroBar label="Fat" value={eaten.fatG} max={targets.fatG} />
          </div>
        </Card>

        <Card>
          <CardTitle>Weigh-in</CardTitle>
          <WeightLog />
        </Card>
        </div>

        <div className="space-y-6">
          {gapWorthShowing && (evening || showIdeas) && (
            <GapCard targets={targets} meals={meals} onPick={(draft) => logger.current?.open(draft)} />
          )}
          <MealLogger date={date} ref={logger} />

          <Card>
            <CardTitle>Today&apos;s meals</CardTitle>
            {mealsError ? <p className="text-sm text-danger">{mealsError}</p> : <MealList meals={meals} />}
          </Card>
        </div>
      </div>

      {/* How the target was worked out */}
      <Card>
        <CardTitle>Your plan</CardTitle>
        <div className={`grid grid-cols-2 gap-3 ${targets.calibration ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
          {[
            { label: "Resting burn (BMR)", value: targets.bmr.toLocaleString() },
            { label: "Daily burn (TDEE)", value: targets.tdee.toLocaleString() },
            {
              label: profile.goal === "gain" ? "Daily surplus" : profile.goal === "lose" ? "Daily deficit" : "Adjustment",
              value: `${targets.adjustment > 0 ? "+" : ""}${targets.adjustment}`,
            },
            ...(targets.calibration
              ? [{ label: "Calibration", value: `${targets.calibration > 0 ? "+" : ""}${targets.calibration}` }]
              : []),
            { label: "Daily target", value: targets.kcal.toLocaleString(), strong: true },
          ].map((s) => (
            <div key={s.label} className="rounded-xl bg-surface-2 p-3">
              <p className="text-xs text-muted">{s.label}</p>
              <p className={`mt-1 text-lg font-semibold tabular-nums ${s.strong ? "text-accent" : ""}`}>{s.value}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">
          Goal: <span className="text-fg">{GOALS[profile.goal].label}</span>
          {profile.goal !== "maintain" && (
            <>
              {" "}
              at <span className="text-fg">{profile.paceKgPerWeek} kg a week</span>
            </>
          )}
          . Protein target is {targets.proteinG}g a day.
        </p>
      </Card>

      {special && <Celebration day={date} reached={eaten.kcal >= targets.kcal} />}

      {/* Room for the fixed meal bar on phones */}
      <div className="h-40 md:hidden" aria-hidden />
    </div>
  );
}
