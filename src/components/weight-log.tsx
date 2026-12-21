"use client";

import { useState, type FormEvent } from "react";
import { Scale } from "lucide-react";
import { relativeDayLabel } from "@/lib/dates";
import { saveWeight } from "@/lib/user-data";
import { useAuth, useUserDoc } from "./providers";
import { useTodayKey, useWeights } from "./use-meals";
import { Button, cn, inputClass } from "./ui";

/** Weigh-in form. `withDate` adds a date field for back-filling missed days. */
export function WeightLog({ withDate = false }: { withDate?: boolean }) {
  const { user } = useAuth();
  const { data } = useUserDoc();
  const { weights } = useWeights();
  const today = useTodayKey();

  const [kg, setKg] = useState("");
  const [date, setDate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const when = date && date <= today ? date : today;
  const last = weights.at(-1);
  const existing = weights.find((w) => w.date === when);
  /** "today", "yesterday" or "on Sat, 20 Dec" */
  const inText = (d: string) => {
    const l = relativeDayLabel(d, today);
    return l === "Today" || l === "Yesterday" ? l.toLowerCase() : `on ${l}`;
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = Number(kg.replace(",", "."));
    if (!user) return;
    if (!Number.isFinite(value) || value < 30 || value > 250) {
      setMessage({ ok: false, text: "Enter a weight between 30 and 250 kg." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await saveWeight(user.uid, when, value, { startPlan: !data?.plan });
      setKg("");
      setMessage({ ok: true, text: `Saved ${value.toFixed(1)} kg ${inText(when)}.` });
    } catch (err) {
      console.error(err);
      setMessage({ ok: false, text: "Couldn't save. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex flex-wrap items-end gap-2">
        <label className="relative min-w-28 flex-1">
          <span className="sr-only">Weight in kg</span>
          <input
            className={cn(inputClass, "pr-10")}
            inputMode="decimal"
            value={kg}
            onChange={(e) => setKg(e.target.value)}
            placeholder={last ? last.kg.toFixed(1) : "e.g. 58.5"}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">kg</span>
        </label>
        {withDate && (
          <input
            type="date"
            value={when}
            max={today}
            onChange={(e) => setDate(e.target.value || null)}
            aria-label="Date"
            className={cn(inputClass, "w-auto [color-scheme:dark]")}
          />
        )}
        <Button type="submit" disabled={busy || !kg.trim()}>
          <Scale className="size-4" />
          {busy ? "Saving…" : existing ? "Update" : "Save"}
        </Button>
      </div>
      <p className={cn("mt-2 text-xs", message ? (message.ok ? "text-success" : "text-danger") : "text-muted")}>
        {message?.text ??
          (existing
            ? `${relativeDayLabel(when, today)}: ${existing.kg.toFixed(1)} kg. Saving again replaces it.`
            : last
              ? `Last weigh-in ${last.kg.toFixed(1)} kg ${inText(last.date)}. Weigh in the morning, 3–4 times a week.`
              : "Weigh yourself in the morning, after the toilet and before eating, 3–4 times a week.")}
      </p>
    </form>
  );
}
