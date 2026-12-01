import { db } from "./client.js";
import { facilityPathFor } from "./facility-path.js";
import { PILOT_VILLAGES, villageCode } from "./seed-raniganj.js";

export interface VillageSeedResult {
  /** Village rows written by this run. */
  inserted: number;
  /** Village rows that were already present and left untouched. */
  existing: number;
}

/**
 * Adds the spreadsheet's villages/wards to a database that is already in use.
 *
 * `seedRaniganj` writes them too, but that seed resets every table. A pilot
 * database with live patients therefore needs this non-destructive top-up: it
 * inserts only the village facilities that are missing and never updates or
 * deletes anything.
 */
export async function seedPilotVillages(): Promise<VillageSeedResult> {
  const hscCodes = [...new Set(PILOT_VILLAGES.map((village) => village.hscCode))];

  const hscRows = await db
    .selectFrom("facilities")
    .select(["id", "code", "path", "state", "district", "block"])
    .where("code", "in", hscCodes)
    .where("level", "=", "HSC")
    .execute();

  const hscByCode = new Map(hscRows.map((row) => [row.code, row]));
  for (const hscCode of hscCodes) {
    if (!hscByCode.has(hscCode)) {
      throw new Error(`No HSC ${hscCode} in this database. Run db:seed:raniganj first.`);
    }
  }

  const codes = PILOT_VILLAGES.map((village) => villageCode(village.name));
  const present = await db
    .selectFrom("facilities")
    .select("code")
    .where("code", "in", codes)
    .execute();
  const presentCodes = new Set(present.map((row) => row.code));

  const rows: Array<{
    code: string;
    name: string;
    level: "VILLAGE";
    parent_id: string;
    path: string;
    state: string;
    district: string;
    block: string;
  }> = [];
  for (const village of PILOT_VILLAGES) {
    const code = villageCode(village.name);
    if (presentCodes.has(code)) continue;

    const hsc = hscByCode.get(village.hscCode);
    if (!hsc) {
      throw new Error(`No HSC ${village.hscCode} in this database. Run db:seed:raniganj first.`);
    }

    rows.push({
      code,
      name: village.name,
      level: "VILLAGE",
      parent_id: hsc.id,
      // Villages are scoped by the same dotted chain as every other facility,
      // so the block BHM and the district DHS see their patients.
      path: facilityPathFor(hsc.path, code),
      state: hsc.state,
      district: hsc.district,
      block: hsc.block,
    });
  }

  if (rows.length > 0) {
    await db.insertInto("facilities").values(rows).execute();
  }

  return { inserted: rows.length, existing: presentCodes.size };
}

const isMain =
  process.argv[1] !== undefined &&
  (await import("node:path")).resolve(process.argv[1]) ===
    (await import("node:url")).fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const result = await seedPilotVillages();
    console.log(`Villages/wards: inserted ${result.inserted}, already present ${result.existing}.`);
  } finally {
    await db.destroy();
  }
}
