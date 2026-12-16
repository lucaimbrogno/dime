"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  Check,
  Loader2,
  UserPlus,
  Users,
} from "lucide-react";
import type { TripInvitePreview } from "@/lib/types";
import { getMemberAvatarClass, getMemberInitial } from "@/lib/ui";
import { ThemeToggle } from "./ThemeToggle";

interface JoinTripCardProps {
  inviteCode: string;
  preview: TripInvitePreview;
  defaultName: string;
  isSignedIn: boolean;
  authEnabled: boolean;
}

export function JoinTripCard({
  inviteCode,
  preview,
  defaultName,
  isSignedIn,
  authEnabled,
}: JoinTripCardProps) {
  const router = useRouter();
  const [selectedMemberId, setSelectedMemberId] = useState<string | "new">(
    preview.unclaimedMembers.find(
      (m) => defaultName && m.name.toLowerCase() === defaultName.toLowerCase(),
    )?.id ??
      (preview.unclaimedMembers.length > 0
        ? preview.unclaimedMembers[0].id
        : "new"),
  );
  const [displayName, setDisplayName] = useState(defaultName);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (selectedMemberId === "new" && !displayName.trim()) {
      setError("Enter your name so the group knows who you are.");
      return;
    }

    setJoining(true);

    try {
      const res = await fetch(
        `/api/invites/${encodeURIComponent(inviteCode)}/join`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            selectedMemberId === "new"
              ? { displayName: displayName.trim() }
              : { claimMemberId: selectedMemberId },
          ),
        },
      );
      const data = (await res.json()) as { tripId?: string; error?: string };
      if (!res.ok || !data.tripId) {
        throw new Error(data.error ?? "Could not join trip");
      }
      router.push(`/trips/${data.tripId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join trip");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <div className="max-w-md w-full mx-auto px-4 pt-5 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-50"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white inline-flex items-center justify-center">
            <ArrowRightLeft className="w-4 h-4 stroke-[2.25]" />
          </span>
          Dime
        </Link>
        <ThemeToggle />
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm space-y-4">
          <form
            onSubmit={handleJoin}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="text-center space-y-1.5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                You&apos;re invited
              </p>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                {preview.tripName}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {preview.memberCount} people · {preview.homeCurrency}
              </p>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            {preview.unclaimedMembers.length > 0 ? (
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Who are you on this trip?
                </label>
                <div className="space-y-1.5">
                  {preview.unclaimedMembers.map((m) => {
                    const active = selectedMemberId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMemberId(m.id)}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm font-medium transition ${
                          active
                            ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-100"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <span
                            className={`w-6 h-6 rounded-full text-[11px] font-bold inline-flex items-center justify-center ${getMemberAvatarClass(m.name)}`}
                          >
                            {getMemberInitial(m.name)}
                          </span>
                          <span>{m.name}</span>
                        </span>
                        {active && (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setSelectedMemberId("new")}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm font-medium transition ${
                      selectedMemberId === "new"
                        ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-100"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 inline-flex items-center justify-center">
                        <UserPlus className="w-3.5 h-3.5" />
                      </span>
                      <span>I&apos;m not listed — add my name</span>
                    </span>
                    {selectedMemberId === "new" && (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </button>
                </div>
              </div>
            ) : null}

            {selectedMemberId === "new" && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Your name on this trip
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alex"
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
                  required
                />
              </div>
            )}

            <div className="space-y-2">
              <button
                type="submit"
                disabled={joining}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition inline-flex items-center justify-center gap-2"
              >
                {joining && <Loader2 className="w-4 h-4 animate-spin" />}
                Join trip
              </button>
              {!isSignedIn && (
                <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
                  No account needed — jump straight into the trip.
                </p>
              )}
            </div>
          </form>

          {authEnabled && !isSignedIn && (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              Already have a Dime account?{" "}
              <Link
                href={`/login?next=${encodeURIComponent(`/join/${inviteCode}`)}`}
                className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                Sign in
              </Link>
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
