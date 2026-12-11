import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { eventsForPlaces, seasonalityForPlaces } from "@/modules/destination/seasons";
import { collectiblesByPlaceIds } from "@/modules/souvenir/queries";
import { buildTripNotes, type TripNotes } from "./notes";
import type { SavedTrip } from "./queries";

/** Elevation by city name within one country — the plan refers to cities by name. */
async function cityElevations(countrySlug: string) {
  const rows = await db.execute<{ name: string; elevationM: number | null }>(sql`
    SELECT ci.name, ci.elevation_m AS "elevationM"
    FROM cities ci JOIN countries c ON c.id = ci.country_id
    WHERE c.slug = ${countrySlug}
  `);
  return new Map(rows.map((r) => [r.name, r.elevationM]));
}

/** Loads what the notes need and builds them. Shared by the itinerary and the day view. */
export async function loadTripNotes(trip: SavedTrip): Promise<TripNotes> {
  const days = trip.plan.days ?? [];
  const placeIds = days.flatMap((d) => d.places.map((p) => p.id));
  const [elevations, seasons, events, collectibles] = await Promise.all([
    cityElevations(trip.countrySlug),
    seasonalityForPlaces(placeIds),
    eventsForPlaces(placeIds),
    collectiblesByPlaceIds(placeIds),
  ]);
  return buildTripNotes({
    days,
    elevations,
    origin: trip.plan.origin?.name ?? null,
    startDate: trip.startDate,
    bestMonths: new Map([...seasons].map(([id, s]) => [id, s.bestMonths])),
    events,
    collectibleCount: [...collectibles.values()].reduce((n, list) => n + list.length, 0),
  });
}
