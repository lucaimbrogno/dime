import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { addTripMember } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> },
) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const { tripId } = await context.params;
    const body = (await request.json()) as { name?: string; email?: string };
    const member = await addTripMember(
      tripId,
      String(body.name ?? ""),
      body.email ? String(body.email) : undefined,
      auth.access,
    );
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
