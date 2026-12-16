import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { deleteTrip, getTripDetail, updateTrip } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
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
    return NextResponse.json(
      { trip },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("GET /api/trips/[tripId] failed:", error);
    return NextResponse.json({ error: "Failed to load trip" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string }> },
) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const { tripId } = await context.params;
    const body = (await request.json()) as {
      name?: string;
      homeCurrency?: string;
    };
    const trip = await updateTrip(tripId, body, auth.access);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }
    return NextResponse.json(
      { trip },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not update trip";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ tripId: string }> },
) {
  const auth = await requireApiAccess({ requireAccount: true });
  if (!auth.ok) return auth.response;

  try {
    const { tripId } = await context.params;
    const deleted = await deleteTrip(tripId, auth.access);
    if (!deleted) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("DELETE /api/trips/[tripId] failed:", error);
    return NextResponse.json(
      { error: "Failed to delete trip" },
      { status: 500 },
    );
  }
}
