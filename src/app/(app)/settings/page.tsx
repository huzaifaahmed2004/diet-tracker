"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { useAuth, useUserDoc } from "@/components/providers";
import { AccentPicker } from "@/components/accent-picker";
import { ProfileForm } from "@/components/profile-form";
import { SavedFoodsManager } from "@/components/saved-foods-manager";
import { ReminderSettings } from "@/components/reminder-settings";
import { Button, Card, CardTitle } from "@/components/ui";
import { saveProfile } from "@/lib/user-data";

function ServerCheck() {
  const { user } = useAuth();
  const [state, setState] = useState<{ status: "idle" | "checking" | "ok" | "error"; message?: string }>({ status: "idle" });

  async function check() {
    if (!user) return;
    setState({ status: "checking" });
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/me", { headers: { Authorization: `Bearer ${token}` } });
      const body = (await res.json()) as { email?: string; error?: string };
      if (!res.ok) setState({ status: "error", message: body.error ?? `Error ${res.status}` });
      else setState({ status: "ok", message: `Server verified you as ${body.email}.` });
    } catch {
      setState({ status: "error", message: "Couldn't reach the server." });
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <Button variant="secondary" onClick={check} disabled={state.status === "checking"}>
        {state.status === "checking" ? "Checking…" : "Test server connection"}
      </Button>
      {state.message && (
        <p className={`text-sm ${state.status === "ok" ? "text-success" : "text-danger"}`}>{state.message}</p>
      )}
    </div>
  );
}

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const { data } = useUserDoc();
  const [saved, setSaved] = useState(false);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Settings</h1>

      <Card>
        <CardTitle>Accent colour</CardTitle>
        <AccentPicker />
      </Card>

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Profile and goal</h2>
          {saved && <span className="text-sm text-success">Saved. Your targets are updated.</span>}
        </div>
        <ProfileForm
          key={JSON.stringify(data?.profile)}
          initial={data?.profile}
          calibrationKcal={data?.calibrationKcal ?? 0}
          submitLabel="Save changes"
          onSubmit={async (profile) => {
            if (!user) return;
            await saveProfile(user.uid, profile, { calibrationKcal: data?.calibrationKcal ?? 0 });
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
          }}
        />
      </section>

      <Card>
        <CardTitle>Evening reminder</CardTitle>
        <ReminderSettings />
      </Card>

      <Card>
        <CardTitle>My foods</CardTitle>
        <SavedFoodsManager />
      </Card>

      <Card>
        <CardTitle>Server</CardTitle>
        <p className="mb-4 text-sm text-muted">
          Checks that the API routes can verify your login. Use it after adding the Firebase Admin keys.
        </p>
        <ServerCheck />
      </Card>

      <Card>
        <CardTitle>Account</CardTitle>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            Signed in as <span className="font-medium">{user?.email}</span>
          </p>
          <Button variant="secondary" onClick={signOut}>
            <LogOut className="size-4" /> Sign out
          </Button>
        </div>
      </Card>
    </div>
  );
}
