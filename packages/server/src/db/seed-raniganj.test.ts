import { UserRole } from "@hrp/shared";
import { describe, expect, it } from "vitest";
import { isFacilityRoleCompatible } from "../authz/scope.js";
import {
  PILOT_ACCOUNTS,
  PILOT_FACILITIES,
  PILOT_VILLAGES,
  databaseHost,
  villageCode,
} from "./seed-raniganj.js";

const SUPERVISORY_IDS = [
  "BHM_RANIGANJ_01",
  "HELPDESK_RANIGANJ_01",
  "HELPDESK_ARARIA_01",
  "DHS_ARARIA_01",
];

function levelFor(facilityCode: string): "HSC" | "BLOCK" | "DISTRICT" {
  if (facilityCode === "ARR_RANIGANJ") return "BLOCK";
  if (facilityCode === "ARARIA") return "DISTRICT";
  return "HSC";
}

describe("the seeded facility list", () => {
  it("has the eight sheet facilities with unique codes", () => {
    expect(PILOT_FACILITIES).toHaveLength(8);
    expect(new Set(PILOT_FACILITIES.map((facility) => facility.code)).size).toBe(8);
    expect(PILOT_FACILITIES.map((facility) => facility.code)).toContain("PACHIRA_KAJRA");
  });
});

describe("the seeded village list", () => {
  it("covers every HSC with the wards the spreadsheet lists", () => {
    const perHsc = new Map<string, number>();
    for (const village of PILOT_VILLAGES) {
      perHsc.set(village.hscCode, (perHsc.get(village.hscCode) ?? 0) + 1);
    }

    expect(Object.fromEntries(perHsc)).toEqual({
      GHARBANDHA: 7,
      MOHNI: 8,
      MOHNI_HARPUR: 5,
      KUMHRA_NANDANPUR: 2,
      KAMALPUR_HANSHA: 8,
      PACHIRA_KAJRA: 6,
      DUMARIYA_HASANPUR: 8,
      JAGTA_KHARSAHI: 3,
    });
    expect(PILOT_VILLAGES).toHaveLength(47);
  });

  it("hangs every village off a real HSC", () => {
    const hscCodes = new Set(PILOT_FACILITIES.map((facility) => facility.code));

    for (const village of PILOT_VILLAGES) {
      expect(hscCodes, `${village.name} points at a seeded HSC`).toContain(village.hscCode);
    }
  });

  it("has unique names and unique facility codes", () => {
    const names = PILOT_VILLAGES.map((village) => village.name);
    const codes = PILOT_VILLAGES.map((village) => villageCode(village.name));

    expect(new Set(names).size).toBe(names.length);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).not.toContain("GHARBANDHA");
  });

  it("normalises a display name into a facility code", () => {
    expect(villageCode("Gharbandha Ward No 03")).toBe("GHARBANDHA_WARD_NO_03");
    expect(villageCode("  Nandanpur ")).toBe("NANDANPUR");
  });
});

describe("PILOT_ACCOUNTS", () => {
  it("creates 21 accounts: 9 ANMs, 8 CHOs and 4 supervisors", () => {
    expect(PILOT_ACCOUNTS).toHaveLength(21);
    expect(PILOT_ACCOUNTS.filter((account) => account.role === "ANM")).toHaveLength(9);
    expect(PILOT_ACCOUNTS.filter((account) => account.role === "CHO")).toHaveLength(8);
    expect(
      PILOT_ACCOUNTS.filter((account) =>
        ["BHM", "HRP_HELPDESK_BLOCK", "HRP_HELPDESK_DISTRICT", "DHS"].includes(account.role)
      )
    ).toHaveLength(4);
  });

  it("uses employee IDs that the login route accepts", () => {
    expect(new Set(PILOT_ACCOUNTS.map((account) => account.employeeId)).size).toBe(21);

    for (const account of PILOT_ACCOUNTS) {
      if (account.role === "ANM" || account.role === "CHO") {
        expect(account.employeeId).toMatch(/^AR_[A-Z0-9_]+_0[12]$/);
      } else {
        expect(account.employeeId).toMatch(/^[A-Z_]+_0[1-9]$/);
      }
    }
  });

  it("posts every field role to a facility that accepts that role", () => {
    for (const account of PILOT_ACCOUNTS) {
      if (account.role !== "ANM" && account.role !== "CHO") continue;

      const facility = PILOT_FACILITIES.find((row) => row.code === account.facilityCode);
      expect(facility, `${account.employeeId} points at a real facility`).toBeDefined();

      const role = UserRole.parse(account.role);
      expect(
        isFacilityRoleCompatible(role, levelFor(account.facilityCode)),
        `${account.employeeId} (${account.role}) at ${levelFor(account.facilityCode)}`
      ).toBe(true);
    }
  });

  it("posts each supervisor to its block or district node", () => {
    expect(
      PILOT_ACCOUNTS.filter((account) => SUPERVISORY_IDS.includes(account.employeeId)).map(
        (account) => [account.employeeId, account.role, account.facilityCode]
      )
    ).toEqual([
      ["BHM_RANIGANJ_01", "BHM", "ARR_RANIGANJ"],
      ["HELPDESK_RANIGANJ_01", "HRP_HELPDESK_BLOCK", "ARR_RANIGANJ"],
      ["HELPDESK_ARARIA_01", "HRP_HELPDESK_DISTRICT", "ARARIA"],
      ["DHS_ARARIA_01", "DHS", "ARARIA"],
    ]);
  });

  it("puts both Pachira ANMs on the same facility", () => {
    const pachiraAnms = PILOT_ACCOUNTS.filter(
      (account) => account.role === "ANM" && account.facilityCode === "PACHIRA_KAJRA"
    );

    expect(pachiraAnms.map((account) => account.name).sort()).toEqual([
      "ANSHU BHARTI",
      "SIMA KUMARI",
    ]);
    expect(pachiraAnms.map((account) => account.employeeId).sort()).toEqual([
      "AR_PACHIRA_KAJRA_01",
      "AR_PACHIRA_KAJRA_02",
    ]);
  });

  it("gives every account a phone number", () => {
    for (const account of PILOT_ACCOUNTS) {
      expect(account.phone, account.employeeId).toMatch(/^\d{10}$/);
    }
  });
});

describe("databaseHost", () => {
  it("prints the host without the credentials", () => {
    const host = databaseHost({
      DATABASE_URL: "postgresql://hrp:supersecret@db.example.com:5432/hrp",
    });

    expect(host).toBe("db.example.com:5432");
    expect(host).not.toContain("supersecret");
  });

  it("reports a missing or unparseable URL", () => {
    expect(databaseHost({})).toBe("DATABASE_URL is not set");
    expect(databaseHost({ DATABASE_URL: "not a url" })).toBe("unparseable DATABASE_URL");
  });
});
