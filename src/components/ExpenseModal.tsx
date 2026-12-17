"use client";

import { useEffect, useRef, useState } from "react";
import {
  BedDouble,
  Camera,
  Car,
  Check,
  Compass,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Tag,
  Utensils,
  X,
} from "lucide-react";
import { CURRENCIES, formatMoney, fromCents, toCents } from "@/lib/currency";
import { computeItemizedSplits } from "@/lib/settlements";
import type {
  Expense,
  ExpenseCategory,
  ReceiptItem,
  ReceiptScanResult,
  SplitType,
  TripDetail,
} from "@/lib/types";
import { MemberAvatar } from "./MemberAvatar";

type SplitMode = SplitType | "items";

const CATEGORIES: Array<{
  id: ExpenseCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "food", label: "Food", icon: Utensils },
  { id: "lodging", label: "Lodging", icon: BedDouble },
  { id: "transport", label: "Transport", icon: Car },
  { id: "activities", label: "Activities", icon: Compass },
  { id: "groceries", label: "Groceries", icon: ShoppingBag },
  { id: "other", label: "Other", icon: Tag },
];

interface ExpenseModalProps {
  trip: TripDetail;
  expense?: Expense | null;
  autoTriggerScan?: boolean;
  onClose: () => void;
  onSaved: (trip: TripDetail) => void;
}

