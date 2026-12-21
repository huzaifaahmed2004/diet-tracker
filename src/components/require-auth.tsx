"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useUserDoc } from "./providers";
import { FullScreenLoader } from "./ui";

/**
 * Shows children only to a signed-in user.
 * With requireProfile, users who haven't finished onboarding are sent there first.
 */
export function RequireAuth({ children, requireProfile = true }: { children: ReactNode; requireProfile?: boolean }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { data, loading: docLoading, error } = useUserDoc();

  const needsLogin = !loading && !user;
  const needsOnboarding = requireProfile && !!user && !docLoading && !error && !data?.profile;

  useEffect(() => {
    if (needsLogin) router.replace("/");
    else if (needsOnboarding) router.replace("/onboarding");
  }, [needsLogin, needsOnboarding, router]);

  if (error) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <p className="max-w-sm text-center text-sm text-danger">{error}</p>
      </div>
    );
  }
  if (loading || !user || docLoading || needsOnboarding) return <FullScreenLoader />;
  return <>{children}</>;
}
