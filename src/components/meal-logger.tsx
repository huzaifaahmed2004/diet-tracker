"use client";

import { useCallback, useImperativeHandle, useState, type Ref } from "react";
import { saveMeal } from "@/lib/user-data";
import { MealComposer, type MealDraft } from "./meal-composer";
import { MealReview } from "./meal-review";
import { useAuth } from "./providers";
import { useSavedFoods } from "./use-meals";

export interface MealLoggerHandle {
  /** Opens the review screen with a ready-made draft (e.g. from a suggestion). */
  open: (draft: MealDraft) => void;
}

/** Composer + review dialog. Saved meals go to `date` (YYYY-MM-DD). */
export function MealLogger({ date, title, ref }: { date: string; title?: string; ref?: Ref<MealLoggerHandle> }) {
  const { user } = useAuth();
  const { foods } = useSavedFoods();
  const [draft, setDraft] = useState<MealDraft | null>(null);
  const close = useCallback(() => setDraft(null), []);

  useImperativeHandle(ref, () => ({ open: setDraft }), []);

  return (
    <>
      <MealComposer onParsed={setDraft} title={title} />
      {draft && (
        <MealReview
          draft={draft}
          onCancel={close}
          onSave={async ({ remember, ...meal }) => {
            if (!user) return;
            await saveMeal(user.uid, { ...meal, date }, { remember, existingFoodKeys: new Set(foods.map((f) => f.id)) });
            setDraft(null);
          }}
        />
      )}
    </>
  );
}
