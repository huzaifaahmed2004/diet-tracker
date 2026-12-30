"use client";

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { ACCENT_PRESETS, DEFAULT_ACCENT, applyAccent, isHexColor } from "@/lib/theme";
import { saveAccent } from "@/lib/user-data";
import { useAuth, useUserDoc } from "./providers";
import { SPECIAL_ACCENT, isSpecial } from "@/lib/special";
import { cn } from "./ui";

export function AccentPicker() {
  const { user } = useAuth();
  const { data } = useUserDoc();
  const saved = data?.settings?.accent;
  const current = isHexColor(saved) ? saved : isSpecial(user?.uid) ? SPECIAL_ACCENT : DEFAULT_ACCENT;
  const [error, setError] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function choose(hex: string) {
    if (!user || !isHexColor(hex)) return;
    applyAccent(hex); // instant feedback; Firestore keeps it in sync across devices
    setError(null);
    try {
      await saveAccent(user.uid, hex.toLowerCase());
    } catch (err) {
      console.error(err);
      setError("Couldn't save the colour. It will reset on the next visit.");
    }
  }

  const isPreset = ACCENT_PRESETS.some((p) => p.hex.toLowerCase() === current.toLowerCase());

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {ACCENT_PRESETS.map((p) => {
          const active = p.hex.toLowerCase() === current.toLowerCase();
          return (
            <button
              key={p.hex}
              type="button"
              onClick={() => choose(p.hex)}
              aria-label={p.name}
              aria-pressed={active}
              title={p.name}
              className={cn(
                "flex size-11 items-center justify-center rounded-full ring-offset-2 ring-offset-surface transition",
                active ? "ring-2 ring-fg" : "hover:scale-105",
              )}
              style={{ backgroundColor: p.hex }}
            >
              {active && <Check className="size-5 text-accent-fg" strokeWidth={3} />}
            </button>
          );
        })}

        <label
          title="Custom colour"
          className={cn(
            "relative flex size-11 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-muted ring-offset-2 ring-offset-surface",
            !isPreset && "border-solid ring-2 ring-fg",
          )}
          style={!isPreset ? { backgroundColor: current } : undefined}
        >
          {isPreset && <span className="text-lg text-muted">+</span>}
          <input
            type="color"
            value={current}
            onChange={(e) => {
              // Preview live while dragging; save once the user stops for a moment.
              const hex = e.target.value;
              applyAccent(hex);
              if (saveTimer.current) clearTimeout(saveTimer.current);
              saveTimer.current = setTimeout(() => void choose(hex), 600);
            }}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label="Custom colour"
          />
        </label>
      </div>
      <p className="mt-3 text-xs text-muted">
        Current: <span className="font-mono">{current}</span>. Status colours (green, amber and red) stay fixed.
      </p>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}
