"use client";

import { useEffect, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { SPECIAL_PERSON } from "@/lib/special";

const SEEN_KEY = (day: string) => `celebrated-${day}`;

/** Hearts + "Well done, Fama ❤" the first time each day her calories reach the target. */
export function Celebration({ day, reached }: { day: string; reached: boolean }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!reached) return;
    try {
      if (localStorage.getItem(SEEN_KEY(day))) return;
      localStorage.setItem(SEEN_KEY(day), "1");
    } catch {
      // storage unavailable: still celebrate once for this visit
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off reaction to reaching the target
    setShow(true);
    const t = setTimeout(() => setShow(false), 5000);
    return () => clearTimeout(t);
  }, [day, reached]);

  // Fixed positions per mount so hearts don't jump around on re-render.
  const hearts = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        left: (i * 37 + 11) % 100,
        size: 14 + ((i * 7) % 18),
        delay: ((i * 13) % 20) / 10,
        duration: 2.8 + ((i * 5) % 12) / 10,
      })),
    [],
  );

  if (!show) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/40"
      onClick={() => setShow(false)}
      role="dialog"
      aria-label={`Well done, ${SPECIAL_PERSON.name}`}
    >
      {hearts.map((h, i) => (
        <Heart
          key={i}
          aria-hidden
          className="celebrate-heart absolute bottom-[-40px] fill-current text-accent"
          style={{ left: `${h.left}%`, width: h.size, height: h.size, animationDelay: `${h.delay}s`, animationDuration: `${h.duration}s` }}
        />
      ))}
      <div className="celebrate-pop mx-6 rounded-3xl border border-accent/40 bg-surface px-8 py-7 text-center">
        <Heart className="mx-auto size-10 fill-current text-accent" aria-hidden />
        <p className="mt-3 text-2xl font-semibold">Well done, {SPECIAL_PERSON.name} ❤</p>
        <p className="mt-1 text-sm text-muted">You reached today&apos;s target.</p>
        <p className="mt-4 text-xs text-muted">Tap anywhere to close</p>
      </div>
    </div>
  );
}
