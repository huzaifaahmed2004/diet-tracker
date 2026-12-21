"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import { disablePush, enablePush, pushSupport, thisDeviceFid, type PushSupport } from "@/lib/push-client";
import { useAuth, useUserDoc } from "./providers";
import { Button } from "./ui";

const SUPPORT_TEXT: Record<Exclude<PushSupport, "ok">, string> = {
  "no-vapid":
    "Setup needed: add NEXT_PUBLIC_FIREBASE_VAPID_KEY to .env.local (Firebase console → Project settings → Cloud Messaging → Web Push certificates → Generate key pair), then restart the app.",
  "ios-needs-install":
    "On iPhone or iPad, first add the app to your Home Screen (Share → Add to Home Screen), open it from there, then turn this on.",
  unsupported: "This browser doesn't support notifications. Try Chrome, Edge or Firefox, or the installed app on your phone.",
  denied: "Notifications are blocked for this site. Allow them in your browser's site settings, then reload.",
};

export function ReminderSettings() {
  const { user } = useAuth();
  const { data } = useUserDoc();
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [deviceFid, setDeviceFid] = useState<string | null>(() => thisDeviceFid());
  const [busy, setBusy] = useState<"on" | "off" | "test" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    pushSupport().then((s) => alive && setSupport(s));
    return () => {
      alive = false;
    };
  }, []);

  const enabled = !!data?.push?.enabled;
  const thisDeviceOn = enabled && !!deviceFid && (data?.push?.fids ?? []).includes(deviceFid);
  const otherDevices = (data?.push?.fids ?? []).filter((f) => f !== deviceFid).length;

  async function run(kind: "on" | "off" | "test", action: () => Promise<string>) {
    setBusy(kind);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await action() });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Something went wrong." });
    } finally {
      setBusy(null);
    }
  }

  const turnOn = () =>
    run("on", async () => {
      if (!user) throw new Error("Not signed in.");
      await enablePush(user.uid);
      setDeviceFid(thisDeviceFid());
      return "Reminders are on for this device. Send a test to check.";
    });

  const turnOff = () =>
    run("off", async () => {
      if (!user) throw new Error("Not signed in.");
      await disablePush(user.uid);
      return "Reminders are off.";
    });

  const sendTest = () =>
    run("test", async () => {
      if (!user) throw new Error("Not signed in.");
      const res = await fetch("/api/push-test", { method: "POST", headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
      const body = (await res.json().catch(() => ({}))) as { sent?: number; error?: string };
      if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status}).`);
      return `Test sent to ${body.sent} device${body.sent === 1 ? "" : "s"}. It should appear in a few seconds.`;
    });

  return (
    <div>
      <p className="text-sm text-muted">
        At about 8 pm, if you&apos;re 300+ kcal short of your target (or haven&apos;t logged anything), you get a notification with an idea
        for closing the gap.
      </p>

      {support && support !== "ok" ? (
        <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm text-muted">{SUPPORT_TEXT[support]}</p>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {thisDeviceOn ? (
            <Button variant="secondary" onClick={turnOff} disabled={!!busy}>
              <BellOff className="size-4" /> {busy === "off" ? "Turning off…" : "Turn off"}
            </Button>
          ) : (
            <Button onClick={turnOn} disabled={!!busy || support === null}>
              <Bell className="size-4" /> {busy === "on" ? "Turning on…" : "Turn on for this device"}
            </Button>
          )}
          {enabled && (data?.push?.fids?.length ?? 0) > 0 && (
            <Button variant="ghost" onClick={sendTest} disabled={!!busy}>
              <Send className="size-4" /> {busy === "test" ? "Sending…" : "Send test"}
            </Button>
          )}
        </div>
      )}

      {message && <p className={`mt-3 text-sm ${message.ok ? "text-success" : "text-danger"}`}>{message.text}</p>}
      <p className="mt-3 text-xs text-muted">
        {enabled ? `On${thisDeviceOn ? " for this device" : ""}${otherDevices ? ` and ${otherDevices} other device${otherDevices === 1 ? "" : "s"}` : ""}. ` : ""}
        The 8 pm reminder is sent by the server once the app is deployed on Vercel; the test works anytime.
      </p>
    </div>
  );
}
