import { describe, expect, it, vi } from "vitest";
import { db } from "./client.js";
import { RESET_TABLES, resetDatabase } from "./reset.js";

function indexOf(table: string): number {
  return (RESET_TABLES as readonly string[]).indexOf(table);
}

describe("RESET_TABLES", () => {
  it("deletes children before the rows they reference", () => {
    expect(indexOf("follow_ups")).toBeLessThan(indexOf("patients"));
    expect(indexOf("follow_ups")).toBeLessThan(indexOf("users"));
    expect(indexOf("devices")).toBeLessThan(indexOf("users"));
    expect(indexOf("field_level_lists")).toBeLessThan(indexOf("facilities"));
    expect(indexOf("user_nodal_designations")).toBeLessThan(indexOf("users"));
    expect(indexOf("referrals")).toBeLessThan(indexOf("patients"));
    expect(indexOf("visits")).toBeLessThan(indexOf("patients"));
  });

  it("clears facilities last and keeps the migration ledger", () => {
    expect(indexOf("facilities")).toBe(RESET_TABLES.length - 1);
    expect(indexOf("schema_migrations")).toBe(-1);
  });

  it("covers the tables a populated pilot can contain", () => {
    for (const table of [
      "devices",
      "follow_ups",
      "field_level_lists",
      "user_nodal_designations",
      "responsibilities",
      "sync_queue",
      "supervision_alerts",
      "referrals",
      "visits",
      "patients",
      "users",
      "facilities",
    ]) {
      expect(indexOf(table)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("resetDatabase", () => {
  it("deletes every table exactly once in RESET_TABLES order", async () => {
    vi.mocked(db.deleteFrom).mockClear();

    await resetDatabase();

    const deleted = vi.mocked(db.deleteFrom).mock.calls.map(([table]) => table);
    expect(deleted).toEqual([...RESET_TABLES]);
    expect(new Set(deleted).size).toBe(RESET_TABLES.length);
  });
});
