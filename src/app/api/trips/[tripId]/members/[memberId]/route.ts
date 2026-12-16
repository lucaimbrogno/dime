import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { removeTripMember } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ tripId: string; memberId: string }> },
) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const { tripId, memberId } = await context.params;
    await removeTripMember(tripId, memberId, auth.access);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not remove member";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
