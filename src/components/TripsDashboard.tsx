"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Globe2,
  Plus,
  Receipt,
  Users,
} from "lucide-react";
import { formatMoney } from "@/lib/currency";
import type { FriendSummary, TripSummary, UserProfile } from "@/lib/types";
import { DimeLogo } from "./DimeLogo";
import { InstallAppPrompt } from "./InstallAppBanner";
import { MemberAvatar } from "./MemberAvatar";
import { NewTripModal } from "./NewTripModal";
import { ThemeToggle } from "./ThemeToggle";

interface TripsDashboardProps {
  initialTrips: TripSummary[];
  initialFriends?: FriendSummary[];
  profile?: UserProfile | null;
  authEnabled?: boolean;
}

export function TripsDashboard({
  initialTrips,
  initialFriends = [],
  profile = null,
  authEnabled = false,
}: TripsDashboardProps) {
  const router = useRouter();
  const [view, setView] = useState<"trips" | "friends">("trips");
  const [expandedFriendKey, setExpandedFriendKey] = useState<string | null>(
    null,
  );
  const [showNewTrip, setShowNewTrip] = useState(false);

  const isGuest = authEnabled && !profile;
  const showViewToggle = initialTrips.length > 0 && initialFriends.length > 0;

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <DimeLogo size="md" />
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
                Dime
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                {profile
                  ? `Hi, ${profile.displayName}`
                  : isGuest
                    ? "Guest · shared trips"
                    : "Split trips in any currency"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            {profile && (
              <Link
                href="/profile"
                title="Profile & settings"
                aria-label="Profile & settings"
                className="w-9 h-9 rounded-full inline-flex items-center justify-center ring-1 ring-slate-200 dark:ring-slate-700 hover:ring-emerald-400 dark:hover:ring-emerald-500 active:scale-95 transition overflow-hidden"
              >
                <MemberAvatar
                  name={profile.displayName}
                  avatarUrl={profile.avatarUrl}
                  isCurrentUser
                  size="md"
                />
              </Link>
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
        <InstallAppPrompt variant="banner" />

        <div className="flex items-center justify-between gap-3 px-0.5">
          {showViewToggle ? (
            <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-transparent dark:border-slate-800 p-1">
              <button
                type="button"
                onClick={() => setView("trips")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  view === "trips"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Trips · {initialTrips.length}
              </button>
              <button
                type="button"
                onClick={() => setView("friends")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  view === "friends"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Friends · {initialFriends.length}
              </button>
            </div>
          ) : (
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Your trips · {initialTrips.length}
            </h2>
          )}
        </div>

        {view === "trips" ? (
          initialTrips.length === 0 ? (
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
          )
        ) : (
          <div className="space-y-2.5">
            {initialFriends.map((friend) => {
              const expanded = expandedFriendKey === friend.key;
              return (
                <div
                  key={friend.key}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedFriendKey(expanded ? null : friend.key)
                    }
                    className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MemberAvatar
                        name={friend.name}
                        avatarUrl={friend.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                            {friend.name}
                          </span>
                          {friend.userId && (
                            <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              On Dime
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {friend.tripCount}{" "}
                          {friend.tripCount === 1 ? "trip" : "trips"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right tabular-nums space-y-0.5">
                        {friend.balancesByCurrency.length === 0 ? (
                          <span className="inline-block text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            Settled
                          </span>
                        ) : (
                          friend.balancesByCurrency.map((bal) => (
                            <div key={bal.currency}>
                              <div
                                className={`text-[11px] font-medium ${
                                  bal.netCents > 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                                }`}
                              >
                                {bal.netCents > 0 ? "Owes you" : "You owe"}
                              </div>
                              <div
                                className={`text-sm font-bold ${
                                  bal.netCents > 0
                                    ? "text-emerald-700 dark:text-emerald-300"
                                    : "text-rose-600 dark:text-rose-400"
                                }`}
                              >
                                {formatMoney(
                                  Math.abs(bal.netCents),
                                  bal.currency,
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-300 dark:text-slate-600 transition-transform duration-200 ${
                          expanded ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </button>

                  {expanded && (
                    <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/35 divide-y divide-slate-100 dark:divide-slate-800/80">
                      {friend.trips.map((t) => (
                        <Link
                          key={t.tripId}
                          href={`/trips/${t.tripId}`}
                          className="py-2 flex items-center justify-between gap-2 text-xs hover:text-emerald-700 dark:hover:text-emerald-400 transition"
                        >
                          <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                            {t.tripName}
                          </span>
                          <span
                            className={`font-semibold tabular-nums shrink-0 ${
                              t.netCents > 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : t.netCents < 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {t.netCents > 0
                              ? `+${formatMoney(t.netCents, t.currency)}`
                              : t.netCents < 0
                                ? formatMoney(t.netCents, t.currency)
                                : "Settled"}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {showNewTrip && (
        <NewTripModal
          defaultUserName={profile?.displayName}
          defaultUserAvatar={profile?.avatarUrl}
          defaultCurrency={profile?.defaultCurrency}
          suggestedMutuals={initialFriends
            .filter((f) => Boolean(f.userId))
            .map((f) => ({
              key: f.key,
              name: f.name,
              userId: f.userId,
              avatarUrl: f.avatarUrl,
              tripCount: f.tripCount,
            }))}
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
