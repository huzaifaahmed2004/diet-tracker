export type MealType = "breakfast" | "lunch" | "snack" | "dinner";
export type Confidence = "high" | "medium" | "low";

export const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "snack", label: "Snack" },
  { value: "dinner", label: "Dinner" },
];

export interface MealItem {
  name: string;
  /** free text, e.g. "2 pieces", "1 katori", "250 ml" */
  quantity: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  confidence: Confidence;
}

export interface Totals {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

/** Firestore document at users/{uid}/meals/{mealId} */
export interface Meal {
  id: string;
  /** local date, YYYY-MM-DD */
  date: string;
  mealType: MealType;
  rawText: string;
  items: MealItem[];
  totals: Totals;
  /** epoch ms; null for a moment while a new meal is still syncing */
  createdAt: number | null;
}

/** Firestore document at users/{uid}/savedFoods/{foodKey(name)}: a food with values the user checked. */
export interface SavedFood {
  id: string;
  name: string;
  /** the portion these values are for, e.g. "1", "1 katori" */
  quantity: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** how many saved meals have included it; used to rank quick-add chips */
  useCount: number;
}

/** Stable document id for a food name, so "Paratha (plain)" and "paratha  plain" are the same food. */
export function foodKey(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "food"
  );
}

/** A meal photo, resized in the browser. `data` is base64 without the "data:" prefix. Never stored. */
export interface MealImage {
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  data: string;
}

/** What /api/parse-meal returns */
export interface ParseMealResponse {
  items: MealItem[];
  /** a follow-up question when something was too vague; empty when none */
  question: string;
}

export const ZERO_TOTALS: Totals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };

export function sumItems(items: Pick<MealItem, keyof Totals>[]): Totals {
  return items.reduce<Totals>(
    (t, i) => ({
      kcal: t.kcal + i.kcal,
      proteinG: t.proteinG + i.proteinG,
      carbsG: t.carbsG + i.carbsG,
      fatG: t.fatG + i.fatG,
    }),
    { ...ZERO_TOTALS },
  );
}

/** Sensible default meal type for the current time of day. */
export function defaultMealType(d = new Date()): MealType {
  const h = d.getHours();
  if (h >= 5 && h < 11) return "breakfast";
  if (h >= 11 && h < 16) return "lunch";
  if (h >= 19 && h < 24) return "dinner";
  return "snack";
}

const clampNum = (v: unknown, max: number) => {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.round(n), max);
};

/** Cleans one item from an untrusted source (the model, or the edit form). */
export function sanitizeItem(raw: Partial<Record<keyof MealItem, unknown>>): MealItem | null {
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
  if (!name) return null;
  const confidence: Confidence =
    raw.confidence === "high" || raw.confidence === "medium" || raw.confidence === "low" ? raw.confidence : "medium";
  return {
    name,
    quantity: typeof raw.quantity === "string" ? raw.quantity.trim().slice(0, 40) : "",
    kcal: clampNum(raw.kcal, 5000),
    proteinG: clampNum(raw.proteinG, 500),
    carbsG: clampNum(raw.carbsG, 1000),
    fatG: clampNum(raw.fatG, 500),
    confidence,
  };
}
