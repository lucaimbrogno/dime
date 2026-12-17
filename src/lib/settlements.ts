import type {
  Expense,
  MemberBalance,
  Settlement,
  SplitType,
  SuggestedTransfer,
  TripMember,
} from "./types";

export interface SplitInput {
  memberId: string;
  amountCents?: number;
  percentage?: number;
}

export interface ComputedSplit {
  memberId: string;
  amountCents: number;
  convertedAmountCents: number;
  percentage: number | null;
}

/**
 * Distributes an integer total across weights so the parts sum to exact total.
 * Uses largest-remainder rounding so penny splits are deterministic and fair.
 */
export function distributeCents(totalCents: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    throw new Error("Split weights must be greater than zero");
  }

  const raw = weights.map((w) => (totalCents * w) / totalWeight);
  const floors = raw.map((v) => Math.floor(v));
  let remainder = totalCents - floors.reduce((acc, v) => acc + v, 0);

  const order = raw
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  for (let i = 0; i < remainder; i++) {
    floors[order[i].idx] += 1;
  }
  return floors;
}

export function computeSplits(params: {
  totalAmountCents: number;
  convertedTotalCents: number;
  splitType: SplitType;
  splits: SplitInput[];
  validMemberIds: Set<string>;
}): ComputedSplit[] {
  const {
    totalAmountCents,
    convertedTotalCents,
    splitType,
    splits,
    validMemberIds,
  } = params;

  if (!Number.isInteger(totalAmountCents) || totalAmountCents <= 0) {
    throw new Error("Expense amount must be greater than zero");
  }
  if (!Number.isInteger(convertedTotalCents) || convertedTotalCents <= 0) {
    throw new Error("Converted amount must be greater than zero");
  }
  if (splits.length === 0) {
    throw new Error("Select at least one person to split with");
  }

  const seen = new Set<string>();
  for (const s of splits) {
    if (!validMemberIds.has(s.memberId)) {
      throw new Error("Split includes an unknown trip member");
    }
    if (seen.has(s.memberId)) {
      throw new Error("Duplicate member in split");
    }
    seen.add(s.memberId);
  }

  if (splitType === "equal") {
    const weights = splits.map(() => 1);
    const origParts = distributeCents(totalAmountCents, weights);
    const convParts = distributeCents(convertedTotalCents, weights);
    const pct = Number((100 / splits.length).toFixed(2));
    return splits.map((s, idx) => ({
      memberId: s.memberId,
      amountCents: origParts[idx],
      convertedAmountCents: convParts[idx],
      percentage: pct,
    }));
  }

  if (splitType === "exact") {
    const amounts = splits.map((s) => {
      const val = s.amountCents ?? 0;
      if (!Number.isInteger(val) || val < 0) {
        throw new Error("Split amounts cannot be negative");
      }
      return val;
    });
    const sum = amounts.reduce((acc, v) => acc + v, 0);
    if (sum !== totalAmountCents) {
      throw new Error("Exact split amounts must add up to the expense total");
    }
    const convParts = distributeCents(convertedTotalCents, amounts);
    return splits.map((s, idx) => ({
      memberId: s.memberId,
      amountCents: amounts[idx],
      convertedAmountCents: convParts[idx],
      percentage: Number(((amounts[idx] / totalAmountCents) * 100).toFixed(2)),
    }));
  }

  if (splitType === "percentage") {
    const pcts = splits.map((s) => {
      const val = s.percentage ?? 0;
      if (!Number.isFinite(val) || val < 0) {
        throw new Error("Percentages cannot be negative");
      }
      return val;
    });
    const sumPct = pcts.reduce((acc, v) => acc + v, 0);
    if (Math.abs(sumPct - 100) > 0.05) {
      throw new Error("Split percentages must add up to 100%");
    }
    const origParts = distributeCents(totalAmountCents, pcts);
    const convParts = distributeCents(convertedTotalCents, pcts);
    return splits.map((s, idx) => ({
      memberId: s.memberId,
      amountCents: origParts[idx],
      convertedAmountCents: convParts[idx],
      percentage: Number(pcts[idx].toFixed(2)),
    }));
  }

  throw new Error("Unsupported split type");
}

