/** App mark: an almost-full ring in the accent colour, so it follows the user's theme. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--surface-2)" />
      <circle cx="16" cy="16" r="9" fill="none" stroke="var(--border)" strokeWidth="4" />
      <circle
        cx="16"
        cy="16"
        r="9"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="56.5"
        strokeDashoffset="14"
        transform="rotate(-90 16 16)"
      />
    </svg>
  );
}
