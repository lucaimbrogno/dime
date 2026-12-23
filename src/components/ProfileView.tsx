"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Check,
  Loader2,
  LogOut,
  Trash2,
} from "lucide-react";
import { CURRENCIES } from "@/lib/currency";
import { createClient } from "@/lib/supabase/client";
import type { UserProfile } from "@/lib/types";
import { InstallAppPrompt } from "./InstallAppBanner";
import { MemberAvatar } from "./MemberAvatar";
import { PushToggle } from "./PushToggle";
import { ThemeToggle } from "./ThemeToggle";

interface ProfileViewProps {
  initialProfile: UserProfile;
}

async function resizeAvatarToDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not decode image"));
    el.src = dataUrl;
  });

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  // Center-crop square
  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = (img.height - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  return canvas.toDataURL("image/jpeg", 0.84);
}

export function ProfileView({ initialProfile }: ProfileViewProps) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(initialProfile.displayName);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    initialProfile.avatarUrl,
  );
  const [defaultCurrency, setDefaultCurrency] = useState(
    initialProfile.defaultCurrency,
  );
  const [etransferEmail, setEtransferEmail] = useState(
    initialProfile.paymentHandles.etransferEmail ?? "",
  );
  const [wealthsimpleHandle, setWealthsimpleHandle] = useState(
    initialProfile.paymentHandles.wealthsimpleHandle ?? "",
  );
  const [cashappTag, setCashappTag] = useState(
    initialProfile.paymentHandles.cashappTag ?? "",
  );
  const [venmoHandle, setVenmoHandle] = useState(
    initialProfile.paymentHandles.venmoHandle ?? "",
  );

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  async function handleAvatarPick(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const resized = await resizeAvatarToDataUrl(file);
      setAvatarUrl(resized);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load photo");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName,
          avatarUrl,
          defaultCurrency,
          etransferEmail,
          wealthsimpleHandle,
          cashappTag,
          venmoHandle,
        }),
      });
      const data = (await res.json()) as {
        profile?: UserProfile;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        throw new Error(data.error ?? "Could not save profile");
      }
      setDisplayName(data.profile.displayName);
      setAvatarUrl(data.profile.avatarUrl);
      setEtransferEmail(data.profile.paymentHandles.etransferEmail ?? "");
      setWealthsimpleHandle(
        data.profile.paymentHandles.wealthsimpleHandle ?? "",
      );
      setCashappTag(data.profile.paymentHandles.cashappTag ?? "");
      setVenmoHandle(data.profile.paymentHandles.venmoHandle ?? "");
      setSaved(true);
      router.refresh();
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const inputClass =
    "w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition";

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="p-2 -ml-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              aria-label="Back to trips"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Profile &amp; settings
            </h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-6 space-y-5">
        <form onSubmit={handleSave} className="space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Account Card */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-4">
              <div className="relative">
                <MemberAvatar
                  name={displayName || "You"}
                  avatarUrl={avatarUrl}
                  isCurrentUser
                  size="lg"
                />
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleAvatarPick(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center shadow-sm hover:scale-105 transition"
                  aria-label="Change profile photo"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                  {displayName || "Your profile"}
                </div>
                {initialProfile.email && (
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {initialProfile.email}
                  </div>
                )}
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl(null)}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                    Remove photo
                  </button>
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Display name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Default currency
                </label>
                <select
                  value={defaultCurrency}
                  onChange={(e) => setDefaultCurrency(e.target.value)}
                  className={inputClass}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Payment Handles Card */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Payment details
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Optional. Shown as 1-tap pay links when friends settle up with
                you.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Interac e-Transfer email
                </label>
                <input
                  type="email"
                  value={etransferEmail}
                  onChange={(e) => setEtransferEmail(e.target.value)}
                  placeholder="you@email.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Wealthsimple handle
                </label>
                <input
                  type="text"
                  value={wealthsimpleHandle}
                  onChange={(e) => setWealthsimpleHandle(e.target.value)}
                  placeholder="$handle"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Cash App tag
                </label>
                <input
                  type="text"
                  value={cashappTag}
                  onChange={(e) => setCashappTag(e.target.value)}
                  placeholder="$cashtag"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Venmo handle
                </label>
                <input
                  type="text"
                  value={venmoHandle}
                  onChange={(e) => setVenmoHandle(e.target.value)}
                  placeholder="@username"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              {saved && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <Check className="w-3.5 h-3.5" />
                  Saved
                </span>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 shadow-xs transition"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save changes
              </button>
            </div>
          </section>
        </form>

        {/* Notifications & App Install Card */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
          <PushToggle />
          <InstallAppPrompt variant="row" />
        </section>

        {/* Sign Out */}
        <div className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/40 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </main>
    </div>
  );
}
