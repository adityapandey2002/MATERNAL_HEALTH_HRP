import type { Kysely } from "kysely";
import { db } from "./client.js";
import type { DB } from "./types.js";

/**
 * Tables in deletion order: every row that references another table goes
 * first, so a populated database can be cleared without a foreign-key error.
 *
 * Ordering rules this list encodes:
 * - `devices`, `field_level_lists`, `follow_ups` and `user_nodal_designations`
 *   hang off `users` or `patients` and must go before both.
 * - `referrals` and `visits` hang off `patients`.
 * - `facilities` is last, because users, patients, visits, referrals,
 *   alerts and duties all point at it.
 *
 * `schema_migrations` is deliberately absent: it records which migrations ran
 * and must survive a data reset.
 */
export const RESET_TABLES = [
  "devices",
  "field_level_lists",
  "follow_ups",
  "user_nodal_designations",
  "responsibilities",
  "sync_queue",
  "supervision_alerts",
  "referrals",
  "visits",
  "patients",
  "users",
  "facilities",
] as const satisfies readonly (keyof DB)[];

/**
 * Clears every pilot data table. Destructive by design; callers apply their own
 * guard (the seeds call `assertSeedAllowed`).
 *
 * Accepts a database so tests can pass a fake or a scratch connection; the
 * production client is the default.
 */
export async function resetDatabase(database: Kysely<DB> = db): Promise<void> {
  for (const table of RESET_TABLES) {
    await database.deleteFrom(table).execute();
  }
}