export function calculateBalances(
  members: TripMember[],
  expenses: Expense[],
  settlements: Settlement[],
): {
  balances: MemberBalance[];
  suggestedTransfers: SuggestedTransfer[];
  totalSpentCents: number;
} {
  const map = new Map<string, MemberBalance>();
  for (const member of members) {
    map.set(member.id, {
      memberId: member.id,
      name: member.name,
      isCurrentUser: member.is_current_user,
      paidCents: 0,
      owedCents: 0,
      netCents: 0,
    });
  }

  let totalSpentCents = 0;

  for (const expense of expenses) {
    totalSpentCents += expense.converted_amount_cents;
    const payer = map.get(expense.paid_by_member_id);
    if (payer) {
      payer.paidCents += expense.converted_amount_cents;
      payer.netCents += expense.converted_amount_cents;
    }
    for (const split of expense.splits) {
      const target = map.get(split.member_id);
      if (target) {
        target.owedCents += split.converted_amount_cents;
        target.netCents -= split.converted_amount_cents;
      }
    }
  }

  for (const settlement of settlements) {
    if (settlement.status !== "completed") continue;
    const from = map.get(settlement.from_member_id);
    const to = map.get(settlement.to_member_id);
    if (from) {
      // Paying someone reduces what you owe (increases net toward 0)
      from.netCents += settlement.amount_cents;
    }
    if (to) {
      // Receiving payment reduces what you are owed (decreases net toward 0)
      to.netCents -= settlement.amount_cents;
    }
  }

  const balances = Array.from(map.values());
  const suggestedTransfers = simplifyDebts(balances);

  return { balances, suggestedTransfers, totalSpentCents };
}

/**
 * Greedy debt simplification: matches largest debtor with largest creditor
 * until all balances are settled, minimizing the number of payouts.
 */
export function simplifyDebts(balances: MemberBalance[]): SuggestedTransfer[] {
  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: -b.netCents }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: b.netCents }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

  const transfers: SuggestedTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const pay = Math.min(debtor.amount, creditor.amount);

    if (pay > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        fromName: debtor.name,
        toMemberId: creditor.memberId,
        toName: creditor.name,
        amountCents: pay,
      });
    }

    debtor.amount -= pay;
    creditor.amount -= pay;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return transfers;
}

export interface ItemizedSplitResult {
  memberId: string;
  subtotalCents: number;
  extraCents: number;
  totalCents: number;
}

/**
 * Splits receipt line items across assigned members and distributes any
 * difference between item subtotal and final total (tax, tip, discounts)
 * proportionally to each member's item subtotal, summing to exact totalCents.
 */
export function computeItemizedSplits(params: {
  items: Array<{ amountCents: number; assignedMemberIds: string[] }>;
  totalAmountCents: number;
  memberOrder: string[];
}): ItemizedSplitResult[] {
  const { items, totalAmountCents, memberOrder } = params;
  if (!Number.isInteger(totalAmountCents) || totalAmountCents <= 0) return [];

  const validSet = new Set(memberOrder);
  const subtotals = new Map<string, number>();

  for (const item of items) {
    if (!Number.isInteger(item.amountCents) || item.amountCents <= 0) continue;
    const assigned = item.assignedMemberIds.filter((id) => validSet.has(id));
    if (assigned.length === 0) continue;
    const shares = distributeCents(
      item.amountCents,
      assigned.map(() => 1),
    );
    assigned.forEach((memberId, idx) => {
      subtotals.set(memberId, (subtotals.get(memberId) ?? 0) + shares[idx]);
    });
  }

  const activeMembers = memberOrder.filter((id) => (subtotals.get(id) ?? 0) > 0);
  if (activeMembers.length === 0) return [];

  const weights = activeMembers.map((id) => subtotals.get(id) ?? 0);
  const totals = distributeCents(totalAmountCents, weights);

  return activeMembers.map((memberId, idx) => {
    const subtotalCents = weights[idx];
    const totalCents = totals[idx];
    return {
      memberId,
      subtotalCents,
      extraCents: totalCents - subtotalCents,
      totalCents,
    };
  });
}
