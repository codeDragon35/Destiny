import { randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";

export async function isTripMember(tripId: string, userId: string) {
  const rows = await db.execute(sql`
    SELECT 1 FROM trip_members WHERE trip_id = ${tripId} AND user_id = ${userId}
  `);
  return rows.length > 0;
}

export async function listTripMembers(tripId: string) {
  const rows = await db.execute<{ userId: string; email: string; image: string | null }>(sql`
    SELECT u.id AS "userId", u.email, u.image
    FROM trip_members m JOIN users u ON u.id = m."user_id"
    WHERE m.trip_id = ${tripId}
    ORDER BY m.joined_at
  `);
  return [...rows];
}

export async function getInviteToken(tripId: string) {
  const rows = await db.execute<{ token: string | null }>(sql`
    SELECT invite_token AS token FROM trips WHERE id = ${tripId}
  `);
  return rows[0]?.token ?? null;
}

/** A fresh secret; the old link stops working immediately. */
export async function rotateInviteToken(tripId: string) {
  const token = randomBytes(18).toString("base64url");
  await db.execute(sql`UPDATE trips SET invite_token = ${token} WHERE id = ${tripId}`);
  return token;
}

export async function disableInvites(tripId: string) {
  await db.execute(sql`UPDATE trips SET invite_token = NULL WHERE id = ${tripId}`);
}

export async function removeTripMember(tripId: string, userId: string) {
  await db.execute(sql`DELETE FROM trip_members WHERE trip_id = ${tripId} AND user_id = ${userId}`);
}

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Joins a trip by its invite token. Only owned trips take members — an unowned
 * trip is already editable by anyone with its link — and the owner never joins
 * their own trip.
 */
export async function joinTrip(
  trip: { id: string; userId: string | null },
  userId: string,
  token: string,
): Promise<"joined" | "invalid" | "owner" | "unowned"> {
  if (trip.userId === null) return "unowned";
  if (trip.userId === userId) return "owner";
  const current = await getInviteToken(trip.id);
  if (!current || !token || !sameSecret(current, token)) return "invalid";
  await db.execute(sql`
    INSERT INTO trip_members (trip_id, user_id) VALUES (${trip.id}, ${userId})
    ON CONFLICT (trip_id, user_id) DO NOTHING
  `);
  return "joined";
}
