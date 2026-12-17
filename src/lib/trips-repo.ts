import { randomBytes, randomUUID } from "node:crypto";
import type { AccessContext } from "./api-auth";
import { normalizeCurrency } from "./currency";
import { sql, withTransaction } from "./db";
import { rowToPaymentHandles } from "./profile-repo";
import { calculateBalances, computeSplits, type SplitInput } from "./settlements";
import type {
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  FriendSummary,
  PaymentMethod,
  ReceiptItem,
  Settlement,
  SplitType,
  TripDetail,
  TripInvitePreview,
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
      (
        item,
      ): item is {
        name: string;
        amount: number;
        assignedMemberIds?: unknown;
      } =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).name === "string" &&
        typeof (item as Record<string, unknown>).amount === "number" &&
        Number.isFinite((item as Record<string, unknown>).amount),
    )
    .slice(0, 50)
    .map((item) => {
      const assigned = Array.isArray(item.assignedMemberIds)
        ? item.assignedMemberIds
            .filter((x): x is string => typeof x === "string" && x.length > 0)
            .slice(0, 30)
        : undefined;
      return {
        name: item.name.trim().slice(0, 120),
        amount: Number(item.amount),
        ...(assigned && assigned.length > 0
          ? { assignedMemberIds: assigned }
          : {}),
      };
    });
  return cleaned.length > 0 ? cleaned : null;
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function generateInviteCode(): string {
  return randomBytes(6).toString("base64url");
}

function isScoped(access?: AccessContext): boolean {
  if (!access) return false;
  return Boolean(access.userId) || Object.keys(access.guestTrips).length > 0;
}

function applyCurrentUserFlag(
  members: TripMember[],
  tripId: string,
  access?: AccessContext,
): TripMember[] {
  if (!access) return members;

  if (access.userId && members.some((m) => m.user_id === access.userId)) {
    return members.map((m) => ({
      ...m,
      is_current_user: m.user_id === access.userId,
    }));
  }

  const guestMemberId = access.guestTrips[tripId];
  if (guestMemberId && members.some((m) => m.id === guestMemberId)) {
    return members.map((m) => ({
      ...m,
      is_current_user: m.id === guestMemberId,
    }));
  }

  return members;
}

export async function hasTripAccess(
  tripId: string,
  access?: AccessContext,
): Promise<boolean> {
  if (!access) return true;
  if (!isScoped(access)) return true;

  if (access.userId) {
    const rows = await sql<{ id: string }>(
      "select id from trip_members where trip_id = $1 and user_id = $2 limit 1",
      [tripId, access.userId],
    );
    if (rows.length > 0) return true;
  }

  const guestMemberId = access.guestTrips[tripId];
  if (guestMemberId) {
    const rows = await sql<{ id: string }>(
      "select id from trip_members where trip_id = $1 and id = $2 limit 1",
      [tripId, guestMemberId],
    );
    if (rows.length > 0) return true;
  }

  return false;
}

