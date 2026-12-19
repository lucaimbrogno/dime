"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { CURRENCIES } from "@/lib/currency";
import type { MutualContact, TripDetail } from "@/lib/types";
import { MemberAvatar } from "./MemberAvatar";

interface SelectedMember {
  name: string;
  userId?: string | null;
  avatarUrl?: string | null;
}

interface NewTripModalProps {
  defaultUserName?: string;
  defaultUserAvatar?: string | null;
  defaultCurrency?: string;
  suggestedMutuals?: MutualContact[];
  onClose: () => void;
  onCreated: (trip: TripDetail) => void;
}

export function NewTripModal({
  defaultUserName,
  defaultUserAvatar = null,
  defaultCurrency = "CAD",
  suggestedMutuals = [],
  onClose,
  onCreated,
}: NewTripModalProps) {
  const [name, setName] = useState("");
  const [homeCurrency, setHomeCurrency] = useState(defaultCurrency);
  const [members, setMembers] = useState<SelectedMember[]>([
    {
      name: defaultUserName?.trim() || "You",
      avatarUrl: defaultUserAvatar,
    },
  ]);
  const [memberInput, setMemberInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function addMutual(mutual: MutualContact) {
    setMembers((prev) => {
      if (
        prev.some(
          (m) =>
            (mutual.userId && m.userId === mutual.userId) ||
            m.name.toLowerCase() === mutual.name.toLowerCase(),
        )
      ) {
        return prev;
      }
      return [
        ...prev,
        {
          name: mutual.name,
          userId: mutual.userId,
          avatarUrl: mutual.avatarUrl,
        },
      ];
    });
  }

  function addTypedMembers(raw: string) {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setMembers((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (next.some((x) => x.name.toLowerCase() === p.toLowerCase())) {
          continue;
        }
        // If typed name matches a known mutual with a linked account, auto-link it
        const matched = suggestedMutuals.find(
          (m) => m.name.toLowerCase() === p.toLowerCase(),
        );
        next.push(
          matched
            ? {
                name: matched.name,
                userId: matched.userId,
                avatarUrl: matched.avatarUrl,
              }
            : { name: p },
        );
      }
      return next;
    });
  }

  function addMemberChip() {
    addTypedMembers(memberInput);
    setMemberInput("");
  }

  function removeMemberChip(index: number) {
    if (members.length <= 1 || index === 0) return;
    setMembers((prev) => prev.filter((_, i) => i !== index));
  }

  const remainingMutuals = suggestedMutuals
    .filter(
      (mutual) =>
        !members.some(
          (m) =>
            (mutual.userId && m.userId === mutual.userId) ||
            m.name.toLowerCase() === mutual.name.toLowerCase(),
        ),
    )
    .slice(0, 8);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Give your trip or group a name.");
      return;
    }

    const pending = memberInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const finalMembers = [...members];
    for (const p of pending) {
      if (!finalMembers.some((x) => x.name.toLowerCase() === p.toLowerCase())) {
        const matched = suggestedMutuals.find(
          (m) => m.name.toLowerCase() === p.toLowerCase(),
        );
        finalMembers.push(
          matched
            ? { name: matched.name, userId: matched.userId }
            : { name: p },
        );
      }
    }

    setSaving(true);
    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          homeCurrency,
          members: finalMembers.map((m) => ({
            name: m.name,
            userId: m.userId ?? null,
          })),
        }),
      });
      const data = (await res.json()) as { trip?: TripDetail; error?: string };
      if (!res.ok || !data.trip) {
        throw new Error(data.error ?? "Failed to create trip");
      }
      onCreated(data.trip);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create trip");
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
            New trip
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

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Trip or group name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Lisbon Summer, Whistler Cabin"
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
              autoFocus
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Home currency (for balances &amp; settle-up)
            </label>
            <select
              value={homeCurrency}
              onChange={(e) => setHomeCurrency(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              People on this trip
            </label>
            <div className="flex flex-wrap gap-1.5">
              {members.map((m, idx) => (
                <span
                  key={`${m.userId ?? m.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 pl-1 pr-2.5 py-0.5 text-xs font-medium text-emerald-900 dark:text-emerald-200"
                >
                  <MemberAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    isCurrentUser={idx === 0}
                    size="xs"
                  />
                  <span>{m.name}</span>
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => removeMemberChip(idx)}
                      className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-100"
                      aria-label={`Remove ${m.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={memberInput}
                onChange={(e) => setMemberInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addMemberChip();
                  }
                }}
                placeholder="Add names (press Enter)"
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
              />
              <button
                type="button"
                onClick={addMemberChip}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>

            {remainingMutuals.length > 0 && (
              <div className="space-y-1.5 pt-0.5">
                <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  People on Dime (auto-adds them)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {remainingMutuals.map((mutual) => (
                    <button
                      key={mutual.key}
                      type="button"
                      onClick={() => addMutual(mutual)}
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

          <div className="pt-2 flex gap-2.5">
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
              Create trip
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
