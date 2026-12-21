import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

// The web config is public by design (it only identifies the project).
// Access is protected by Google sign-in and Firestore security rules.
// Any NEXT_PUBLIC_FIREBASE_* env var overrides the value here.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "AIzaSyBV5r1IPjr4bIAmq1jA_drlerfXYeWVYd4",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "diet-tracker-5ac4f.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "diet-tracker-5ac4f",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "diet-tracker-5ac4f.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "178241664609",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "1:178241664609:web:5b07cc2dca1813cd0f9c20",
};

// Created lazily, so nothing Firebase-related runs while Next.js prerenders pages on the server.
let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;

export function firebaseApp(): FirebaseApp {
  app ??= getApps().length ? getApp() : initializeApp(firebaseConfig);
  return app;
}

export function firebaseAuth(): Auth {
  auth ??= getAuth(firebaseApp());
  return auth;
}

export function firestore(): Firestore {
  db ??= getFirestore(firebaseApp());
  return db;
}

export function googleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}
