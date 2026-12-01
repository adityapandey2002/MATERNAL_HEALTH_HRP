import { randomUUID } from "node:crypto";
import type { Kysely } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  getIntegrationDb,
  resetIntegrationDb,
  startIntegrationDb,
  stopIntegrationDb,
} from "../test/integration-db.js";
import type { DB } from "./types.js";

// The pilot modules import `db/client.js`, which reads DATABASE_URL at import
// time, so they are loaded only after the container is up (same pattern as the
// other integration tests).
type PilotSeedModule = typeof import("./seed-raniganj.js");
type VillageSeedModule = typeof import("./seed-villages.js");

let db: Kysely<DB>;
let seedPilotVillages: VillageSeedModule["seedPilotVillages"];
let seedRaniganj: PilotSeedModule["seedRaniganj"];
let pilotAccounts: PilotSeedModule["PILOT_ACCOUNTS"];
let pilotFacilities: PilotSeedModule["PILOT_FACILITIES"];
let pilotVillages: PilotSeedModule["PILOT_VILLAGES"];
let villageCode: PilotSeedModule["villageCode"];

const BLOCK_PATH = "BIHAR.ARARIA.ARR_RANIGANJ";

async function seedPilotHierarchy(): Promise<void> {
  const stateId = randomUUID();
  const districtId = randomUUID();
  const blockId = randomUUID();

  await db
    .insertInto("facilities")
    .values([
      {
        id: stateId,
        code: "BIHAR",
        name: "Bihar",
        level: "STATE",
        parent_id: null,
        path: "BIHAR",
        state: "Bihar",
        district: "",
        block: "",
      },
      {
        id: districtId,
        code: "ARARIA",
        name: "Araria",
        level: "DISTRICT",
        parent_id: stateId,
        path: "BIHAR.ARARIA",
        state: "Bihar",
        district: "Araria",
        block: "",
      },
      {
        id: blockId,
        code: "ARR_RANIGANJ",
        name: "Raniganj",
        level: "BLOCK",
        parent_id: districtId,
        path: BLOCK_PATH,
        state: "Bihar",
        district: "Araria",
        block: "Raniganj",
      },
      ...pilotFacilities.map((facility) => ({
        id: randomUUID(),
        code: facility.code,
        name: facility.name,
        level: "HSC",
        parent_id: blockId,
        path: `${BLOCK_PATH}.${facility.code}`,
        state: "Bihar",
        district: "Araria",
        block: "Raniganj",
      })),
    ])
    .execute();
}

beforeAll(async () => {
  db = (await startIntegrationDb()).db;
  const pilotModule = await import("./seed-raniganj.js");
  const villageModule = await import("./seed-villages.js");
  pilotFacilities = pilotModule.PILOT_FACILITIES;
  pilotVillages = pilotModule.PILOT_VILLAGES;
  pilotAccounts = pilotModule.PILOT_ACCOUNTS;
  villageCode = pilotModule.villageCode;
  seedRaniganj = pilotModule.seedRaniganj;
  seedPilotVillages = villageModule.seedPilotVillages;
});

beforeEach(async () => {
  await resetIntegrationDb();
  await seedPilotHierarchy();
});

afterAll(async () => {
  await stopIntegrationDb();
});

describe("seedPilotVillages", () => {
  it("inserts every spreadsheet village under its own HSC", async () => {
    const result = await seedPilotVillages();

    expect(result).toEqual({ inserted: pilotVillages.length, existing: 0 });

    const villages = await db
      .selectFrom("facilities")
      .selectAll()
      .where("level", "=", "VILLAGE")
      .execute();
    expect(villages).toHaveLength(pilotVillages.length);

    const hscs = await db
      .selectFrom("facilities")
      .select(["id", "code", "path"])
      .where("level", "=", "HSC")
      .execute();
    const hscByCode = new Map(hscs.map((hsc) => [hsc.code, hsc]));

    for (const village of pilotVillages) {
      const code = villageCode(village.name);
      const row = villages.find((candidate) => candidate.code === code);
      const hsc = hscByCode.get(village.hscCode);
      expect(row, `${code} was inserted`).toBeDefined();
      expect(row?.name).toBe(village.name);
      expect(row?.parent_id).toBe(hsc?.id);
      expect(row?.path).toBe(`${hsc?.path}.${code}`);
      expect(row?.state).toBe("Bihar");
      expect(row?.district).toBe("Araria");
      expect(row?.block).toBe("Raniganj");
    }
  });

  it("keeps a used database untouched on a second run", async () => {
    await seedPilotVillages();
    const before = await db
      .selectFrom("facilities")
      .select(["id", "code"])
      .where("level", "=", "VILLAGE")
      .execute();

    // A row the top-up must never touch: an unrelated facility in the block.
    await db
      .insertInto("facilities")
      .values({
        id: randomUUID(),
        code: "CHC_RANIGANJ",
        name: "CHC Raniganj",
        level: "CHC",
        parent_id: null,
        path: `${BLOCK_PATH}.CHC_RANIGANJ`,
        state: "Bihar",
        district: "Araria",
        block: "Raniganj",
      })
      .execute();

    const result = await seedPilotVillages();

    expect(result).toEqual({ inserted: 0, existing: pilotVillages.length });
    const after = await db
      .selectFrom("facilities")
      .select(["id", "code"])
      .where("level", "=", "VILLAGE")
      .orderBy("code")
      .execute();
    expect(after).toEqual([...before].sort((a, b) => a.code.localeCompare(b.code)));

    const chc = await db
      .selectFrom("facilities")
      .select("code")
      .where("code", "=", "CHC_RANIGANJ")
      .executeTakeFirst();
    expect(chc?.code).toBe("CHC_RANIGANJ");
  });

  it("refuses to guess when the HSC is missing", async () => {
    await db.deleteFrom("facilities").where("code", "=", "GHARBANDHA").execute();

    await expect(seedPilotVillages()).rejects.toThrow(
      "No HSC GHARBANDHA in this database. Run db:seed:raniganj first."
    );

    const villages = await db
      .selectFrom("facilities")
      .select("code")
      .where("level", "=", "VILLAGE")
      .execute();
    expect(villages).toHaveLength(0);
  });
});

describe("seedRaniganj", () => {
  it("writes the villages/wards as part of the full pilot seed", async () => {
    await seedRaniganj();

    const facilities = await db
      .selectFrom("facilities")
      .select(["code", "level", "path"])
      .execute();
    const villages = facilities.filter((row) => row.level === "VILLAGE");
    expect(villages).toHaveLength(pilotVillages.length);
    expect(facilities.filter((row) => row.level === "HSC")).toHaveLength(pilotFacilities.length);

    const users = await db.selectFrom("users").select("employee_id").execute();
    expect(users).toHaveLength(pilotAccounts.length);

    const ward = villages.find((row) => row.code === "GHARBANDHA_WARD_NO_04");
    expect(ward?.path).toBe("BIHAR.ARARIA.ARR_RANIGANJ.GHARBANDHA.GHARBANDHA_WARD_NO_04");

    // On a freshly seeded database the top-up has nothing left to do.
    await expect(seedPilotVillages()).resolves.toEqual({
      inserted: 0,
      existing: pilotVillages.length,
    });
  });
});
