import bcrypt from "bcryptjs";
import { db } from "./client.js";
import { facilityPathFor } from "./facility-path.js";
import { resetDatabase } from "./reset.js";
import { assertSeedAllowed } from "./seed-guard.js";
import type { DbUserRole } from "./types.js";

// Araria pilot dataset, generated from ANM_RANIGANJ.xlsx (Raniganj block).
//
// 8 HSC/HWC facilities, 9 ANMs (two share PACHIRA (KAJRA)), one CHO per
// facility, and the four block/district supervisory accounts.
//
// This seed replaces whatever is in the target database. It is guarded by
// `assertSeedAllowed`, so a production run needs ALLOW_PRODUCTION_SEED=true.

const DEFAULT_PASSWORD = "Araria@2026";
const LANGUAGE = "hi";

interface PilotFacility {
  /** Stable code used in `facilities.code` and the employee ID. */
  code: string;
  /** Display name shown in the app. */
  name: string;
}

export const PILOT_FACILITIES: readonly PilotFacility[] = [
  { code: "GHARBANDHA", name: "Gharbandha" },
  { code: "MOHNI", name: "Mohni" },
  { code: "MOHNI_HARPUR", name: "Mohni (Harpur)" },
  { code: "KUMHRA_NANDANPUR", name: "Kumhra (Nandanpur)" },
  { code: "KAMALPUR_HANSHA", name: "Kamalpur (Hansha)" },
  { code: "PACHIRA_KAJRA", name: "Pachira (Kajra)" },
  { code: "DUMARIYA_HASANPUR", name: "Dumariya (Hasanpur)" },
  { code: "JAGTA_KHARSAHI", name: "Jagta (Kharsahi)" },
] as const;

export interface PilotAccount {
  employeeId: string;
  name: string;
  phone: string;
  email?: string;
  role: DbUserRole;
  /** Facility code: one of PILOT_FACILITIES, or the block/district code. */
  facilityCode: string;
}

/**
 * The account list is the single source of truth for the seed and the runbook.
 * Names and phone numbers come from the official ANM roster in the spreadsheet;
 * CHO phone numbers are synthetic placeholders because the sheet lists no CHOs.
 */
export const PILOT_ACCOUNTS: readonly PilotAccount[] = [
  // --- ANMs: one per facility, two at Pachira (Kajra) -----------------------
  {
    employeeId: "AR_GHARBANDHA_01",
    name: "PUJA KUMARI",
    phone: "8540973073",
    role: "ANM",
    facilityCode: "GHARBANDHA",
  },
  {
    employeeId: "AR_MOHNI_01",
    name: "REKHA KUMARI",
    phone: "8210697726",
    role: "ANM",
    facilityCode: "MOHNI",
  },
  {
    employeeId: "AR_MOHNI_HARPUR_01",
    name: "SHARMILA KUMARI",
    phone: "8544444987",
    role: "ANM",
    facilityCode: "MOHNI_HARPUR",
  },
  {
    employeeId: "AR_KUMHRA_NANDANPUR_01",
    name: "MONIKA KUMARI",
    phone: "9123117665",
    role: "ANM",
    facilityCode: "KUMHRA_NANDANPUR",
  },
  {
    employeeId: "AR_KAMALPUR_HANSHA_01",
    name: "RANI KUMARI",
    phone: "6200353507",
    role: "ANM",
    facilityCode: "KAMALPUR_HANSHA",
  },
  {
    employeeId: "AR_PACHIRA_KAJRA_01",
    name: "SIMA KUMARI",
    phone: "7631381401",
    role: "ANM",
    facilityCode: "PACHIRA_KAJRA",
  },
  {
    employeeId: "AR_PACHIRA_KAJRA_02",
    name: "ANSHU BHARTI",
    phone: "9570340178",
    role: "ANM",
    facilityCode: "PACHIRA_KAJRA",
  },
  {
    employeeId: "AR_DUMARIYA_HASANPUR_01",
    name: "MANISHA KUMARI",
    phone: "6206782658",
    role: "ANM",
    facilityCode: "DUMARIYA_HASANPUR",
  },
  {
    employeeId: "AR_JAGTA_KHARSAHI_01",
    name: "SANGITA KUMARI",
    phone: "9771355139",
    role: "ANM",
    facilityCode: "JAGTA_KHARSAHI",
  },

  // --- CHOs: one per facility ---------------------------------------------
  {
    employeeId: "AR_GHARBANDHA_CHO_01",
    name: "CHO Gharbandha",
    phone: "9100000001",
    role: "CHO",
    facilityCode: "GHARBANDHA",
  },
  {
    employeeId: "AR_MOHNI_CHO_01",
    name: "CHO Mohni",
    phone: "9100000002",
    role: "CHO",
    facilityCode: "MOHNI",
  },
  {
    employeeId: "AR_MOHNI_HARPUR_CHO_01",
    name: "CHO Mohni (Harpur)",
    phone: "9100000003",
    role: "CHO",
    facilityCode: "MOHNI_HARPUR",
  },
  {
    employeeId: "AR_KUMHRA_NANDANPUR_CHO_01",
    name: "CHO Kumhra (Nandanpur)",
    phone: "9100000004",
    role: "CHO",
    facilityCode: "KUMHRA_NANDANPUR",
  },
  {
    employeeId: "AR_KAMALPUR_HANSHA_CHO_01",
    name: "CHO Kamalpur (Hansha)",
    phone: "9100000005",
    role: "CHO",
    facilityCode: "KAMALPUR_HANSHA",
  },
  {
    employeeId: "AR_PACHIRA_KAJRA_CHO_01",
    name: "CHO Pachira (Kajra)",
    phone: "9100000006",
    role: "CHO",
    facilityCode: "PACHIRA_KAJRA",
  },
  {
    employeeId: "AR_DUMARIYA_HASANPUR_CHO_01",
    name: "CHO Dumariya (Hasanpur)",
    phone: "9100000007",
    role: "CHO",
    facilityCode: "DUMARIYA_HASANPUR",
  },
  {
    employeeId: "AR_JAGTA_KHARSAHI_CHO_01",
    name: "CHO Jagta (Kharsahi)",
    phone: "9100000008",
    role: "CHO",
    facilityCode: "JAGTA_KHARSAHI",
  },

  // --- Block and district supervision --------------------------------------
  {
    employeeId: "BHM_RANIGANJ_01",
    name: "BHM Raniganj",
    phone: "9000000002",
    role: "BHM",
    facilityCode: "ARR_RANIGANJ",
  },
  {
    employeeId: "HELPDESK_RANIGANJ_01",
    name: "Helpdesk Block Raniganj",
    phone: "9000000003",
    email: "helpdesk.raniganj@araria.gov.in",
    role: "HRP_HELPDESK_BLOCK",
    facilityCode: "ARR_RANIGANJ",
  },
  {
    employeeId: "HELPDESK_ARARIA_01",
    name: "Helpdesk District Araria",
    phone: "9000000004",
    email: "helpdesk.araria@araria.gov.in",
    role: "HRP_HELPDESK_DISTRICT",
    facilityCode: "ARARIA",
  },
  {
    employeeId: "DHS_ARARIA_01",
    name: "DHS Araria",
    phone: "9000000005",
    role: "DHS",
    facilityCode: "ARARIA",
  },
] as const;

