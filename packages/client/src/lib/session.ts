import type { User, UserRole } from "@hrp/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { isBlockRole, isDistrictRole, isFieldRole, isNodalRole } from "./nav";

/**
 * The signed-in user, read only from the `["auth", "me"]` query.
 *
 * `staleTime: 0` matters: `main.tsx` seeds this query from `localStorage` so an
 * offline shell still knows the role, but a seeded value must refetch on the
 * first online mount instead of being trusted for minutes. A stale cached user
 * is exactly how the previous account's role used to survive a sign-in.
 */
export function useSessionUser(): User | null {
  const { data } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api.auth.me(),
    staleTime: 0,
    retry: false,
  });
  return data ?? null;
}

/**
 * Role of the signed-in user.
 *
 * Defaults to ANM — the least-privileged role — while the session is loading or
 * if the request fails. A slow or broken network must never unlock supervision
 * tools for a field worker.
 */
export function useUserRole(): UserRole {
  return useSessionUser()?.role ?? "ANM";
}

/**
 * Whether the signed-in user may create or edit clinical records.
 *
 * Mirrors `CLINICAL_WRITE_ROLES` on the server. The server remains the
 * authority; this only keeps write buttons off screens where they would fail
 * with a 403.
 */
export function useCanWriteClinical(): boolean {
  const role = useUserRole();
  return (
    role === "ANM" ||
    role === "CHO" ||
    role === "HRP_HELPDESK_BLOCK" ||
    role === "BHM" ||
    role === "HRP_HELPDESK_DISTRICT"
  );
}

/** True when the current role uses the field (mobile-first) app. */
export function useIsFieldRole(): boolean {
  return isFieldRole(useUserRole());
}

/** True when the current role uses the block/district oversight app. */
export function useIsNodalRole(): boolean {
  return isNodalRole(useUserRole());
}

/** True when the current role is scoped to a block (helpdesk or BHM). */
export function useIsBlockRole(): boolean {
  return isBlockRole(useUserRole());
}

/** True when the current role is scoped to the district (helpdesk or DHS). */
export function useIsDistrictRole(): boolean {
  return isDistrictRole(useUserRole());
}

export const ROLE_LABEL: Record<UserRole, string> = {
  ANM: "ANM · field worker",
  CHO: "CHO · facility",
  HRP_HELPDESK_BLOCK: "HRP Helpdesk · block",
  BHM: "BHM · block nodal officer",
  HRP_HELPDESK_DISTRICT: "HRP Helpdesk · district",
  DHS: "DHS · district officer",
};

/** Short tier label used in attribution text, e.g. "Done by ANM". */
export const ROLE_TIER_LABEL: Record<UserRole, string> = {
  ANM: "ANM",
  CHO: "CHO",
  HRP_HELPDESK_BLOCK: "HRP Helpdesk (block)",
  BHM: "BHM",
  HRP_HELPDESK_DISTRICT: "HRP Helpdesk (district)",
  DHS: "DHS",
};

export function tierLabel(role: string | null | undefined): string {
  if (!role) return "Field team";
  return ROLE_TIER_LABEL[role as UserRole] ?? "Field team";
}
