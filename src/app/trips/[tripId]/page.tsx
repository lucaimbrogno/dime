import { notFound, redirect } from "next/navigation";
import { TripWorkspace } from "@/components/TripWorkspace";
import { getPageAccess } from "@/lib/api-auth";
import {
  claimGuestTripsForUser,
  getTripDetail,
  listMutualContacts,
} from "@/lib/trips-repo";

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

  if (user && Object.keys(guestTrips).length > 0) {
    await claimGuestTripsForUser(user, guestTrips).catch(() => undefined);
  }

  const [trip, mutuals] = await Promise.all([
    getTripDetail(tripId, authEnabled ? access : undefined),
    user ? listMutualContacts(user.id) : Promise.resolve([]),
  ]);
  if (!trip) notFound();

  return (
    <TripWorkspace
      initialTrip={trip}
      isGuest={authEnabled && !user}
      mutualContacts={mutuals}
    />
  );
}