/**
 * Host of the configured database, for the pre-delete log line. Never returns
 * credentials, because a runbook transcript must be safe to paste.
 */
export function databaseHost(env: Record<string, string | undefined>): string {
  const url = env.DATABASE_URL;
  if (!url) return "DATABASE_URL is not set";
  try {
    return new URL(url).host || "unknown host";
  } catch {
    return "unparseable DATABASE_URL";
  }
}

export async function seedRaniganj() {
  assertSeedAllowed(process.env);

  console.log(`Seeding the Araria pilot dataset into ${databaseHost(process.env)}`);
  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);

  await resetDatabase();

  const facilityIds = new Map<string, string>();
  const facilityPaths = new Map<string, string>();

  const insertFacility = async (
    code: string,
    name: string,
    level: "STATE" | "DISTRICT" | "BLOCK" | "HSC",
    parentCode: string | null,
    district: string,
    block: string
  ) => {
    const path = facilityPathFor(
      parentCode ? (facilityPaths.get(parentCode) as string) : null,
      code
    );
    const inserted = await db
      .insertInto("facilities")
      .values({
        code,
        name,
        level,
        parent_id: parentCode ? (facilityIds.get(parentCode) as string) : null,
        path,
        state: "Bihar",
        district,
        block,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    facilityIds.set(code, inserted.id);
    facilityPaths.set(code, path);
  };

  await insertFacility("BIHAR", "Bihar", "STATE", null, "", "");
  await insertFacility("ARARIA", "Araria", "DISTRICT", "BIHAR", "Araria", "");
  await insertFacility("ARR_RANIGANJ", "Raniganj", "BLOCK", "ARARIA", "Araria", "Raniganj");

  for (const facility of PILOT_FACILITIES) {
    // Authorization scopes the block and district by this prefix, so the path
    // must be the full chain (BIHAR.ARARIA.ARR_RANIGANJ.<CODE>), never the code.
    await insertFacility(facility.code, facility.name, "HSC", "ARR_RANIGANJ", "Araria", "Raniganj");
  }

  const userValues = PILOT_ACCOUNTS.map((account) => {
    const facilityId = facilityIds.get(account.facilityCode);
    if (!facilityId) {
      throw new Error(`No seeded facility for account ${account.employeeId}`);
    }

    return {
      employee_id: account.employeeId,
      email: account.email ?? null,
      name: account.name,
      phone: account.phone,
      password_hash: passwordHash,
      role: account.role,
      facility_id: facilityId,
      language: LANGUAGE,
    };
  });

  await db.insertInto("users").values(userValues).execute();

  const anmCount = PILOT_ACCOUNTS.filter((account) => account.role === "ANM").length;
  const choCount = PILOT_ACCOUNTS.filter((account) => account.role === "CHO").length;

  console.log(
    `Seeded ${anmCount} ANMs, ${choCount} CHOs, ${PILOT_ACCOUNTS.length - anmCount - choCount} supervisory accounts, and ${PILOT_FACILITIES.length} HSCs.`
  );
  console.log(`Default password for all accounts: ${DEFAULT_PASSWORD}`);
  console.log("ANM and CHO employee IDs: AR_<HSC>_01 (ANM) and AR_<HSC>_CHO_01 (CHO)");
}

export async function seedPilot() {
  await seedRaniganj();
}

const isMain =
  process.argv[1] !== undefined &&
  (await import("node:path")).resolve(process.argv[1]) ===
    (await import("node:url")).fileURLToPath(import.meta.url);
if (isMain) {
  try {
    await seedRaniganj();
  } finally {
    await db.destroy();
  }
}
