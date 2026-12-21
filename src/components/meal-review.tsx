"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Bookmark, BookmarkCheck, Loader2, Plus, RotateCw, Trash2, X } from "lucide-react";
import { MEAL_TYPES, foodKey, sanitizeItem, sumItems, type Confidence, type MealItem, type MealType } from "@/lib/meals";
import { useAuth } from "./providers";
import { requestParse, type MealDraft } from "./meal-composer";
import { useSavedFoods } from "./use-meals";
import { imageSrc } from "@/lib/image";
import { Button, cn, inputClass } from "./ui";

/** Item while being edited: numbers kept as text so fields can be cleared and retyped. */
interface EditItem {
  key: number;
  name: string;
  quantity: string;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  confidence: Confidence;
  /** save this item to "My foods" when the meal is saved */
  remember: boolean;
}

let nextKey = 1;
const toEdit = (i: MealItem): EditItem => ({
  key: nextKey++,
  name: i.name,
  quantity: i.quantity,
  kcal: String(i.kcal),
  proteinG: String(i.proteinG),
  carbsG: String(i.carbsG),
  fatG: String(i.fatG),
  confidence: i.confidence,
  remember: false,
});
const fromEdit = (e: EditItem): MealItem | null => sanitizeItem({ ...e });

const CONFIDENCE_STYLE: Record<Confidence, string> = {
  high: "bg-success/15 text-success",
  medium: "bg-warning/15 text-warning",
  low: "bg-danger/15 text-danger",
};
const CONFIDENCE_LABEL: Record<Confidence, string> = { high: "Sure", medium: "Estimate", low: "Rough guess" };

