import { errorResponse, requireUser } from "@/lib/auth-server";

/** GET /api/me — returns the verified user. Used by Settings → "Test server connection". */
export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    return Response.json(user);
  } catch (err) {
    return errorResponse(err);
  }
}
