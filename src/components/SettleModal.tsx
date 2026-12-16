"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, Loader2, X } from "lucide-react";
import { fromCents, toCents } from "@/lib/currency";
import type { PaymentMethod, SuggestedTransfer, TripDetail } from "@/lib/types";

interface SettleModalProps {
  trip: TripDetail;
  prefill?: SuggestedTransfer | null;
  onClose: () => void;
  onSettled: (trip: TripDetail) => void;
}

const METHODS: Array<{
  id: PaymentMethod;
  label: string;
  soon?: boolean;
}> = [
  { id: "etransfer", label: "Interac e-Transfer" },
  { id: "cash", label: "Cash" },
  { id: "manual", label: "Mark as paid" },
  { id: "wealthsimple", label: "Wealthsimple Auto-Pay", soon: true },
  { id: "cashapp", label: "Cash App", soon: true },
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
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amountCents = toCents(Number(amountStr) || 0);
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2 className="text-lg font-semibold text-slate-900">Settle up</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                From
              </label>
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
              >
                {trip.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 mt-5" />
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                To
              </label>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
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
            <label className="block text-xs font-medium text-slate-500 mb-1">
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
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-lg font-semibold text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">
              Payment method
            </label>
            <div className="space-y-1.5">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={m.soon}
                  onClick={() => setMethod(m.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm transition ${
                    m.soon
                      ? "border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed"
                      : method === m.id
                        ? "border-emerald-500 bg-emerald-50/60 text-emerald-900 font-medium"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{m.label}</span>
                  {m.soon ? (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-500">
                      Coming soon
                    </span>
                  ) : method === m.id ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : null}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Sent via e-Transfer"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="pt-1 flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 py-3 text-sm font-semibold text-white shadow-xs transition inline-flex items-center justify-center gap-2"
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
