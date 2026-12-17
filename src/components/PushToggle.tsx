"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";

interface PushToggleProps {
  tripId?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

export function PushToggle({ tripId }: PushToggleProps) {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
  const [supported, setSupported] = useState(false);
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone);

    if (isIos && !isStandalone) {
      setIosNeedsInstall(true);
    }

    const canPush =
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window &&
      vapidPublicKey !== "";
    setSupported(canPush);

    if (canPush) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setSubscribed(Boolean(sub)))
        .catch(() => undefined);
    }
  }, [vapidPublicKey]);

  async function handleToggle() {
    if (!supported || loading) return;
    setLoading(true);
    setStatusMsg(null);

    try {
      await navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();

      if (existing) {
        const endpoint = existing.endpoint;
        await existing.unsubscribe();
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint }),
        });
        setSubscribed(false);
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatusMsg(
          "Notifications are blocked in your browser settings for this site.",
        );
        return;
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tripId,
          subscription: sub.toJSON(),
        }),
      });
      if (!res.ok) {
        throw new Error("Could not save notification settings");
      }
      setSubscribed(true);
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : "Could not update notifications",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
            {subscribed ? (
              <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <BellOff className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            Push alerts
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {iosNeedsInstall
              ? "Add Dime to your iPhone Home Screen to turn on alerts."
              : !vapidPublicKey
                ? "Push keys aren't configured on this server yet."
                : !supported
                  ? "Not supported in this browser."
                  : subscribed
                    ? "You'll get notified when friends add expenses or settle up."
                    : "Get notified when friends add expenses or settle up."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleToggle()}
          disabled={!supported || iosNeedsInstall || loading}
          className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition disabled:opacity-40 ${
            subscribed
              ? "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
              : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
          }`}
        >
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {subscribed ? "Turn off" : "Enable"}
        </button>
      </div>

      {statusMsg && (
        <p className="text-xs text-rose-600 dark:text-rose-400">{statusMsg}</p>
      )}
    </div>
  );
}
