import { notFound } from "next/navigation";
import { TripWorkspace } from "@/components/TripWorkspace";
import { getTripDetail } from "@/lib/trips-repo";

export const dynamic = "force-dynamic";

export default async function TripPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = await params;
  const trip = await getTripDetail(tripId);
  if (!trip) notFound();
  return <TripWorkspace initialTrip={trip} />;
}
