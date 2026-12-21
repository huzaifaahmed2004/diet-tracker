"use client";

import { useRouter } from "next/navigation";
import { useAuth, useUserDoc } from "@/components/providers";
import { RequireAuth } from "@/components/require-auth";
import { ProfileForm } from "@/components/profile-form";
import { Logo } from "@/components/logo";
import { saveProfile } from "@/lib/user-data";
import { todayKey } from "@/lib/dates";

function Onboarding() {
  const router = useRouter();
  const { user } = useAuth();
  const { data } = useUserDoc();
  const firstName = user?.displayName?.split(" ")[0];

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 md:pt-12">
      <div className="mb-8 flex items-center gap-3">
        <Logo className="size-10" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{firstName ? `Welcome, ${firstName}` : "Welcome"}</h1>
          <p className="text-sm text-muted">A few details to work out your daily calories and protein.</p>
        </div>
      </div>

      <ProfileForm
        initial={data?.profile ?? { name: firstName ?? "" }}
        submitLabel="Save and start"
        onSubmit={async (profile) => {
          if (!user) return;
          // First setup starts the plan and records this weight as the first weigh-in.
          await saveProfile(user.uid, profile, { startPlan: data?.plan ? undefined : { date: todayKey() } });
          router.replace("/today");
        }}
      />
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <RequireAuth requireProfile={false}>
      <Onboarding />
    </RequireAuth>
  );
}
