import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { getExchangeRate, toCents } from "@/lib/currency";
import { deleteExpense, getTripDetail, saveExpense } from "@/lib/trips-repo";
import type { ReceiptItem, SplitType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string; expenseId: string }> },
) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const { tripId, expenseId } = await context.params;
    const trip = await getTripDetail(tripId, auth.access);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    const body = (await request.json()) as {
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
    };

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
      expenseId,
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

    return NextResponse.json(
      { trip: updated },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not update expense";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ tripId: string; expenseId: string }> },
) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const { tripId, expenseId } = await context.params;
    const trip = await deleteExpense(tripId, expenseId, auth.access);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }
    return NextResponse.json(
      { trip },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("DELETE expense failed:", error);
    return NextResponse.json(
      { error: "Failed to delete expense" },
      { status: 500 },
    );
  }
}
