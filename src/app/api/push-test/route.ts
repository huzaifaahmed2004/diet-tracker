import { HttpError, errorResponse, requireUser } from "@/lib/auth-server";
import { sendToUser } from "@/lib/push-server";
import { loadUser } from "@/lib/server-data";
import { SPECIAL_PERSON, isSpecial } from "@/lib/special";

/** POST /api/push-test: sends a test reminder to all of your registered devices. */
export async function POST(request: Request) {
  try {
    const { uid } = await requireUser(request);
    const user = await loadUser(uid);
    const fids = user?.push?.fids ?? [];
    if (!user?.push?.enabled || fids.length === 0) throw new HttpError(400, "Turn on the evening reminder first.");

    const result = await sendToUser(
      uid,
      fids,
      isSpecial(uid)
        ? {
            title: `Hi ${SPECIAL_PERSON.name} ❤️`,
            body: "Notifications work. I'll remind you in the evening if you haven't eaten enough.",
            tag: "test",
          }
        : {
            title: "Test reminder",
            body: "Notifications work. You'll get a nudge in the evening if you're short of your target.",
            tag: "test",
          },
    );
    if (result.sent === 0) throw new HttpError(502, "No device accepted the notification. Turn the reminder off and on again on this device.");
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
