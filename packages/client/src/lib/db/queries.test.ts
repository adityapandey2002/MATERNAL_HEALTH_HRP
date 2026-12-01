import "fake-indexeddb/auto";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./local-db";
import { toVisit, useLocalPatients, useLocalVisits } from "./queries";

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("local read resilience", () => {
  it("returns an empty list instead of throwing when the local database is unavailable", async () => {
    // A closed database (evicted storage, a corrupt upgrade) used to reject the
    // live query, which React re-threw during render and blanked the screen.
    await db.close();

    const patients = renderHook(() => useLocalPatients());
    const visits = renderHook(() => useLocalVisits());

    await waitFor(() => expect(patients.result.current).toEqual([]));
    await waitFor(() => expect(visits.result.current).toEqual([]));
  });
});

describe("toVisit", () => {
  it("maps hemoglobin and supplement flags to the shared Visit contract", () => {
    const mapped = toVisit({
      id: "v1",
      patientId: "p1",
      facilityId: "f1",
      conductedBy: "u1",
      visitNumber: 2,
      visitDate: "2026-11-10T00:00:00.000Z",
      gestationalWeeks: 24,
      bpSystolic: 140,
      bpDiastolic: 90,
      hemoglobin: 6.9,
      weight: 52,
      dangerSigns: ["SEVERE_ANEMIA"],
      supplements: { ifa: true, calcium: false, albendazole: true },
      fcmAdministered: true,
      referred: true,
      referralFacilityType: "DH",
      notes: "Urgent",
      createdAt: "2026-11-10T00:00:00.000Z",
      updatedAt: "2026-11-10T00:00:00.000Z",
      syncStatus: "synced",
    });

    expect(mapped.hb).toBe(6.9);
    expect(mapped.ifaGiven).toBe(true);
    expect(mapped.calciumGiven).toBe(false);
    expect(mapped.albendazoleGiven).toBe(true);
    expect(mapped.fcmAdministered).toBe(true);
    expect(mapped.referralFacilityType).toBe("DH");
  });
});
