import { HttpError, errorResponse } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { sumItems } from "@/lib/meals";
import { buildNudge } from "@/lib/nudge";
import { sendToUser } from "@/lib/push-server";
import { dateInZone, loadMealsForDate, loadSavedFoods } from "@/lib/server-data";
import type { UserDoc } from "@/lib/types";
import { isSpecial } from "@/lib/special";

/**
 * GET /api/cron/evening-nudge, run by Vercel Cron (see vercel.json; 15:00 UTC = 8 pm in Pakistan).
 * For everyone with the reminder on: if they're 300+ kcal short today (in their time zone), or logged nothing, send a push.
 * Vercel sends "Authorization: Bearer <CRON_SECRET>" automatically when CRON_SECRET is set in the project.
 */
export async function GET(request: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret) throw new HttpError(500, "CRON_SECRET is not set.");
    if (request.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "Unauthorized.");

    const users = await adminDb().collection("users").where("push.enabled", "==", true).get();
    const results: { uid: string; status: string }[] = [];

    for (const doc of users.docs) {
      const uid = doc.id;
      const user = doc.data() as UserDoc;
      try {
        const fids = user.push?.fids ?? [];
        if (!user.targets || fids.length === 0) {
          results.push({ uid, status: "skipped: no targets or devices" });
          continue;
        }
        const today = dateInZone(user.push?.timeZone);
        const meals = await loadMealsForDate(uid, today);
        const nudge = buildNudge({
          targets: user.targets,
          eaten: sumItems(meals.map((m) => m.totals)),
          mealsLogged: meals.length,
          savedFoods: await loadSavedFoods(uid),
          loving: isSpecial(uid) ? { day: today } : undefined,
        });
        if (!nudge) {
          results.push({ uid, status: "on target, nothing sent" });
          continue;
        }
        const r = await sendToUser(uid, fids, { ...nudge, tag: `nudge-${today}` });
        results.push({ uid, status: `sent to ${r.sent} device(s)${r.removed ? `, removed ${r.removed} stale` : ""}` });
      } catch (err) {
        console.error("Nudge failed for", uid, err);
        results.push({ uid, status: "error" });
      }
    }

    return Response.json({ checked: users.size, results });
  } catch (err) {
    return errorResponse(err);
  }
}
