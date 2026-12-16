import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { createTrip, listTrips } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const trips = await listTrips(auth.access);
    return NextResponse.json(
      { trips },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("GET /api/trips failed:", error);
    return NextResponse.json(
      { error: "Failed to load trips" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiAccess({ requireAccount: true });
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      name?: string;
      homeCurrency?: string;
      members?: string[];
    };
    const trip = await createTrip({
      name: String(body.name ?? ""),
      homeCurrency: String(body.homeCurrency ?? "CAD"),
      members: Array.isArray(body.members)
        ? body.members.map((m) => String(m))
        : [auth.user?.name || "You"],
      user: auth.user,
    });
    return NextResponse.json(
      { trip },
      { status: 201, headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create trip";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
