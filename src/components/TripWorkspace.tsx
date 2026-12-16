"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Camera,
  Car,
  CheckCircle2,
  Compass,
  Pencil,
  Plus,
  Receipt,
  ShoppingBag,
  Tag,
  Trash2,
  UserPlus,
  Utensils,
} from "lucide-react";
import { CURRENCIES, formatMoney, toCents } from "@/lib/currency";
import type {
  Expense,
  ExpenseCategory,
  SuggestedTransfer,
  TripDetail,
} from "@/lib/types";
import { ExpenseModal } from "./ExpenseModal";
import { SettleModal } from "./SettleModal";

type Tab = "expenses" | "balances" | "group";

function CategoryIcon({ category }: { category: ExpenseCategory }) {
  switch (category) {
    case "food":
      return <Utensils className="w-4 h-4" />;
    case "lodging":
      return <BedDouble className="w-4 h-4" />;
    case "transport":
      return <Car className="w-4 h-4" />;
    case "activities":
      return <Compass className="w-4 h-4" />;
    case "groceries":
      return <ShoppingBag className="w-4 h-4" />;
    default:
      return <Tag className="w-4 h-4" />;
  }
}

const METHOD_LABELS: Record<string, string> = {
  etransfer: "Interac e-Transfer",
  cash: "Cash",
  manual: "Marked paid",
  wealthsimple: "Wealthsimple",
  cashapp: "Cash App",
};

interface TripWorkspaceProps {
  initialTrip: TripDetail;
}

