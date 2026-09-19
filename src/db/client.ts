import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString =
  process.env.DATABASE_URL ?? "postgresql://destiny:destiny@localhost:5433/destiny";

/**
 * One pool per process, cached on globalThis.
 *
 * Next.js re-evaluates modules on hot reload, so a plain `postgres(...)` at
 * module scope opens a fresh pool on every edit while the old ones linger —
 * a few dozen file saves exhaust Postgres's 100-connection default and every
 * page starts failing with "sorry, too many clients already". Caching it
 * survives the reload; only a full restart makes a new pool.
 */
const globalForDb = globalThis as unknown as {
  __destinyPg?: ReturnType<typeof postgres>;
};

const client =
  globalForDb.__destinyPg ??
  postgres(connectionString, {
    // Well inside Postgres's default 100, leaving room for psql and scripts.
    max: 10,
    // Return a connection to the server rather than holding it open forever.
    idle_timeout: 20,
    max_lifetime: 60 * 30,
  });

if (process.env.NODE_ENV !== "production") globalForDb.__destinyPg = client;

export const db = drizzle(client, { schema });
export { client };