export function ExpenseModal({
  trip,
  expense,
  autoTriggerScan = false,
  onClose,
  onSaved,
}: ExpenseModalProps) {
  const allMemberIds = trip.members.map((m) => m.id);
  const defaultPayer =
    expense?.paid_by_member_id ??
    trip.members.find((m) => m.is_current_user)?.id ??
    trip.members[0]?.id ??
    "";

  const [title, setTitle] = useState(expense?.title ?? "");
  const [amountStr, setAmountStr] = useState(
    expense ? String(fromCents(expense.amount_cents)) : "",
  );
  const [currency, setCurrency] = useState(
    expense?.currency ?? trip.home_currency,
  );
  const [exchangeRate, setExchangeRate] = useState<string>(
    expense ? String(expense.exchange_rate) : "1",
  );
  const [rateSource, setRateSource] = useState<"live" | "fallback" | "custom">(
    "live",
  );
  const [loadingRate, setLoadingRate] = useState(false);

  const [category, setCategory] = useState<ExpenseCategory>(
    expense?.category ?? "food",
  );
  const [paidBy, setPaidBy] = useState(defaultPayer);
  const [expenseDate, setExpenseDate] = useState(
    expense?.expense_date ?? new Date().toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState(expense?.notes ?? "");
  const [receiptItems, setReceiptItems] = useState<ReceiptItem[]>(
    () =>
      expense?.receipt_items?.map((item) => ({
        ...item,
        assignedMemberIds:
          item.assignedMemberIds && item.assignedMemberIds.length > 0
            ? item.assignedMemberIds
            : allMemberIds,
      })) ?? [],
  );

  const hasAssignedItems = Boolean(
    expense?.receipt_items?.some(
      (i) => i.assignedMemberIds && i.assignedMemberIds.length > 0,
    ),
  );

  const [splitMode, setSplitMode] = useState<SplitMode>(
    hasAssignedItems ? "items" : (expense?.split_type ?? "equal"),
  );
  const [newItemName, setNewItemName] = useState("");
  const [newItemAmount, setNewItemAmount] = useState("");

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (expense && expense.splits.length > 0) {
      return expense.splits.map((s) => s.member_id);
    }
    return allMemberIds;
  });
  const [exactValues, setExactValues] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const m of trip.members) {
      const found = expense?.splits.find((s) => s.member_id === m.id);
      out[m.id] = found ? String(fromCents(found.amount_cents)) : "";
    }
    return out;
  });
  const [pctValues, setPctValues] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    const even =
      trip.members.length > 0
        ? (100 / trip.members.length).toFixed(2)
        : "100";
    for (const m of trip.members) {
      const found = expense?.splits.find((s) => s.member_id === m.id);
      out[m.id] =
        found && found.percentage !== null ? String(found.percentage) : even;
    }
    return out;
  });

  const [scanning, setScanning] = useState(false);
  const [scanBanner, setScanBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const didAutoScanRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (autoTriggerScan && !didAutoScanRef.current) {
      didAutoScanRef.current = true;
      setTimeout(() => fileInputRef.current?.click(), 80);
    }
  }, [autoTriggerScan]);

  async function fetchRate(fromCurr: string) {
    if (fromCurr === trip.home_currency) {
      setExchangeRate("1");
      setRateSource("live");
      return;
    }
    setLoadingRate(true);
    try {
      const res = await fetch(
        `/api/rates?from=${encodeURIComponent(fromCurr)}&to=${encodeURIComponent(trip.home_currency)}`,
      );
      if (res.ok) {
        const data = (await res.json()) as {
          rate: number;
          source: "live" | "fallback";
        };
        setExchangeRate(String(data.rate));
        setRateSource(data.source);
      }
    } finally {
      setLoadingRate(false);
    }
  }

  function handleCurrencyChange(nextCurr: string) {
    setCurrency(nextCurr);
    void fetchRate(nextCurr);
  }

  async function compressReceiptImage(file: File): Promise<File> {
    if (typeof window === "undefined") return file;
    try {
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

      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, width, height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.82),
      );
      if (!blob) return file;
      return new File([blob], "receipt.jpg", { type: "image/jpeg" });
    } catch {
      return file;
    }
  }

  async function handleReceiptFile(file: File | undefined) {
    if (!file) return;
    setScanning(true);
    setError(null);
    setScanBanner(null);

    try {
      const prepared = await compressReceiptImage(file);
      const fd = new FormData();
      fd.append("image", prepared);
      fd.append("currency", currency);
      const res = await fetch("/api/receipts/scan", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        receipt?: ReceiptScanResult;
        error?: string;
      };
      if (!res.ok || !data.receipt) {
        throw new Error(data.error ?? "Receipt scan failed");
      }

      const r = data.receipt;
      if (r.merchant) setTitle(r.merchant);
      if (r.total > 0) setAmountStr(String(r.total));
      if (r.date) setExpenseDate(r.date);
      setCategory(r.category);
      if (r.items.length > 0) {
        setReceiptItems(
          r.items.map((item) => ({
            ...item,
            assignedMemberIds: [...allMemberIds],
          })),
        );
      }
      if (r.currency && r.currency !== currency) {
        setCurrency(r.currency);
        await fetchRate(r.currency);
      }
      if (r.mode === "sample") {
        setScanBanner(
          "Sample receipt loaded — add OPENAI_API_KEY for live AI receipt scanning.",
        );
      } else {
        setScanBanner(
          r.items.length > 0
            ? "Receipt scanned. Switch Split to Items to assign dishes."
            : "Receipt scanned with AI. Review the details below.",
        );
        if (r.notes) setNotes(r.notes);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not scan receipt");
    } finally {
      setScanning(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const parsedAmount = Number(amountStr) || 0;
  const amountCents = toCents(parsedAmount);
  const parsedRate =
    currency === trip.home_currency ? 1 : Number(exchangeRate) || 0;
  const convertedCents = Math.round(amountCents * parsedRate);

  const exactSumCents = trip.members.reduce(
    (sum, m) => sum + toCents(Number(exactValues[m.id]) || 0),
    0,
  );
  const exactRemainingCents = amountCents - exactSumCents;

  const pctSum = trip.members.reduce(
    (sum, m) => sum + (Number(pctValues[m.id]) || 0),
    0,
  );
  const pctRemaining = Number((100 - pctSum).toFixed(2));

  const itemizedSubtotalCents = receiptItems.reduce(
    (sum, item) => sum + Math.max(0, toCents(item.amount)),
    0,
  );
  const itemizedExtrasCents = Math.max(0, amountCents - itemizedSubtotalCents);
  const itemizedShares =
    splitMode === "items" && amountCents > 0
      ? computeItemizedSplits({
          items: receiptItems.map((item) => ({
            amountCents: Math.max(0, toCents(item.amount)),
            assignedMemberIds: item.assignedMemberIds ?? allMemberIds,
          })),
          totalAmountCents: amountCents,
          memberOrder: allMemberIds,
        })
      : [];
  const itemizedMap = new Map(
    itemizedShares.map((s) => [s.memberId, s.totalCents]),
  );

  function toggleEqualMember(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleItemMember(itemIndex: number, memberId: string) {
    setReceiptItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== itemIndex) return item;
        const current = item.assignedMemberIds ?? allMemberIds;
        const next = current.includes(memberId)
          ? current.filter((id) => id !== memberId)
          : [...current, memberId];
        return { ...item, assignedMemberIds: next };
      }),
    );
  }

  function addManualItem() {
    const cleanName = newItemName.trim();
    const parsedPrice = Number(newItemAmount);
    if (!cleanName || !Number.isFinite(parsedPrice) || parsedPrice <= 0) return;
    setReceiptItems((prev) => [
      ...prev,
      {
        name: cleanName,
        amount: Math.round(parsedPrice * 100) / 100,
        assignedMemberIds: [...allMemberIds],
      },
    ]);
    setNewItemName("");
    setNewItemAmount("");
  }

  function removeItem(index: number) {
    setReceiptItems((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      if (next.length === 0 && splitMode === "items") {
        setSplitMode("equal");
      }
      return next;
    });
  }

  function fillExactEvenly() {
    if (amountCents <= 0 || trip.members.length === 0) return;
    const base = Math.floor(amountCents / trip.members.length);
    const rem = amountCents - base * trip.members.length;
    const next: Record<string, string> = {};
    trip.members.forEach((m, idx) => {
      const share = base + (idx < rem ? 1 : 0);
      next[m.id] = String(fromCents(share));
    });
    setExactValues(next);
  }

  function fillPctEvenly() {
    if (trip.members.length === 0) return;
    const base = Math.floor(10000 / trip.members.length) / 100;
    const next: Record<string, string> = {};
    let running = 0;
    trip.members.forEach((m, idx) => {
      if (idx === trip.members.length - 1) {
        next[m.id] = String(Number((100 - running).toFixed(2)));
      } else {
        next[m.id] = String(base);
        running += base;
      }
    });
    setPctValues(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Add a short title or merchant name.");
      return;
    }
    if (amountCents <= 0) {
      setError("Enter an amount greater than 0.");
      return;
    }

    let apiSplitType: SplitType =
      splitMode === "items" ? "exact" : splitMode;
    let splitsPayload: Array<{
      memberId: string;
      amountCents?: number;
      percentage?: number;
    }> = [];

    if (splitMode === "items") {
      if (receiptItems.length === 0) {
        setError("Add at least one item or switch split mode.");
        return;
      }
      const unassigned = receiptItems.some(
        (i) => !i.assignedMemberIds || i.assignedMemberIds.length === 0,
      );
      if (unassigned) {
        setError("Assign at least one person to each item.");
        return;
      }
      apiSplitType = "exact";
      splitsPayload = computeItemizedSplits({
        items: receiptItems.map((item) => ({
          amountCents: Math.max(0, toCents(item.amount)),
          assignedMemberIds: item.assignedMemberIds ?? allMemberIds,
        })),
        totalAmountCents: amountCents,
        memberOrder: allMemberIds,
      }).map((s) => ({
        memberId: s.memberId,
        amountCents: s.totalCents,
      }));
    } else if (splitMode === "equal") {
      if (selectedIds.length === 0) {
        setError("Select at least one person to split with.");
        return;
      }
      splitsPayload = selectedIds.map((memberId) => ({ memberId }));
    } else if (splitMode === "exact") {
      if (exactRemainingCents !== 0) {
        setError("Exact amounts must add up to the total.");
        return;
      }
      splitsPayload = trip.members
        .map((m) => ({
          memberId: m.id,
          amountCents: toCents(Number(exactValues[m.id]) || 0),
        }))
        .filter((s) => s.amountCents > 0);
    } else {
      if (Math.abs(pctRemaining) > 0.05) {
        setError("Percentages must add up to 100%.");
        return;
      }
      splitsPayload = trip.members
        .map((m) => ({
          memberId: m.id,
          percentage: Number(pctValues[m.id]) || 0,
        }))
        .filter((s) => s.percentage > 0);
    }

    const itemsToSave =
      receiptItems.length > 0
        ? receiptItems.map((item) =>
            splitMode === "items"
              ? item
              : { name: item.name, amount: item.amount },
          )
        : null;

    setSaving(true);
    try {
      const url = expense
        ? `/api/trips/${trip.id}/expenses/${expense.id}`
        : `/api/trips/${trip.id}/expenses`;
      const res = await fetch(url, {
        method: expense ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          amountCents,
          currency,
          exchangeRate: parsedRate,
          paidByMemberId: paidBy,
          splitType: apiSplitType,
          expenseDate,
          notes: notes.trim() || undefined,
          receiptItems: itemsToSave,
          splits: splitsPayload,
        }),
      });
      const data = (await res.json()) as { trip?: TripDetail; error?: string };
      if (!res.ok || !data.trip) {
        throw new Error(data.error ?? "Failed to save expense");
      }
      onSaved(data.trip);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save expense");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition";

  const splitTabs: SplitMode[] =
    receiptItems.length > 0 || splitMode === "items"
      ? ["equal", "items", "exact", "percentage"]
      : ["equal", "exact", "percentage"];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800">
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-100 dark:border-slate-800">
          <div className="sm:hidden flex justify-center pt-2.5">
            <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
          </div>
          <div className="flex items-center justify-between px-5 py-3.5">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              {expense ? "Edit expense" : "Add expense"}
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
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-5"
        >
          {/* Receipt Scan Box */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void handleReceiptFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={scanning}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-2xl border border-dashed border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-medium text-sm transition"
            >
              {scanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Reading receipt...
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4" />
                  Scan receipt photo to auto-fill
                </>
              )}
            </button>
            {scanBanner && (
              <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>{scanBanner}</span>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Amount, Currency & Title */}
          <div className="space-y-3.5">
            <div className="grid grid-cols-5 gap-2.5">
              <div className="col-span-3">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Amount
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
                  required
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => handleCurrencyChange(e.target.value)}
                  className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-base sm:text-sm font-medium text-slate-900 dark:text-slate-50 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol.trim()})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Currency Conversion Strip */}
            {currency !== trip.home_currency && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 px-3.5 py-2.5 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>
                    Converted to {trip.home_currency}
                    {rateSource === "fallback" ? " (est.)" : " (live)"}
                  </span>
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                    {convertedCents > 0
                      ? formatMoney(convertedCents, trip.home_currency)
                      : "—"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    1 {currency} =
                  </span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={exchangeRate}
                    onChange={(e) => {
                      setExchangeRate(e.target.value);
                      setRateSource("custom");
                    }}
                    className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-medium tabular-nums text-slate-900 dark:text-slate-50 focus:border-emerald-500 focus:outline-none"
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {trip.home_currency}
                  </span>
                  <button
                    type="button"
                    onClick={() => void fetchRate(currency)}
                    className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300"
                    title="Refresh live rate"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loadingRate ? "animate-spin" : ""}`}
                    />
                    Refresh
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                What was it for?
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Ramen dinner, Uber to airport"
                className={inputClass}
                required
              />
            </div>
          </div>

          {/* Paid by & Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Paid by
              </label>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className={inputClass}
              >
                {trip.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Category
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => {
                const Icon = c.icon;
                const active = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition ${
                      active
                        ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Split Controls */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Split between
              </label>
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5">
                {splitTabs.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSplitMode(mode)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition ${
                      splitMode === mode
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    {mode === "percentage" ? "%" : mode}
                  </button>
                ))}
              </div>
            </div>

            {splitMode === "equal" && (
              <div className="space-y-1.5">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
                  {trip.members.map((m) => {
                    const checked = selectedIds.includes(m.id);
                    const shareCents =
                      checked && selectedIds.length > 0
                        ? Math.round(amountCents / selectedIds.length)
                        : 0;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleEqualMember(m.id)}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center border transition ${
                              checked
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <MemberAvatar
                            name={m.name}
                            avatarUrl={m.avatar_url}
                            isCurrentUser={m.is_current_user}
                            size="sm"
                          />
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {m.name}
                          </span>
                        </span>
                        <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                          {checked && amountCents > 0
                            ? formatMoney(shareCents, currency)
                            : "—"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-xs">
                  {receiptItems.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setSplitMode("items")}
                      className="font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400"
                    >
                      Split by individual items?
                    </button>
                  ) : (
                    <span />
                  )}
                  {selectedIds.length < trip.members.length && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds(allMemberIds)}
                      className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Select everyone
                    </button>
                  )}
                </div>
              </div>
            )}

            {splitMode === "items" && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
                  {receiptItems.map((item, idx) => {
                    const assigned = item.assignedMemberIds ?? allMemberIds;
                    return (
                      <div key={idx} className="p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {item.name}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold tabular-nums text-slate-900 dark:text-slate-50">
                              {formatMoney(toCents(item.amount), currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeItem(idx)}
                              aria-label={`Remove ${item.name}`}
                              className="text-slate-400 hover:text-rose-500 transition"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {trip.members.map((m) => {
                            const active = assigned.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => toggleItemMember(idx, m.id)}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border transition ${
                                  active
                                    ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
                                    : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500"
                                }`}
                              >
                                {m.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {/* Compact Add Item Row */}
                  <div className="p-2.5 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder="Add item (e.g. Beer)"
                      className="flex-1 min-w-0 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      inputMode="decimal"
                      value={newItemAmount}
                      onChange={(e) => setNewItemAmount(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addManualItem();
                        }
                      }}
                      placeholder="0.00"
                      className="w-20 h-8 text-right tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addManualItem}
                      className="h-8 px-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                </div>

                {/* Live Itemized Preview */}
                {amountCents > 0 && receiptItems.length > 0 && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2.5 space-y-1.5 text-xs">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {trip.members.map((m) => {
                        const share = itemizedMap.get(m.id) ?? 0;
                        return (
                          <span
                            key={m.id}
                            className="text-slate-600 dark:text-slate-300 tabular-nums"
                          >
                            {m.name}:{" "}
                            <strong className="font-semibold text-slate-900 dark:text-slate-50">
                              {formatMoney(share, currency)}
                            </strong>
                          </span>
                        );
                      })}
                    </div>
                    {itemizedExtrasCents > 0 && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Includes{" "}
                        {formatMoney(itemizedExtrasCents, currency)} tax &amp;
                        tip split proportionally.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {splitMode === "exact" && (
              <div className="space-y-2">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {trip.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between px-3.5 py-2"
                    >
                      <span className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                        <MemberAvatar
                          name={m.name}
                          avatarUrl={m.avatar_url}
                          isCurrentUser={m.is_current_user}
                          size="sm"
                        />
                        {m.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          {currency}
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          inputMode="decimal"
                          value={exactValues[m.id] ?? ""}
                          onChange={(e) =>
                            setExactValues((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          placeholder="0.00"
                          className="w-24 text-right tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-2.5 py-1.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={fillExactEvenly}
                    disabled={amountCents <= 0}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-40"
                  >
                    Split evenly
                  </button>
                  <span
                    className={`font-medium tabular-nums ${
                      exactRemainingCents === 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {exactRemainingCents === 0
                      ? "Matches total"
                      : `Remaining: ${formatMoney(exactRemainingCents, currency)}`}
                  </span>
                </div>
              </div>
            )}

            {splitMode === "percentage" && (
              <div className="space-y-2">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {trip.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between px-3.5 py-2"
                    >
                      <span className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                        <MemberAvatar
                          name={m.name}
                          avatarUrl={m.avatar_url}
                          isCurrentUser={m.is_current_user}
                          size="sm"
                        />
                        {m.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          max="100"
                          inputMode="decimal"
                          value={pctValues[m.id] ?? ""}
                          onChange={(e) =>
                            setPctValues((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          className="w-20 text-right tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-2.5 py-1.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:outline-none"
                        />
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          %
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={fillPctEvenly}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Split evenly
                  </button>
                  <span
                    className={`font-medium tabular-nums ${
                      Math.abs(pctRemaining) <= 0.05
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {Math.abs(pctRemaining) <= 0.05
                      ? "Adds up to 100%"
                      : `Remaining: ${pctRemaining}%`}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Receipt items summary if scanned and not currently in items mode */}
          {receiptItems.length > 0 && splitMode !== "items" && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Receipt items ({receiptItems.length})
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSplitMode("items")}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Assign by item
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptItems([])}
                    className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {receiptItems.map((item, idx) => (
                  <li key={idx} className="flex justify-between gap-2">
                    <span className="truncate">{item.name}</span>
                    <span className="font-medium tabular-nums text-slate-800 dark:text-slate-100 shrink-0">
                      {formatMoney(toCents(item.amount), currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
              className={inputClass}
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
              {expense ? "Save changes" : "Add expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
