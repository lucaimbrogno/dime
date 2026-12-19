import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

export const GUEST_COOKIE_NAME = "dime_guest_trips";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 year

function getSigningSecret(): string {
  return (
    process.env.GUEST_SESSION_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    "dime-local-guest-secret"
  );
}

function signPayload(payloadB64: string): string {
  return createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function encodeGuestTrips(trips: Record<string, string>): string {
  const payloadB64 = Buffer.from(JSON.stringify(trips), "utf8").toString(
    "base64url",
  );
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function decodeGuestTrips(
  raw: string | undefined,
): Record<string, string> {
  if (!raw) return {};
  const dot = raw.indexOf(".");
  if (dot <= 0) return {};

  const payloadB64 = raw.slice(0, dot);
  const providedSig = raw.slice(dot + 1);
  const expectedSig = signPayload(payloadB64);

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return {};
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    ) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, string> = {};
    for (const [tripId, memberId] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (typeof tripId === "string" && typeof memberId === "string") {
        clean[tripId] = memberId;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export async function getGuestTrips(): Promise<Record<string, string>> {
  const cookieStore = await cookies();
  return decodeGuestTrips(cookieStore.get(GUEST_COOKIE_NAME)?.value);
}

export async function attachGuestTripCookie(
  response: NextResponse,
  tripId: string,
  memberId: string,
): Promise<void> {
  const current = await getGuestTrips();
  const next = { ...current, [tripId]: memberId };
  response.cookies.set(GUEST_COOKIE_NAME, encodeGuestTrips(next), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export function clearGuestTripsCookie(response: NextResponse): void {
  response.cookies.set(GUEST_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
