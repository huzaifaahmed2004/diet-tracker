import { HttpError, errorResponse, requireUser } from "@/lib/auth-server";
import { suggestMeals } from "@/lib/gemini";
import { loadSavedFoods } from "@/lib/server-data";

/**
 * POST /api/suggest  { remainingKcal, remainingProteinG, eatenToday: ["Paratha", ...] }
 * → { ideas: [{ title, note, items }] }
 */
export async function POST(request: Request) {
  try {
    const { uid } = await requireUser(request);
    const body = (await request.json().catch(() => null)) as {
      remainingKcal?: unknown;
      remainingProteinG?: unknown;
      eatenToday?: unknown;
    } | null;

    const remainingKcal = Number(body?.remainingKcal);
    const remainingProteinG = Number(body?.remainingProteinG) || 0;
    if (!Number.isFinite(remainingKcal) || remainingKcal < 50 || remainingKcal > 5000) {
      throw new HttpError(400, "Nothing left to suggest for today.");
    }
    const eatenToday = Array.isArray(body?.eatenToday)
      ? body.eatenToday.filter((s): s is string => typeof s === "string").map((s) => s.slice(0, 60)).slice(0, 30)
      : [];

    const ideas = await suggestMeals({ remainingKcal, remainingProteinG, eatenToday, savedFoods: await loadSavedFoods(uid) });
    return Response.json({ ideas });
  } catch (err) {
    return errorResponse(err);
  }
}
