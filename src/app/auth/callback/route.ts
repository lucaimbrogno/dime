import { createServerClient } from "@supabase/ssr";
import { type EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { clearGuestTripsCookie, getGuestTrips } from "@/lib/guest-session";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { claimGuestTripsForUser } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const next = searchParams.get("next");
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const config = getSupabaseConfig();
  if (!config) {
    return NextResponse.redirect(`${origin}/login?error=auth`);
  }

  const response = NextResponse.redirect(`${origin}${safeNext}`);
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  let user: { id: string; email?: string | null } | null = null;
  let errorCode = "auth";

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      user = data.user;
    } else if (error) {
      console.error("Auth callback code exchange failed:", error.message);
      const msg = error.message.toLowerCase();
      if (msg.includes("code verifier") || msg.includes("pkce")) {
        errorCode = "pkce";
      } else if (msg.includes("expired")) {
        errorCode = "expired";
      }
    }
  } else if (
    tokenHash &&
    rawType &&
    ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)
  ) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: rawType as EmailOtpType,
    });
    if (!error && data.user) {
      user = data.user;
    } else if (error) {
      console.error("Auth callback token_hash verify failed:", error.message);
      errorCode = "expired";
    }
  }

  if (user) {
    const guestTrips = await getGuestTrips();
    if (Object.keys(guestTrips).length > 0) {
      await claimGuestTripsForUser(
        { id: user.id, email: user.email ?? null },
        guestTrips,
      ).catch(() => undefined);
      clearGuestTripsCookie(response);
    }
    return response;
  }

  return NextResponse.redirect(`${origin}/login?error=${errorCode}`);
}
