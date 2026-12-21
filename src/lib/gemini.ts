import { ApiError, GoogleGenAI, type ContentListUnion } from "@google/genai";
import { HttpError } from "./auth-server";
import { sanitizeItem, type MealImage, type MealItem, type ParseMealResponse, type SavedFood } from "./meals";

// Server-only. Reads GEMINI_API_KEY, which must never reach the browser.

/** Override with GEMINI_MODEL / GEMINI_FALLBACK_MODEL in .env.local and Vercel if Google renames or retires these. */
const DEFAULT_MODEL = "gemini-3.5-flash";
const DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite";

export type SavedFoodHint = Pick<SavedFood, "name" | "quantity" | "kcal" | "proteinG" | "carbsG" | "fatG">;

export type { MealImage };

let client: GoogleGenAI | undefined;

function gemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new HttpError(500, "GEMINI_API_KEY is not set on the server.");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

const SYSTEM_PROMPT = `You are the nutrition estimator inside a personal calorie-tracking app.
The user lives in Pakistan and describes what they ate in English, Urdu or Roman Urdu, usually home-style desi food.

Task: split the description into individual food or drink items and estimate each item's calories and macros.

Rules:
- One entry per distinct food. "2 anday aur 1 paratha" is two items: eggs (quantity "2") and paratha (quantity "1").
- "quantity" is short text with the amount and unit as eaten, e.g. "2", "1 katori", "1 plate", "250 ml", "1 cup".
- Values are for the whole quantity eaten, not per unit.
- If no amount is given, assume one normal home serving.
- Keep macros consistent with calories: protein*4 + carbs*4 + fat*9 should be within about 10% of kcal.
- confidence: "high" when the food and amount are clear, "medium" when you assumed a portion size or recipe, "low" when it is a rough guess.
- question: if something that changes the calories a lot is unclear (e.g. "some rice", "a plate of food", "fried or boiled?"), ask ONE short question in the user's style of language. Still return your best-guess items. Otherwise return an empty string.
- If the text is not about food or drink, return no items and use question to ask what they ate.
- Never refuse and never add commentary outside the JSON.

Roman Urdu: anda/anday = egg(s), chawal = rice, doodh = milk, chai = tea with milk, gosht = meat, murgh = chicken,
aloo = potato, sabzi = cooked vegetables, katori = small bowl (~200 g), pao = 250 g, adha = half, aur = and.

Typical home portions to anchor estimates (adjust when the user says otherwise):
- roti / chapati, medium, no ghee: ~120 kcal (each tsp of ghee on top adds ~45)
- plain paratha: ~280 kcal; aloo paratha: ~330; tandoori naan: ~280; puri: ~140 each
- egg, boiled: ~75 kcal, 6 g protein; fried egg or 1-egg omelette: ~110
- daal, 1 katori with tarka: ~200 kcal; chana/cholay, 1 katori: ~250; aloo or mixed sabzi, 1 katori: ~180
- chicken karahi or salan, 1 serving (~200 g with gravy): ~340 kcal, 28 g protein
- chicken biryani, 1 plate (~350 g): ~620 kcal; plain boiled rice, 1 cup cooked: ~205
- nihari, 1 serving: ~500; haleem, 1 bowl: ~350; seekh kebab, 1: ~140; shami kebab, 1: ~120
- chai with milk and 1 tsp sugar, 1 cup: ~90 kcal; whole milk, 1 glass (250 ml): ~155; sweet lassi, 1 glass: ~250
- samosa, 1: ~250; pakora, 1 medium: ~70; banana, medium: ~105; date (khajoor), 1: ~23
- peanut butter, 1 tbsp: ~95; almonds, 10: ~70; whey protein, 1 scoop with water: ~120 kcal, 24 g protein`;

