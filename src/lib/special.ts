/**
 * Someone special. Her reminders are written with love instead of the plain wording.
 * (A Firebase user ID isn't secret; it only identifies the account.)
 */
export const SPECIAL_PERSON = { uid: "THcM7zsoAvWdoCCUDfQMXNplKFh2", name: "Fama" } as const;

/** Her default accent: the Pink preset. She can still pick any colour in Settings. */
export const SPECIAL_ACCENT = "#ec4899";

export const isSpecial = (uid: string | null | undefined) => uid === SPECIAL_PERSON.uid;

/** Same item all day, the next one tomorrow (day = YYYY-MM-DD), so the wording rotates. */
export function pickForDay<T>(items: readonly T[], day: string): T {
  const dayNumber = Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86_400_000);
  return items[(((dayNumber || 0) % items.length) + items.length) % items.length]!;
}
