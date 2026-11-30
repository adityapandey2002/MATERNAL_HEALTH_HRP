import type { QueryClient } from "@tanstack/react-query";
import { clearAllLocalData, metaRepo } from "./db/repositories";

/**
 * Which account last used this device.
 *
 * Stored in the local meta table rather than `localStorage`, next to the rows it
 * guards: a wipe has to remove both in one place. `clearAllLocalData()` clears
 * `meta` too, so the key always describes the data that is actually present.
 */
const LAST_USER_KEY = "lastUserId";

/**
 * Make sure the local database belongs to the signed-in user.
 *
 * Signing in as someone else on a shared handset must be indistinguishable from
 * a fresh install. When the recorded owner differs, the query cache and the
 * local database are cleared before the caller reads anything from them, then
 * the new owner is recorded. Returns true when a wipe happened.
 */
export async function enforceSessionBoundary(
  userId: string | null | undefined,
  queryClient?: QueryClient
): Promise<boolean> {
  if (!userId) return false;

  const lastUserId = await metaRepo.get(LAST_USER_KEY);
  const switched = lastUserId !== null && lastUserId !== userId;

  if (switched) {
    queryClient?.clear();
    await clearAllLocalData();
  }

  await metaRepo.set(LAST_USER_KEY, userId);
  return switched;
}
