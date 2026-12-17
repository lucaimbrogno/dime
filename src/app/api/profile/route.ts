import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { getUserProfile, saveUserProfile } from "@/lib/profile-repo";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAccess({ requireAccount: true });
  if (!auth.ok) return auth.response;
  if (!auth.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  try {
    const profile = await getUserProfile(auth.user);
    return NextResponse.json(
      { profile },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("GET /api/profile failed:", error);
    return NextResponse.json(
      { error: "Failed to load profile" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiAccess({ requireAccount: true });
  if (!auth.ok) return auth.response;
  if (!auth.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      displayName?: string;
      avatarUrl?: string | null;
      defaultCurrency?: string;
      etransferEmail?: string | null;
      wealthsimpleHandle?: string | null;
      cashappTag?: string | null;
      venmoHandle?: string | null;
    };

    const profile = await saveUserProfile(auth.user, body);
    return NextResponse.json(
      { profile },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
