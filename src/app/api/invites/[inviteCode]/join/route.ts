import { NextResponse } from "next/server";
import { attachGuestTripCookie } from "@/lib/guest-session";
import { isSupabaseAuthEnabled } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { joinTripByInvite } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ inviteCode: string }> },
) {
  try {
    const { inviteCode } = await context.params;
    const user = isSupabaseAuthEnabled() ? await getCurrentUser() : null;

    const body = (await request.json().catch(() => ({}))) as {
      claimMemberId?: string | null;
      displayName?: string | null;
    };

    const result = await joinTripByInvite({
      inviteCode,
      user,
      claimMemberId: body.claimMemberId ?? null,
      displayName: body.displayName ?? null,
    });

    const response = NextResponse.json(
      { tripId: result.tripId },
      { headers: { "cache-control": "private, no-store" } },
    );

    if (!user) {
      await attachGuestTripCookie(response, result.tripId, result.memberId);
    }

    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not join trip";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
