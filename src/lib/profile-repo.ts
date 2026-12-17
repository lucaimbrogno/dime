import { normalizeCurrency } from "./currency";
import { sql, withTransaction } from "./db";
import type { AuthUser } from "./supabase/server";
import type { PaymentHandles, UserProfile } from "./types";

interface ProfileRow {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  default_currency: string;
  etransfer_email: string | null;
  wealthsimple_handle: string | null;
  cashapp_tag: string | null;
  venmo_handle: string | null;
}

function cleanHandle(raw: unknown, prefix?: "$" | "@"): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 80);
  if (!trimmed) return null;
  if (!prefix) return trimmed;
  const stripped = trimmed.replace(/^[$@]+/, "").trim();
  return stripped ? `${prefix}${stripped}` : null;
}

function cleanAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("data:image/jpeg;base64,") ||
    trimmed.startsWith("data:image/png;base64,") ||
    trimmed.startsWith("data:image/webp;base64,")
  ) {
    if (trimmed.length > 260_000) {
      throw new Error("Profile photo is too large — try a smaller image.");
    }
    return trimmed;
  }
  if (trimmed.startsWith("https://")) {
    return trimmed.slice(0, 500);
  }
  return null;
}

export function rowToPaymentHandles(row: {
  etransfer_email?: string | null;
  wealthsimple_handle?: string | null;
  cashapp_tag?: string | null;
  venmo_handle?: string | null;
}): PaymentHandles | null {
  const handles: PaymentHandles = {
    etransferEmail: row.etransfer_email?.trim() || null,
    wealthsimpleHandle: row.wealthsimple_handle?.trim() || null,
    cashappTag: row.cashapp_tag?.trim() || null,
    venmoHandle: row.venmo_handle?.trim() || null,
  };
  if (
    !handles.etransferEmail &&
    !handles.wealthsimpleHandle &&
    !handles.cashappTag &&
    !handles.venmoHandle
  ) {
    return null;
  }
  return handles;
}

export async function getUserProfile(user: AuthUser): Promise<UserProfile> {
  const rows = await sql<ProfileRow>(
    `select user_id, display_name, avatar_url, default_currency,
            etransfer_email, wealthsimple_handle, cashapp_tag, venmo_handle
     from user_profiles
     where user_id = $1
     limit 1`,
    [user.id],
  );

  const row = rows[0];
  return {
    userId: user.id,
    email: user.email,
    displayName: row?.display_name || user.name,
    avatarUrl: row?.avatar_url ?? null,
    defaultCurrency: row?.default_currency || "CAD",
    paymentHandles: {
      etransferEmail: row?.etransfer_email ?? null,
      wealthsimpleHandle: row?.wealthsimple_handle ?? null,
      cashappTag: row?.cashapp_tag ?? null,
      venmoHandle: row?.venmo_handle ?? null,
    },
  };
}

export async function saveUserProfile(
  user: AuthUser,
  input: {
    displayName?: string;
    avatarUrl?: string | null;
    defaultCurrency?: string;
    etransferEmail?: string | null;
    wealthsimpleHandle?: string | null;
    cashappTag?: string | null;
    venmoHandle?: string | null;
  },
): Promise<UserProfile> {
  const existing = await getUserProfile(user);

  const displayName =
    input.displayName !== undefined
      ? input.displayName.trim().slice(0, 50)
      : existing.displayName;
  if (!displayName) {
    throw new Error("Display name cannot be empty");
  }

  const avatarUrl =
    input.avatarUrl !== undefined
      ? cleanAvatarUrl(input.avatarUrl)
      : existing.avatarUrl;
  const defaultCurrency =
    input.defaultCurrency !== undefined
      ? normalizeCurrency(input.defaultCurrency, existing.defaultCurrency)
      : existing.defaultCurrency;

  const etransferEmail =
    input.etransferEmail !== undefined
      ? cleanHandle(input.etransferEmail)
      : existing.paymentHandles.etransferEmail;
  const wealthsimpleHandle =
    input.wealthsimpleHandle !== undefined
      ? cleanHandle(input.wealthsimpleHandle, "$")
      : existing.paymentHandles.wealthsimpleHandle;
  const cashappTag =
    input.cashappTag !== undefined
      ? cleanHandle(input.cashappTag, "$")
      : existing.paymentHandles.cashappTag;
  const venmoHandle =
    input.venmoHandle !== undefined
      ? cleanHandle(input.venmoHandle, "@")
      : existing.paymentHandles.venmoHandle;

  await withTransaction(async (q) => {
    await q(
      `insert into user_profiles (
         user_id, display_name, avatar_url, default_currency,
         etransfer_email, wealthsimple_handle, cashapp_tag, venmo_handle, updated_at
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, now())
       on conflict (user_id) do update set
         display_name = excluded.display_name,
         avatar_url = excluded.avatar_url,
         default_currency = excluded.default_currency,
         etransfer_email = excluded.etransfer_email,
         wealthsimple_handle = excluded.wealthsimple_handle,
         cashapp_tag = excluded.cashapp_tag,
         venmo_handle = excluded.venmo_handle,
         updated_at = now()`,
      [
        user.id,
        displayName,
        avatarUrl,
        defaultCurrency,
        etransferEmail,
        wealthsimpleHandle,
        cashappTag,
        venmoHandle,
      ],
    );

    await q("update trip_members set name = $1 where user_id = $2", [
      displayName,
      user.id,
    ]);
  });

  return {
    userId: user.id,
    email: user.email,
    displayName,
    avatarUrl,
    defaultCurrency,
    paymentHandles: {
      etransferEmail,
      wealthsimpleHandle,
      cashappTag,
      venmoHandle,
    },
  };
}
