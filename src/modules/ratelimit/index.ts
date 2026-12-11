import "server-only";
import { headers } from "next/headers";
import { auth } from "@/auth";
import { cacheIncr } from "@/modules/media/cache";
import { MemoryWindow } from "./window";

const memory = new MemoryWindow();

/** Named limits, so every caller of the same action shares one budget. */
export const LIMITS = {
  /** Each call costs money; a person describes a trip a few times, not hundreds. */
  aiInterpret: { max: 10, windowSeconds: 60 * 60 },
  upload: { max: 60, windowSeconds: 60 * 60 },
  write: { max: 120, windowSeconds: 60 },
  planTrip: { max: 30, windowSeconds: 60 * 60 },
} as const;

/** Signed-in users by id; everyone else by client address. */
async function callerKey() {
  const session = await auth();
  if (session?.user?.id) return `u:${session.user.id}`;
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  return `ip:${ip}`;
}

/**
 * True when the caller may proceed. Counts in Redis when it is up (shared
 * across instances), otherwise in this process.
 */
export async function allow(name: keyof typeof LIMITS): Promise<boolean> {
  const { max, windowSeconds } = LIMITS[name];
  const key = `rl:${name}:${await callerKey()}`;
  const count =
    (await cacheIncr(key, windowSeconds)) ?? memory.hit(key, windowSeconds * 1000);
  return count <= max;
}
