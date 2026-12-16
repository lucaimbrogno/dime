import { notFound, redirect } from "next/navigation";
import { TripWorkspace } from "@/components/TripWorkspace";
import { getPageAccess } from "@/lib/api-auth";
import { getTripDetail } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export default async function TripPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = await params;
  const { authEnabled, user, guestTrips, access } = await getPageAccess();
  const hasGuestAccess = Boolean(guestTrips[tripId]);

  if (authEnabled && !user && !hasGuestAccess) {
    redirect(`/login?next=${encodeURIComponent(`/trips/${tripId}`)}`);
  }

  const trip = await getTripDetail(tripId, authEnabled ? access : undefined);
  if (!trip) notFound();

  return (
    <TripWorkspace
      initialTrip={trip}
      isGuest={authEnabled && !user}
    />
  );
}
