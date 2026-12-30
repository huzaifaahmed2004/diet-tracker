import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

// Server-only. Never import this file from a "use client" component.

let cachedApp: App | undefined;

/**
 * The service-account key, from FIREBASE_ADMIN_PRIVATE_KEY_BASE64 (safest on Vercel: one line, no quotes)
 * or FIREBASE_ADMIN_PRIVATE_KEY (one line with literal "\n", or real line breaks, quoted or not).
 */
function readPrivateKey(): string | undefined {
  const b64 = process.env.FIREBASE_ADMIN_PRIVATE_KEY_BASE64?.trim();
  if (b64) return Buffer.from(b64, "base64").toString("utf8").trim() + "\n";
  const raw = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
  if (!raw) return undefined;
  return raw
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\+n/g, "\n") // literal \n (or \\n) → newline
    .replace(/\r/g, "");
}

function getAdminApp(): App {
  if (cachedApp) return cachedApp;
  if (getApps().length) {
    cachedApp = getApps()[0]!;
    return cachedApp;
  }

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = readPrivateKey();

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Firebase Admin is not configured. Set FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL and FIREBASE_ADMIN_PRIVATE_KEY_BASE64 (or FIREBASE_ADMIN_PRIVATE_KEY).",
    );
  }

  cachedApp = initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  return cachedApp;
}

export const adminApp = (): App => getAdminApp();
export const adminAuth = (): Auth => getAuth(getAdminApp());
export const adminDb = (): Firestore => getFirestore(getAdminApp());
