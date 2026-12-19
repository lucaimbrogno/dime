import { NextResponse } from "next/server";
import { clearGuestTripsCookie, getGuestTrips } from "@/lib/guest-session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { claimGuestTripsForUser } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  if (code) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const response = NextResponse.redirect(`${origin}${safeNext}`);
        const guestTrips = await getGuestTrips();
        if (data.user && Object.keys(guestTrips).length > 0) {
          await claimGuestTripsForUser(
            { id: data.user.id, email: data.user.email ?? null },
            guestTrips,
          ).catch(() => undefined);
          clearGuestTripsCookie(response);
        }
        return response;
      }
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
