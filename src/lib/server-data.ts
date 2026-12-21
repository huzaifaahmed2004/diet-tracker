import { adminDb } from "./firebase-admin";
import type { SavedFoodHint } from "./gemini";
import type { Meal } from "./meals";
import type { UserDoc } from "./types";

// Server-only Firestore reads (Admin SDK, bypasses security rules; only call after requireUser or from the cron job).

const userDoc = (uid: string) => adminDb().collection("users").doc(uid);

export async function loadUser(uid: string): Promise<UserDoc | null> {
  const snap = await userDoc(uid).get();
  return snap.exists ? (snap.data() as UserDoc) : null;
}

/** The user's saved foods, most used first, so Gemini can reuse their checked values. */
export async function loadSavedFoods(uid: string): Promise<SavedFoodHint[]> {
  try {
    const snap = await userDoc(uid).collection("savedFoods").orderBy("useCount", "desc").limit(100).get();
    return snap.docs.map((d) => {
      const f = d.data();
      return {
        name: String(f.name ?? ""),
        quantity: String(f.quantity ?? ""),
        kcal: Number(f.kcal) || 0,
        proteinG: Number(f.proteinG) || 0,
        carbsG: Number(f.carbsG) || 0,
        fatG: Number(f.fatG) || 0,
      };
    });
  } catch (err) {
    // Saved foods only improve accuracy; never block anything because of them.
    console.error("Couldn't load saved foods", err);
    return [];
  }
}

export async function loadMealsForDate(uid: string, date: string): Promise<Omit<Meal, "id" | "createdAt">[]> {
  const snap = await userDoc(uid).collection("meals").where("date", "==", date).get();
  return snap.docs.map((d) => d.data() as Omit<Meal, "id" | "createdAt">);
}

/** YYYY-MM-DD for "now" in an IANA time zone (falls back to Pakistan time). */
export function dateInZone(timeZone: string | undefined, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  }
}
