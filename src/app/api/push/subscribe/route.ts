import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { removePushSubscription, savePushSubscription } from "@/lib/push";
import { hasTripAccess } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      tripId?: string;
      subscription?: {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };
    };

    const sub = body.subscription;
    if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      return NextResponse.json(
        { error: "Invalid push subscription payload" },
        { status: 400 },
      );
    }

    const tripId = body.tripId?.trim() || null;
    if (tripId && !(await hasTripAccess(tripId, auth.access))) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }
    const guestMemberId =
      !auth.user && tripId ? auth.access.guestTrips[tripId] ?? null : null;

    await savePushSubscription({
      userId: auth.user?.id ?? null,
      guestMemberId,
      tripId,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not enable notifications";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      endpoint?: string;
    };
    if (body.endpoint) {
      await removePushSubscription(body.endpoint);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not remove subscription" },
      { status: 500 },
    );
  }
}
