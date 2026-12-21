"use client";

import { useEffect, useState } from "react";
import { onSnapshot, orderBy, query, where, type Timestamp } from "firebase/firestore";
import { mealsRef, savedFoodsRef, weightsRef } from "@/lib/user-data";
import { todayKey } from "@/lib/dates";
import type { Meal, SavedFood } from "@/lib/meals";
import type { WeighIn } from "@/lib/progress";
import { useAuth } from "./providers";

/** The current local date, refreshed when the tab comes back into view (e.g. the next morning). */
export function useTodayKey(): string {
  const [key, setKey] = useState(todayKey);
  useEffect(() => {
    const refresh = () => setKey(todayKey());
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return key;
}

interface MealsResult {
  meals: Meal[];
  loading: boolean;
  error: string | null;
}

/** Live list of meals with from <= date <= to (YYYY-MM-DD, inclusive), oldest first. */
export function useMealsInRange(from: string, to: string): MealsResult {
  const { user } = useAuth();
  const [state, setState] = useState<{ key: string; meals: Meal[]; error: string | null } | null>(null);
  const key = user ? `${user.uid}:${from}:${to}` : "";

  useEffect(() => {
    if (!user) return;
    const k = `${user.uid}:${from}:${to}`;
    // Range on a single field: no composite index needed. Sorting by time happens below.
    const q =
      from === to
        ? query(mealsRef(user.uid), where("date", "==", from))
        : query(mealsRef(user.uid), where("date", ">=", from), where("date", "<=", to));
    return onSnapshot(
      q,
      (snap) => {
        const meals = snap.docs.map((d) => {
          const data = d.data({ serverTimestamps: "estimate" });
          return { ...data, id: d.id, createdAt: (data.createdAt as Timestamp | null)?.toMillis() ?? null } as Meal;
        });
        meals.sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? Infinity) - (b.createdAt ?? Infinity));
        setState({ key: k, meals, error: null });
      },
      (err) => {
        console.error(err);
        setState({ key: k, meals: [], error: "Couldn't load meals." });
      },
    );
  }, [user, from, to]);

  const current = state?.key === key ? state : null;
  return { meals: current?.meals ?? [], loading: !!user && !current, error: current?.error ?? null };
}

export function useMealsForDate(date: string): MealsResult {
  return useMealsInRange(date, date);
}

/** Live list of saved foods, most used first. */
export function useSavedFoods(): { foods: SavedFood[]; loading: boolean } {
  const { user } = useAuth();
  const [state, setState] = useState<{ uid: string; foods: SavedFood[] } | null>(null);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    return onSnapshot(
      query(savedFoodsRef(uid), orderBy("useCount", "desc")),
      (snap) => setState({ uid, foods: snap.docs.map((d) => ({ ...(d.data() as Omit<SavedFood, "id">), id: d.id })) }),
      (err) => {
        console.error(err);
        setState({ uid, foods: [] });
      },
    );
  }, [user]);

  const current = user && state?.uid === user.uid ? state : null;
  return { foods: current?.foods ?? [], loading: !!user && !current };
}

/** Live list of all weigh-ins, oldest first (one per day, so this stays small). */
export function useWeights(): { weights: WeighIn[]; loading: boolean } {
  const { user } = useAuth();
  const [state, setState] = useState<{ uid: string; weights: WeighIn[] } | null>(null);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    return onSnapshot(
      query(weightsRef(uid), orderBy("date", "asc")),
      (snap) =>
        setState({
          uid,
          weights: snap.docs.map((d) => ({ date: String(d.data().date), kg: Number(d.data().kg) })).filter((w) => w.kg > 0),
        }),
      (err) => {
        console.error(err);
        setState({ uid, weights: [] });
      },
    );
  }, [user]);

  const current = user && state?.uid === user.uid ? state : null;
  return { weights: current?.weights ?? [], loading: !!user && !current };
}
