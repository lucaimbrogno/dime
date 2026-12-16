import { NextResponse } from "next/server";
import { getGuestTrips } from "./guest-session";
import { isSupabaseAuthEnabled } from "./supabase/config";
import { type AuthUser, getCurrentUser } from "./supabase/server";

export interface AccessContext {
  userId?: string;
  guestTrips: Record<string, string>;
}

export async function getPageAccess(): Promise<{
  authEnabled: boolean;
  user: AuthUser | null;
  guestTrips: Record<string, string>;
  access: AccessContext;
}> {
  const authEnabled = isSupabaseAuthEnabled();
  const [user, guestTrips] = await Promise.all([
    authEnabled ? getCurrentUser() : Promise.resolve(null),
    getGuestTrips(),
  ]);

  return {
    authEnabled,
    user,
    guestTrips,
    access: {
      userId: user?.id,
      guestTrips,
    },
  };
}

export async function requireApiAccess(options?: {
  requireAccount?: boolean;
}): Promise<
  | {
      ok: true;
      user: AuthUser | null;
      access: AccessContext;
    }
  | { ok: false; response: NextResponse }
> {
  const authEnabled = isSupabaseAuthEnabled();
  if (!authEnabled) {
    return {
      ok: true,
      user: null,
      access: { userId: undefined, guestTrips: {} },
    };
  }

  const [user, guestTrips] = await Promise.all([
    getCurrentUser(),
    getGuestTrips(),
  ]);

  if (options?.requireAccount && !user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Please sign in to create a trip" },
        { status: 401 },
      ),
    };
  }

  const hasGuestAccess = Object.keys(guestTrips).length > 0;
  if (!user && !hasGuestAccess) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Please sign in or open a trip invite link to continue" },
        { status: 401 },
      ),
    };
  }

  return {
    ok: true,
    user,
    access: {
      userId: user?.id,
      guestTrips,
    },
  };
}
