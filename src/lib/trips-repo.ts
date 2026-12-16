import { randomUUID } from "node:crypto";
import { normalizeCurrency } from "./currency";
import { sql, withTransaction } from "./db";
import { calculateBalances, computeSplits, type SplitInput } from "./settlements";
import type {
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  PaymentMethod,
  ReceiptItem,
  Settlement,
  SplitType,
  TripDetail,
  TripMember,
  TripSummary,
} from "./types";

const VALID_CATEGORIES = new Set<ExpenseCategory>([
  "food",
  "lodging",
  "transport",
  "activities",
  "groceries",
  "other",
]);

const VALID_METHODS = new Set<PaymentMethod>([
  "manual",
  "etransfer",
  "cash",
  "wealthsimple",
  "cashapp",
]);

function normalizeCategory(cat: unknown): ExpenseCategory {
  if (typeof cat === "string" && VALID_CATEGORIES.has(cat as ExpenseCategory)) {
    return cat as ExpenseCategory;
  }
  return "other";
}

function normalizeMethod(method: unknown): PaymentMethod {
  if (typeof method === "string" && VALID_METHODS.has(method as PaymentMethod)) {
    return method as PaymentMethod;
  }
  return "manual";
}

function parseReceiptItems(raw: unknown): ReceiptItem[] | null {
  if (!raw) return null;
  const arr = typeof raw === "string" ? safeJsonParse(raw) : raw;
  if (!Array.isArray(arr)) return null;
  const cleaned = arr
    .filter(
      (item): item is { name: string; amount: number } =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).name === "string" &&
        typeof (item as Record<string, unknown>).amount === "number" &&
        Number.isFinite((item as Record<string, unknown>).amount),
    )
    .slice(0, 50)
    .map((item) => ({
      name: item.name.trim().slice(0, 120),
      amount: Number(item.amount),
    }));
  return cleaned.length > 0 ? cleaned : null;
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function listTrips(): Promise<TripSummary[]> {
  const trips = await sql<{
    id: string;
    name: string;
    home_currency: string;
    created_at: string;
  }>("select id, name, home_currency, created_at from trips order by created_at desc");

  if (trips.length === 0) return [];

  const [members, expenses, splits, settlements] = await Promise.all([
    sql<TripMember>(
      "select id, trip_id, name, email, is_current_user, created_at from trip_members order by created_at asc",
    ),
    sql<Omit<Expense, "splits">>(
      "select id, trip_id, title, category, amount_cents, currency, exchange_rate, converted_amount_cents, paid_by_member_id, split_type, expense_date, notes, receipt_items, created_at from expenses order by expense_date desc, created_at desc",
    ),
    sql<ExpenseSplit>(
      "select id, expense_id, member_id, amount_cents, converted_amount_cents, percentage from expense_splits",
    ),
    sql<Settlement>(
      "select id, trip_id, from_member_id, to_member_id, amount_cents, currency, payment_method, status, note, settled_at from settlements order by settled_at desc",
    ),
  ]);

  const splitsByExpense = new Map<string, ExpenseSplit[]>();
  for (const s of splits) {
    const list = splitsByExpense.get(s.expense_id) ?? [];
    list.push(s);
    splitsByExpense.set(s.expense_id, list);
  }

  return trips.map((trip) => {
    const tripMembers = members.filter((m) => m.trip_id === trip.id);
    const tripExpenses: Expense[] = expenses
      .filter((e) => e.trip_id === trip.id)
      .map((e) => ({
        ...e,
        category: normalizeCategory(e.category),
        receipt_items: parseReceiptItems(e.receipt_items),
        splits: splitsByExpense.get(e.id) ?? [],
      }));
    const tripSettlements = settlements.filter((s) => s.trip_id === trip.id);
    const { balances, suggestedTransfers, totalSpentCents } = calculateBalances(
      tripMembers,
      tripExpenses,
      tripSettlements,
    );
    const currentUser = balances.find((b) => b.isCurrentUser) ?? balances[0];

    return {
      id: trip.id,
      name: trip.name,
      home_currency: trip.home_currency,
      created_at: String(trip.created_at),
      member_count: tripMembers.length,
      expense_count: tripExpenses.length,
      total_spent_cents: totalSpentCents,
      current_user_net_cents: currentUser?.netCents ?? 0,
      unsettled_count: suggestedTransfers.length,
    };
  });
}

