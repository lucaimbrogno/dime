import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { notifyTripMembers } from "@/lib/push";
import {
  createTrip,
  listTrips,
  type NewTripMemberInput,
} from "@/lib/trips-repo";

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
      members?: Array<string | NewTripMemberInput>;
    };
    const membersInput: Array<string | NewTripMemberInput> = Array.isArray(
      body.members,
    )
      ? body.members.map((m) =>
          typeof m === "string"
            ? m
            : {
                name: String(m?.name ?? ""),
                userId: m?.userId ? String(m.userId) : null,
              },
        )
      : [auth.user?.name || "You"];

    const trip = await createTrip({
      name: String(body.name ?? ""),
      homeCurrency: String(body.homeCurrency ?? "CAD"),
      members: membersInput,
      user: auth.user,
    });

    const hasLinkedOthers = trip.members.some(
      (m) => m.user_id && m.user_id !== auth.user?.id,
    );
    if (hasLinkedOthers) {
      const creatorName =
        trip.members.find((m) => m.is_current_user)?.name ??
        auth.user?.name ??
        "Someone";
      void notifyTripMembers({
        tripId: trip.id,
        excludeUserId: auth.user?.id,
        title: trip.name,
        body: `${creatorName} added you to ${trip.name}`,
        url: `/trips/${trip.id}`,
      });
    }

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
