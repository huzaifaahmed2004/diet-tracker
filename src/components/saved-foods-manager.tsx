"use client";

import { useState } from "react";
import { Bookmark, Trash2 } from "lucide-react";
import { deleteSavedFood } from "@/lib/user-data";
import type { SavedFood } from "@/lib/meals";
import { useAuth } from "./providers";
import { useSavedFoods } from "./use-meals";

function FoodRow({ food }: { food: SavedFood }) {
  const { user } = useAuth();
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {food.name}
          {food.quantity && <span className="ml-1.5 font-normal text-muted">{food.quantity}</span>}
        </p>
        <p className="text-xs tabular-nums text-muted">
          {food.kcal} kcal · P {food.proteinG}g · C {food.carbsG}g · F {food.fatG}g · used {food.useCount ?? 0}×
        </p>
      </div>
      {confirming ? (
        <div className="flex shrink-0 gap-1">
          <button onClick={() => setConfirming(false)} className="rounded-lg px-2 py-1.5 text-xs text-muted hover:text-fg">
            Keep
          </button>
          <button
            onClick={() => user && void deleteSavedFood(user.uid, food.id)}
            className="rounded-lg bg-danger/15 px-2 py-1.5 text-xs font-medium text-danger"
          >
            Remove
          </button>
        </div>
      ) : (
        <button
          onClick={() => setConfirming(true)}
          aria-label={`Remove ${food.name}`}
          className="shrink-0 rounded-lg p-2 text-muted hover:bg-surface hover:text-danger"
        >
          <Trash2 className="size-4" />
        </button>
      )}
    </li>
  );
}

export function SavedFoodsManager() {
  const { foods, loading } = useSavedFoods();

  if (loading) return <p className="text-sm text-muted">Loading…</p>;
  if (foods.length === 0) {
    return (
      <p className="flex items-start gap-2 text-sm text-muted">
        <Bookmark className="mt-0.5 size-4 shrink-0" />
        None yet. When you review a meal, press &quot;Remember&quot; on an item to save its values. Gemini will then use
        your numbers for that food, and it shows up as a one-tap chip under the meal box.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {foods.map((f) => (
        <FoodRow key={f.id} food={f} />
      ))}
    </ul>
  );
}