export async function getTripDetail(tripId: string): Promise<TripDetail | null> {
  const rows = await sql<{
    id: string;
    name: string;
    home_currency: string;
    created_at: string;
  }>("select id, name, home_currency, created_at from trips where id = $1", [
    tripId,
  ]);
  if (rows.length === 0) return null;
  const trip = rows[0];

  const [members, expenseRows, settlements] = await Promise.all([
    sql<TripMember>(
      "select id, trip_id, name, email, is_current_user, created_at from trip_members where trip_id = $1 order by is_current_user desc, created_at asc",
      [tripId],
    ),
    sql<Omit<Expense, "splits">>(
      "select id, trip_id, title, category, amount_cents, currency, exchange_rate, converted_amount_cents, paid_by_member_id, split_type, expense_date, notes, receipt_items, created_at from expenses where trip_id = $1 order by expense_date desc, created_at desc",
      [tripId],
    ),
    sql<Settlement>(
      "select id, trip_id, from_member_id, to_member_id, amount_cents, currency, payment_method, status, note, settled_at from settlements where trip_id = $1 order by settled_at desc",
      [tripId],
    ),
  ]);

  const splitRows =
    expenseRows.length > 0
      ? await sql<ExpenseSplit>(
          "select es.id, es.expense_id, es.member_id, es.amount_cents, es.converted_amount_cents, es.percentage from expense_splits es join expenses e on e.id = es.expense_id where e.trip_id = $1",
          [tripId],
        )
      : [];

  const splitsByExpense = new Map<string, ExpenseSplit[]>();
  for (const s of splitRows) {
    const list = splitsByExpense.get(s.expense_id) ?? [];
    list.push(s);
    splitsByExpense.set(s.expense_id, list);
  }

  const expenses: Expense[] = expenseRows.map((e) => ({
    ...e,
    category: normalizeCategory(e.category),
    receipt_items: parseReceiptItems(e.receipt_items),
    splits: splitsByExpense.get(e.id) ?? [],
  }));

  const { balances, suggestedTransfers, totalSpentCents } = calculateBalances(
    members,
    expenses,
    settlements,
  );

  return {
    id: trip.id,
    name: trip.name,
    home_currency: trip.home_currency,
    created_at: String(trip.created_at),
    members,
    expenses,
    settlements,
    balances,
    suggestedTransfers,
    totalSpentCents,
  };
}

export async function createTrip(input: {
  name: string;
  homeCurrency: string;
  members: string[];
}): Promise<TripDetail> {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new Error("Trip name is required");
  const homeCurrency = normalizeCurrency(input.homeCurrency, "CAD");

  const cleanMembers = input.members
    .map((m) => m.trim().slice(0, 50))
    .filter(Boolean);
  if (cleanMembers.length === 0) {
    cleanMembers.push("You");
  }

  const tripId = `trip-${randomUUID().slice(0, 12)}`;

  await withTransaction(async (q) => {
    await q(
      "insert into trips (id, name, home_currency, created_by) values ($1, $2, $3, $4)",
      [tripId, name, homeCurrency, "local"],
    );
    for (let i = 0; i < cleanMembers.length; i++) {
      await q(
        "insert into trip_members (id, trip_id, name, is_current_user) values ($1, $2, $3, $4)",
        [`mem-${randomUUID().slice(0, 12)}`, tripId, cleanMembers[i], i === 0],
      );
    }
  });

  const created = await getTripDetail(tripId);
  if (!created) throw new Error("Failed to load created trip");
  return created;
}

export async function updateTrip(
  tripId: string,
  input: { name?: string; homeCurrency?: string },
): Promise<TripDetail | null> {
  const existing = await sql<{ id: string; name: string; home_currency: string }>(
    "select id, name, home_currency from trips where id = $1",
    [tripId],
  );
  if (existing.length === 0) return null;

  const nextName =
    input.name !== undefined
      ? input.name.trim().slice(0, 80)
      : existing[0].name;
  if (!nextName) throw new Error("Trip name cannot be empty");

  const nextCurrency =
    input.homeCurrency !== undefined
      ? normalizeCurrency(input.homeCurrency, existing[0].home_currency)
      : existing[0].home_currency;

  await sql("update trips set name = $1, home_currency = $2 where id = $3", [
    nextName,
    nextCurrency,
    tripId,
  ]);

  return getTripDetail(tripId);
}

