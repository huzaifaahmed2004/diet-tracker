import { getMessaging } from "firebase-admin/messaging";
import { FieldValue } from "firebase-admin/firestore";
import { adminApp, adminDb } from "./firebase-admin";

export interface PushPayload {
  title: string;
  body: string;
  /** page to open when tapped */
  url?: string;
  /** notifications with the same tag replace each other */
  tag?: string;
}

/**
 * Sends a data-only web push to every registered device of a user (public/sw.js displays it).
 * Devices that FCM reports as gone are removed from users/{uid}.push.fids.
 */
export async function sendToUser(uid: string, fids: string[], payload: PushPayload): Promise<{ sent: number; removed: number }> {
  if (fids.length === 0) return { sent: 0, removed: 0 };

  const res = await getMessaging(adminApp()).sendEachForMulticast({
    fids,
    data: { title: payload.title, body: payload.body, url: payload.url ?? "/today", tag: payload.tag ?? "diet-tracker" },
    webpush: { headers: { Urgency: "high", TTL: String(6 * 60 * 60) } },
  });

  const dead = res.responses
    .map((r, i) => (!r.success && /not-registered/i.test(r.error?.code ?? "") ? fids[i] : null))
    .filter((f): f is string => !!f);
  res.responses.forEach((r) => !r.success && console.error("Push failed", r.error?.code, r.error?.message));

  if (dead.length) {
    await adminDb().collection("users").doc(uid).set({ push: { fids: FieldValue.arrayRemove(...dead) } }, { merge: true });
  }
  return { sent: res.successCount, removed: dead.length };
}
