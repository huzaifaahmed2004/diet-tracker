import { collection, deleteDoc, doc, increment, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { firestore } from "./firebase";
import { calcTargets } from "./targets";
import { MAX_CALIBRATION_KCAL } from "./progress";
import { foodKey, sumItems, type MealItem, type MealType } from "./meals";
import type { Profile, UserDoc } from "./types";

const userRef = (uid: string) => doc(firestore(), "users", uid);
export const mealsRef = (uid: string) => collection(firestore(), "users", uid, "meals");
export const savedFoodsRef = (uid: string) => collection(firestore(), "users", uid, "savedFoods");
export const weightsRef = (uid: string) => collection(firestore(), "users", uid, "weights");

/**
 * Saves the profile and recalculates the daily targets from it (keeping any learned calibration).
 * With startPlan, also records the starting point of the plan and today's weight as the first weigh-in.
 */
export async function saveProfile(
  uid: string,
  profile: Profile,
  opts: { calibrationKcal?: number; startPlan?: { date: string } } = {},
) {
  const { targets } = calcTargets(profile, opts.calibrationKcal ?? 0);
  const batch = writeBatch(firestore());
  batch.set(
    userRef(uid),
    {
      profile,
      targets,
      updatedAt: serverTimestamp(),
      ...(opts.startPlan ? { plan: { startDate: opts.startPlan.date, startWeightKg: profile.weightKg } } : {}),
    },
    { merge: true },
  );
  if (opts.startPlan) {
    batch.set(doc(weightsRef(uid), opts.startPlan.date), { date: opts.startPlan.date, kg: profile.weightKg, createdAt: serverTimestamp() });
  }
  await batch.commit();
}

/** One weigh-in per day: saving again on the same date replaces it. The first one ever also starts the plan. */
export async function saveWeight(uid: string, date: string, kg: number, opts: { startPlan?: boolean } = {}) {
  const batch = writeBatch(firestore());
  batch.set(doc(weightsRef(uid), date), { date, kg: Math.round(kg * 10) / 10, createdAt: serverTimestamp() });
  if (opts.startPlan) batch.set(userRef(uid), { plan: { startDate: date, startWeightKg: kg } }, { merge: true });
  await batch.commit();
}

export async function deleteWeight(uid: string, date: string) {
  await deleteDoc(doc(weightsRef(uid), date));
}

/**
 * Applies a target change from the target check.
 * Also moves the profile weight to your current average, then sets the calibration so the
 * new daily target lands exactly on (old target + change).
 */
export async function applyTargetChange(
  uid: string,
  user: Required<Pick<UserDoc, "profile" | "targets">>,
  changeKcal: number,
  currentWeightKg: number,
  today: string,
) {
  const profile: Profile = { ...user.profile, weightKg: Math.round(currentWeightKg * 10) / 10 };
  const wanted = user.targets.kcal + changeKcal;
  const formula = calcTargets(profile, 0).targets.kcal;
  const calibrationKcal = Math.max(-MAX_CALIBRATION_KCAL, Math.min(MAX_CALIBRATION_KCAL, wanted - formula));
  const { targets } = calcTargets(profile, calibrationKcal);
  await setDoc(
    userRef(uid),
    { profile, targets, calibrationKcal, lastCalibratedOn: today, updatedAt: serverTimestamp() },
    { merge: true },
  );
}

export async function saveAccent(uid: string, accent: string) {
  await setDoc(userRef(uid), { settings: { accent }, updatedAt: serverTimestamp() }, { merge: true });
}

/**
 * Saves a meal in one batch. Items in `remember` are stored (or updated) as saved foods.
 * Items matching an existing saved food bump its use count, which ranks the quick-add chips.
 */
export async function saveMeal(
  uid: string,
  meal: { date: string; mealType: MealType; rawText: string; items: MealItem[] },
  opts: { remember?: MealItem[]; existingFoodKeys?: Set<string> } = {},
) {
  const batch = writeBatch(firestore());
  batch.set(doc(mealsRef(uid)), { ...meal, totals: sumItems(meal.items), createdAt: serverTimestamp() });

  const remembered = new Set<string>();
  for (const item of opts.remember ?? []) {
    const key = foodKey(item.name);
    if (remembered.has(key)) continue;
    remembered.add(key);
    batch.set(
      doc(savedFoodsRef(uid), key),
      {
        name: item.name,
        quantity: item.quantity,
        kcal: item.kcal,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        useCount: increment(1),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }
  for (const item of meal.items) {
    const key = foodKey(item.name);
    if (remembered.has(key) || !opts.existingFoodKeys?.has(key)) continue;
    remembered.add(key);
    batch.set(doc(savedFoodsRef(uid), key), { useCount: increment(1) }, { merge: true });
  }

  await batch.commit();
}

export async function deleteMeal(uid: string, mealId: string) {
  await deleteDoc(doc(mealsRef(uid), mealId));
}

export async function deleteSavedFood(uid: string, foodId: string) {
  await deleteDoc(doc(savedFoodsRef(uid), foodId));
}
