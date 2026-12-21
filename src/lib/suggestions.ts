import type { MealItem, SavedFood } from "./meals";

/**
 * Easy, calorie-dense options that are simple to get in Pakistan.
 * Values are typical home portions; the review screen lets you correct them before saving.
 */
export const GAP_FOODS: Omit<MealItem, "confidence">[] = [
  { name: "Banana milkshake", quantity: "1 glass", kcal: 370, proteinG: 10, carbsG: 60, fatG: 9 },
  { name: "Peanut butter toast", quantity: "2 slices", kcal: 350, proteinG: 13, carbsG: 32, fatG: 18 },
  { name: "Anda paratha", quantity: "1", kcal: 400, proteinG: 13, carbsG: 34, fatG: 23 },
  { name: "Boiled eggs", quantity: "2", kcal: 150, proteinG: 12, carbsG: 1, fatG: 10 },
  { name: "Whole milk", quantity: "1 glass (250 ml)", kcal: 155, proteinG: 8, carbsG: 12, fatG: 8 },
  { name: "Mixed nuts", quantity: "1 handful (30 g)", kcal: 180, proteinG: 5, carbsG: 6, fatG: 16 },
  { name: "Dates with milk", quantity: "5 dates + 1 glass", kcal: 270, proteinG: 9, carbsG: 50, fatG: 8 },
  { name: "Dahi with honey", quantity: "1 cup", kcal: 200, proteinG: 7, carbsG: 22, fatG: 7 },
  { name: "Chicken shawarma", quantity: "1 roll", kcal: 450, proteinG: 25, carbsG: 45, fatG: 18 },
  { name: "Peanut chikki", quantity: "50 g", kcal: 250, proteinG: 7, carbsG: 28, fatG: 13 },
  { name: "Protein shake with milk", quantity: "1 scoop + 250 ml", kcal: 275, proteinG: 32, carbsG: 15, fatG: 9 },
  { name: "Paratha (plain)", quantity: "1", kcal: 280, proteinG: 5, carbsG: 34, fatG: 13 },
];

export interface GapIdea {
  title: string;
  items: MealItem[];
  kcal: number;
  proteinG: number;
}

const toItem = (f: Omit<MealItem, "confidence">, confidence: MealItem["confidence"]): MealItem => ({ ...f, confidence });

/**
 * Up to 3 combinations of 1–3 foods whose calories land near what's left (60–115% of it),
 * favouring protein when that's short too. Your saved foods are mixed in and preferred on ties.
 */
export type GapFood = Pick<SavedFood, "name" | "quantity" | "kcal" | "proteinG" | "carbsG" | "fatG">;

export function closeGap(remainingKcal: number, remainingProteinG: number, saved: GapFood[] = [], count = 3): GapIdea[] {
  if (remainingKcal < 150) return [];

  const pool: { item: MealItem; mine: boolean }[] = [
    ...saved
      .slice(0, 6)
      .filter((f) => f.kcal >= 80)
      .map((f) => ({
        item: toItem({ name: f.name, quantity: f.quantity, kcal: f.kcal, proteinG: f.proteinG, carbsG: f.carbsG, fatG: f.fatG }, "high"),
        mine: true,
      })),
    ...GAP_FOODS.map((f) => ({ item: toItem(f, "medium"), mine: false })),
  ];
  // Drop curated foods that duplicate a saved one by name.
  const seen = new Set<string>();
  const foods = pool.filter((p) => {
    const k = p.item.name.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const maxParts = remainingKcal > 900 ? 3 : 2;
  const combos: { parts: typeof foods; kcal: number; protein: number }[] = [];
  const walk = (start: number, parts: typeof foods) => {
    if (parts.length) {
      const kcal = parts.reduce((s, p) => s + p.item.kcal, 0);
      const protein = parts.reduce((s, p) => s + p.item.proteinG, 0);
      if (kcal > remainingKcal * 1.15) return;
      combos.push({ parts, kcal, protein });
    }
    if (parts.length === maxParts) return;
    for (let i = start; i < foods.length; i++) walk(i + 1, [...parts, foods[i]!]);
  };
  walk(0, []);

  const proteinShort = remainingProteinG >= 15;
  const scored = combos
    .filter((c) => c.kcal >= remainingKcal * 0.6)
    .map((c) => {
      let score = Math.abs(c.kcal - remainingKcal) / remainingKcal; // closeness, lower is better
      if (proteinShort) score -= (Math.min(c.protein, remainingProteinG) / remainingProteinG) * 0.3;
      score -= c.parts.filter((p) => p.mine).length * 0.05;
      score += (c.parts.length - 1) * 0.03; // simpler is better
      return { ...c, score };
    })
    .sort((a, b) => a.score - b.score);

  // Pick varied ideas: don't reuse a food that's already in a chosen idea.
  const chosen: typeof scored = [];
  const used = new Set<string>();
  for (const c of scored) {
    if (c.parts.some((p) => used.has(p.item.name))) continue;
    chosen.push(c);
    c.parts.forEach((p) => used.add(p.item.name));
    if (chosen.length === count) break;
  }

  return chosen.map((c) => ({
    title: c.parts.map((p) => p.item.name).join(" + "),
    items: c.parts.map((p) => p.item),
    kcal: c.kcal,
    proteinG: c.protein,
  }));
}

/** One-line version for a notification body. */
export function gapIdeaText(idea: GapIdea): string {
  return idea.items.map((i) => `${i.name.toLowerCase()} (${i.kcal})`).join(" + ");
}
