/**
 * Parses a comma-separated list of emails. An empty list means "anyone with a
 * Google account may sign in" — set the list before you deploy.
 */
export function parseEmailList(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isEmailAllowed(email: string | null | undefined, allowed: string[]): boolean {
  if (allowed.length === 0) return true;
  return !!email && allowed.includes(email.toLowerCase());
}
