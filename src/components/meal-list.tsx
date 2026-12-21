"use client";

import { useState } from "react";
import { Trash2, UtensilsCrossed } from "lucide-react";
import { MEAL_TYPES, type Meal } from "@/lib/meals";
import { deleteMeal } from "@/lib/user-data";
import { useAuth } from "./providers";
import { cn } from "./ui";

function MealRow({ meal }: { meal: Meal }) {
  const { user } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const time = meal.createdAt
    ? new Date(meal.createdAt).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })
    : "";

  async function remove() {
    if (!user) return;
    setDeleting(true);
    try {
      await deleteMeal(user.uid, meal.id);
    } catch (err) {
      console.error(err);
      setDeleting(false);
      setConfirming(false);
    }
  }

  return (
    <li className={cn("rounded-xl bg-surface-2 p-3 transition", deleting && "opacity-50")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {meal.totals.kcal.toLocaleString()} kcal
            <span className="ml-2 font-normal text-muted">
              {meal.totals.proteinG}g protein{time && ` · ${time}`}
            </span>
          </p>
          <ul className="mt-1.5 space-y-0.5">
            {meal.items.map((item, i) => (
              <li key={i} className="flex justify-between gap-3 text-xs text-muted">
                <span className="truncate">
                  {item.quantity && <span className="text-fg/80">{item.quantity} </span>}
                  {item.name}
                </span>
                <span className="shrink-0 tabular-nums">{item.kcal}</span>
              </li>
            ))}
          </ul>
        </div>
        {confirming ? (
          <div className="flex shrink-0 gap-1">
            <button onClick={() => setConfirming(false)} className="rounded-lg px-2 py-1.5 text-xs text-muted hover:text-fg">
              Keep
            </button>
            <button onClick={remove} disabled={deleting} className="rounded-lg bg-danger/15 px-2 py-1.5 text-xs font-medium text-danger">
              Delete
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            aria-label="Delete meal"
            className="shrink-0 rounded-lg p-2 text-muted hover:bg-surface hover:text-danger"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
    </li>
  );
}

export function MealList({ meals, emptyText = "Nothing logged yet today." }: { meals: Meal[]; emptyText?: string }) {
  if (meals.length === 0) {
    return (
      <div className="flex flex-col items-center py-8 text-center">
        <UtensilsCrossed className="size-8 text-muted" />
        <p className="mt-3 text-sm text-muted">{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {MEAL_TYPES.map(({ value, label }) => {
        const group = meals.filter((m) => m.mealType === value);
        if (group.length === 0) return null;
        const kcal = group.reduce((s, m) => s + m.totals.kcal, 0);
        return (
          <section key={value}>
            <h3 className="mb-2 flex justify-between text-xs font-medium uppercase tracking-wide text-muted">
              <span>{label}</span>
              <span className="tabular-nums">{kcal.toLocaleString()} kcal</span>
            </h3>
            <ul className="space-y-2">
              {group.map((m) => (
                <MealRow key={m.id} meal={m} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