/** Review Gemini's breakdown, fix anything, then save. Bottom sheet on phones, centred dialog on laptops. */
export function MealReview({
  draft,
  onCancel,
  onSave,
}: {
  draft: MealDraft;
  onCancel: () => void;
  onSave: (meal: { mealType: MealType; rawText: string; items: MealItem[]; remember: MealItem[] }) => Promise<void>;
}) {
  const { user } = useAuth();
  const { foods } = useSavedFoods();
  const savedKeys = new Set(foods.map((f) => f.id));
  const [rawText, setRawText] = useState(draft.rawText);
  const [mealType, setMealType] = useState<MealType>(draft.mealType);
  const [items, setItems] = useState<EditItem[]>(() => draft.items.map(toEdit));
  const [question, setQuestion] = useState(draft.question);
  const [busy, setBusy] = useState<"saving" | "reanalyzing" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const clean = items.map(fromEdit).filter((i): i is MealItem => i !== null);
  const totals = sumItems(clean);

  const update = (key: number, patch: Partial<EditItem>) =>
    setItems((list) =>
      list.map((i) =>
        i.key !== key ? i : { ...i, ...patch, confidence: "remember" in patch ? i.confidence : (patch.confidence ?? "high") },
      ),
    );

  async function reanalyze() {
    const text = rawText.trim() === "Photo of meal" ? "" : rawText.trim();
    if (!user || (!text && !draft.image)) return;
    setBusy("reanalyzing");
    setError(null);
    try {
      const res = await requestParse(() => user.getIdToken(), text, draft.image);
      setItems(res.items.map(toEdit));
      setQuestion(res.question);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (clean.length === 0) return;
    setBusy("saving");
    setError(null);
    try {
      const remember = items
        .filter((i) => i.remember)
        .map(fromEdit)
        .filter((i): i is MealItem => i !== null);
      await onSave({ mealType, rawText: rawText.trim(), items: clean, remember });
    } catch (err) {
      console.error(err);
      setError("Couldn't save. Check your connection and try again.");
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-6" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Review meal"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-line bg-surface md:max-w-2xl md:rounded-2xl",
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold">Review meal</h2>
          <button onClick={onCancel} aria-label="Close" className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg">
            <X className="size-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* What was typed, editable for a re-run */}
          <div>
            <label className="mb-2 block text-xs font-medium text-muted" htmlFor="review-text">
              What you ate
            </label>
            <div className="flex gap-2">
              {draft.image && (
                // eslint-disable-next-line @next/next/no-img-element -- in-memory data URL, nothing to optimise
                <img src={imageSrc(draft.image)} alt="Meal photo" className="size-11 shrink-0 rounded-lg object-cover" />
              )}
              <input id="review-text" className={inputClass} value={rawText} onChange={(e) => setRawText(e.target.value)} />
              <Button variant="secondary" onClick={reanalyze} disabled={!!busy || (!rawText.trim() && !draft.image)} aria-label="Analyze again" title="Analyze again" className="shrink-0 px-3">
                {busy === "reanalyzing" ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}
              </Button>
            </div>
          </div>

          {question && (
            <p className="flex gap-2 rounded-xl bg-warning/10 p-3 text-sm text-warning">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                {question} <span className="text-warning/80">Add the detail above and press ↻, or edit the numbers below.</span>
              </span>
            </p>
          )}

          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Meal">
            {MEAL_TYPES.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={mealType === m.value}
                onClick={() => setMealType(m.value)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition",
                  mealType === m.value ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-fg",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Items */}
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.key} className="rounded-xl border border-line bg-surface-2 p-3">
                <div className="flex items-start gap-2">
                  <div className="grid flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_8rem]">
                    <input
                      aria-label="Food"
                      className={cn(inputClass, "min-h-10 bg-surface")}
                      value={item.name}
                      onChange={(e) => update(item.key, { name: e.target.value })}
                      placeholder="Food"
                    />
                    <input
                      aria-label="Amount"
                      className={cn(inputClass, "min-h-10 bg-surface")}
                      value={item.quantity}
                      onChange={(e) => update(item.key, { quantity: e.target.value })}
                      placeholder="Amount"
                    />
                  </div>
                  <button
                    onClick={() => setItems((l) => l.filter((i) => i.key !== item.key))}
                    aria-label={`Remove ${item.name}`}
                    className="rounded-lg p-2.5 text-muted hover:bg-surface hover:text-danger"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {(
                    [
                      ["kcal", "kcal"],
                      ["proteinG", "Protein g"],
                      ["carbsG", "Carbs g"],
                      ["fatG", "Fat g"],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="block">
                      <span className="mb-1 block text-[11px] text-muted">{label}</span>
                      <input
                        inputMode="numeric"
                        className={cn(inputClass, "min-h-10 bg-surface px-2 tabular-nums")}
                        value={item[field]}
                        onChange={(e) => update(item.key, { [field]: e.target.value.replace(/[^\d.]/g, "") })}
                      />
                    </label>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  {savedKeys.has(foodKey(item.name)) && !item.remember ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                      <BookmarkCheck className="size-3" /> My food
                    </span>
                  ) : (
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", CONFIDENCE_STYLE[item.confidence])}>
                      {CONFIDENCE_LABEL[item.confidence]}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => update(item.key, { remember: !item.remember })}
                    aria-pressed={item.remember}
                    title="Save these values to My foods so they are reused next time"
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition",
                      item.remember ? "text-accent" : "text-muted hover:text-fg",
                    )}
                  >
                    {item.remember ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
                    {item.remember ? "Will remember" : savedKeys.has(foodKey(item.name)) ? "Update my food" : "Remember"}
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <Button
            variant="ghost"
            onClick={() =>
              setItems((l) => [
                ...l,
                { key: nextKey++, name: "", quantity: "", kcal: "", proteinG: "", carbsG: "", fatG: "", confidence: "high", remember: false },
              ])
            }
          >
            <Plus className="size-4" /> Add item
          </Button>
        </div>

        {/* Footer with totals */}
        <div className="border-t border-line px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 md:pb-4">
          <div className="mb-3 flex items-baseline justify-between text-sm">
            <span className="text-2xl font-semibold tabular-nums">
              {totals.kcal.toLocaleString()} <span className="text-sm font-normal text-muted">kcal</span>
            </span>
            <span className="tabular-nums text-muted">
              P {totals.proteinG}g · C {totals.carbsG}g · F {totals.fatG}g
            </span>
          </div>
          {error && <p className="mb-3 text-sm text-danger">{error}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onCancel} className="flex-1 md:flex-none">
              Cancel
            </Button>
            <Button onClick={save} disabled={!!busy || clean.length === 0} className="flex-1">
              {busy === "saving" ? "Saving…" : "Save meal"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
