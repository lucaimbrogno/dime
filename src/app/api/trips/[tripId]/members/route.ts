import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { notifyTripMembers } from "@/lib/push";
import { addTripMember, getTripDetail } from "@/lib/trips-repo";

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
      name?: string;
      email?: string;
      userId?: string | null;
    };
    const member = await addTripMember(
      tripId,
      String(body.name ?? ""),
      body.email ? String(body.email) : undefined,
      auth.access,
      body.userId ? String(body.userId) : null,
    );

    if (member.user_id) {
      const trip = await getTripDetail(tripId, auth.access);
      if (trip) {
        const actorName =
          trip.members.find((m) => m.is_current_user)?.name ??
          auth.user?.name ??
          "Someone";
        void notifyTripMembers({
          tripId: trip.id,
          excludeUserId: auth.user?.id,
          excludeGuestMemberId: auth.access.guestTrips[tripId],
          title: trip.name,
          body: `${actorName} added ${member.name} to ${trip.name}`,
          url: `/trips/${trip.id}`,
        });
      }
    }

    return NextResponse.json(
      { member },
      { status: 201, headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not add member";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
