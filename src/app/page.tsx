import { redirect } from "next/navigation";
import { TripsDashboard } from "@/components/TripsDashboard";
import { getPageAccess } from "@/lib/api-auth";
import { listTrips } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { authEnabled, user, guestTrips, access } = await getPageAccess();
  const hasGuestAccess = Object.keys(guestTrips).length > 0;

  if (authEnabled && !user && !hasGuestAccess) {
    redirect("/login");
  }

  const trips = await listTrips(authEnabled ? access : undefined);

  if (authEnabled && !user && trips.length === 0) {
    redirect("/login");
  }

  return (
    <TripsDashboard
      initialTrips={trips}
      user={user}
      authEnabled={authEnabled}
    />
  );
}
