"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { firebaseAuth, firestore, googleProvider } from "@/lib/firebase";
import { isEmailAllowed, parseEmailList } from "@/lib/allowlist";
import { applyAccent, isHexColor } from "@/lib/theme";
import { SPECIAL_ACCENT, isSpecial } from "@/lib/special";
import type { UserDoc } from "@/lib/types";

const ALLOWED_EMAILS = parseEmailList(process.env.NEXT_PUBLIC_ALLOWED_EMAILS);

interface AuthContextValue {
  user: User | null;
  /** true until Firebase reports the first auth state */
  loading: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

interface UserDocContextValue {
  data: UserDoc | null;
  /** true while the signed-in user's document is still loading */
  loading: boolean;
  error: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const UserDocContext = createContext<UserDocContextValue | null>(null);

export function Providers({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const auth = firebaseAuth();
    return onAuthStateChanged(auth, (u) => {
      if (u && !isEmailAllowed(u.email, ALLOWED_EMAILS)) {
        setAuthError(`${u.email ?? "This account"} isn't allowed to use this app.`);
        setUser(null);
        setAuthLoading(false);
        void firebaseSignOut(auth);
        return;
      }
      setUser(u);
      setAuthLoading(false);
    });
  }, []);

  const signIn = useCallback(async () => {
    setAuthError(null);
    const auth = firebaseAuth();
    try {
      await signInWithPopup(auth, googleProvider());
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "auth/popup-blocked") {
        await signInWithRedirect(auth, googleProvider());
        return;
      }
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
      setAuthError("Sign-in failed. Please try again.");
      console.error(err);
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(firebaseAuth());
  }, []);

  // Live copy of users/{uid}. Stored together with the uid it belongs to,
  // so a stale document is never shown after switching accounts.
  const [snap, setSnap] = useState<{ uid: string; data: UserDoc | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    return onSnapshot(
      doc(firestore(), "users", uid),
      (s) => setSnap({ uid, data: s.exists() ? (s.data() as UserDoc) : null, error: null }),
      (err) => {
        console.error(err);
        setSnap({ uid, data: null, error: "Couldn't load your data. Check the Firestore rules and your connection." });
      },
    );
  }, [user]);

  const current = user && snap?.uid === user.uid ? snap : null;
  const accent = current?.data?.settings?.accent;

  useEffect(() => {
    if (isHexColor(accent)) applyAccent(accent);
    else if (current && isSpecial(current.uid)) applyAccent(SPECIAL_ACCENT);
  }, [accent, current]);

  const authValue = useMemo<AuthContextValue>(
    () => ({ user, loading: authLoading, error: authError, signIn, signOut }),
    [user, authLoading, authError, signIn, signOut],
  );

  const docValue = useMemo<UserDocContextValue>(
    () => ({
      data: current?.data ?? null,
      loading: !!user && !current,
      error: current?.error ?? null,
    }),
    [current, user],
  );

  return (
    <AuthContext.Provider value={authValue}>
      <UserDocContext.Provider value={docValue}>{children}</UserDocContext.Provider>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <Providers>");
  return ctx;
}

export function useUserDoc(): UserDocContextValue {
  const ctx = useContext(UserDocContext);
  if (!ctx) throw new Error("useUserDoc must be used inside <Providers>");
  return ctx;
}
