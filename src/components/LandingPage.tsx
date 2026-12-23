"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Link2,
  Sparkles,
  Utensils,
  Wallet,
} from "lucide-react";
import { DimeLogo } from "./DimeLogo";
import { InstallAppPrompt } from "./InstallAppBanner";
import { ThemeToggle } from "./ThemeToggle";

const PREVIEW_TRIPS = [
  {
    id: "lisbon",
    label: "Lisbon · EUR",
    title: "Lisbon Summer",
    members: 4,
    home: "CAD",
    expenseTitle: "Taberna da Rua dinner",
    payer: "You",
    foreignAmt: "€142.00",
    homeAmt: "CA$211.58",
    rate: "1 EUR = 1.49 CAD",
    items: [
      { name: "Seafood rice (shared)", who: "Everyone", price: "€68.00" },
      { name: "Vinho Verde bottle", who: "You, Alex", price: "€32.00" },
      { name: "Pastéis de nata", who: "Maya, Sam", price: "€18.00" },
    ],
    transferFrom: "Alex",
    transferAmt: "CA$54.20",
  },
  {
    id: "tokyo",
    label: "Tokyo · JPY",
    title: "Tokyo Food Run",
    members: 3,
    home: "CAD",
    expenseTitle: "Ichiran Ramen Shinjuku",
    payer: "Maya",
    foreignAmt: "¥8,400",
    homeAmt: "CA$77.28",
    rate: "1 JPY = 0.0092 CAD",
    items: [
      { name: "Tonkotsu Ramen ×3", who: "Everyone", price: "¥5,400" },
      { name: "Matcha draft beer", who: "You, Sam", price: "¥1,800" },
      { name: "Extra chashu", who: "Sam", price: "¥1,200" },
    ],
    transferFrom: "Sam",
    transferAmt: "CA$31.40",
  },
  {
    id: "cabins",
    label: "Whistler · CAD",
    title: "Whistler Cabin",
    members: 5,
    home: "CAD",
    expenseTitle: "Costco groceries & snacks",
    payer: "You",
    foreignAmt: "CA$264.50",
    homeAmt: "CA$264.50",
    rate: "Split evenly · 5 people",
    items: [
      { name: "Breakfast & coffee", who: "Everyone", price: "CA$112.00" },
      { name: "Après drinks", who: "You, Alex, Sam", price: "CA$88.50" },
      { name: "Pasta night", who: "Everyone", price: "CA$64.00" },
    ],
    transferFrom: "Alex",
    transferAmt: "CA$64.75",
  },
];

export function LandingPage() {
  const [selectedId, setSelectedId] = useState(PREVIEW_TRIPS[0].id);
  const demo =
    PREVIEW_TRIPS.find((t) => t.id === selectedId) ?? PREVIEW_TRIPS[0];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <DimeLogo size="md" />
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Dime
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold px-4 py-2 transition"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-3xl mx-auto px-4 pt-12 sm:pt-16 pb-10 text-center space-y-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Sparkles className="w-3.5 h-3.5" />
            Free · Works right in your browser
          </div>

          <div className="space-y-3.5 max-w-xl mx-auto">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.1]">
              Split group trips without the spreadsheet.
            </h1>
            <p className="text-base sm:text-lg text-slate-500 dark:text-slate-400 leading-relaxed">
              Scan receipts in any currency, split individual dishes, and invite
              friends with a link—no signup needed for guests.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-sm sm:text-base font-semibold px-6 py-3.5 shadow-sm transition"
            >
              Start a trip — it&apos;s free
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <p className="text-xs text-slate-400 dark:text-slate-500">
            1-tap email sign-in for hosts · Zero-signup invite links for friends
          </p>
        </section>

        {/* Interactive Live Preview */}
        <section className="max-w-2xl mx-auto px-4 pb-14 space-y-3.5">
          <div className="flex justify-center">
            <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-transparent dark:border-slate-800 p-1">
              {PREVIEW_TRIPS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    selectedId === t.id
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4">
            {/* Mock Trip Header */}
            <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-base font-bold text-slate-900 dark:text-slate-50">
                  {demo.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {demo.members} people · Home currency {demo.home}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Live FX
              </span>
            </div>

            {/* Mock Scanned Receipt Expense */}
            <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/45 border border-slate-200/70 dark:border-slate-800 p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Utensils className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                      {demo.expenseTitle}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {demo.payer} paid · {demo.rate}
                    </div>
                  </div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    {demo.homeAmt}
                  </div>
                  {demo.foreignAmt !== demo.homeAmt && (
                    <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      {demo.foreignAmt}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1.5 text-xs">
                {demo.items.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300"
                  >
                    <span className="truncate">
                      {item.name}
                      <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                        · {item.who}
                      </span>
                    </span>
                    <span className="font-medium tabular-nums text-slate-800 dark:text-slate-100 shrink-0">
                      {item.price}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Mock Simplified Payout Strip */}
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/25 px-4 py-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  {demo.transferFrom} owes You{" "}
                  <span className="tabular-nums font-bold">
                    {demo.transferAmt}
                  </span>
                </div>
                <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                  1-tap e-Transfer, Wealthsimple, Cash App, or Venmo
                </div>
              </div>
              <Link
                href="/login"
                className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3 py-1.5 transition"
              >
                Settle up
              </Link>
            </div>
          </div>
        </section>

        {/* 3 Clean Pillars */}
        <section className="max-w-3xl mx-auto px-4 pb-16">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Camera className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                AI receipt scanner
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Snap a photo to pull line items, convert live exchange rates,
                and split tax and tip fairly.
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Link2 className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Zero-signup invites
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Share one trip link. Friends pick their name and jump straight
                in—no account required.
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Fewest transfers
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Dime simplifies who owes whom and links straight to e-Transfer,
                Wealthsimple, Cash App, or Venmo.
              </p>
            </div>
          </div>
        </section>

        <InstallAppPrompt variant="landing" />
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/70 dark:border-slate-800/70 py-8 px-4">
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <DimeLogo size="sm" />
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Dime
            </span>
            <span>· Split trips simply</span>
          </div>
          <Link
            href="/login"
            className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            Start a trip →
          </Link>
        </div>
      </footer>
    </div>
  );
}
