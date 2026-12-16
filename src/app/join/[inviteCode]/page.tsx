import Link from "next/link";
import { redirect } from "next/navigation";
import { JoinTripCard } from "@/components/JoinTripCard";
import { getPageAccess } from "@/lib/api-auth";
import { getTripInvitePreview } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export default async function JoinTripPage({
  params,
}: {
  params: Promise<{ inviteCode: string }>;
}) {
  const { inviteCode } = await params;
  const { authEnabled, user, access } = await getPageAccess();

  const preview = await getTripInvitePreview(
    inviteCode,
    authEnabled ? access : undefined,
  );

  if (!preview) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-4">
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            Invite link not found
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            This invite link may have expired or the trip was deleted.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2.5 transition"
          >
            Back to Dime
          </Link>
        </div>
      </div>
    );
  }

  if (preview.alreadyJoined) {
    redirect(`/trips/${preview.tripId}`);
  }

  return (
    <JoinTripCard
      inviteCode={inviteCode}
      preview={preview}
      defaultName={user?.name ?? ""}
      isSignedIn={Boolean(user)}
      authEnabled={authEnabled}
    />
  );
}