export async function deleteTrip(tripId: string): Promise<boolean> {
  return withTransaction(async (q) => {
    await q("delete from settlements where trip_id = $1", [tripId]);
    await q("delete from expenses where trip_id = $1", [tripId]);
    await q("delete from trip_members where trip_id = $1", [tripId]);
    const rows = await q("delete from trips where id = $1 returning id", [
      tripId,
    ]);
    return rows.length > 0;
  });
}

export async function addTripMember(
  tripId: string,
  nameInput: string,
  emailInput?: string,
): Promise<TripMember> {
  const name = nameInput.trim().slice(0, 50);
  if (!name) throw new Error("Member name is required");
  const email = emailInput?.trim().slice(0, 120) || null;

  const trips = await sql<{ id: string }>("select id from trips where id = $1", [
    tripId,
  ]);
  if (trips.length === 0) throw new Error("Trip not found");

  const id = `mem-${randomUUID().slice(0, 12)}`;
  const rows = await sql<TripMember>(
    "insert into trip_members (id, trip_id, name, email, is_current_user) values ($1, $2, $3, $4, false) returning id, trip_id, name, email, is_current_user, created_at",
    [id, tripId, name, email],
  );
  return rows[0];
}

export async function removeTripMember(
  tripId: string,
  memberId: string,
): Promise<void> {
  const [paid, split, settled] = await Promise.all([
    sql<{ c: string }>(
      "select count(*)::text as c from expenses where trip_id = $1 and paid_by_member_id = $2",
      [tripId, memberId],
    ),
    sql<{ c: string }>(
      "select count(*)::text as c from expense_splits es join expenses e on e.id = es.expense_id where e.trip_id = $1 and es.member_id = $2",
      [tripId, memberId],
    ),
    sql<{ c: string }>(
      "select count(*)::text as c from settlements where trip_id = $1 and (from_member_id = $2 or to_member_id = $2)",
      [tripId, memberId],
    ),
  ]);

  const refCount =
    Number(paid[0]?.c ?? 0) +
    Number(split[0]?.c ?? 0) +
    Number(settled[0]?.c ?? 0);

  if (refCount > 0) {
    throw new Error(
      "Cannot remove a member who is part of existing expenses or settlements",
    );
  }

  await sql("delete from trip_members where id = $1 and trip_id = $2", [
    memberId,
    tripId,
  ]);
}