const ITEM_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string", description: "Food name in plain English, e.g. 'Paratha (plain)'" },
    quantity: { type: "string", description: "Amount as eaten, e.g. '2', '1 katori', '250 ml'" },
    kcal: { type: "number" },
    proteinG: { type: "number" },
    carbsG: { type: "number" },
    fatG: { type: "number" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: ["name", "quantity", "kcal", "proteinG", "carbsG", "fatG", "confidence"],
} as const;

/** JSON Schema for /api/parse-meal answers. */
const PARSE_SCHEMA = {
  type: "object",
  properties: {
    items: { type: "array", maxItems: 25, items: ITEM_SCHEMA },
    question: { type: "string" },
  },
  required: ["items", "question"],
} as const;

const PHOTO_PROMPT = `

When a photo is attached: identify each food and drink you can see and estimate the amount from visual cues
(a dinner plate is about 25 cm across, a katori holds about 200 g, a roti is about 18 cm). Count pieces where you can.
Use any text from the user as extra context; it overrides what you see (e.g. "I only ate half").
If the photo shows no food, return no items and ask what they ate. If the portion is hard to judge, use confidence "low".`;

const SUGGEST_PROMPT = `You suggest food to help someone in Pakistan hit their daily calorie and protein targets, usually to gain weight.
Give exactly 3 different, realistic ideas they could eat now, using food that is easy to get or make at home in Pakistan
(milk, dahi, eggs, bread, paratha, peanut butter, nuts, dates, bananas, chicken, daal, shakes, local snacks).
- Each idea's total should come close to the remaining calories (within about 15%), or be a sensible part of it if the gap is very large.
- When protein is still short, favour protein-rich options.
- Prefer the user's saved foods when they fit; use their exact values.
- Don't repeat what they already ate today unless it's a staple like milk or roti.
- title: short and appetising, e.g. "Banana shake + boiled eggs". note: one short practical tip (prep or when to eat).
- Items use the same fields as a food log, values for the whole amount.`;

const SUGGEST_SCHEMA = {
  type: "object",
  properties: {
    ideas: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          note: { type: "string" },
          items: { type: "array", minItems: 1, maxItems: 6, items: ITEM_SCHEMA },
        },
        required: ["title", "note", "items"],
      },
    },
  },
  required: ["ideas"],
} as const;

/** Main model, then a lighter fallback used when the main one is overloaded or rate-limited. */
export function geminiModels(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const fallback = process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
  return fallback && fallback !== primary ? [primary, fallback] : [primary];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Overloaded / temporary server problems: worth retrying or trying another model. */
const isTemporary = (status: number) => status === 503 || status === 500 || status === 502 || status === 504;

function savedFoodsPrompt(foods: SavedFoodHint[]): string {
  if (foods.length === 0) return "";
  const lines = foods
    .slice(0, 100)
    .map((f) => `- ${f.name}${f.quantity ? ` (${f.quantity})` : ""}: ${f.kcal} kcal, P ${f.proteinG} g, C ${f.carbsG} g, F ${f.fatG} g`);
  return `\n\nThe user's saved foods. These are values they checked themselves, so they beat your own estimates.
When an item matches one of these, use these values scaled to the amount eaten, keep the saved name, and set confidence to "high":
${lines.join("\n")}`;
}

/** Calls one model, retrying once on temporary errors. Returns the raw JSON text. */
async function callModel(model: string, contents: ContentListUnion, systemInstruction: string, schema: unknown, temperature: number) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await gemini().models.generateContent({
        model,
        contents,
        config: { systemInstruction, responseMimeType: "application/json", responseJsonSchema: schema, temperature },
      });
      return res.text;
    } catch (err) {
      if (err instanceof ApiError && isTemporary(err.status) && attempt < 2) {
        await sleep(1200);
        continue;
      }
      throw err;
    }
  }
}

/**
 * Asks Gemini for JSON matching `schema`. Tries the main model (with one retry), then the fallback model.
 * Turns Gemini errors into readable HttpErrors.
 */