export async function listDashboardData(
  access?: AccessContext,
): Promise<{ trips: TripSummary[]; friends: FriendSummary[] }> {
  const scoped = isScoped(access);
  const userId = access?.userId;
  const guestTripIds = access ? Object.keys(access.guestTrips) : [];

  let trips: Array<{
    id: string;
    name: string;
    home_currency: string;
    created_at: string;
  }>;

  if (!scoped) {
    trips = await sql(
      "select id, name, home_currency, created_at from trips order by created_at desc",
    );
  } else if (userId && guestTripIds.length > 0) {
    trips = await sql(
      `select t.id, t.name, t.home_currency, t.created_at
       from trips t
       where exists (
         select 1 from trip_members tm
         where tm.trip_id = t.id and tm.user_id = $1
       )
       or t.id = any($2)
       order by t.created_at desc`,
      [userId, guestTripIds],
    );
  } else if (userId) {
    trips = await sql(
      `select t.id, t.name, t.home_currency, t.created_at
       from trips t
       where exists (
         select 1 from trip_members tm
         where tm.trip_id = t.id and tm.user_id = $1
       )
       order by t.created_at desc`,
      [userId],
    );
  } else {
    trips = await sql(
      "select id, name, home_currency, created_at from trips where id = any($1) order by created_at desc",
      [guestTripIds],
    );
  }

  if (trips.length === 0) return { trips: [], friends: [] };

  const tripIds = trips.map((t) => t.id);

  const [memberRows, expenses, splits, settlements] = await Promise.all([
    sql<
      TripMember & {
        profile_avatar_url: string | null;
      }
    >(
      `select tm.id, tm.trip_id, tm.name, tm.email, tm.user_id, tm.is_current_user, tm.created_at,
              up.avatar_url as profile_avatar_url
       from trip_members tm
       left join user_profiles up on up.user_id = tm.user_id
       where tm.trip_id = any($1)
       order by tm.created_at asc`,
      [tripIds],
    ),
    sql<Omit<Expense, "splits">>(
      "select id, trip_id, title, category, amount_cents, currency, exchange_rate, converted_amount_cents, paid_by_member_id, split_type, expense_date, notes, receipt_items, created_at from expenses where trip_id = any($1) order by expense_date desc, created_at desc",
      [tripIds],
    ),
    sql<ExpenseSplit>(
      "select es.id, es.expense_id, es.member_id, es.amount_cents, es.converted_amount_cents, es.percentage from expense_splits es join expenses e on e.id = es.expense_id where e.trip_id = any($1)",
      [tripIds],
    ),
    sql<Settlement>(
      "select id, trip_id, from_member_id, to_member_id, amount_cents, currency, payment_method, status, note, settled_at from settlements where trip_id = any($1) order by settled_at desc",
      [tripIds],
    ),
  ]);

  const members: TripMember[] = memberRows.map((r) => ({
    id: r.id,
    trip_id: r.trip_id,
    name: r.name,
    email: r.email,
    user_id: r.user_id,
    is_current_user: r.is_current_user,
    created_at: r.created_at,
    avatar_url: r.profile_avatar_url ?? null,
  }));

  const splitsByExpense = new Map<string, ExpenseSplit[]>();
  for (const s of splits) {
    const list = splitsByExpense.get(s.expense_id) ?? [];
    list.push(s);
    splitsByExpense.set(s.expense_id, list);
  }

  const friendMap = new Map<
    string,
    {
      key: string;
      name: string;
      avatarUrl: string | null;
      tripIds: Set<string>;
      currencyTotals: Map<string, number>;
      trips: Array<{
        tripId: string;
        tripName: string;
        currency: string;
        netCents: number;
      }>;
    }
  >();

  const tripSummaries: TripSummary[] = trips
    .filter((trip) => {
      if (!scoped) return true;
      const tripMembers = members.filter((m) => m.trip_id === trip.id);
      if (userId && tripMembers.some((m) => m.user_id === userId)) return true;
      const guestMemberId = access?.guestTrips[trip.id];
      return Boolean(
        guestMemberId && tripMembers.some((m) => m.id === guestMemberId),
      );
    })
    .map((trip) => {
      const tripMembers = applyCurrentUserFlag(
        members.filter((m) => m.trip_id === trip.id),
        trip.id,
        access,
      );
      const tripExpenses: Expense[] = expenses
        .filter((e) => e.trip_id === trip.id)
        .map((e) => ({
          ...e,
          category: normalizeCategory(e.category),
          receipt_items: parseReceiptItems(e.receipt_items),
          splits: splitsByExpense.get(e.id) ?? [],
        }));
      const tripSettlements = settlements.filter((s) => s.trip_id === trip.id);
      const { balances, suggestedTransfers, totalSpentCents } =
        calculateBalances(tripMembers, tripExpenses, tripSettlements);
      const currentUser = balances.find((b) => b.isCurrentUser) ?? balances[0];
      const currentUserMemberId = currentUser?.memberId;

      for (const m of tripMembers) {
        if (m.id === currentUserMemberId) continue;
        const key = m.user_id
          ? `u:${m.user_id}`
          : `n:${m.name.trim().toLowerCase()}`;
        let entry = friendMap.get(key);
        if (!entry) {
          entry = {
            key,
            name: m.name,
            avatarUrl: m.avatar_url ?? null,
            tripIds: new Set<string>(),
            currencyTotals: new Map<string, number>(),
            trips: [],
          };
          friendMap.set(key, entry);
        } else if (!entry.avatarUrl && m.avatar_url) {
          entry.avatarUrl = m.avatar_url;
        }

        if (!entry.tripIds.has(trip.id)) {
          entry.tripIds.add(trip.id);

          let netCents = 0;
          if (currentUserMemberId) {
            for (const tr of suggestedTransfers) {
              if (
                tr.fromMemberId === m.id &&
                tr.toMemberId === currentUserMemberId
              ) {
                netCents += tr.amountCents;
              } else if (
                tr.fromMemberId === currentUserMemberId &&
                tr.toMemberId === m.id
              ) {
                netCents -= tr.amountCents;
              }
            }
          }

          entry.trips.push({
            tripId: trip.id,
            tripName: trip.name,
            currency: trip.home_currency,
            netCents,
          });
          if (netCents !== 0) {
            entry.currencyTotals.set(
              trip.home_currency,
              (entry.currencyTotals.get(trip.home_currency) ?? 0) + netCents,
            );
          }
        }
      }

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

  const friends: FriendSummary[] = Array.from(friendMap.values())
    .map((f) => ({
      key: f.key,
      name: f.name,
      avatarUrl: f.avatarUrl,
      tripCount: f.tripIds.size,
      balancesByCurrency: Array.from(f.currencyTotals.entries())
        .filter(([, v]) => v !== 0)
        .map(([currency, netCents]) => ({ currency, netCents })),
      trips: f.trips,
    }))
    .sort((a, b) => {
      const aActive = a.balancesByCurrency.length > 0 ? 1 : 0;
      const bActive = b.balancesByCurrency.length > 0 ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return b.tripCount - a.tripCount || a.name.localeCompare(b.name);
    });

  return { trips: tripSummaries, friends };
}

export async function listTrips(access?: AccessContext): Promise<TripSummary[]> {
  const { trips } = await listDashboardData(access);
  return trips;
}

export async function getTripDetail(
  tripId: string,
  access?: AccessContext,
): Promise<TripDetail | null> {
  if (!(await hasTripAccess(tripId, access))) {
    return null;
  }

  const rows = await sql<{
    id: string;
    name: string;
    home_currency: string;
    invite_code: string | null;
    created_at: string;
  }>(
    "select id, name, home_currency, invite_code, created_at from trips where id = $1",
    [tripId],
  );
  if (rows.length === 0) return null;
  const trip = rows[0];

  let inviteCode = trip.invite_code;
  if (!inviteCode) {
    inviteCode = generateInviteCode();
    await sql("update trips set invite_code = $1 where id = $2", [
      inviteCode,
      tripId,
    ]);
  }

  const [rawMemberRows, expenseRows, settlements] = await Promise.all([
    sql<
      TripMember & {
        profile_avatar_url: string | null;
        etransfer_email: string | null;
        wealthsimple_handle: string | null;
        cashapp_tag: string | null;
        venmo_handle: string | null;
      }
    >(
      `select tm.id, tm.trip_id, tm.name, tm.email, tm.user_id, tm.is_current_user, tm.created_at,
              up.avatar_url as profile_avatar_url,
              up.etransfer_email, up.wealthsimple_handle, up.cashapp_tag, up.venmo_handle
       from trip_members tm
       left join user_profiles up on up.user_id = tm.user_id
       where tm.trip_id = $1
       order by tm.created_at asc`,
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

  const rawMembers: TripMember[] = rawMemberRows.map((r) => ({
    id: r.id,
    trip_id: r.trip_id,
    name: r.name,
    email: r.email,
    user_id: r.user_id,
    is_current_user: r.is_current_user,
    created_at: r.created_at,
    avatar_url: r.profile_avatar_url ?? null,
    payment_handles: rowToPaymentHandles(r),
  }));

  const members = applyCurrentUserFlag(rawMembers, tripId, access).sort(
    (a, b) =>
      a.is_current_user === b.is_current_user ? 0 : a.is_current_user ? -1 : 1,
  );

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
    invite_code: inviteCode,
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
  user?: { id: string; email: string | null; name: string } | null;
}): Promise<TripDetail> {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new Error("Trip name is required");
  const homeCurrency = normalizeCurrency(input.homeCurrency, "CAD");

  const cleanMembers = input.members
    .map((m) => m.trim().slice(0, 50))
    .filter(Boolean);
  if (cleanMembers.length === 0) {
    cleanMembers.push(input.user?.name || "You");
  }

  const tripId = `trip-${randomUUID().slice(0, 12)}`;
  const inviteCode = generateInviteCode();
  const creatorId = input.user?.id ?? "local";

  await withTransaction(async (q) => {
    await q(
      "insert into trips (id, name, home_currency, created_by, invite_code) values ($1, $2, $3, $4, $5)",
      [tripId, name, homeCurrency, creatorId, inviteCode],
    );
    for (let i = 0; i < cleanMembers.length; i++) {
      const isCreator = i === 0;
      const memberName =
        isCreator &&
        input.user?.name &&
        cleanMembers[i].toLowerCase() === "you"
          ? input.user.name
          : cleanMembers[i];
      await q(
        "insert into trip_members (id, trip_id, name, email, user_id, is_current_user) values ($1, $2, $3, $4, $5, $6)",
        [
          `mem-${randomUUID().slice(0, 12)}`,
          tripId,
          memberName,
          isCreator ? input.user?.email ?? null : null,
          isCreator ? input.user?.id ?? null : null,
          isCreator,
        ],
      );
    }
  });

  const created = await getTripDetail(
    tripId,
    input.user ? { userId: input.user.id, guestTrips: {} } : undefined,
  );
  if (!created) throw new Error("Failed to load created trip");
  return created;
}

export async function getTripInvitePreview(
  inviteCode: string,
  access?: AccessContext,
): Promise<TripInvitePreview | null> {
  const code = inviteCode.trim();
  if (!code) return null;

  const trips = await sql<{
    id: string;
    name: string;
    home_currency: string;
  }>(
    "select id, name, home_currency from trips where invite_code = $1 limit 1",
    [code],
  );
  if (trips.length === 0) return null;
  const trip = trips[0];

  const members = await sql<{
    id: string;
    name: string;
    user_id: string | null;
  }>(
    "select id, name, user_id from trip_members where trip_id = $1 order by created_at asc",
    [trip.id],
  );

  const guestMemberId = access?.guestTrips[trip.id];
  const alreadyJoined = Boolean(
    (access?.userId && members.some((m) => m.user_id === access.userId)) ||
      (guestMemberId && members.some((m) => m.id === guestMemberId)),
  );
  const unclaimedMembers = members
    .filter((m) => !m.user_id)
    .map((m) => ({ id: m.id, name: m.name }));

  return {
    tripId: trip.id,
    tripName: trip.name,
    homeCurrency: trip.home_currency,
    memberCount: members.length,
    alreadyJoined,
    unclaimedMembers,
  };
}

export async function joinTripByInvite(input: {
  inviteCode: string;
  user?: { id: string; email: string | null; name: string } | null;
  claimMemberId?: string | null;
  displayName?: string | null;
}): Promise<{ tripId: string; memberId: string }> {
  const code = input.inviteCode.trim();
  if (!code) throw new Error("Invalid invite link");

  const trips = await sql<{ id: string }>(
    "select id from trips where invite_code = $1 limit 1",
    [code],
  );
  if (trips.length === 0) throw new Error("Invite link not found");
  const tripId = trips[0].id;

  if (input.user) {
    const existing = await sql<{ id: string }>(
      "select id from trip_members where trip_id = $1 and user_id = $2 limit 1",
      [tripId, input.user.id],
    );
    if (existing.length > 0) {
      return { tripId, memberId: existing[0].id };
    }
  }

  if (input.claimMemberId) {
    if (input.user) {
      const claimed = await sql<{ id: string }>(
        `update trip_members
         set user_id = $1, email = coalesce(email, $2)
         where id = $3 and trip_id = $4 and user_id is null
         returning id`,
        [input.user.id, input.user.email, input.claimMemberId, tripId],
      );
      if (claimed.length === 0) {
        throw new Error(
          "That spot was already claimed — try joining as a new person.",
        );
      }
      return { tripId, memberId: claimed[0].id };
    }

    const found = await sql<{ id: string }>(
      "select id from trip_members where id = $1 and trip_id = $2 and user_id is null limit 1",
      [input.claimMemberId, tripId],
    );
    if (found.length === 0) {
      throw new Error(
        "That spot already belongs to an account — try joining as a new person.",
      );
    }
    return { tripId, memberId: found[0].id };
  }

  const name = (input.displayName?.trim() || input.user?.name || "").slice(
    0,
    50,
  );
  if (!name) {
    throw new Error("Enter your name to join this trip");
  }

  const memberId = `mem-${randomUUID().slice(0, 12)}`;
  await sql(
    "insert into trip_members (id, trip_id, name, email, user_id, is_current_user) values ($1, $2, $3, $4, $5, false)",
    [
      memberId,
      tripId,
      name,
      input.user?.email ?? null,
      input.user?.id ?? null,
    ],
  );

  return { tripId, memberId };
}

export async function updateTrip(
  tripId: string,
  input: { name?: string; homeCurrency?: string },
  access?: AccessContext,
): Promise<TripDetail | null> {
  if (!(await hasTripAccess(tripId, access))) return null;

  const existing = await sql<{
    id: string;
    name: string;
    home_currency: string;
  }>("select id, name, home_currency from trips where id = $1", [tripId]);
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

  return getTripDetail(tripId, access);
}

export async function deleteTrip(
  tripId: string,
  access?: AccessContext,
): Promise<boolean> {
  if (!(await hasTripAccess(tripId, access))) return false;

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
  access?: AccessContext,
): Promise<TripMember> {
  if (!(await hasTripAccess(tripId, access))) {
    throw new Error("Trip not found");
  }

  const name = nameInput.trim().slice(0, 50);
  if (!name) throw new Error("Member name is required");
  const email = emailInput?.trim().slice(0, 120) || null;

  const trips = await sql<{ id: string }>("select id from trips where id = $1", [
    tripId,
  ]);
  if (trips.length === 0) throw new Error("Trip not found");

  const id = `mem-${randomUUID().slice(0, 12)}`;
  const rows = await sql<TripMember>(
    "insert into trip_members (id, trip_id, name, email, user_id, is_current_user) values ($1, $2, $3, $4, null, false) returning id, trip_id, name, email, user_id, is_current_user, created_at",
    [id, tripId, name, email],
  );
  return rows[0];
}

export async function removeTripMember(
  tripId: string,
  memberId: string,
  access?: AccessContext,
): Promise<void> {
  if (!(await hasTripAccess(tripId, access))) {
    throw new Error("Trip not found");
  }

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
  access?: AccessContext;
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
  if (!(await hasTripAccess(input.tripId, input.access))) {
    throw new Error("Trip not found");
  }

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

  const updated = await getTripDetail(input.tripId, input.access);
  if (!updated) throw new Error("Failed to reload trip");
  return updated;
}

export async function deleteExpense(
  tripId: string,
  expenseId: string,
  access?: AccessContext,
): Promise<TripDetail | null> {
  if (!(await hasTripAccess(tripId, access))) return null;

  await sql("delete from expenses where id = $1 and trip_id = $2", [
    expenseId,
    tripId,
  ]);
  return getTripDetail(tripId, access);
}

export async function recordSettlement(input: {
  tripId: string;
  access?: AccessContext;
  fromMemberId: string;
  toMemberId: string;
  amountCents: number;
  paymentMethod?: string;
  note?: string;
}): Promise<TripDetail> {
  if (!(await hasTripAccess(input.tripId, input.access))) {
    throw new Error("Trip not found");
  }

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

  const detail = await getTripDetail(input.tripId, input.access);
  if (!detail) throw new Error("Failed to reload trip");
  return detail;
}

export async function deleteSettlement(
  tripId: string,
  settlementId: string,
  access?: AccessContext,
): Promise<TripDetail | null> {
  if (!(await hasTripAccess(tripId, access))) return null;

  await sql("delete from settlements where id = $1 and trip_id = $2", [
    settlementId,
    tripId,
  ]);
  return getTripDetail(tripId, access);
}
