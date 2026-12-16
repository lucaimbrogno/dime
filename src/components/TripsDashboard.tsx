"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  ChevronRight,
  Globe2,
  LogOut,
  Plus,
  Receipt,
  Users,
} from "lucide-react";
import { formatMoney } from "@/lib/currency";
import { createClient } from "@/lib/supabase/client";
import type { TripSummary } from "@/lib/types";
import { NewTripModal } from "./NewTripModal";
import { ThemeToggle } from "./ThemeToggle";

interface TripsDashboardProps {
  initialTrips: TripSummary[];
  user?: { id: string; email: string | null; name: string } | null;
  authEnabled?: boolean;
}

export function TripsDashboard({
  initialTrips,
  user,
  authEnabled = false,
}: TripsDashboardProps) {
  const router = useRouter();
  const [showNewTrip, setShowNewTrip] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const isGuest = authEnabled && !user;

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

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center text-white shadow-xs shrink-0">
              <ArrowRightLeft className="w-4 h-4 stroke-[2.25]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
                Dime
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                {user
                  ? `Hi, ${user.name}`
                  : isGuest
                    ? "Guest · shared trips"
                    : "Split trips in any currency"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            {user && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                title={`Sign out (${user.email ?? user.name})`}
                aria-label="Sign out"
                className="w-9 h-9 rounded-xl inline-flex items-center justify-center border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white active:scale-95 transition disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
            {isGuest ? (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-sm font-semibold px-3.5 py-2 shadow-xs transition"
              >
                Sign in
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setShowNewTrip(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-sm font-semibold px-3.5 py-2 shadow-xs transition"
              >
                <Plus className="w-4 h-4" />
                New trip
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-6 space-y-4">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Your trips · {initialTrips.length}
          </h2>
        </div>

        {initialTrips.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-4 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
              <Globe2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                No trips yet
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                Start a trip, share the invite link with friends, and scan or
                split receipts in any currency.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewTrip(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-sm font-semibold px-4 py-2.5 shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              Create your first trip
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {initialTrips.map((trip) => {
              const net = trip.current_user_net_cents;
              return (
                <Link
                  key={trip.id}
                  href={`/trips/${trip.id}`}
                  className="block rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 hover:border-emerald-300 dark:hover:border-emerald-700 hover:shadow-sm active:scale-[0.995] transition group"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 truncate group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition">
                          {trip.name}
                        </h3>
                        <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {trip.home_currency}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {trip.member_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Receipt className="w-3.5 h-3.5" />
                          {trip.expense_count}
                        </span>
                        <span className="tabular-nums">
                          Total{" "}
                          <strong className="font-semibold text-slate-700 dark:text-slate-200">
                            {formatMoney(
                              trip.total_spent_cents,
                              trip.home_currency,
                            )}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right tabular-nums">
                        {net > 0 ? (
                          <>
                            <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              Owed to you
                            </div>
                            <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                              {formatMoney(net, trip.home_currency)}
                            </div>
                          </>
                        ) : net < 0 ? (
                          <>
                            <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              You owe
                            </div>
                            <div className="text-sm font-bold text-rose-600 dark:text-rose-400">
                              {formatMoney(Math.abs(net), trip.home_currency)}
                            </div>
                          </>
                        ) : (
                          <span className="inline-block text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            Settled
                          </span>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>

      {showNewTrip && (
        <NewTripModal
          defaultUserName={user?.name}
          onClose={() => setShowNewTrip(false)}
          onCreated={(created) => {
            setShowNewTrip(false);
            router.push(`/trips/${created.id}`);
          }}
        />
      )}
    </div>
  );
}
