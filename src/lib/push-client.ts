import { arrayUnion, doc, setDoc } from "firebase/firestore";
import { getId, getInstallations } from "firebase/installations";
import { getMessaging, isSupported, onRegistered, register } from "firebase/messaging";
import { firebaseApp, firestore } from "./firebase";

/** Public "Web Push certificate" key from Firebase console → Project settings → Cloud Messaging. */
export const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? "";

export type PushSupport = "ok" | "no-vapid" | "unsupported" | "ios-needs-install" | "denied";

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export async function pushSupport(): Promise<PushSupport> {
  if (!VAPID_KEY) return "no-vapid";
  // iPhone/iPad only allow web push for apps added to the Home Screen.
  if (isIos() && !isStandalone()) return "ios-needs-install";
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !(await isSupported().catch(() => false))) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ok";
}

/**
 * Asks for notification permission, registers this device with Firebase Cloud Messaging
 * and stores its installation ID on users/{uid} so the server can send reminders.
 */
export async function enablePush(uid: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them in your browser's site settings.");

  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const messaging = getMessaging(firebaseApp());

  // The installation ID (FID) normally arrives through onRegistered; if this device was already
  // registered the event may not fire again, so fall back to reading the FID directly.
  let fromEvent: string | null = null;
  const unsubscribe = onRegistered(messaging, (id) => {
    fromEvent = id;
  });
  try {
    await register(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
    for (let i = 0; i < 25 && !fromEvent; i++) await new Promise((r) => setTimeout(r, 200));
  } catch (err) {
    throw err instanceof Error ? err : new Error("Couldn't register for notifications.");
  } finally {
    unsubscribe();
  }
  const fid: string = fromEvent ?? (await getId(getInstallations(firebaseApp())));

  localStorage.setItem("pushFid", fid);
  await setDoc(
    doc(firestore(), "users", uid),
    { push: { enabled: true, fids: arrayUnion(fid), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone } },
    { merge: true },
  );
}

export async function disablePush(uid: string): Promise<void> {
  await setDoc(doc(firestore(), "users", uid), { push: { enabled: false } }, { merge: true });
}

/** Whether this browser registered before (the ID is kept locally). */
export function thisDeviceFid(): string | null {
  try {
    return localStorage.getItem("pushFid");
  } catch {
    return null;
  }
}
