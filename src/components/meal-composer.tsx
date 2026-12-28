"use client";

import { useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Bookmark, Camera, Loader2, Plus, Sparkles, X } from "lucide-react";
import { MEAL_TYPES, defaultMealType, type MealImage, type MealType, type ParseMealResponse, type SavedFood } from "@/lib/meals";
import { imageSrc, prepareMealPhoto } from "@/lib/image";
import { useAuth } from "./providers";
import { authedFetch } from "@/lib/api-client";
import type { User } from "firebase/auth";
import { useSavedFoods } from "./use-meals";
import { Button, cn } from "./ui";

function QuickChip({ food, onClick }: { food: SavedFood; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${food.quantity ? `${food.quantity} ` : ""}${food.name}: ${food.kcal} kcal`}
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs text-fg transition hover:border-accent"
    >
      <Plus className="size-3 text-accent" />
      <span className="max-w-40 truncate">{food.name}</span>
      <span className="tabular-nums text-muted">{food.kcal}</span>
    </button>
  );
}

export interface MealDraft extends ParseMealResponse {
  rawText: string;
  mealType: MealType;
  /** kept only in memory so "analyze again" can resend it; never saved */
  image?: MealImage;
}

/** Calls the server route; throws an Error with a readable message on failure. */
export async function requestParse(user: User, text: string, image?: MealImage): Promise<ParseMealResponse> {
  const res = await authedFetch(user, "/api/parse-meal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, image }),
  });
  const body = (await res.json().catch(() => ({}))) as Partial<ParseMealResponse> & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status}).`);
  return { items: body.items ?? [], question: body.question ?? "" };
}

/**
 * "What did you eat?" box. On phones it sits fixed above the tab bar like a chat input;
 * on laptops it's a normal card.
 */
export function MealComposer({ onParsed, title = "Log a meal" }: { onParsed: (draft: MealDraft) => void; title?: string }) {
  const { user } = useAuth();
  const { foods } = useSavedFoods();
  const quickFoods = foods.slice(0, 8);
  const [text, setText] = useState("");
  const [mealType, setMealType] = useState<MealType>(defaultMealType);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<MealImage | null>(null);
  const [preparing, setPreparing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    setError(null);
    setPreparing(true);
    try {
      setPhoto(await prepareMealPhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't use that photo.");
    } finally {
      setPreparing(false);
    }
  }

  async function submit() {
    const t = text.trim();
    if ((!t && !photo) || !user || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await requestParse(user, t, photo ?? undefined);
      onParsed({ ...result, rawText: t || "Photo of meal", mealType, image: photo ?? undefined });
      setText("");
      setPhoto(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  /** One tap on a saved food: straight to review with its checked values, no AI call. */
  function quickAdd(food: SavedFood) {
    onParsed({
      items: [
        {
          name: food.name,
          quantity: food.quantity,
          kcal: food.kcal,
          proteinG: food.proteinG,
          carbsG: food.carbsG,
          fatG: food.fatG,
          confidence: "high",
        },
      ],
      question: "",
      rawText: food.quantity ? `${food.quantity} ${food.name}` : food.name,
      mealType,
    });
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  }

  return (
    <div
      className={cn(
        // phone: chat-style bar above the bottom tabs
        "fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur",
        // laptop: regular card
        "md:static md:rounded-2xl md:border md:bg-surface md:p-5 md:backdrop-blur-none",
      )}
    >
      <div className="mb-4 hidden items-center justify-between md:flex">
        <h2 className="text-sm font-medium text-muted">{title}</h2>
        <span className="inline-flex items-center gap-1 text-xs text-muted">
          <Sparkles className="size-3.5 text-accent" /> Gemini estimates the calories
        </span>
      </div>

      <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Meal">
        {MEAL_TYPES.map((m) => (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={mealType === m.value}
            onClick={() => setMealType(m.value)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition",
              mealType === m.value ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-fg",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {photo && (
        <div className="mb-2 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- in-memory data URL, nothing to optimise */}
          <img src={imageSrc(photo)} alt="Meal photo" className="size-16 rounded-xl object-cover" />
          <p className="flex-1 text-xs text-muted">Photo added. Add a note if you like (e.g. &quot;ate half&quot;), then analyze.</p>
          <button type="button" onClick={() => setPhoto(null)} aria-label="Remove photo" className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg">
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="flex items-end gap-2">
        <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={onPhoto} />
        <Button
          type="button"
          variant="secondary"
          onClick={() => fileInput.current?.click()}
          disabled={busy || preparing}
          aria-label="Add a photo of your meal"
          title="Add a photo"
          className="size-11 shrink-0 px-0"
        >
          {preparing ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
        </Button>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          maxLength={1000}
          placeholder={photo ? "Optional note about the photo" : "e.g. 2 anday, 1 paratha and chai"}
          aria-label="What did you eat?"
          className={cn(
            "max-h-36 min-h-11 flex-1 resize-none rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-base text-fg",
            "[field-sizing:content] placeholder:text-muted/70 focus:border-accent focus:outline-none md:min-h-24",
          )}
        />
        <Button onClick={submit} disabled={busy || preparing || (!text.trim() && !photo)} aria-label="Analyze meal" className="size-11 shrink-0 px-0 md:w-auto md:px-4">
          {busy ? <Loader2 className="size-5 animate-spin" /> : <Sparkles className="size-5" />}
          <span className="hidden md:inline">{busy ? "Analyzing…" : "Analyze"}</span>
        </Button>
      </div>

      {error && <p className="mt-2 text-xs text-danger">{error}</p>}

      {quickFoods.length > 0 && (
        <div className="mt-3 hidden md:block">
          <p className="mb-2 flex items-center gap-1 text-xs text-muted">
            <Bookmark className="size-3.5" /> My foods: tap to add without AI
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quickFoods.map((f) => (
              <QuickChip key={f.id} food={f} onClick={() => quickAdd(f)} />
            ))}
          </div>
        </div>
      )}
      {/* Phones: one scrollable row so the bar stays short */}
      {quickFoods.length > 0 && (
        <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 md:hidden">
          {quickFoods.map((f) => (
            <QuickChip key={f.id} food={f} onClick={() => quickAdd(f)} />
          ))}
        </div>
      )}
      <p className="mt-2 hidden text-xs text-muted md:block">Enter to analyze, Shift+Enter for a new line. You can review everything before it&apos;s saved.</p>
    </div>
  );
}
