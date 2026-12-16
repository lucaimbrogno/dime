import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { toCents } from "@/lib/currency";
import { recordSettlement } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> },
) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const { tripId } = await context.params;
    const body = (await request.json()) as {
      fromMemberId?: string;
      toMemberId?: string;
      amount?: number;
      amountCents?: number;
      paymentMethod?: string;
      note?: string;
    };

    const amountCents =
      typeof body.amountCents === "number"
        ? Math.round(body.amountCents)
        : toCents(Number(body.amount ?? 0));

    const trip = await recordSettlement({
      tripId,
      access: auth.access,
      fromMemberId: String(body.fromMemberId ?? ""),
      toMemberId: String(body.toMemberId ?? ""),
      amountCents,
      paymentMethod: body.paymentMethod,
      note: body.note,
    });

    return NextResponse.json(
      { trip },
      { status: 201, headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not record settlement";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
