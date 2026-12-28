import { unstable_rethrow } from "next/navigation";
import { adminAuth } from "./firebase-admin";
import { isEmailAllowed, parseEmailList } from "./allowlist";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Checks the Firebase ID token sent as "Authorization: Bearer <token>"
 * and that the email is on the ALLOWED_EMAILS list.
 * Every API route that spends money (Gemini) must call this first.
 */
export async function requireUser(request: Request): Promise<{ uid: string; email: string | null }> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new HttpError(401, "Not signed in.");

  let decoded;
  try {
    decoded = await adminAuth().verifyIdToken(token);
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith("Firebase Admin is not configured")) throw new HttpError(500, msg);
    console.error("verifyIdToken failed", code, msg);
    if (code === "auth/id-token-expired" || code === "auth/id-token-revoked") {
      throw new HttpError(401, "Session expired. Sign in again.");
    }
    // Anything else is a server setup problem (wrong project ID, bad key, network); say what it is.
    throw new HttpError(401, `Login check failed (${code || "unknown"}): ${msg.slice(0, 200)}`);
  }

  const email = decoded.email ?? null;
  if (!isEmailAllowed(email, parseEmailList(process.env.ALLOWED_EMAILS))) {
    throw new HttpError(403, "This account is not allowed to use the app.");
  }
  return { uid: decoded.uid, email };
}

/** Turns thrown errors into JSON responses. */
export function errorResponse(err: unknown): Response {
  // Let Next.js's own control-flow errors (e.g. "this route is dynamic") pass through.
  unstable_rethrow(err);
  if (err instanceof HttpError) return Response.json({ error: err.message }, { status: err.status });
  console.error(err);
  // Show the real cause (the API routes are locked to your own account, so this only reaches you).
  const detail = err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
  return Response.json({ error: `Server error: ${detail}` }, { status: 500 });
}
