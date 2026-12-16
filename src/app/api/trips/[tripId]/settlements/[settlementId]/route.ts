import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { deleteSettlement } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ tripId: string; settlementId: string }> },
) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const { tripId, settlementId } = await context.params;
    const trip = await deleteSettlement(tripId, settlementId, auth.access);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }
    return NextResponse.json(
      { trip },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("DELETE settlement failed:", error);
    return NextResponse.json(
      { error: "Failed to undo settlement" },
      { status: 500 },
    );
  }
}
