import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import type { CandidateInput } from "./rules";

export async function addCandidate(input: CandidateInput & {
  userId: string;
  countryId: string | null;
  tripId: string | null;
  imagePath: string | null;
}) {
  const location =
    input.lat !== null && input.lng !== null
      ? sql`ST_SetSRID(ST_MakePoint(${input.lng}, ${input.lat}), 4326)`
      : sql`NULL`;
  await db.execute(sql`
    INSERT INTO place_candidates (user_id, country_id, trip_id, name, note, collectible_hint, location, image_path)
    VALUES (${input.userId}, ${input.countryId}, ${input.tripId}, ${input.name}, ${input.note},
            ${input.collectibleHint}, ${location}, ${input.imagePath})
  `);
}

/** A traveller's own reports, so they can see what they sent. */
export async function listCandidatesForTrip(tripId: string, userId: string) {
  const rows = await db.execute<{ id: string; name: string; status: string }>(sql`
    SELECT id, name, status FROM place_candidates
    WHERE trip_id = ${tripId} AND user_id = ${userId}
    ORDER BY created_at DESC
  `);
  return [...rows];
}

export type CandidateCluster = {
  cluster: number | null;
  reports: number;
  /** Distinct travellers: corroboration means independent people, not one person twice. */
  reporters: number;
  names: string[];
  lat: number | null;
  lng: number | null;
  nearestPlace: string | null;
  nearestKm: number | null;
  ids: string[];
  images: string[];
  hints: string[];
};

/**
 * Pending reports grouped by distance (within ~300m), not by name — people
 * spell the same place many ways. Reports without coordinates each stand alone.
 * Ordered by how many independent travellers corroborate each.
 */
export async function pendingClusters(): Promise<CandidateCluster[]> {
  const rows = await db.execute<CandidateCluster>(sql`
    WITH c AS (
      SELECT *,
        CASE WHEN location IS NULL THEN NULL
             ELSE ST_ClusterDBSCAN(ST_Transform(location, 3857), eps := 300, minpoints := 1) OVER ()
        END AS cluster
      FROM place_candidates
      WHERE status = 'pending'
    ),
    g AS (
      SELECT
        cluster,
        COALESCE(cluster::text, id::text) AS grp,
        COUNT(*)::int AS reports,
        COUNT(DISTINCT user_id)::int AS reporters,
        array_agg(DISTINCT name) AS names,
        ST_Centroid(ST_Collect(location)) AS centre,
        array_agg(id::text) AS ids,
        array_remove(array_agg(image_path), NULL) AS images,
        array_remove(array_agg(collectible_hint), NULL) AS hints
      FROM c
      GROUP BY cluster, COALESCE(cluster::text, id::text)
    )
    SELECT
      g.cluster, g.reports, g.reporters, g.names, g.ids, g.images, g.hints,
      ST_Y(g.centre) AS lat, ST_X(g.centre) AS lng,
      n.name AS "nearestPlace",
      round((ST_Distance(g.centre::geography, n.location::geography) / 1000)::numeric, 1)::float AS "nearestKm"
    FROM g
    LEFT JOIN LATERAL (
      SELECT p.name, p.location FROM places p
      WHERE g.centre IS NOT NULL
      ORDER BY p.location <-> g.centre
      LIMIT 1
    ) n ON true
    ORDER BY g.reporters DESC, g.reports DESC
  `);
  return [...rows];
}

export async function setCandidateStatus(ids: string[], status: "promoted" | "rejected") {
  if (ids.length === 0) return;
  await db.execute(sql`
    UPDATE place_candidates SET status = ${status}
    WHERE id = ANY(${sql`ARRAY[${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)}]`})
  `);
}
