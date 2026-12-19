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
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Copy,
  Link2,
  Pencil,
  Plus,
  Receipt,
  Share2,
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
  MutualContact,
  SuggestedTransfer,
  TripDetail,
} from "@/lib/types";
import { CATEGORY_META, formatShortDate } from "@/lib/ui";
import { ExpenseModal } from "./ExpenseModal";
import { MemberAvatar } from "./MemberAvatar";
import { PushToggle } from "./PushToggle";
import { SettleModal } from "./SettleModal";
import { ThemeToggle } from "./ThemeToggle";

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
  isGuest?: boolean;
  mutualContacts?: MutualContact[];
}

export function TripWorkspace({
  initialTrip,
  isGuest = false,
  mutualContacts = [],
}: TripWorkspaceProps) {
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
  const [confirmDeleteExpenseId, setConfirmDeleteExpenseId] = useState<
    string | null
  >(null);
  const [confirmUndoSettlementId, setConfirmUndoSettlementId] = useState<
    string | null
  >(null);
  const [confirmDeleteTrip, setConfirmDeleteTrip] = useState(false);

  const [newMemberName, setNewMemberName] = useState("");
  const [memberError, setMemberError] = useState<string | null>(null);
  const [tripNameInput, setTripNameInput] = useState(initialTrip.name);
  const [homeCurrencyInput, setHomeCurrencyInput] = useState(
    initialTrip.home_currency,
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const memberMap = new Map(trip.members.map((m) => [m.id, m]));
  const balanceMap = new Map(trip.balances.map((b) => [b.memberId, b]));

  async function handleCopyInvite() {
    if (!trip.invite_code) return;
    const url = `${window.location.origin}/join/${trip.invite_code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      window.prompt("Copy invite link:", url);
    }
  }

  async function handleShareInvite() {
    if (!trip.invite_code) return;
    const url = `${window.location.origin}/join/${trip.invite_code}`;

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        // Pass only title + url (omitting `text`) so iOS Share Sheet "Copy" copies the actual URL
        await navigator.share({
          title: `Join ${trip.name} on Dime`,
          url,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        // Fallback to direct clipboard copy if Web Share isn't permitted
      }
    }

    await handleCopyInvite();
  }

  async function handleDeleteExpense(expenseId: string) {
    const res = await fetch(`/api/trips/${trip.id}/expenses/${expenseId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = (await res.json()) as { trip: TripDetail };
      setTrip(data.trip);
      setConfirmDeleteExpenseId(null);
      if (expandedExpenseId === expenseId) setExpandedExpenseId(null);
    }
  }

  async function handleUndoSettlement(settlementId: string) {
    const res = await fetch(
      `/api/trips/${trip.id}/settlements/${settlementId}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      const data = (await res.json()) as { trip: TripDetail };
      setTrip(data.trip);
      setConfirmUndoSettlementId(null);
    }
  }

  async function addMemberRequest(name: string, userId?: string | null) {
    setMemberError(null);
    const res = await fetch(`/api/trips/${trip.id}/members`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name.trim(), userId: userId ?? null }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMemberError(data.error ?? "Could not add member");
      return false;
    }
    const refresh = await fetch(`/api/trips/${trip.id}`);
    if (refresh.ok) {
      const refreshed = (await refresh.json()) as { trip: TripDetail };
      setTrip(refreshed.trip);
    }
    return true;
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    const matched = mutualContacts.find(
      (m) => m.name.toLowerCase() === newMemberName.trim().toLowerCase(),
    );
    const ok = await addMemberRequest(
      newMemberName.trim(),
      matched?.userId ?? null,
    );
    if (ok) setNewMemberName("");
  }

  const availableMutuals = mutualContacts
    .filter(
      (mutual) =>
        !trip.members.some(
          (m) =>
            (mutual.userId && m.user_id === mutual.userId) ||
            m.name.toLowerCase() === mutual.name.toLowerCase(),
        ),
    )
    .slice(0, 6);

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
    setSettingsSaved(false);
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
        setSettingsSaved(true);
        setTimeout(() => setSettingsSaved(false), 2500);
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleDeleteTrip() {
    const res = await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  }

  const currentUserBalance =
    trip.balances.find((b) => b.isCurrentUser) ?? trip.balances[0];

  const myTransfer = currentUserBalance
    ? trip.suggestedTransfers.find(
        (tr) =>
          tr.fromMemberId === currentUserBalance.memberId ||
          tr.toMemberId === currentUserBalance.memberId,
      )
    : undefined;

  return (
    <div className="min-h-screen pb-28 sm:pb-14">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              className="p-2 -ml-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              aria-label="Back to trips"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-50 truncate leading-tight">
                {trip.name}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                {trip.members.length} people · {trip.home_currency}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {trip.invite_code && (
              <button
                type="button"
                onClick={() => void handleShareInvite()}
                title={copiedInvite ? "Invite link copied!" : "Share trip invite link"}
                aria-label="Share invite link"
                className="h-9 px-2.5 sm:px-3 rounded-xl inline-flex items-center gap-1.5 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white active:scale-95 text-xs font-semibold transition"
              >
                {copiedInvite ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Copied
                    </span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span className="hidden xs:inline sm:inline">Invite</span>
                  </>
                )}
              </button>
            )}
            <ThemeToggle />
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setExpenseModal({ open: true, editing: null, autoScan: true })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-sm font-medium px-3 py-2 transition"
              >
                <Camera className="w-4 h-4" />
                Scan
              </button>
              <button
                type="button"
                onClick={() =>
                  setExpenseModal({
                    open: true,
                    editing: null,
                    autoScan: false,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-sm font-semibold px-3.5 py-2 shadow-xs transition"
              >
                <Plus className="w-4 h-4" />
                Add expense
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-5">
        {/* Hero Summary Card */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              {currentUserBalance ? (
                currentUserBalance.netCents > 0 ? (
                  <>
                    <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      Owed to you
                    </div>
                    <div className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                      +{formatMoney(currentUserBalance.netCents, trip.home_currency)}
                    </div>
                  </>
                ) : currentUserBalance.netCents < 0 ? (
                  <>
                    <div className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      You owe
                    </div>
                    <div className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
                      {formatMoney(
                        Math.abs(currentUserBalance.netCents),
                        trip.home_currency,
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Your balance
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-lg font-semibold text-emerald-600 dark:text-emerald-400 pt-1">
                      <CheckCircle2 className="w-5 h-5" />
                      All settled
                    </div>
                  </>
                )
              ) : null}
            </div>

            <div className="text-right space-y-1.5">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total spend
                </div>
                <div className="text-base sm:text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50">
                  {formatMoney(trip.totalSpentCents, trip.home_currency)}
                </div>
              </div>
              {trip.suggestedTransfers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (myTransfer) {
                      setSettleModal({ open: true, prefill: myTransfer });
                    } else {
                      setTab("balances");
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300 text-slate-700 dark:text-slate-200 text-xs font-semibold px-2.5 py-1 transition"
                >
                  Settle up
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Member Balance Strip */}
          <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            {trip.balances.map((b) => {
              const member = memberMap.get(b.memberId);
              return (
                <div
                  key={b.memberId}
                  className={`inline-flex items-center gap-1.5 rounded-full pl-1.5 pr-2.5 py-1 text-xs font-medium border ${
                    b.netCents > 0
                      ? "bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-300"
                      : b.netCents < 0
                        ? "bg-rose-50/70 dark:bg-rose-500/10 border-rose-200/70 dark:border-rose-500/25 text-rose-700 dark:text-rose-300"
                        : "bg-slate-100/80 dark:bg-slate-800/80 border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <MemberAvatar
                    name={b.name}
                    avatarUrl={member?.avatar_url}
                    isCurrentUser={b.isCurrentUser}
                    size="xs"
                  />
                  <span>{b.name}</span>
                  <span className="font-semibold tabular-nums">
                    {b.netCents > 0
                      ? `+${formatMoney(b.netCents, trip.home_currency)}`
                      : b.netCents < 0
                        ? formatMoney(b.netCents, trip.home_currency)
                        : "settled"}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Segmented Tabs */}
        <div className="grid grid-cols-3 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-transparent dark:border-slate-800 p-1">
          {(
            [
              {
                id: "expenses",
                label: "Expenses",
                count: trip.expenses.length,
              },
              {
                id: "balances",
                label: "Settle",
                count: trip.suggestedTransfers.length,
              },
              { id: "group", label: "Group" },
            ] as Array<{ id: Tab; label: string; count?: number }>
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`py-2 px-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                  active
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <span>{t.label}</span>
                {typeof t.count === "number" && (
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                      active
                        ? "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                        : "bg-slate-300/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Expenses Tab */}
        {tab === "expenses" && (
          <section className="space-y-2.5">
            {trip.expenses.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 mx-auto flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No expenses logged yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tap Add expense or Scan receipt to log the first one.
                </p>
              </div>
            ) : (
              trip.expenses.map((exp) => {
                const payer = memberMap.get(exp.paid_by_member_id);
                const payerName = payer?.name ?? "Someone";
                const isForeign = exp.currency !== trip.home_currency;
                const expanded = expandedExpenseId === exp.id;
                const confirmingDelete = confirmDeleteExpenseId === exp.id;
                const categoryStyle =
                  CATEGORY_META[exp.category]?.badgeClass ??
                  CATEGORY_META.other.badgeClass;

                return (
                  <div
                    key={exp.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden transition hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteExpenseId(null);
                        setExpandedExpenseId(expanded ? null : exp.id);
                      }}
                      className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${categoryStyle}`}
                        >
                          <CategoryIcon category={exp.category} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 dark:text-slate-50 truncate">
                            {exp.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {payerName} paid · {formatShortDate(exp.expense_date)}
                            {exp.split_type !== "equal"
                              ? ` · ${exp.split_type}`
                              : ""}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right tabular-nums">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
                            {formatMoney(
                              exp.converted_amount_cents,
                              trip.home_currency,
                            )}
                          </div>
                          {isForeign && (
                            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              {formatMoney(exp.amount_cents, exp.currency)}
                            </div>
                          )}
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-300 dark:text-slate-600 transition-transform duration-200 ${
                            expanded ? "rotate-180 text-slate-500 dark:text-slate-400" : ""
                          }`}
                        />
                      </div>
                    </button>

                    {expanded && (
                      <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/35 space-y-3 text-xs">
                        {isForeign && (
                          <div className="inline-flex items-center rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                            Rate: 1 {exp.currency} = {exp.exchange_rate}{" "}
                            {trip.home_currency}
                          </div>
                        )}

                        {exp.notes && (
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                            {exp.notes}
                          </p>
                        )}

                        <div className="space-y-1.5">
                          <div className="font-semibold text-slate-700 dark:text-slate-200">
                            Split breakdown
                          </div>
                          {exp.splits.map((s) => {
                            const m = memberMap.get(s.member_id);
                            const name = m?.name ?? "Member";
                            return (
                              <div
                                key={s.id}
                                className="flex items-center justify-between text-slate-600 dark:text-slate-300"
                              >
                                <span className="inline-flex items-center gap-2">
                                  <MemberAvatar
                                    name={name}
                                    avatarUrl={m?.avatar_url}
                                    isCurrentUser={m?.is_current_user}
                                    size="xs"
                                  />
                                  <span>{name}</span>
                                </span>
                                <span className="font-medium tabular-nums text-slate-800 dark:text-slate-100">
                                  {formatMoney(
                                    s.converted_amount_cents,
                                    trip.home_currency,
                                  )}
                                  {isForeign && (
                                    <span className="text-slate-400 dark:text-slate-500 ml-1">
                                      ({formatMoney(s.amount_cents, exp.currency)})
                                    </span>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {exp.receipt_items && exp.receipt_items.length > 0 && (
                          <div className="space-y-1.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70">
                            <div className="font-semibold text-slate-700 dark:text-slate-200">
                              Receipt items
                            </div>
                            {exp.receipt_items.map((item, i) => {
                              const assignedNames = item.assignedMemberIds
                                ?.map((id) => memberMap.get(id)?.name)
                                .filter(Boolean);
                              return (
                                <div
                                  key={i}
                                  className="flex justify-between gap-2 text-slate-600 dark:text-slate-300"
                                >
                                  <span className="truncate">
                                    {item.name}
                                    {assignedNames && assignedNames.length > 0 && (
                                      <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                                        · {assignedNames.join(", ")}
                                      </span>
                                    )}
                                  </span>
                                  <span className="tabular-nums shrink-0">
                                    {formatMoney(
                                      toCents(item.amount),
                                      exp.currency,
                                    )}
                                  </span>
                                </div>
                              );
                            })}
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
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>

                          {confirmingDelete ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteExpenseId(null)}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteExpense(exp.id)}
                                className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white transition"
                              >
                                Confirm delete
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExpenseId(exp.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          )}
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
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    Simplified payouts
                  </h2>
                  {trip.suggestedTransfers.length > 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Fewest transfers needed to square everyone up
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSettleModal({ open: true, prefill: null })}
                  className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300"
                >
                  + Custom payment
                </button>
              </div>

              {trip.suggestedTransfers.length === 0 ? (
                <div className="py-6 text-center space-y-1.5">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Everyone is settled up
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No payments needed right now.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {trip.suggestedTransfers.map((tr) => {
                    const fromM = memberMap.get(tr.fromMemberId);
                    const toM = memberMap.get(tr.toMemberId);
                    return (
                      <div
                        key={`${tr.fromMemberId}-${tr.toMemberId}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/45 px-3.5 py-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-50">
                            <MemberAvatar
                              name={tr.fromName}
                              avatarUrl={fromM?.avatar_url}
                              isCurrentUser={fromM?.is_current_user}
                              size="xs"
                            />
                            <span className="truncate">{tr.fromName}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                            <MemberAvatar
                              name={tr.toName}
                              avatarUrl={toM?.avatar_url}
                              isCurrentUser={toM?.is_current_user}
                              size="xs"
                            />
                            <span className="truncate">{tr.toName}</span>
                          </div>
                          <div className="text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatMoney(tr.amountCents, trip.home_currency)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSettleModal({ open: true, prefill: tr })
                          }
                          className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-semibold px-3.5 py-2 shadow-xs transition"
                        >
                          Settle up
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recorded settlements */}
            {trip.settlements.length > 0 && (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Payment history
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {trip.settlements.map((s) => {
                    const confirmingUndo = confirmUndoSettlementId === s.id;
                    return (
                      <div
                        key={s.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                            {memberMap.get(s.from_member_id)?.name ?? "?"} paid{" "}
                            {memberMap.get(s.to_member_id)?.name ?? "?"}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {METHOD_LABELS[s.payment_method] ?? s.payment_method}
                            {s.note ? ` · ${s.note}` : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatMoney(s.amount_cents, s.currency)}
                          </span>
                          {confirmingUndo ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmUndoSettlementId(null)}
                                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUndoSettlement(s.id)}
                                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                              >
                                Undo?
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmUndoSettlementId(s.id)}
                              className="text-xs text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition"
                            >
                              Undo
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Group & Settings Tab */}
        {tab === "group" && (
          <section className="space-y-4">
            {trip.invite_code && (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-50">
                    <Link2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    Invite friends to this trip
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No signup needed — friends tap the link, pick their name,
                    and jump right in.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-2 transition"
                  >
                    {copiedInvite ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy link
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareInvite()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-semibold px-3.5 py-2 shadow-xs transition"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
              <PushToggle tripId={trip.id} />
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Trip members
              </h2>
              {memberError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {memberError}
                </div>
              )}
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {trip.members.map((m) => {
                  const bal = balanceMap.get(m.id);
                  return (
                    <div
                      key={m.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MemberAvatar
                          name={m.name}
                          avatarUrl={m.avatar_url}
                          isCurrentUser={m.is_current_user}
                          size="md"
                        />
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {m.name}
                        </span>
                        {m.is_current_user ? (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            You
                          </span>
                        ) : m.user_id ? (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                            Joined
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        {bal && (
                          <span
                            className={`text-xs font-semibold tabular-nums ${
                              bal.netCents > 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : bal.netCents < 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {bal.netCents > 0
                              ? `+${formatMoney(bal.netCents, trip.home_currency)}`
                              : bal.netCents < 0
                                ? formatMoney(bal.netCents, trip.home_currency)
                                : "settled"}
                          </span>
                        )}
                        {!m.is_current_user && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveMember(m.id)}
                            className="text-xs text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <form onSubmit={handleAddMember} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="Add person's name"
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 py-2 text-base sm:text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold px-3.5 py-2 transition"
                >
                  <UserPlus className="w-4 h-4" />
                  Add
                </button>
              </form>
              {availableMutuals.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    People on Dime (auto-adds them)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availableMutuals.map((mutual) => (
                      <button
                        key={mutual.key}
                        type="button"
                        onClick={() =>
                          void addMemberRequest(mutual.name, mutual.userId)
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-emerald-400 dark:hover:border-emerald-600 pl-1 pr-2.5 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition"
                      >
                        <MemberAvatar
                          name={mutual.name}
                          avatarUrl={mutual.avatarUrl}
                          size="xs"
                        />
                        <span>{mutual.name}</span>
                        <Plus className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={handleSaveTripSettings}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3.5"
            >
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Trip settings
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Trip name
                </label>
                <input
                  type="text"
                  value={tripNameInput}
                  onChange={(e) => setTripNameInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Home currency
                </label>
                <select
                  value={homeCurrencyInput}
                  onChange={(e) => setHomeCurrencyInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2">
                {isGuest ? (
                  <Link
                    href={`/login?next=${encodeURIComponent(`/trips/${trip.id}`)}`}
                    className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Sign in to sync across devices
                  </Link>
                ) : confirmDeleteTrip ? (
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDeleteTrip()}
                      className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3 py-1.5 transition"
                    >
                      Confirm delete trip
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTrip(false)}
                      className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTrip(true)}
                    className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300"
                  >
                    Delete trip
                  </button>
                )}

                <div className="flex items-center gap-2.5">
                  {settingsSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <Check className="w-3.5 h-3.5" />
                      Saved
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 transition"
                  >
                    {savingSettings ? "Saving..." : "Save settings"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-20 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="max-w-2xl mx-auto grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              setExpenseModal({ open: true, editing: null, autoScan: true })
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-sm font-semibold py-3 active:scale-[0.98] transition"
          >
            <Camera className="w-4 h-4" />
            Scan receipt
          </button>
          <button
            type="button"
            onClick={() =>
              setExpenseModal({ open: true, editing: null, autoScan: false })
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold py-3 shadow-xs active:scale-[0.98] transition"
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
