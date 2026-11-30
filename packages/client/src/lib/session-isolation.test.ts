import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db/local-db";
import { clearAllLocalData, metaRepo } from "./db/repositories";
import { createAppQueryClient } from "./query-client";
import { enforceSessionBoundary } from "./session-isolation";

const ANM_A = "11111111-1111-4111-8111-111111111111";
const ANM_B = "22222222-2222-4222-8222-222222222222";

describe("enforceSessionBoundary", () => {
  beforeEach(async () => {
    await clearAllLocalData();
  });

  it("records the first user without clearing anything", async () => {
    const client = createAppQueryClient();
    await db.patients.put({ id: "p1", name: "Sita", facilityId: "fac-1" } as never);

    const switched = await enforceSessionBoundary(ANM_A, client);

    expect(switched).toBe(false);
    expect(await metaRepo.get("lastUserId")).toBe(ANM_A);
    expect(await db.patients.count()).toBe(1);
  });

  it("keeps the rows when the same user signs in again", async () => {
    await enforceSessionBoundary(ANM_A);
    await db.patients.put({ id: "p1", name: "Sita", facilityId: "fac-1" } as never);

    const switched = await enforceSessionBoundary(ANM_A);

    expect(switched).toBe(false);
    expect(await db.patients.count()).toBe(1);
  });

  it("wipes the database and the query cache when a different user signs in", async () => {
    await enforceSessionBoundary(ANM_A);
    await db.patients.put({ id: "p1", name: "Sita", facilityId: "fac-1" } as never);
    const client = createAppQueryClient();
    client.setQueryData(["patients"], [{ id: "p1" }]);

    const switched = await enforceSessionBoundary(ANM_B, client);

    expect(switched).toBe(true);
    expect(await db.patients.count()).toBe(0);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(await metaRepo.get("lastUserId")).toBe(ANM_B);
  });

  it("does nothing when no user is known", async () => {
    await enforceSessionBoundary(ANM_A);

    const switched = await enforceSessionBoundary(null);

    expect(switched).toBe(false);
    expect(await metaRepo.get("lastUserId")).toBe(ANM_A);
  });
});
