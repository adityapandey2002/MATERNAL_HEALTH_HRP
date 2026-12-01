import { describe, expect, it, vi } from "vitest";
import {
  clearAppCache,
  createAppQueryClient,
  seedAuthFromCache,
  setAppQueryClient,
} from "./query-client";

const CACHED_USER = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Radha Kumari",
  employeeId: "AR_HSC_01",
  phone: "9988776655",
  role: "ANM" as const,
  facilityId: "22222222-2222-4222-8222-222222222222",
  language: "en" as const,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("createAppQueryClient", () => {
  it("returns an empty cache, so one test cannot inherit another's data", () => {
    const client = createAppQueryClient();

    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(client.getQueryData(["auth", "me"])).toBeUndefined();
  });
});

describe("seedAuthFromCache", () => {
  it("does not seed a user when no access token exists", () => {
    const client = createAppQueryClient();
    vi.mocked(localStorage.getItem).mockImplementation((key: string) =>
      key === "hrp-cached-session"
        ? JSON.stringify({ user: CACHED_USER, cachedAt: Date.now() })
        : null
    );

    seedAuthFromCache(client);

    expect(client.getQueryData(["auth", "me"])).toBeUndefined();
  });

  it("seeds the cached user with its cache time when a token exists", () => {
    const client = createAppQueryClient();
    const cachedAt = Date.now() - 60_000;
    vi.mocked(localStorage.getItem).mockImplementation((key: string) => {
      if (key === "accessToken") return "token-1";
      if (key === "hrp-cached-session") return JSON.stringify({ user: CACHED_USER, cachedAt });
      return null;
    });

    seedAuthFromCache(client);

    expect(client.getQueryData<{ id: string; role: string }>(["auth", "me"])).toMatchObject({
      id: CACHED_USER.id,
      role: CACHED_USER.role,
    });
    expect(client.getQueryState(["auth", "me"])?.dataUpdatedAt).toBe(cachedAt);
  });

  it("does not seed without a cached session", () => {
    const client = createAppQueryClient();
    vi.mocked(localStorage.getItem).mockImplementation((key: string) =>
      key === "accessToken" ? "token-1" : null
    );

    seedAuthFromCache(client);

    expect(client.getQueryData(["auth", "me"])).toBeUndefined();
  });
});

describe("clearAppCache", () => {
  it("drops the registered client's queries", () => {
    const client = createAppQueryClient();
    setAppQueryClient(client);
    client.setQueryData(["auth", "me"], CACHED_USER);
    client.setQueryData(["patients"], [{ id: "p1" }]);

    clearAppCache();

    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it("is a no-op before a client is registered", () => {
    setAppQueryClient(null);

    expect(() => clearAppCache()).not.toThrow();
  });
});
