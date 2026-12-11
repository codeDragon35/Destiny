import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import type { TripPlan } from "./planner";

export type SavedTrip = {
  id: string;
  slug: string;
  days: number;
  interests: string[];
  dietary: string | null;
  budget: number | null;
  plan: TripPlan;
  countryName: string;
  countrySlug: string;
  userId: string | null;
  /** Activities the traveller chose, so the itinerary can name them. */
  activityIds: string[] | null;
  /** Places the traveller chose, which is a superset of what the planner scheduled. */
  placeIds: string[] | null;
  /** Regions the trip's places sit in, so refinements keep the same scope. */
  regionSlugs: string[] | null;
  startDate: string | null;
};

export async function saveTrip(input: {
  countryId: string;
  slug: string;
  days: number;
  interests: string[];
  dietary: string | null;
  budget: number | null;
  plan: unknown;
  userId?: string | null;
  startDate?: string | null;
  placeIds?: string[];
  activityIds?: string[];
}) {
  await db.execute(sql`
    INSERT INTO trips (country_id, slug, days, interests, dietary, budget, plan, user_id, start_date, place_ids, activity_ids)
    VALUES (
      ${input.countryId},
      ${input.slug},
      ${input.days},
      ${sql`ARRAY[${sql.join(input.interests.map((i) => sql`${i}`), sql`, `)}]::trip_interest[]`},
      ${input.dietary},
      ${input.budget},
      ${JSON.stringify(input.plan)}::jsonb,
      ${input.userId ?? null},
      ${input.startDate ?? null}::date,
      ${
        input.placeIds && input.placeIds.length > 0
          ? sql`ARRAY[${sql.join(input.placeIds.map((id) => sql`${id}::uuid`), sql`, `)}]`
          : null
      },
      ${
        input.activityIds && input.activityIds.length > 0
          ? sql`ARRAY[${sql.join(input.activityIds.map((id) => sql`${id}::uuid`), sql`, `)}]`
          : null
      }
    )
  `);
}

export async function listTripsForUser(userId: string) {
  const rows = await db.execute<{
    slug: string;
    days: number;
    countryName: string;
    countryEmoji: string | null;
    createdAt: string;
    visited: number;
    collected: number;
  }>(sql`
    SELECT
      t.slug,
      t.days,
      c.name AS "countryName",
      c.emoji AS "countryEmoji",
      t.created_at AS "createdAt",
      COUNT(pr.place_id)::int AS visited,
      COUNT(pr.collectible_id)::int AS collected
    FROM trips t
    JOIN countries c ON c.id = t.country_id
    LEFT JOIN trip_progress pr ON pr.trip_id = t.id
    WHERE t.user_id = ${userId}
       OR EXISTS (SELECT 1 FROM trip_members m WHERE m.trip_id = t.id AND m.user_id = ${userId})
    GROUP BY t.id, c.name, c.emoji
    ORDER BY t.created_at DESC
  `);
  return [...rows];
}

export async function getTripBySlug(slug: string): Promise<SavedTrip | null> {
  const rows = await db.execute<SavedTrip>(sql`
    SELECT
      t.id, t.slug, t.days, t.interests, t.dietary, t.budget, t.plan,
      t.user_id AS "userId",
      t.activity_ids AS "activityIds",
      t.place_ids AS "placeIds",
      (
        SELECT ARRAY_AGG(DISTINCT r.slug)
        FROM places p
        JOIN cities ct ON ct.id = p.city_id
        JOIN regions r ON r.id = ct.region_id
        WHERE p.id = ANY(t.place_ids)
      ) AS "regionSlugs",
      t.start_date AS "startDate",
      c.name AS "countryName", c.slug AS "countrySlug"
    FROM trips t
    JOIN countries c ON c.id = t.country_id
    WHERE t.slug = ${slug}
    LIMIT 1
  `);
  return rows[0] ?? null;
}

/** Most recent unfinished trip for the "continue planning" card. */
export async function latestTripForUser(userId: string) {
  const rows = await db.execute<{
    slug: string;
    days: number;
    countryName: string;
    countrySlug: string;
    visited: number;
    totalPlaces: number;
  }>(sql`
    SELECT
      t.slug,
      t.days,
      c.name AS "countryName",
      c.slug AS "countrySlug",
      COUNT(pr.place_id)::int AS visited,
      COALESCE(jsonb_array_length(t.plan -> 'days'), 0)::int AS "totalPlaces"
    FROM trips t
    JOIN countries c ON c.id = t.country_id
    LEFT JOIN trip_progress pr ON pr.trip_id = t.id
    WHERE t.user_id = ${userId}
    GROUP BY t.id, c.name, c.slug
    ORDER BY t.created_at DESC
    LIMIT 1
  `);
  return rows[0] ?? null;
}

