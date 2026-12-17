import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { formatMoney, getExchangeRate, toCents } from "@/lib/currency";
import { notifyTripMembers } from "@/lib/push";
import { getTripDetail, saveExpense } from "@/lib/trips-repo";
import type { ReceiptItem, SplitType } from "@/lib/types";

export const dynamic = "force-dynamic";

interface ExpensePayload {
  title?: string;
  category?: string;
  amount?: number;
  amountCents?: number;
  currency?: string;
  exchangeRate?: number;
  paidByMemberId?: string;
  splitType?: SplitType;
  expenseDate?: string;
  notes?: string;
  receiptItems?: ReceiptItem[] | null;
  splits?: Array<{
    memberId: string;
    amount?: number;
    amountCents?: number;
    percentage?: number;
  }>;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> },
) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const { tripId } = await context.params;
    const trip = await getTripDetail(tripId, auth.access);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    const body = (await request.json()) as ExpensePayload;
    const amountCents =
      typeof body.amountCents === "number"
        ? Math.round(body.amountCents)
        : toCents(Number(body.amount ?? 0));

    const currency = String(body.currency ?? trip.home_currency);
    let exchangeRate = Number(body.exchangeRate ?? 0);
    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      const rateInfo = await getExchangeRate(currency, trip.home_currency);
      exchangeRate = rateInfo.rate;
    }

    const splits = Array.isArray(body.splits)
      ? body.splits.map((s) => ({
          memberId: String(s.memberId),
          amountCents:
            typeof s.amountCents === "number"
              ? Math.round(s.amountCents)
              : typeof s.amount === "number"
                ? toCents(s.amount)
                : undefined,
          percentage:
            typeof s.percentage === "number" ? s.percentage : undefined,
        }))
      : [];

    const updated = await saveExpense({
      tripId,
      access: auth.access,
      title: String(body.title ?? ""),
      category: String(body.category ?? "food"),
      amountCents,
      currency,
      exchangeRate,
      paidByMemberId: String(body.paidByMemberId ?? ""),
      splitType: (body.splitType ?? "equal") as SplitType,
      expenseDate: String(body.expenseDate ?? ""),
      notes: body.notes,
      receiptItems: body.receiptItems ?? null,
      splits,
    });

    const payerName =
      updated.members.find((m) => m.id === String(body.paidByMemberId ?? ""))
        ?.name ?? "Someone";
    void notifyTripMembers({
      tripId,
      excludeUserId: auth.user?.id,
      excludeGuestMemberId: auth.access.guestTrips[tripId],
      title: updated.name,
      body: `${payerName} added ${String(body.title ?? "an expense").trim()} (${formatMoney(amountCents, currency)})`,
      url: `/trips/${tripId}`,
    });

    return NextResponse.json(
      { trip: updated },
      { status: 201, headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save expense";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