export function TripWorkspace({ initialTrip }: TripWorkspaceProps) {
  const router = useRouter();
  const [trip, setTrip] = useState<TripDetail>(initialTrip);
  const [tab, setTab] = useState<Tab>("expenses");

  const [expenseModal, setExpenseModal] = useState<{
    open: boolean;
    editing?: Expense | null;
    autoScan?: boolean;
  }>({ open: false });
  const [settleModal, setSettleModal] = useState<{
    open: boolean;
    prefill?: SuggestedTransfer | null;
  }>({ open: false });

  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(
    null,
  );
  const [newMemberName, setNewMemberName] = useState("");
  const [memberError, setMemberError] = useState<string | null>(null);
  const [tripNameInput, setTripNameInput] = useState(initialTrip.name);
  const [homeCurrencyInput, setHomeCurrencyInput] = useState(
    initialTrip.home_currency,
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const memberNameMap = new Map(trip.members.map((m) => [m.id, m.name]));

  async function handleDeleteExpense(expenseId: string) {
    if (!confirm("Delete this expense?")) return;
    const res = await fetch(`/api/trips/${trip.id}/expenses/${expenseId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = (await res.json()) as { trip: TripDetail };
      setTrip(data.trip);
    }
  }

  async function handleUndoSettlement(settlementId: string) {
    if (!confirm("Undo this payment?")) return;
    const res = await fetch(
      `/api/trips/${trip.id}/settlements/${settlementId}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      const data = (await res.json()) as { trip: TripDetail };
      setTrip(data.trip);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setMemberError(null);
    if (!newMemberName.trim()) return;
    const res = await fetch(`/api/trips/${trip.id}/members`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: newMemberName.trim() }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMemberError(data.error ?? "Could not add member");
      return;
    }
    setNewMemberName("");
    const refresh = await fetch(`/api/trips/${trip.id}`);
    if (refresh.ok) {
      const refreshed = (await refresh.json()) as { trip: TripDetail };
      setTrip(refreshed.trip);
    }
  }

  async function handleRemoveMember(memberId: string) {
    setMemberError(null);
    const res = await fetch(`/api/trips/${trip.id}/members/${memberId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setMemberError(data.error ?? "Cannot remove member");
      return;
    }
    const refresh = await fetch(`/api/trips/${trip.id}`);
    if (refresh.ok) {
      const refreshed = (await refresh.json()) as { trip: TripDetail };
      setTrip(refreshed.trip);
    }
  }

  async function handleSaveTripSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: tripNameInput,
          homeCurrency: homeCurrencyInput,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { trip: TripDetail };
        setTrip(data.trip);
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleDeleteTrip() {
    if (!confirm(`Delete "${trip.name}" and all its expenses?`)) return;
    const res = await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  }

  const currentUserBalance =
    trip.balances.find((b) => b.isCurrentUser) ?? trip.balances[0];

  return (
    <div className="min-h-screen pb-28 sm:pb-14">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              className="p-2 -ml-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
              aria-label="Back to trips"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 truncate">
                {trip.name}
              </h1>
              <p className="text-xs text-slate-500">
                {trip.members.length} people · {trip.home_currency}
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setExpenseModal({ open: true, editing: null, autoScan: true })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-sm font-medium px-3 py-2 transition"
            >
              <Camera className="w-4 h-4" />
              Scan receipt
            </button>
            <button
              type="button"
              onClick={() =>
                setExpenseModal({ open: true, editing: null, autoScan: false })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-3.5 py-2 shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              Add expense
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-5">
        {/* Summary Card */}
        <section className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Total group spend
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-0.5">
                {formatMoney(trip.totalSpentCents, trip.home_currency)}
              </div>
            </div>
            {currentUserBalance && (
              <div className="text-right">
                <div className="text-xs font-medium text-slate-500">
                  {currentUserBalance.name}
                </div>
                {currentUserBalance.netCents > 0 ? (
                  <div className="text-lg font-bold text-emerald-600 mt-0.5">
                    +{formatMoney(currentUserBalance.netCents, trip.home_currency)}
                  </div>
                ) : currentUserBalance.netCents < 0 ? (
                  <div className="text-lg font-bold text-rose-600 mt-0.5">
                    {formatMoney(currentUserBalance.netCents, trip.home_currency)}
                  </div>
                ) : (
                  <div className="text-sm font-semibold text-slate-500 mt-1">
                    All settled
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            {trip.balances.map((b) => (
              <div
                key={b.memberId}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                  b.netCents > 0
                    ? "bg-emerald-50 text-emerald-800"
                    : b.netCents < 0
                      ? "bg-rose-50 text-rose-700"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                <span>{b.name}</span>
                <span className="font-semibold">
                  {b.netCents > 0
                    ? `+${formatMoney(b.netCents, trip.home_currency)}`
                    : b.netCents < 0
                      ? formatMoney(b.netCents, trip.home_currency)
                      : "settled"}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Tabs */}
        <div className="grid grid-cols-3 rounded-2xl bg-slate-200/70 p-1">
          {(
            [
              { id: "expenses", label: `Expenses (${trip.expenses.length})` },
              {
                id: "balances",
                label: `Settle (${trip.suggestedTransfers.length})`,
              },
              { id: "group", label: "Group" },
            ] as Array<{ id: Tab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-2 rounded-xl text-sm font-semibold transition ${
                tab === t.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Expenses Tab */}
        {tab === "expenses" && (
          <section className="space-y-2.5">
            {trip.expenses.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200/80 p-8 text-center space-y-2">
                <Receipt className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  No expenses logged yet
                </p>
                <p className="text-xs text-slate-500">
                  Tap Add expense or Scan receipt to log the first one.
                </p>
              </div>
            ) : (
              trip.expenses.map((exp) => {
                const payerName =
                  memberNameMap.get(exp.paid_by_member_id) ?? "Someone";
                const isForeign = exp.currency !== trip.home_currency;
                const expanded = expandedExpenseId === exp.id;

                return (
                  <div
                    key={exp.id}
                    className="rounded-2xl bg-white border border-slate-200/80 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedExpenseId(expanded ? null : exp.id)
                      }
                      className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                          <CategoryIcon category={exp.category} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 truncate">
                            {exp.title}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {payerName} paid · {exp.expense_date}
                            {exp.split_type !== "equal"
                              ? ` · ${exp.split_type}`
                              : ""}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-slate-900">
                          {formatMoney(
                            exp.converted_amount_cents,
                            trip.home_currency,
                          )}
                        </div>
                        {isForeign && (
                          <div className="text-[11px] font-medium text-emerald-700">
                            {formatMoney(exp.amount_cents, exp.currency)}
                          </div>
                        )}
                      </div>
                    </button>

                    {expanded && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-100 bg-slate-50/60 space-y-3 text-xs">
                        {isForeign && (
                          <div className="text-slate-500">
                            Rate: 1 {exp.currency} = {exp.exchange_rate}{" "}
                            {trip.home_currency}
                          </div>
                        )}

                        {exp.notes && (
                          <div className="text-slate-600">{exp.notes}</div>
                        )}

                        <div className="space-y-1">
                          <div className="font-semibold text-slate-700">
                            Split breakdown
                          </div>
                          {exp.splits.map((s) => (
                            <div
                              key={s.id}
                              className="flex justify-between text-slate-600"
                            >
                              <span>
                                {memberNameMap.get(s.member_id) ?? "Member"}
                              </span>
                              <span className="font-medium text-slate-800">
                                {formatMoney(
                                  s.converted_amount_cents,
                                  trip.home_currency,
                                )}
                                {isForeign
                                  ? ` (${formatMoney(s.amount_cents, exp.currency)})`
                                  : ""}
                              </span>
                            </div>
                          ))}
                        </div>

                        {exp.receipt_items && exp.receipt_items.length > 0 && (
                          <div className="space-y-1 pt-2 border-t border-slate-200/70">
                            <div className="font-semibold text-slate-700">
                              Receipt items
                            </div>
                            {exp.receipt_items.map((item, i) => (
                              <div
                                key={i}
                                className="flex justify-between text-slate-600"
                              >
                                <span>{item.name}</span>
                                <span>
                                  {formatMoney(
                                    toCents(item.amount),
                                    exp.currency,
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpenseModal({
                                open: true,
                                editing: exp,
                                autoScan: false,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteExpense(exp.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* Balances & Settle Up Tab */}
        {tab === "balances" && (
          <section className="space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Simplified payouts
                </h2>
                <button
                  type="button"
                  onClick={() => setSettleModal({ open: true, prefill: null })}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  + Record custom payment
                </button>
              </div>

              {trip.suggestedTransfers.length === 0 ? (
                <div className="py-6 text-center space-y-1">
                  <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">
                    Everyone is settled up
                  </p>
                  <p className="text-xs text-slate-500">
                    No payments needed right now.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {trip.suggestedTransfers.map((tr) => (
                    <div
                      key={`${tr.fromMemberId}-${tr.toMemberId}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <span className="truncate">{tr.fromName}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{tr.toName}</span>
                        </div>
                        <div className="text-xs font-semibold text-emerald-700 mt-0.5">
                          {formatMoney(tr.amountCents, trip.home_currency)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSettleModal({ open: true, prefill: tr })
                        }
                        className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3.5 py-2 transition"
                      >
                        Settle up
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recorded settlements */}
            {trip.settlements.length > 0 && (
              <div className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Payment history
                </h2>
                <div className="divide-y divide-slate-100">
                  {trip.settlements.map((s) => (
                    <div
                      key={s.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-800">
                          {memberNameMap.get(s.from_member_id) ?? "?"} paid{" "}
                          {memberNameMap.get(s.to_member_id) ?? "?"}
                        </div>
                        <div className="text-xs text-slate-500">
                          {METHOD_LABELS[s.payment_method] ?? s.payment_method}
                          {s.note ? ` · ${s.note}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm font-semibold text-emerald-700">
                          {formatMoney(s.amount_cents, s.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleUndoSettlement(s.id)}
                          className="text-xs text-slate-400 hover:text-rose-600"
                        >
                          Undo
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Group & Settings Tab */}
        {tab === "group" && (
          <section className="space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Trip members
              </h2>
              {memberError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {memberError}
                </div>
              )}
              <div className="divide-y divide-slate-100">
                {trip.members.map((m) => (
                  <div
                    key={m.id}
                    className="py-2.5 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-900">
                        {m.name}
                      </span>
                      {m.is_current_user && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                          Primary
                        </span>
                      )}
                    </div>
                    {!m.is_current_user && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveMember(m.id)}
                        className="text-xs text-slate-400 hover:text-rose-600"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddMember} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="Add person's name"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium px-3.5 py-2"
                >
                  <UserPlus className="w-4 h-4" />
                  Add
                </button>
              </form>
            </div>

            <form
              onSubmit={handleSaveTripSettings}
              className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 space-y-3"
            >
              <h2 className="text-sm font-semibold text-slate-900">
                Trip settings
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Trip name
                </label>
                <input
                  type="text"
                  value={tripNameInput}
                  onChange={(e) => setTripNameInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Home currency
                </label>
                <select
                  value={homeCurrencyInput}
                  onChange={(e) => setHomeCurrencyInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => void handleDeleteTrip()}
                  className="text-xs font-medium text-rose-600 hover:text-rose-700"
                >
                  Delete trip
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 transition"
                >
                  {savingSettings ? "Saving..." : "Save settings"}
                </button>
              </div>
            </form>
          </section>
        )}
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="max-w-2xl mx-auto grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              setExpenseModal({ open: true, editing: null, autoScan: true })
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm font-semibold py-3"
          >
            <Camera className="w-4 h-4" />
            Scan receipt
          </button>
          <button
            type="button"
            onClick={() =>
              setExpenseModal({ open: true, editing: null, autoScan: false })
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold py-3 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add expense
          </button>
        </div>
      </div>

      {expenseModal.open && (
        <ExpenseModal
          trip={trip}
          expense={expenseModal.editing}
          autoTriggerScan={expenseModal.autoScan}
          onClose={() => setExpenseModal({ open: false })}
          onSaved={(updated) => {
            setTrip(updated);
            setExpenseModal({ open: false });
          }}
        />
      )}

      {settleModal.open && (
        <SettleModal
          trip={trip}
          prefill={settleModal.prefill}
          onClose={() => setSettleModal({ open: false })}
          onSettled={(updated) => {
            setTrip(updated);
            setSettleModal({ open: false });
          }}
        />
      )}
    </div>
  );
}
