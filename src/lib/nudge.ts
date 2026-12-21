import { closeGap, gapIdeaText, type GapFood } from "./suggestions";
import type { Totals } from "./meals";
import type { Targets } from "./types";

/** Don't send a reminder for a smaller gap than this. */
export const NUDGE_MIN_KCAL = 300;

export interface NudgeMessage {
  title: string;
  body: string;
}

/** The evening reminder text, or null when no reminder is needed (target nearly met). */
export function buildNudge(input: { targets: Targets; eaten: Totals; mealsLogged: number; savedFoods?: GapFood[] }): NudgeMessage | null {
  const { targets, eaten, mealsLogged } = input;
  const kcalLeft = Math.round(targets.kcal - eaten.kcal);
  const proteinLeft = Math.max(0, Math.round(targets.proteinG - eaten.proteinG));

  if (mealsLogged === 0) {
    return {
      title: "Nothing logged today",
      body: `Log what you've eaten so far to see how close you are to ${targets.kcal.toLocaleString("en-US")} kcal.`,
    };
  }
  if (kcalLeft < NUDGE_MIN_KCAL) return null;

  const idea = closeGap(kcalLeft, proteinLeft, input.savedFoods ?? [], 1)[0];
  const protein = proteinLeft >= 15 ? ` and ${proteinLeft} g protein` : "";
  return {
    title: `You're ${kcalLeft.toLocaleString("en-US")} kcal short today`,
    body: idea ? `${kcalLeft.toLocaleString("en-US")} kcal${protein} to go. Try ${gapIdeaText(idea)}.` : `${kcalLeft.toLocaleString("en-US")} kcal${protein} to go before bed.`,
  };
}
