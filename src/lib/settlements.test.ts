import { describe, expect, it } from "vitest";
import {
  calculateBalances,
  computeItemizedSplits,
  computeSplits,
  distributeCents,
  simplifyDebts,
} from "./settlements";
import type { Expense, Settlement, TripMember } from "./types";

describe("distributeCents", () => {
  it("splits indivisible amounts so parts always sum to exact total", () => {
    const parts = distributeCents(1000, [1, 1, 1]);
    expect(parts).toEqual([334, 333, 333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1000);
  });
});

describe("computeSplits", () => {
  const valid = new Set(["a", "b", "c"]);

  it("handles equal splits with currency conversion", () => {
    const splits = computeSplits({
      totalAmountCents: 10000,
      convertedTotalCents: 14000,
      splitType: "equal",
      splits: [{ memberId: "a" }, { memberId: "b" }, { memberId: "c" }],
      validMemberIds: valid,
    });
    expect(splits.reduce((s, x) => s + x.amountCents, 0)).toBe(10000);
    expect(splits.reduce((s, x) => s + x.convertedAmountCents, 0)).toBe(14000);
  });

  it("validates exact splits match total", () => {
    expect(() =>
      computeSplits({
        totalAmountCents: 5000,
        convertedTotalCents: 5000,
        splitType: "exact",
        splits: [
          { memberId: "a", amountCents: 2000 },
          { memberId: "b", amountCents: 2000 },
        ],
        validMemberIds: valid,
      }),
    ).toThrow(/add up to the expense total/);
  });

  it("computes percentage splits accurately", () => {
    const splits = computeSplits({
      totalAmountCents: 10000,
      convertedTotalCents: 13500,
      splitType: "percentage",
      splits: [
        { memberId: "a", percentage: 60 },
        { memberId: "b", percentage: 40 },
      ],
      validMemberIds: valid,
    });
    expect(splits.map((s) => s.amountCents)).toEqual([6000, 4000]);
    expect(splits.map((s) => s.convertedAmountCents)).toEqual([8100, 5400]);
  });
});

describe("calculateBalances & simplifyDebts", () => {
  const members: TripMember[] = [
    { id: "m1", trip_id: "t1", name: "You", email: null, user_id: null, is_current_user: true, created_at: "" },
    { id: "m2", trip_id: "t1", name: "Alex", email: null, user_id: null, is_current_user: false, created_at: "" },
    { id: "m3", trip_id: "t1", name: "Maya", email: null, user_id: null, is_current_user: false, created_at: "" },
  ];

  const expenses: Expense[] = [
    {
      id: "e1",
      trip_id: "t1",
      title: "Hotel",
      category: "lodging",
      amount_cents: 30000,
      currency: "CAD",
      exchange_rate: 1,
      converted_amount_cents: 30000,
      paid_by_member_id: "m1",
      split_type: "equal",
      expense_date: "2026-12-12",
      notes: null,
      receipt_items: null,
      created_at: "",
      splits: [
        { id: "s1", expense_id: "e1", member_id: "m1", amount_cents: 10000, converted_amount_cents: 10000, percentage: 33.33 },
        { id: "s2", expense_id: "e1", member_id: "m2", amount_cents: 10000, converted_amount_cents: 10000, percentage: 33.33 },
        { id: "s3", expense_id: "e1", member_id: "m3", amount_cents: 10000, converted_amount_cents: 10000, percentage: 33.33 },
      ],
    },
    {
      id: "e2",
      trip_id: "t1",
      title: "Dinner",
      category: "food",
      amount_cents: 15000,
      currency: "CAD",
      exchange_rate: 1,
      converted_amount_cents: 15000,
      paid_by_member_id: "m2",
      split_type: "equal",
      expense_date: "2026-12-13",
      notes: null,
      receipt_items: null,
      created_at: "",
      splits: [
        { id: "s4", expense_id: "e2", member_id: "m1", amount_cents: 5000, converted_amount_cents: 5000, percentage: 33.33 },
        { id: "s5", expense_id: "e2", member_id: "m2", amount_cents: 5000, converted_amount_cents: 5000, percentage: 33.33 },
        { id: "s6", expense_id: "e2", member_id: "m3", amount_cents: 5000, converted_amount_cents: 5000, percentage: 33.33 },
      ],
    },
  ];

  it("simplifies multi-expense group debt into minimal transfers", () => {
    // m1 paid 300, owes 150 -> +150
    // m2 paid 150, owes 150 -> 0
    // m3 paid 0, owes 150 -> -150
    const { balances, suggestedTransfers, totalSpentCents } = calculateBalances(
      members,
      expenses,
      [],
    );
    expect(totalSpentCents).toBe(45000);
    expect(balances.find((b) => b.memberId === "m1")?.netCents).toBe(15000);
    expect(balances.find((b) => b.memberId === "m2")?.netCents).toBe(0);
    expect(balances.find((b) => b.memberId === "m3")?.netCents).toBe(-15000);
    expect(suggestedTransfers).toEqual([
      {
        fromMemberId: "m3",
        fromName: "Maya",
        toMemberId: "m1",
        toName: "You",
        amountCents: 15000,
      },
    ]);
  });

  it("applies settlements to clear debts", () => {
    const settlements: Settlement[] = [
      {
        id: "set1",
        trip_id: "t1",
        from_member_id: "m3",
        to_member_id: "m1",
        amount_cents: 15000,
        currency: "CAD",
        payment_method: "etransfer",
        status: "completed",
        note: null,
        settled_at: "",
      },
    ];
    const { balances, suggestedTransfers } = calculateBalances(
      members,
      expenses,
      settlements,
    );
    expect(balances.every((b) => b.netCents === 0)).toBe(true);
    expect(suggestedTransfers).toEqual([]);
  });

  it("handles 4-way chain simplification cleanly", () => {
    const transfers = simplifyDebts([
      { memberId: "1", name: "A", isCurrentUser: true, paidCents: 0, owedCents: 0, netCents: 10000 },
      { memberId: "2", name: "B", isCurrentUser: false, paidCents: 0, owedCents: 0, netCents: 5000 },
      { memberId: "3", name: "C", isCurrentUser: false, paidCents: 0, owedCents: 0, netCents: -7000 },
      { memberId: "4", name: "D", isCurrentUser: false, paidCents: 0, owedCents: 0, netCents: -8000 },
    ]);
    const totalPaid = transfers.reduce((s, t) => s + t.amountCents, 0);
    expect(totalPaid).toBe(15000);
    expect(transfers.length).toBeLessThanOrEqual(3);
  });
});

describe("computeItemizedSplits", () => {
  it("splits shared items evenly and distributes tax & tip proportionally", () => {
    const result = computeItemizedSplits({
      items: [
        { amountCents: 5000, assignedMemberIds: ["alex"] },
        { amountCents: 2500, assignedMemberIds: ["maya"] },
        { amountCents: 1000, assignedMemberIds: ["alex", "maya"] },
      ],
      totalAmountCents: 10200,
      memberOrder: ["alex", "maya", "sam"],
    });

    expect(result).toEqual([
      { memberId: "alex", subtotalCents: 5500, extraCents: 1100, totalCents: 6600 },
      { memberId: "maya", subtotalCents: 3000, extraCents: 600, totalCents: 3600 },
    ]);
    expect(result.reduce((s, r) => s + r.totalCents, 0)).toBe(10200);
  });

  it("handles uneven penny rounding cleanly across 3 people", () => {
    const result = computeItemizedSplits({
      items: [{ amountCents: 1000, assignedMemberIds: ["a", "b", "c"] }],
      totalAmountCents: 1150,
      memberOrder: ["a", "b", "c"],
    });
    expect(result.reduce((s, r) => s + r.totalCents, 0)).toBe(1150);
  });
});
