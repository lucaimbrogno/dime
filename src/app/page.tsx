import { TripsDashboard } from "@/components/TripsDashboard";
import { listTrips } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const trips = await listTrips();
  return <TripsDashboard initialTrips={trips} />;
}