async function generateJson(contents: ContentListUnion, systemInstruction: string, schema: unknown, temperature = 0.2): Promise<unknown> {
  const models = geminiModels();
  let raw: string | undefined;
  let lastError: unknown;

  for (const model of models) {
    try {
      raw = await callModel(model, contents, systemInstruction, schema, temperature);
      lastError = undefined;
      break;
    } catch (err) {
      lastError = err;
      if (!(err instanceof ApiError)) throw err;
      console.error("Gemini error", model, err.status, err.message);
      // Busy, rate-limited or missing model: try the next model in the list.
      if (isTemporary(err.status) || err.status === 429 || err.status === 404) continue;
      break;
    }
  }

  if (lastError) {
    const err = lastError;
    if (err instanceof ApiError) {
      if (err.status === 404) {
        throw new HttpError(502, `Gemini model "${models[0]}" wasn't found. Set GEMINI_MODEL to a current model name.`);
      }
      if (err.status === 401 || err.status === 403 || /api key/i.test(err.message)) {
        throw new HttpError(502, "Gemini rejected the API key. Check that GEMINI_API_KEY is correct and active.");
      }
      if (err.status === 400) {
        throw new HttpError(502, `Gemini rejected the request: ${err.message.slice(0, 200)}`);
      }
      if (err.status === 429) throw new HttpError(429, "Gemini rate limit reached. Wait a minute and try again.");
      if (isTemporary(err.status)) {
        throw new HttpError(503, "Gemini is overloaded right now. Wait a few seconds and try again.");
      }
    }
    throw err;
  }

  try {
    return JSON.parse(raw ?? "");
  } catch {
    throw new HttpError(502, "Gemini returned an unreadable answer. Try again.");
  }
}

const cleanItems = (raw: unknown): MealItem[] =>
  (Array.isArray(raw) ? raw : []).map((i) => sanitizeItem(i as Record<string, unknown>)).filter((i): i is MealItem => i !== null);

/** Text and/or photo → food items with calories and macros. */
export async function parseMeal(text: string, savedFoods: SavedFoodHint[] = [], image?: MealImage): Promise<ParseMealResponse> {
  const contents: ContentListUnion = image
    ? [{ inlineData: { mimeType: image.mimeType, data: image.data } }, { text: text || "Log the food in this photo." }]
    : text;
  const system = SYSTEM_PROMPT + (image ? PHOTO_PROMPT : "") + savedFoodsPrompt(savedFoods);

  const parsed = (await generateJson(contents, system, PARSE_SCHEMA)) as { items?: unknown; question?: unknown };
  return {
    items: cleanItems(parsed.items),
    question: typeof parsed.question === "string" ? parsed.question.trim().slice(0, 200) : "",
  };
}

export interface MealIdea {
  title: string;
  note: string;
  items: MealItem[];
}

/** Three ideas for closing today's calorie/protein gap. */
export async function suggestMeals(input: {
  remainingKcal: number;
  remainingProteinG: number;
  eatenToday: string[];
  savedFoods: SavedFoodHint[];
}): Promise<MealIdea[]> {
  const request = [
    `Remaining today: ${Math.round(input.remainingKcal)} kcal and ${Math.max(0, Math.round(input.remainingProteinG))} g protein.`,
    input.eatenToday.length ? `Already eaten today: ${input.eatenToday.slice(0, 30).join(", ")}.` : "Nothing logged yet today.",
  ].join("\n");

  const parsed = (await generateJson(request, SUGGEST_PROMPT + savedFoodsPrompt(input.savedFoods), SUGGEST_SCHEMA, 0.7)) as {
    ideas?: unknown;
  };
  return (Array.isArray(parsed.ideas) ? parsed.ideas : [])
    .map((raw) => {
      const idea = raw as { title?: unknown; note?: unknown; items?: unknown };
      return {
        title: typeof idea.title === "string" ? idea.title.trim().slice(0, 80) : "Idea",
        note: typeof idea.note === "string" ? idea.note.trim().slice(0, 160) : "",
        items: cleanItems(idea.items),
      };
    })
    .filter((i) => i.items.length > 0)
    .slice(0, 3);
}
