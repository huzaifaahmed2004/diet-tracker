"use client";

import { useState, type FormEvent } from "react";
import { ACTIVITY_LEVELS, GOALS, PACE_OPTIONS, calcTargets, cmToFtIn, ftInToCm, validateProfile } from "@/lib/targets";
import type { Activity, Goal, Profile, Sex } from "@/lib/types";
import { Button, Card, ChoiceCard, Field, Segmented, inputClass } from "./ui";

type HeightUnit = "ftin" | "cm";

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));

export function ProfileForm({
  initial,
  submitLabel,
  onSubmit,
  calibrationKcal = 0,
}: {
  initial?: Partial<Profile>;
  /** learned correction already applied to the target, so the preview matches what gets saved */
  calibrationKcal?: number;
  submitLabel: string;
  onSubmit: (p: Profile) => Promise<void>;
}) {
  const start = initial?.heightCm ? cmToFtIn(initial.heightCm) : null;

  const [name, setName] = useState(initial?.name ?? "");
  const [age, setAge] = useState(initial?.age?.toString() ?? "");
  const [sex, setSex] = useState<Sex | undefined>(initial?.sex);
  const [heightUnit, setHeightUnit] = useState<HeightUnit>("ftin");
  const [heightCm, setHeightCm] = useState(initial?.heightCm?.toString() ?? "");
  const [ft, setFt] = useState(start ? String(start.ft) : "");
  const [inch, setInch] = useState(start ? String(start.inch) : "");
  const [weightKg, setWeightKg] = useState(initial?.weightKg?.toString() ?? "");
  const [activity, setActivity] = useState<Activity | undefined>(initial?.activity);
  const [goal, setGoal] = useState<Goal>(initial?.goal ?? "gain");
  const [pace, setPace] = useState<number>(initial?.paceKgPerWeek ?? 0.25);

  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const resolvedHeight = heightUnit === "cm" ? num(heightCm) : ftInToCm(num(ft), num(inch) || 0);

  const draft: Partial<Profile> = {
    name: name.trim(),
    age: num(age),
    sex,
    heightCm: resolvedHeight,
    weightKg: num(weightKg),
    activity,
    goal,
    paceKgPerWeek: goal === "maintain" ? 0 : pace,
  };

  const errors = validateProfile(draft);
  const isValid = Object.keys(errors).length === 0;
  const preview = isValid ? calcTargets(draft as Profile, calibrationKcal) : null;

  function switchHeightUnit(unit: HeightUnit) {
    if (unit === heightUnit) return;
    if (Number.isFinite(resolvedHeight) && resolvedHeight > 0) {
      if (unit === "cm") setHeightCm(String(resolvedHeight));
      else {
        const v = cmToFtIn(resolvedHeight);
        setFt(String(v.ft));
        setInch(String(v.inch));
      }
    }
    setHeightUnit(unit);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!isValid) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSubmit(draft as Profile);
    } catch (err) {
      console.error(err);
      setSaveError("Couldn't save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  const show = (k: keyof Profile) => (submitted ? errors[k] : undefined);

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="space-y-6">
        <Card>
          <h2 className="mb-5 text-base font-semibold">About you</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Name (optional)">
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="given-name" />
            </Field>
            <Field label="Age" error={show("age")}>
              <input className={inputClass} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} placeholder="e.g. 24" />
            </Field>
            <Field label="Sex" error={show("sex")}>
              <Segmented
                label="Sex"
                value={sex}
                onChange={setSex}
                options={[
                  { value: "male", label: "Male" },
                  { value: "female", label: "Female" },
                ]}
              />
            </Field>
            <Field label="Weight (kg)" error={show("weightKg")}>
              <input className={inputClass} inputMode="decimal" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="e.g. 58" />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Height" error={show("heightCm")}>
                <div className="flex flex-col gap-3 sm:flex-row">
                  {heightUnit === "ftin" ? (
                    <div className="flex flex-1 gap-3">
                      <div className="relative flex-1">
                        <input className={inputClass} inputMode="numeric" value={ft} onChange={(e) => setFt(e.target.value)} placeholder="5" aria-label="Feet" />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">ft</span>
                      </div>
                      <div className="relative flex-1">
                        <input className={inputClass} inputMode="numeric" value={inch} onChange={(e) => setInch(e.target.value)} placeholder="8" aria-label="Inches" />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">in</span>
                      </div>
                    </div>
                  ) : (
                    <div className="relative flex-1">
                      <input className={inputClass} inputMode="numeric" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="173" aria-label="Centimetres" />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">cm</span>
                    </div>
                  )}
                  <div className="sm:w-40">
                    <Segmented
                      label="Height unit"
                      value={heightUnit}
                      onChange={switchHeightUnit}
                      options={[
                        { value: "ftin", label: "ft / in" },
                        { value: "cm", label: "cm" },
                      ]}
                    />
                  </div>
                </div>
              </Field>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="mb-1 text-base font-semibold">Activity level</h2>
          <p className="mb-4 text-sm text-muted">Pick what an average week looks like for you.</p>
          <div role="radiogroup" aria-label="Activity level" className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(ACTIVITY_LEVELS) as Activity[]).map((key) => (
              <ChoiceCard
                key={key}
                selected={activity === key}
                title={ACTIVITY_LEVELS[key].label}
                hint={ACTIVITY_LEVELS[key].hint}
                onClick={() => setActivity(key)}
              />
            ))}
          </div>
          {show("activity") && <p className="mt-2 text-xs text-danger">{show("activity")}</p>}
        </Card>

        <Card>
          <h2 className="mb-4 text-base font-semibold">Goal</h2>
          <Segmented
            label="Goal"
            value={goal}
            onChange={setGoal}
            options={(Object.keys(GOALS) as Goal[]).map((g) => ({ value: g, label: GOALS[g].label }))}
          />
          {goal !== "maintain" && (
            <div className="mt-5">
              <p className="mb-3 text-sm font-medium">Pace</p>
              <div role="radiogroup" aria-label="Pace" className="grid gap-2 sm:grid-cols-3">
                {PACE_OPTIONS.map((o) => (
                  <ChoiceCard
                    key={o.value}
                    selected={pace === o.value}
                    title={goal === "lose" ? o.label.replace(" / week", " / week loss") : o.label}
                    hint={goal === "gain" ? o.hint : o.value === 0.5 ? "Fast" : o.value === 0.25 ? "Gentle" : "Moderate"}
                    onClick={() => setPace(o.value)}
                  />
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6">
        <Card>
          <h2 className="mb-4 text-sm font-medium text-muted">Your daily target</h2>
          {preview ? (
            <>
              <p className="text-4xl font-semibold tabular-nums">
                {preview.targets.kcal.toLocaleString()}
                <span className="ml-1 text-base font-normal text-muted">kcal</span>
              </p>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  ["Protein", preview.targets.proteinG],
                  ["Carbs", preview.targets.carbsG],
                  ["Fat", preview.targets.fatG],
                ].map(([label, g]) => (
                  <div key={label} className="rounded-xl bg-surface-2 py-2">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="text-sm font-medium tabular-nums">{g}g</dd>
                  </div>
                ))}
              </dl>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">Resting burn (BMR)</dt>
                  <dd className="tabular-nums">{preview.targets.bmr.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Daily burn (TDEE)</dt>
                  <dd className="tabular-nums">{preview.targets.tdee.toLocaleString()}</dd>
                </div>
                {!!preview.targets.calibration && (
                  <div className="flex justify-between">
                    <dt className="text-muted">Calibration (from your trend)</dt>
                    <dd className="tabular-nums">
                      {preview.targets.calibration > 0 ? "+" : ""}
                      {preview.targets.calibration}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-muted">{goal === "gain" ? "Surplus" : goal === "lose" ? "Deficit" : "Adjustment"}</dt>
                  <dd className="tabular-nums">
                    {preview.targets.adjustment > 0 ? "+" : ""}
                    {preview.targets.adjustment}
                  </dd>
                </div>
              </dl>
              {preview.warnings.map((w) => (
                <p key={w} className="mt-3 rounded-lg bg-warning/10 p-2 text-xs text-warning">
                  {w}
                </p>
              ))}
            </>
          ) : (
            <p className="text-sm text-muted">Fill in your details to see your target.</p>
          )}
        </Card>

        {saveError && <p className="text-sm text-danger">{saveError}</p>}
        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? "Saving…" : submitLabel}
        </Button>
      </aside>
    </form>
  );
}
