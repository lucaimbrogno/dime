import { randomUUID } from "node:crypto";
import * as webpush from "web-push";
import { sql } from "./db";

function getVapidConfig(): {
  publicKey: string;
  privateKey: string;
  subject: string;
} | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:hello@dimesplit.app";

  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject };
}

export function isPushConfigured(): boolean {
  return getVapidConfig() !== null;
}

export async function savePushSubscription(input: {
  userId?: string | null;
  guestMemberId?: string | null;
  tripId?: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
}): Promise<void> {
  const endpoint = input.endpoint.trim();
  const p256dh = input.p256dh.trim();
  const auth = input.auth.trim();
  if (!endpoint || !p256dh || !auth) {
    throw new Error("Invalid push subscription");
  }

  await sql(
    `insert into push_subscriptions (id, user_id, guest_member_id, trip_id, endpoint, p256dh, auth)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (endpoint) do update set
       user_id = coalesce(excluded.user_id, push_subscriptions.user_id),
       guest_member_id = coalesce(excluded.guest_member_id, push_subscriptions.guest_member_id),
       trip_id = coalesce(excluded.trip_id, push_subscriptions.trip_id),
       p256dh = excluded.p256dh,
       auth = excluded.auth`,
    [
      `sub-${randomUUID().slice(0, 12)}`,
      input.userId ?? null,
      input.guestMemberId ?? null,
      input.tripId ?? null,
      endpoint,
      p256dh,
      auth,
    ],
  );
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  const clean = endpoint.trim();
  if (!clean) return;
  await sql("delete from push_subscriptions where endpoint = $1", [clean]);
}

interface SubRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_id: string | null;
  guest_member_id: string | null;
}

export async function notifyTripMembers(input: {
  tripId: string;
  excludeUserId?: string;
  excludeGuestMemberId?: string;
  title: string;
  body: string;
  url: string;
}): Promise<void> {
  const vapid = getVapidConfig();
  if (!vapid) return;

  try {
    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

    const subs = await sql<SubRow>(
      `select distinct ps.id, ps.endpoint, ps.p256dh, ps.auth, ps.user_id, ps.guest_member_id
       from push_subscriptions ps
       where ps.trip_id = $1
          or ps.user_id in (
            select tm.user_id from trip_members tm
            where tm.trip_id = $1 and tm.user_id is not null
          )`,
      [input.tripId],
    );

    const targets = subs.filter((s) => {
      if (input.excludeUserId && s.user_id === input.excludeUserId) return false;
      if (
        input.excludeGuestMemberId &&
        s.guest_member_id === input.excludeGuestMemberId
      ) {
        return false;
      }
      return true;
    });

    if (targets.length === 0) return;

    const payload = JSON.stringify({
      title: input.title,
      body: input.body,
      url: input.url,
    });

    await Promise.allSettled(
      targets.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
          );
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await removePushSubscription(sub.endpoint).catch(() => undefined);
          }
        }
      }),
    );
  } catch (err) {
    console.error("Web push notification error:", err);
  }
}
