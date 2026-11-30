import { QueryClient } from "@tanstack/react-query";
import { getCachedSession } from "./session-cache";

/**
 * One app-wide cache, created by a factory rather than at module scope.
 *
 * A module-scope client survives a test module or a hot reload with the previous
 * user's rows still in it. Owning the instance here also gives the session code
 * (login, logout, 401) a single place to clear. `staleTime` stays conservative
 * for clinical lists; the auth query overrides it so a cached user is never
 * trusted for long.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

let appQueryClient: QueryClient | null = null;

/** Remember the mounted client so non-React code (the API 401 path) can clear it. */
export function setAppQueryClient(client: QueryClient | null): void {
  appQueryClient = client;
}

export function getAppQueryClient(): QueryClient | null {
  return appQueryClient;
}

/** Drop every query result. In-flight requests are cancelled first. */
export function clearAppCache(): void {
  if (!appQueryClient) return;
  void appQueryClient.cancelQueries();
  appQueryClient.clear();
}

/**
 * Seed `["auth", "me"]` from the cached session, but only when an access token
 * exists. The seed keeps `initialDataUpdatedAt` at the cache time so the auth
 * query can treat it as stale and refetch on the next online mount.
 */
export function seedAuthFromCache(client: QueryClient): void {
  if (typeof localStorage === "undefined") return;

  const token = localStorage.getItem("accessToken");
  const cached = getCachedSession();
  if (!token || !cached) return;

  client.setQueryData(["auth", "me"], cached.user, { updatedAt: cached.cachedAt });
}