export async function saveExpense(input: {
  tripId: string;
  expenseId?: string;
  title: string;
  category: string;
  amountCents: number;
  currency: string;
  exchangeRate: number;
  paidByMemberId: string;
  splitType: SplitType;
  expenseDate: string;
  notes?: string;
  receiptItems?: ReceiptItem[] | null;
  splits: SplitInput[];
}): Promise<TripDetail> {
  const title = input.title.trim().slice(0, 120);
  if (!title) throw new Error("Expense title is required");

  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error("Amount must be greater than zero");
  }
  if (!Number.isFinite(input.exchangeRate) || input.exchangeRate <= 0) {
    throw new Error("Exchange rate must be greater than zero");
  }

  const tripRows = await sql<{ id: string; home_currency: string }>(
    "select id, home_currency from trips where id = $1",
    [input.tripId],
  );
  if (tripRows.length === 0) throw new Error("Trip not found");

  const memberRows = await sql<{ id: string }>(
    "select id from trip_members where trip_id = $1",
    [input.tripId],
  );
  const validMemberIds = new Set(memberRows.map((m) => m.id));
  if (!validMemberIds.has(input.paidByMemberId)) {
    throw new Error("Payer must belong to this trip");
  }

  const currency = normalizeCurrency(input.currency, tripRows[0].home_currency);
  const effectiveRate =
    currency === tripRows[0].home_currency ? 1 : input.exchangeRate;
  const convertedTotalCents = Math.max(
    1,
    Math.round(input.amountCents * effectiveRate),
  );

  const computedSplits = computeSplits({
    totalAmountCents: input.amountCents,
    convertedTotalCents,
    splitType: input.splitType,
    splits: input.splits,
    validMemberIds,
  });

  const category = normalizeCategory(input.category);
  const expenseDate =
    /^\d{4}-\d{2}-\d{2}$/.test(input.expenseDate)
      ? input.expenseDate
      : new Date().toISOString().slice(0, 10);
  const notes = input.notes?.trim().slice(0, 500) || null;
  const receiptItems = parseReceiptItems(input.receiptItems);

  await withTransaction(async (q) => {
    const expenseId = input.expenseId || `exp-${randomUUID().slice(0, 12)}`;

    if (input.expenseId) {
      const updated = await q(
        `update expenses
         set title = $1, category = $2, amount_cents = $3, currency = $4,
             exchange_rate = $5, converted_amount_cents = $6, paid_by_member_id = $7,
             split_type = $8, expense_date = $9, notes = $10, receipt_items = $11
         where id = $12 and trip_id = $13
         returning id`,
        [
          title,
          category,
          input.amountCents,
          currency,
          effectiveRate,
          convertedTotalCents,
          input.paidByMemberId,
          input.splitType,
          expenseDate,
          notes,
          receiptItems ? JSON.stringify(receiptItems) : null,
          expenseId,
          input.tripId,
        ],
      );
      if (updated.length === 0) throw new Error("Expense not found");
      await q("delete from expense_splits where expense_id = $1", [expenseId]);
    } else {
      await q(
        `insert into expenses (
           id, trip_id, title, category, amount_cents, currency, exchange_rate,
           converted_amount_cents, paid_by_member_id, split_type, expense_date, notes, receipt_items
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          expenseId,
          input.tripId,
          title,
          category,
          input.amountCents,
          currency,
          effectiveRate,
          convertedTotalCents,
          input.paidByMemberId,
          input.splitType,
          expenseDate,
          notes,
          receiptItems ? JSON.stringify(receiptItems) : null,
        ],
      );
    }

    for (const s of computedSplits) {
      await q(
        `insert into expense_splits (
           id, expense_id, member_id, amount_cents, converted_amount_cents, percentage
         ) values ($1,$2,$3,$4,$5,$6)`,
        [
          `spl-${randomUUID().slice(0, 12)}`,
          expenseId,
          s.memberId,
          s.amountCents,
          s.convertedAmountCents,
          s.percentage,
        ],
      );
    }
  });

  const updated = await getTripDetail(input.tripId);
  if (!updated) throw new Error("Failed to reload trip");
  return updated;
}

export async function deleteExpense(
  tripId: string,
  expenseId: string,
): Promise<TripDetail | null> {
  await sql("delete from expenses where id = $1 and trip_id = $2", [
    expenseId,
    tripId,
  ]);
  return getTripDetail(tripId);
}

export async function recordSettlement(input: {
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amountCents: number;
  paymentMethod?: string;
  note?: string;
}): Promise<TripDetail> {
  if (input.fromMemberId === input.toMemberId) {
    throw new Error("Payer and recipient must be different people");
  }
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error("Settlement amount must be greater than zero");
  }

  const tripRows = await sql<{ id: string; home_currency: string }>(
    "select id, home_currency from trips where id = $1",
    [input.tripId],
  );
  if (tripRows.length === 0) throw new Error("Trip not found");

  const memberRows = await sql<{ id: string }>(
    "select id from trip_members where trip_id = $1",
    [input.tripId],
  );
  const valid = new Set(memberRows.map((m) => m.id));
  if (!valid.has(input.fromMemberId) || !valid.has(input.toMemberId)) {
    throw new Error("Both members must belong to this trip");
  }

  await sql(
    `insert into settlements (
       id, trip_id, from_member_id, to_member_id, amount_cents, currency, payment_method, status, note
     ) values ($1,$2,$3,$4,$5,$6,$7,'completed',$8)`,
    [
      `set-${randomUUID().slice(0, 12)}`,
      input.tripId,
      input.fromMemberId,
      input.toMemberId,
      input.amountCents,
      tripRows[0].home_currency,
      normalizeMethod(input.paymentMethod),
      input.note?.trim().slice(0, 200) || null,
    ],
  );

  const detail = await getTripDetail(input.tripId);
  if (!detail) throw new Error("Failed to reload trip");
  return detail;
}

export async function deleteSettlement(
  tripId: string,
  settlementId: string,
): Promise<TripDetail | null> {
  await sql("delete from settlements where id = $1 and trip_id = $2", [
    settlementId,
    tripId,
  ]);
  return getTripDetail(tripId);
}
