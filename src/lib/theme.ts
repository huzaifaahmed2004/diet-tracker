export const DEFAULT_ACCENT = "#22c55e";

export const ACCENT_PRESETS: { name: string; hex: string }[] = [
  { name: "Green", hex: "#22c55e" },
  { name: "Teal", hex: "#14b8a6" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Violet", hex: "#8b5cf6" },
  { name: "Pink", hex: "#ec4899" },
  { name: "Red", hex: "#ef4444" },
  { name: "Orange", hex: "#f97316" },
  { name: "Amber", hex: "#f59e0b" },
];

const DARK_TEXT = "#0b0b0f";
const LIGHT_TEXT = "#ffffff";

export const isHexColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Picks black or white text, whichever reads better on the given background. */
export function readableTextOn(hex: string): string {
  const l = luminance(hex);
  return contrast(l, luminance(DARK_TEXT)) >= contrast(l, luminance(LIGHT_TEXT)) ? DARK_TEXT : LIGHT_TEXT;
}

/** Applies the accent to the page right away and caches it for the next load. */
export function applyAccent(hex: string) {
  if (!isHexColor(hex)) return;
  const fg = readableTextOn(hex);
  const s = document.documentElement.style;
  s.setProperty("--accent", hex);
  s.setProperty("--accent-fg", fg);
  try {
    localStorage.setItem("accent", hex);
    localStorage.setItem("accentFg", fg);
  } catch {
    // storage can be unavailable (private mode); the colour still applies for this visit
  }
}

/**
 * Runs before React loads so the saved accent shows on the first paint,
 * with no flash of the default colour.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var a=localStorage.getItem("accent"),f=localStorage.getItem("accentFg");if(a&&/^#[0-9a-fA-F]{6}$/.test(a)){var s=document.documentElement.style;s.setProperty("--accent",a);if(f)s.setProperty("--accent-fg",f);}}catch(e){}})();`;
