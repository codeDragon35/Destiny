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

export type NearbyIdea = { name: string; kind: string; cityName: string; km: number };

/**
 * Seeded places within a day trip (60 km) of each free-day city that the
 * traveller did not pick, nearest first — suggestions for a free day, not
 * additions to the plan.
 */
export async function ideasForFreeDays(
  countrySlug: string,
  cityNames: string[],
  excludePlaceIds: string[],
): Promise<Map<string, NearbyIdea[]>> {
  const ideas = new Map<string, NearbyIdea[]>();
  if (cityNames.length === 0) return ideas;
  const exclude = excludePlaceIds.length
    ? sql`AND NOT (p.id = ANY(${sql`ARRAY[${sql.join(excludePlaceIds.map((id) => sql`${id}::uuid`), sql`, `)}]`}))`
    : sql``;
  const rows = await db.execute<NearbyIdea & { forCity: string }>(sql`
    SELECT * FROM (
      SELECT
        base.name AS "forCity",
        p.name,
        p.kind,
        pc.name AS "cityName",
        round((ST_Distance(p.location::geography, base.location::geography) / 1000)::numeric)::int AS km,
        row_number() OVER (
          PARTITION BY base.id
          ORDER BY ST_Distance(p.location::geography, base.location::geography)
        ) AS n
      FROM cities base
      JOIN countries c ON c.id = base.country_id AND c.slug = ${countrySlug}
      JOIN places p ON ST_DWithin(p.location::geography, base.location::geography, 60000)
      JOIN cities pc ON pc.id = p.city_id
      WHERE base.name = ANY(${sql`ARRAY[${sql.join(cityNames.map((n) => sql`${n}`), sql`, `)}]::text[]`})
        ${exclude}
    ) ranked
    WHERE n <= 4
  `);
  for (const r of rows) {
    ideas.set(r.forCity, [...(ideas.get(r.forCity) ?? []), { name: r.name, kind: r.kind, cityName: r.cityName, km: r.km }]);
  }
  return ideas;
}
