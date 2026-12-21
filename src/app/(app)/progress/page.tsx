"use client";

import { useState, type ReactNode } from "react";
import { Check, Gauge, Info, Scale, Trash2, TrendingUp } from "lucide-react";
import { useAuth, useUserDoc } from "@/components/providers";
import { Button, Card, CardTitle, Segmented, cn } from "@/components/ui";
import { WeightChart } from "@/components/weight-chart";
import { WeightLog } from "@/components/weight-log";
import { useMealsInRange, useTodayKey, useWeights } from "@/components/use-meals";
import { addDays, daysBetween, relativeDayLabel, shortDate } from "@/lib/dates";
import {
  ADJUST_COOLDOWN_DAYS,
  CHECK_WINDOW_DAYS,
  assessTarget,
  trailingAverage,
  weeklySummaries,
  type Assessment,
  type WeighIn,
} from "@/lib/progress";
import { applyTargetChange, deleteWeight, saveProfile } from "@/lib/user-data";
import type { Profile, Targets, UserDoc } from "@/lib/types";

type Range = "4w" | "12w" | "all";
const WEEKS_IN_TABLE = 6;

const kgSigned = (n: number, digits = 1) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}`;
const rate = (n: number) => `${kgSigned(n, 2)} kg/week`;

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </Card>
  );
}

function TargetCheck({
  assessment,
  data,
  profile,
  targets,
  currentKg,
  today,
}: {
  assessment: Assessment;
  data: UserDoc;
  profile: Profile;
  targets: Targets;
  currentKg: number | null;
  today: string;
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const drift = currentKg !== null ? currentKg - profile.weightKg : 0;
  const goalWord = profile.goal === "gain" ? "gain" : profile.goal === "lose" ? "loss" : "change";

  async function run(action: () => Promise<void>, doneText: string) {
    setBusy(true);
    try {
      await action();
      setDone(doneText);
    } catch (err) {
      console.error(err);
      setDone("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  let icon = <Info className="size-5 text-muted" />;
  let title = "";
  let body: ReactNode = null;
  let action: ReactNode = null;

  switch (assessment.status) {
    case "need-weights":
      title = "Not enough weigh-ins yet";
      body = (
        <>
          The check needs at least 4 weigh-ins spread over 10+ days within the last {CHECK_WINDOW_DAYS} days. You have{" "}
          {assessment.weighIns} so far. Weigh in 3–4 mornings a week and it will start working.
        </>
      );
      break;
    case "need-meals":
      title = "Log meals on more days";
      body = (
        <>
          Your trend is {rate(assessment.perWeek)}, but meals are logged on only {assessment.loggedDays} of the last {CHECK_WINDOW_DAYS} days.
          With at least 7 logged days, the app can tell whether the target or your eating needs to change.
        </>
      );
      break;
    case "on-track":
      icon = <Check className="size-5 text-success" />;
      title = "On track";
      body = (
        <>
          You&apos;re changing at {rate(assessment.perWeek)} against a plan of {rate(assessment.expectedPerWeek)}, eating about{" "}
          {assessment.avgIntake.toLocaleString()} kcal on logged days. Keep the current target.
        </>
      );
      break;
    case "recently-adjusted":
      icon = <Gauge className="size-5 text-muted" />;
      title = "Target changed recently";
      body = (
        <>
          The target was adjusted on {data.lastCalibratedOn ? shortDate(data.lastCalibratedOn) : "a recent day"}. Give it{" "}
          {assessment.daysUntilCheck} more day{assessment.daysUntilCheck === 1 ? "" : "s"} so the new intake shows up on the scale.
          Current trend: {rate(assessment.perWeek)} (plan {rate(assessment.expectedPerWeek)}).
        </>
      );
      break;
    case "eat-target-first": {
      icon = <Info className="size-5 text-warning" />;
      const pct = Math.round((assessment.avgIntake / targets.kcal) * 100);
      title = assessment.direction === "more" ? "Eat your target before raising it" : "Eating above target";
      body = (
        <>
          Your weight is changing at {rate(assessment.perWeek)} (plan {rate(assessment.expectedPerWeek)}), but on logged days you averaged{" "}
          {assessment.avgIntake.toLocaleString()} kcal, which is {pct}% of your {targets.kcal.toLocaleString()} target.{" "}
          {assessment.direction === "more"
            ? "The target isn't the problem yet. Hit it for two weeks first; the chips under the meal box and calorie-dense foods (milk, shakes, nuts, an extra paratha) help."
            : "Get closer to the target for two weeks before changing it."}
        </>
      );
      break;
    }
    case "adjust": {
      const s = assessment.suggestionKcal;
      icon = <TrendingUp className="size-5 text-accent" />;
      title = `Suggested: ${s > 0 ? "+" : "−"}${Math.abs(s)} kcal a day`;
      body = (
        <>
          You ate close to your target (about {assessment.avgIntake.toLocaleString()} kcal on logged days), but your weight changed at{" "}
          {rate(assessment.perWeek)} instead of {rate(assessment.expectedPerWeek)}. Your body burns{" "}
          {s > 0 ? "more" : "less"} than the formula estimated, so the target should move to{" "}
          <span className="font-medium text-fg">{(targets.kcal + s).toLocaleString()} kcal</span>.
          {currentKg !== null && Math.abs(drift) >= 0.5 && <> Your profile weight will also update to {currentKg.toFixed(1)} kg.</>}
        </>
      );
      action =
        user && currentKg !== null ? (
          <Button
            disabled={busy}
            onClick={() =>
              run(
                () => applyTargetChange(user.uid, { profile, targets }, s, currentKg, today),
                `New target: ${(targets.kcal + s).toLocaleString()} kcal. Next check in ${ADJUST_COOLDOWN_DAYS} days.`,
              )
            }
          >
            Apply new target
          </Button>
        ) : null;
      break;
    }
  }

  // Weight moved a lot since the profile was saved: offer to refresh BMR/TDEE and protein.
  const offerWeightUpdate =
    assessment.status !== "adjust" && currentKg !== null && Math.abs(drift) >= 1 && user;

  return (
    <Card>
      <CardTitle>Target check</CardTitle>
      <div className="flex gap-3">
        <div className="mt-0.5 shrink-0">{icon}</div>
        <div className="min-w-0">
          <p className="font-medium">{title}</p>
          <p className="mt-1 text-sm text-muted">{body}</p>
          {done ? (
            <p className="mt-3 text-sm text-success">{done}</p>
          ) : (
            (action || offerWeightUpdate) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {action}
                {offerWeightUpdate && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      run(
                        () =>
                          saveProfile(user.uid, { ...profile, weightKg: Math.round(currentKg * 10) / 10 }, { calibrationKcal: data.calibrationKcal ?? 0 }),
                        "Targets updated for your current weight.",
                      )
                    }
                  >
                    Update targets for {currentKg.toFixed(1)} kg
                  </Button>
                )}
              </div>
            )
          )}
          <p className="mt-4 text-xs text-muted">
            Looks at the last {CHECK_WINDOW_DAYS} days: the straight-line trend through your weigh-ins and the calories you logged. Plan {goalWord}:{" "}
            {rate(assessment.expectedPerWeek)}.
            {!!data.calibrationKcal && (
              <>
                {" "}
                Current calibration: {data.calibrationKcal > 0 ? "+" : ""}
                {data.calibrationKcal} kcal.
              </>
            )}
          </p>
        </div>
      </div>
    </Card>
  );
}

function RecentWeighIns({ weights, today }: { weights: WeighIn[]; today: string }) {
  const { user } = useAuth();
  const recent = weights.slice(-7).reverse();
  if (recent.length === 0) return null;
  return (
    <ul className="mt-4 divide-y divide-line border-t border-line">
      {recent.map((w) => (
        <li key={w.date} className="flex items-center justify-between py-2 text-sm">
          <span className="text-muted">{relativeDayLabel(w.date, today)}</span>
          <span className="flex items-center gap-2">
            <span className="tabular-nums">{w.kg.toFixed(1)} kg</span>
            <button
              onClick={() => user && void deleteWeight(user.uid, w.date)}
              aria-label={`Delete weigh-in on ${w.date}`}
              className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-danger"
            >
              <Trash2 className="size-3.5" />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function ProgressPage() {
  const { data } = useUserDoc();
  const today = useTodayKey();
  const { weights, loading } = useWeights();
  const { meals } = useMealsInRange(addDays(today, -(WEEKS_IN_TABLE * 7 - 1)), today);
  const [range, setRange] = useState<Range>("12w");

  const profile = data?.profile;
  const targets = data?.targets;
  if (!data || !profile || !targets) return null;

  const dailyKcal = new Map<string, number>();
  for (const m of meals) dailyKcal.set(m.date, (dailyKcal.get(m.date) ?? 0) + m.totals.kcal);

  const currentKg = trailingAverage(weights, today) ?? weights.at(-1)?.kg ?? null;
  const plan = data.plan ?? (weights[0] ? { startDate: weights[0].date, startWeightKg: weights[0].kg } : undefined);
  const assessment = assessTarget({
    weights,
    dailyKcal,
    today,
    targetKcal: targets.kcal,
    goal: profile.goal,
    paceKgPerWeek: profile.paceKgPerWeek,
    lastCalibratedOn: data.lastCalibratedOn,
  });
  const expectedPerWeek = assessment.expectedPerWeek;
  const trend = "perWeek" in assessment ? assessment.perWeek : null;

  const firstDate = weights[0]?.date ?? today;
  const from =
    range === "4w" ? addDays(today, -27) : range === "12w" ? addDays(today, -83) : firstDate < addDays(today, -13) ? firstDate : addDays(today, -13);
  const inRange = weights.filter((w) => w.date >= from);

  const weeks = weeklySummaries(weights, today, WEEKS_IN_TABLE).map((w) => {
    const days = [...dailyKcal.entries()].filter(([d, k]) => d >= w.start && d <= w.end && k > 0);
    return { ...w, loggedDays: days.length, avgKcal: days.length ? Math.round(days.reduce((s, [, k]) => s + k, 0) / days.length) : null };
  });

  const sinceStart = currentKg !== null && plan ? currentKg - plan.startWeightKg : null;
  const weeksSinceStart = plan ? Math.max(daysBetween(plan.startDate, today) / 7, 0) : 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Progress</h1>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Current weight"
          value={currentKg !== null ? `${currentKg.toFixed(1)} kg` : "–"}
          sub={currentKg !== null ? "average of the last 7 days" : "log a weigh-in to start"}
        />
        <Stat
          label="Since start"
          value={sinceStart !== null ? `${kgSigned(sinceStart)} kg` : "–"}
          sub={plan ? `from ${plan.startWeightKg.toFixed(1)} kg on ${shortDate(plan.startDate)} (${weeksSinceStart.toFixed(1)} weeks)` : undefined}
        />
        <Stat
          label="Trend, last 3 weeks"
          value={trend !== null ? rate(trend) : "–"}
          sub={`plan ${rate(expectedPerWeek)}`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card className="lg:row-span-2">
          <CardTitle
            action={
              <div className="w-48">
                <Segmented
                  label="Range"
                  value={range}
                  onChange={setRange}
                  options={[
                    { value: "4w", label: "4 wk" },
                    { value: "12w", label: "12 wk" },
                    { value: "all", label: "All" },
                  ]}
                />
              </div>
            }
          >
            Weight
          </CardTitle>
          {loading ? (
            <div className="h-72" />
          ) : inRange.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <Scale className="size-8 text-muted" />
              <p className="mt-3 max-w-xs text-sm text-muted">No weigh-ins in this range yet. Log one and your trend line appears here.</p>
            </div>
          ) : (
            <WeightChart weights={weights} from={from} to={today} plan={plan} expectedPerWeek={expectedPerWeek} />
          )}
        </Card>

        <Card>
          <CardTitle>Log weight</CardTitle>
          <WeightLog withDate />
          <RecentWeighIns weights={weights} today={today} />
        </Card>

        <TargetCheck assessment={assessment} data={data} profile={profile} targets={targets} currentKg={currentKg} today={today} />
      </div>

      <Card>
        <CardTitle>Weekly summary</CardTitle>
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="pb-2 font-medium">Week</th>
                <th className="pb-2 text-right font-medium">Avg weight</th>
                <th className="pb-2 text-right font-medium">Change</th>
                <th className="pb-2 text-right font-medium">Avg kcal</th>
                <th className="pb-2 text-right font-medium">Days logged</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...weeks].reverse().map((w, i, arr) => {
                const prev = arr[i + 1];
                const change = w.avgKg !== null && prev?.avgKg != null ? w.avgKg - prev.avgKg : null;
                const kcalPct = w.avgKcal !== null ? w.avgKcal / targets.kcal : null;
                return (
                  <tr key={w.start} className="tabular-nums">
                    <td className="py-2.5 text-muted">
                      {shortDate(w.start)} – {i === 0 ? "today" : shortDate(w.end)}
                    </td>
                    <td className="py-2.5 text-right">{w.avgKg !== null ? `${w.avgKg.toFixed(1)} kg` : "–"}</td>
                    <td className="py-2.5 text-right">{change !== null ? `${kgSigned(change)} kg` : "–"}</td>
                    <td className="py-2.5 text-right">
                      {w.avgKcal !== null ? (
                        <span className="inline-flex items-center justify-end gap-1.5">
                          <span
                            className={cn(
                              "size-2 rounded-full",
                              kcalPct! >= 0.95 ? "bg-success" : kcalPct! >= 0.75 ? "bg-warning" : "bg-danger",
                            )}
                            aria-hidden
                          />
                          {w.avgKcal.toLocaleString()}
                        </span>
                      ) : (
                        "–"
                      )}
                    </td>
                    <td className="py-2.5 text-right text-muted">{w.loggedDays}/7</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">
          Avg kcal counts only days with meals logged. Dot: green 95%+ of today&apos;s target, amber 75–95%, red below.
        </p>
      </Card>
    </div>
  );
}
