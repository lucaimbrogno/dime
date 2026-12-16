"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  ChevronRight,
  Globe2,
  Plus,
  Receipt,
  Users,
} from "lucide-react";
import { formatMoney } from "@/lib/currency";
import type { TripSummary } from "@/lib/types";
import { NewTripModal } from "./NewTripModal";

interface TripsDashboardProps {
  initialTrips: TripSummary[];
}

export function TripsDashboard({ initialTrips }: TripsDashboardProps) {
  const router = useRouter();
  const [trips] = useState<TripSummary[]>(initialTrips);
  const [showNewTrip, setShowNewTrip] = useState(false);

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-xs">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 leading-tight">
                Dime
              </h1>
              <p className="text-xs text-slate-500 leading-tight">
                Group splits & currency conversion
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowNewTrip(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-3.5 py-2 shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            New trip
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Your trips ({trips.length})
          </h2>
        </div>

        {trips.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200/80 p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
              <Globe2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900">
                No trips yet
              </h3>
              <p className="text-sm text-slate-500 max-w-xs mx-auto">
                Start a trip, add your group, and log or scan receipts in any
                currency.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewTrip(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2.5 transition"
            >
              <Plus className="w-4 h-4" />
              Create your first trip
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {trips.map((trip) => {
              const net = trip.current_user_net_cents;
              return (
                <Link
                  key={trip.id}
                  href={`/trips/${trip.id}`}
                  className="block rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 hover:border-emerald-300 hover:shadow-sm transition group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 truncate group-hover:text-emerald-700 transition">
                          {trip.name}
                        </h3>
                        <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {trip.home_currency}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {trip.member_count} people
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Receipt className="w-3.5 h-3.5" />
                          {trip.expense_count} expenses
                        </span>
                        <span>
                          Total{" "}
                          <strong className="font-semibold text-slate-700">
                            {formatMoney(
                              trip.total_spent_cents,
                              trip.home_currency,
                            )}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        {net > 0 ? (
                          <>
                            <div className="text-[11px] font-medium text-emerald-600">
                              You&apos;re owed
                            </div>
                            <div className="text-sm font-bold text-emerald-700">
                              {formatMoney(net, trip.home_currency)}
                            </div>
                          </>
                        ) : net < 0 ? (
                          <>
                            <div className="text-[11px] font-medium text-rose-600">
                              You owe
                            </div>
                            <div className="text-sm font-bold text-rose-600">
                              {formatMoney(Math.abs(net), trip.home_currency)}
                            </div>
                          </>
                        ) : (
                          <span className="inline-block text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                            Settled
                          </span>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 transition" />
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
