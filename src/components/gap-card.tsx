"use client";

import { useState } from "react";
import { Loader2, Plus, Sparkles, Target } from "lucide-react";
import { closeGap, type GapIdea } from "@/lib/suggestions";
import { defaultMealType, sumItems, type Meal, type MealItem } from "@/lib/meals";
import type { Targets } from "@/lib/types";
import type { MealDraft } from "./meal-composer";
import { useAuth } from "./providers";
import { authedFetch } from "@/lib/api-client";
import { SPECIAL_PERSON, isSpecial } from "@/lib/special";
import { useSavedFoods } from "./use-meals";
import { Button, Card, CardTitle } from "./ui";

interface Idea {
  title: string;
  note?: string;
  items: MealItem[];
}

/** From this hour on, a meaningful gap gets this card on Today. */
export const GAP_CARD_FROM_HOUR = 17;
/** Smallest gap worth a card. */
export const GAP_MIN_KCAL = 250;

/** "You're X kcal short" with ideas to close the gap. Tap an idea to review and log it. */
export function GapCard({ targets, meals, onPick }: { targets: Targets; meals: Meal[]; onPick: (draft: MealDraft) => void }) {
  const { user } = useAuth();
  const { foods } = useSavedFoods();
  const [aiIdeas, setAiIdeas] = useState<Idea[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const eaten = sumItems(meals.map((m) => m.totals));
  const kcalLeft = targets.kcal - eaten.kcal;
  const proteinLeft = Math.max(0, targets.proteinG - eaten.proteinG);
  const quick: Idea[] = closeGap(kcalLeft, proteinLeft, foods).map((i: GapIdea) => ({ title: i.title, items: i.items }));
  const ideas = aiIdeas ?? quick;

  async function askGemini() {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const res = await authedFetch(user, "/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          remainingKcal: kcalLeft,
          remainingProteinG: proteinLeft,
          eatenToday: meals.flatMap((m) => m.items.map((i) => i.name)),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ideas?: Idea[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status}).`);
      setAiIdeas(body.ideas ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't get ideas.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="border-accent/40">
      <CardTitle>
        <span className="inline-flex items-center gap-1.5 text-fg">
          <Target className="size-4 text-accent" /> Close the gap
        </span>
      </CardTitle>
      <p className="text-sm">
        {isSpecial(user?.uid) && <>{SPECIAL_PERSON.name}, please eat a little more today ❤️ </>}
        You&apos;re <span className="font-semibold tabular-nums">{kcalLeft.toLocaleString()} kcal</span>
        {proteinLeft >= 10 && (
          <>
            {" "}
            and <span className="font-semibold tabular-nums">{Math.round(proteinLeft)} g protein</span>
          </>
        )}{" "}
        short of today&apos;s target.
      </p>

      <ul className="mt-4 space-y-2">
        {ideas.map((idea) => {
          const t = sumItems(idea.items);
          return (
            <li key={idea.title} className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 p-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{idea.title}</p>
                <p className="text-xs tabular-nums text-muted">
                  {t.kcal.toLocaleString()} kcal · {t.proteinG} g protein
                  {idea.note && <span className="block text-muted/90">{idea.note}</span>}
                </p>
              </div>
              <Button
                variant="secondary"
                className="shrink-0 px-3"
                onClick={() =>
                  onPick({ items: idea.items, question: "", rawText: idea.title, mealType: defaultMealType() })
                }
              >
                <Plus className="size-4" /> Log
              </Button>
            </li>
          );
        })}
        {ideas.length === 0 && <li className="text-sm text-muted">No ready-made combo fits; ask Gemini for ideas.</li>}
      </ul>

      {error && <p className="mt-3 text-xs text-danger">{error}</p>}
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">{aiIdeas ? "Ideas from Gemini, based on what you ate today." : "Quick ideas from common foods and your saved foods."}</p>
        <Button variant="ghost" onClick={askGemini} disabled={busy} className="shrink-0 px-3">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4 text-accent" />}
          {aiIdeas ? "More ideas" : "Ask Gemini"}
        </Button>
      </div>
    </Card>
  );
}
