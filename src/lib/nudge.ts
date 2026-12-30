import { closeGap, gapIdeaText, type GapFood } from "./suggestions";
import type { Totals } from "./meals";
import type { Targets } from "./types";
import { SPECIAL_PERSON, pickForDay } from "./special";

/** Don't send a reminder for a smaller gap than this. */
export const NUDGE_MIN_KCAL = 300;

export interface NudgeMessage {
  title: string;
  body: string;
}

/** The evening reminder text, or null when no reminder is needed (target nearly met). */
export function buildNudge(input: {
  targets: Targets;
  eaten: Totals;
  mealsLogged: number;
  savedFoods?: GapFood[];
  /** write it with love, for Fama; `day` (YYYY-MM-DD) picks today's wording */
  loving?: { day: string };
}): NudgeMessage | null {
  const { targets, eaten, mealsLogged } = input;
  const kcalLeft = Math.round(targets.kcal - eaten.kcal);
  const proteinLeft = Math.max(0, Math.round(targets.proteinG - eaten.proteinG));

  if (input.loving) return lovingNudge(kcalLeft, proteinLeft, mealsLogged, input.loving.day, input.savedFoods ?? []);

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

const n = (v: number) => v.toLocaleString("en-US");

/** Fama's evening reminder: same numbers, said the way it's meant. */
function lovingNudge(kcalLeft: number, proteinLeft: number, mealsLogged: number, day: string, saved: GapFood[]): NudgeMessage | null {
  const name = SPECIAL_PERSON.name;

  if (mealsLogged === 0) {
    return pickForDay(
      [
        { title: `${name}, have you eaten today? ❤️`, body: "Nothing is logged yet. Tell me what you had, I want to know you're looking after yourself." },
        { title: `Thinking of you, ${name} ❤️`, body: "Did you eat properly today? Log it in the app so I don't worry." },
        { title: `${name}, a little reminder ❤️`, body: "Your meals for today are still empty. Eat something nice and write it down, for me." },
      ],
      day,
    );
  }
  if (kcalLeft < NUDGE_MIN_KCAL) return null;

  const idea = closeGap(kcalLeft, proteinLeft, saved, 1)[0];
  const tryThis = idea ? ` Maybe ${gapIdeaText(idea)}?` : "";
  return pickForDay(
    [
      { title: `${name}, you still need ${n(kcalLeft)} kcal ❤️`, body: `Please eat something before you sleep.${tryThis} Take care of yourself, for me.` },
      { title: `Don't skip dinner, ${name} ❤️`, body: `${n(kcalLeft)} kcal left for today.${tryThis} You matter more than you know.` },
      { title: `A small reminder with love ❤️`, body: `${name}, you're ${n(kcalLeft)} kcal short today.${tryThis} Eat well.` },
      { title: `${name}, almost there ❤️`, body: `Just ${n(kcalLeft)} kcal more today.${tryThis} I'm proud of you for keeping at it.` },
    ],
    day,
  );
}
