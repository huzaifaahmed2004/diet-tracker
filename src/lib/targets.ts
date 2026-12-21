import type { Activity, Goal, Profile, Targets } from "./types";

/** ~7,700 kcal of energy per kg of body-weight change */
export const KCAL_PER_KG = 7700;

export const ACTIVITY_LEVELS: Record<Activity, { label: string; hint: string; factor: number }> = {
  sedentary: { label: "Sedentary", hint: "Desk job, little or no exercise", factor: 1.2 },
  light: { label: "Lightly active", hint: "Light exercise 1–3 days a week", factor: 1.375 },
  moderate: { label: "Moderately active", hint: "Exercise 3–5 days a week", factor: 1.55 },
  active: { label: "Very active", hint: "Hard exercise 6–7 days a week", factor: 1.725 },
  very_active: { label: "Extremely active", hint: "Physical job plus daily training", factor: 1.9 },
};

export const GOALS: Record<Goal, { label: string }> = {
  gain: { label: "Gain weight" },
  maintain: { label: "Maintain" },
  lose: { label: "Lose weight" },
};

export const PACE_OPTIONS: { value: number; label: string; hint: string }[] = [
  { value: 0.25, label: "0.25 kg / week", hint: "Lean and steady (recommended)" },
  { value: 0.35, label: "0.35 kg / week", hint: "Moderate" },
  { value: 0.5, label: "0.5 kg / week", hint: "Fast: more of the gain will be fat" },
];

/** grams of protein per kg of body weight, by goal */
const PROTEIN_PER_KG: Record<Goal, number> = { gain: 1.8, maintain: 1.6, lose: 2.0 };
/** share of daily calories that come from fat */
const FAT_SHARE = 0.25;
/** minimum daily calories when losing weight */
const KCAL_FLOOR = { male: 1500, female: 1200 } as const;

const round10 = (n: number) => Math.round(n / 10) * 10;

/** Mifflin-St Jeor resting metabolic rate */
export function calcBmr(p: Pick<Profile, "sex" | "weightKg" | "heightCm" | "age">): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return p.sex === "male" ? base + 5 : base - 161;
}

/**
 * @param calibrationKcal correction learned from the real weight trend (see lib/progress.ts),
 *                        added on top of the formula result
 */
export function calcTargets(p: Profile, calibrationKcal = 0): { targets: Targets; warnings: string[] } {
  const warnings: string[] = [];
  const bmr = calcBmr(p);
  const tdee = bmr * ACTIVITY_LEVELS[p.activity].factor;
  const calibration = Math.round(calibrationKcal) || 0;

  const sign = p.goal === "gain" ? 1 : p.goal === "lose" ? -1 : 0;
  let adjustment = sign * ((p.paceKgPerWeek * KCAL_PER_KG) / 7);
  let kcal = tdee + adjustment + calibration;

  if (p.goal === "lose") {
    const floor = KCAL_FLOOR[p.sex];
    if (kcal < floor) {
      kcal = floor;
      adjustment = floor - tdee - calibration;
      warnings.push(
        `Target raised to the ${floor} kcal minimum. Pick a slower pace, or talk to a doctor before eating less than this.`,
      );
    }
  }
  if (p.goal === "gain" && p.paceKgPerWeek > 0.5) {
    warnings.push("Gaining faster than 0.5 kg a week usually means most of the extra weight is fat.");
  }

  kcal = round10(kcal);
  const proteinG = Math.round(p.weightKg * PROTEIN_PER_KG[p.goal]);
  const fatG = Math.round((kcal * FAT_SHARE) / 9);
  const carbsG = Math.max(0, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));

  return {
    targets: {
      bmr: Math.round(bmr),
      tdee: round10(tdee),
      adjustment: Math.round(adjustment),
      calibration,
      kcal,
      proteinG,
      fatG,
      carbsG,
    },
    warnings,
  };
}

/** Returns a map of field -> error message; empty when valid. */
export function validateProfile(p: Partial<Profile>): Partial<Record<keyof Profile, string>> {
  const e: Partial<Record<keyof Profile, string>> = {};
  const inRange = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

  if (!inRange(p.age, 16, 90)) e.age = "Enter an age between 16 and 90.";
  if (!p.sex) e.sex = "Choose one.";
  if (!inRange(p.heightCm, 120, 230)) e.heightCm = "Enter a height between 120 and 230 cm (about 4'0\" to 7'6\").";
  if (!inRange(p.weightKg, 30, 250)) e.weightKg = "Enter a weight between 30 and 250 kg.";
  if (!p.activity) e.activity = "Choose your activity level.";
  if (!p.goal) e.goal = "Choose a goal.";
  if (p.goal && p.goal !== "maintain" && !inRange(p.paceKgPerWeek, 0.1, 1)) e.paceKgPerWeek = "Choose a pace.";
  return e;
}

export const cmToFtIn = (cm: number) => {
  const totalIn = cm / 2.54;
  let ft = Math.floor(totalIn / 12);
  let inch = Math.round(totalIn - ft * 12);
  if (inch === 12) {
    ft += 1;
    inch = 0;
  }
  return { ft, inch };
};

export const ftInToCm = (ft: number, inch: number) => Math.round((ft * 12 + inch) * 2.54);