/** Stamp totals across every trip a user owns. */
export async function passportSummary(userId: string) {
  const rows = await db.execute<{ stamps: number; countries: number }>(sql`
    SELECT
      COUNT(pr.collectible_id)::int AS stamps,
      COUNT(DISTINCT t.country_id)::int AS countries
    FROM trips t
    LEFT JOIN trip_progress pr ON pr.trip_id = t.id
    WHERE t.user_id = ${userId}
  `);
  return rows[0] ?? { stamps: 0, countries: 0 };
}

/**
 * Regions actually covered by a trip's places, so the passport can title and
 * chapter itself by where the traveller really went rather than by country.
 */
export async function regionsForPlaces(placeIds: string[]) {
  if (placeIds.length === 0) return new Map<string, string>();

  const rows = await db.execute<{ placeId: string; regionName: string | null }>(sql`
    SELECT p.id AS "placeId", r.name AS "regionName"
    FROM places p
    JOIN cities ct ON ct.id = p.city_id
    LEFT JOIN regions r ON r.id = ct.region_id
    WHERE p.id IN (${sql.join(placeIds.map((id) => sql`${id}::uuid`), sql`, `)})
  `);

  const map = new Map<string, string>();
  for (const row of rows) {
    if (row.regionName) map.set(row.placeId, row.regionName);
  }
  return map;
}

/**
 * Every place the trip touches, whether or not the planner found a day for it,
 * with the city and region it sits in.
 *
 * The collect page asks "what did you see?", and a traveller can only answer
 * for places it lists. A full-day travel leg leaves its destination unscheduled,
 * so a plan-only list silently dropped Spiti Valley from a Spiti trip — the one
 * place the traveller went for.
 */
export async function tripPlaceOptions(placeIds: string[]) {
  type Row = {
    id: string;
    name: string;
    slug: string;
    kind: string;
    summary: string | null;
    lat: number;
    lng: number;
    visitMinutes: number | null;
    wikidataId: string | null;
    cityName: string;
    regionName: string | null;
  };
  if (placeIds.length === 0) return [] as Row[];

  const rows = await db.execute<Row>(sql`
    SELECT
      p.id, p.name, p.slug, p.kind, p.summary,
      ST_Y(p.location) AS lat,
      ST_X(p.location) AS lng,
      p.visit_minutes AS "visitMinutes",
      p.wikidata_id AS "wikidataId",
      c.name AS "cityName",
      r.name AS "regionName"
    FROM places p
    JOIN cities c ON c.id = p.city_id
    LEFT JOIN regions r ON r.id = c.region_id
    WHERE p.id IN (${sql.join(placeIds.map((id) => sql`${id}::uuid`), sql`, `)})
    ORDER BY c.name, p.name
  `);
  return [...rows];
}

/**
 * Region for a set of city names. A day spent entirely travelling has no places,
 * so a place-keyed lookup cannot name its region — the passport fell back to
 * "India · region" for a city it knew perfectly well.
 */
export async function regionsForCities(countryId: string, cityNames: string[]) {
  type Row = { cityName: string; regionName: string | null; regionKind: string | null };
  if (cityNames.length === 0) return new Map<string, Omit<Row, "cityName">>();

  const rows = await db.execute<Row>(sql`
    SELECT c.name AS "cityName", r.name AS "regionName", r.kind AS "regionKind"
    FROM cities c
    LEFT JOIN regions r ON r.id = c.region_id
    WHERE c.country_id = ${countryId}
      AND c.name IN (${sql.join(cityNames.map((n) => sql`${n}`), sql`, `)})
  `);

  return new Map(
    rows.map((r) => [r.cityName, { regionName: r.regionName, regionKind: r.regionKind }]),
  );
}

/**
 * Where each place sits: its region, the tier that region is ("state", "union
 * territory"), and its city. The passport needs all three to label a page —
 * `regionsForPlaces` returns only the name, which cannot say "Union territory".
 */
export async function placeLocations(placeIds: string[]) {
  type Row = {
    placeId: string;
    regionName: string | null;
    regionKind: string | null;
    cityName: string;
  };
  if (placeIds.length === 0) return new Map<string, Omit<Row, "placeId">>();

  const rows = await db.execute<Row>(sql`
    SELECT p.id AS "placeId",
           r.name AS "regionName",
           r.kind AS "regionKind",
           ct.name AS "cityName"
    FROM places p
    JOIN cities ct ON ct.id = p.city_id
    LEFT JOIN regions r ON r.id = ct.region_id
    WHERE p.id IN (${sql.join(placeIds.map((id) => sql`${id}::uuid`), sql`, `)})
  `);

  return new Map(
    rows.map((r) => [
      r.placeId,
      { regionName: r.regionName, regionKind: r.regionKind, cityName: r.cityName },
    ]),
  );
}

/** Attaches AI-written notes to a saved plan without touching anything else in it. */
export async function setTripNarrative(slug: string, narrative: unknown) {
  await db.execute(sql`
    UPDATE trips
    SET plan = jsonb_set(plan, '{narrative}', ${JSON.stringify(narrative)}::jsonb, true)
    WHERE slug = ${slug}
  `);
}
