import { LandingPage } from "@/components/LandingPage";
import { TripsDashboard } from "@/components/TripsDashboard";
import { getPageAccess } from "@/lib/api-auth";
import { getUserProfile } from "@/lib/profile-repo";
import { claimGuestTripsForUser, listDashboardData } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { authEnabled, user, guestTrips, access } = await getPageAccess();
  const hasGuestAccess = Object.keys(guestTrips).length > 0;

  if (authEnabled && !user && !hasGuestAccess) {
    return <LandingPage />;
  }

  if (user && hasGuestAccess) {
    await claimGuestTripsForUser(user, guestTrips).catch(() => undefined);
  }

  const [{ trips, friends }, profile] = await Promise.all([
    listDashboardData(authEnabled ? access : undefined),
    user ? getUserProfile(user) : Promise.resolve(null),
  ]);

  if (authEnabled && !user && trips.length === 0) {
    return <LandingPage />;
  }

  return (
    <TripsDashboard
      initialTrips={trips}
      initialFriends={friends}
      profile={profile}
      authEnabled={authEnabled}
    />
  );
}
