"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  X,
} from "lucide-react";
import { formatMoney, fromCents, toCents } from "@/lib/currency";
import type { PaymentMethod, SuggestedTransfer, TripDetail } from "@/lib/types";

interface SettleModalProps {
  trip: TripDetail;
  prefill?: SuggestedTransfer | null;
  onClose: () => void;
  onSettled: (trip: TripDetail) => void;
}

const ACTIVE_METHODS: Array<{ id: PaymentMethod; label: string }> = [
  { id: "etransfer", label: "e-Transfer" },
  { id: "cash", label: "Cash" },
  { id: "manual", label: "Mark paid" },
];

export function SettleModal({
  trip,
  prefill,
  onClose,
  onSettled,
}: SettleModalProps) {
  const [fromId, setFromId] = useState(
    prefill?.fromMemberId ?? trip.members[1]?.id ?? trip.members[0]?.id ?? "",
  );
  const [toId, setToId] = useState(
    prefill?.toMemberId ?? trip.members[0]?.id ?? "",
  );
  const [amountStr, setAmountStr] = useState(
    prefill ? String(fromCents(prefill.amountCents)) : "",
  );
  const [method, setMethod] = useState<PaymentMethod>("etransfer");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const recipient = trip.members.find((m) => m.id === toId);
  const handles = recipient?.payment_handles ?? null;
  const amountCents = toCents(Number(amountStr) || 0);
  const formattedDecimal =
    amountCents > 0 ? (amountCents / 100).toFixed(2) : "";

  function swapDirection() {
    setFromId(toId);
    setToId(fromId);
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      window.prompt("Copy payment detail:", text);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (fromId === toId) {
      setError("Pick two different people.");
      return;
    }
    if (amountCents <= 0) {
      setError("Enter a payment amount greater than 0.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/settlements`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fromMemberId: fromId,
          toMemberId: toId,
          amountCents,
          paymentMethod: method,
          note: note.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { trip?: TripDetail; error?: string };
      if (!res.ok || !data.trip) {
        throw new Error(data.error ?? "Failed to record payment");
      }
      onSettled(data.trip);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record payment");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800">
        <div className="sm:hidden flex justify-center pt-2.5">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Settle up
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4"
        >
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                From
              </label>
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-base sm:text-sm font-medium text-slate-900 dark:text-slate-50 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
              >
                {trip.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={swapDirection}
              title="Swap payer and recipient"
              aria-label="Swap payer and recipient"
              className="mb-1 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                To
              </label>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-base sm:text-sm font-medium text-slate-900 dark:text-slate-50 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
              >
                {trip.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Amount ({trip.home_currency})
            </label>
            <input
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 py-3 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
              required
            />
          </div>

          {/* 1-Tap Direct Pay Links when recipient has saved handles */}
          {handles && recipient && (
            <div className="rounded-2xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/25 p-3.5 space-y-2">
              <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                Pay {recipient.name} directly
              </div>
              <div className="flex flex-wrap gap-2">
                {handles.etransferEmail && (
                  <button
                    type="button"
                    onClick={() => {
                      setMethod("etransfer");
                      void copyText("etransfer", handles.etransferEmail!);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-400 transition"
                  >
                    {copiedKey === "etransfer" ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Copied {handles.etransferEmail}
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        e-Transfer: {handles.etransferEmail}
                      </>
                    )}
                  </button>
                )}

                {handles.wealthsimpleHandle && (
                  <button
                    type="button"
                    onClick={() => {
                      setMethod("wealthsimple");
                      void copyText("ws", handles.wealthsimpleHandle!);
                      window.open(
                        "https://my.wealthsimple.com/app/cash",
                        "_blank",
                        "noopener,noreferrer",
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-400 transition"
                  >
                    {copiedKey === "ws" ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Copied {handles.wealthsimpleHandle}
                      </>
                    ) : (
                      <>
                        <ExternalLink className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Wealthsimple {handles.wealthsimpleHandle}
                      </>
                    )}
                  </button>
                )}

                {handles.cashappTag && (
                  <a
                    href={`https://cash.app/${encodeURIComponent(handles.cashappTag)}${formattedDecimal ? `/${formattedDecimal}` : ""}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMethod("cashapp")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-400 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Cash App {handles.cashappTag}
                    {amountCents > 0
                      ? ` · ${formatMoney(amountCents, trip.home_currency)}`
                      : ""}
                  </a>
                )}

                {handles.venmoHandle && (
                  <a
                    href={`https://venmo.com/${encodeURIComponent(handles.venmoHandle.replace(/^@/, ""))}?txn=pay${formattedDecimal ? `&amount=${formattedDecimal}` : ""}&note=${encodeURIComponent(`Dime - ${trip.name}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMethod("manual")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-400 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Venmo {handles.venmoHandle}
                  </a>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              Record as
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                ...ACTIVE_METHODS,
                ...(handles?.wealthsimpleHandle || method === "wealthsimple"
                  ? [{ id: "wealthsimple" as PaymentMethod, label: "Wealthsimple" }]
                  : []),
                ...(handles?.cashappTag || method === "cashapp"
                  ? [{ id: "cashapp" as PaymentMethod, label: "Cash App" }]
                  : []),
              ].map((m) => {
                const active = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`flex-1 min-w-[30%] flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Sent via e-Transfer"
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
            />
          </div>

          <div className="pt-1 flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 py-3 text-sm font-semibold text-white shadow-xs transition inline-flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Record payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
