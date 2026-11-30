# SPEC-session-isolation

Status: Draft — awaiting approval
Owner: Frontend + Security
Depends on: pwa-privacy, web-security

## Objective

Fix the reported defect where signing out and signing in as a different employee
keeps showing the previous user's role and data. After this change a user switch
is indistinguishable from a fresh install: no role, query result, or cached row
from the previous session is ever rendered.

## Scope

- React Query client lifecycle and cache ownership.
- Login, logout, and token-expiry transitions.
- The boot path that seeds `["auth", "me"]` from `localStorage`.
- Interaction between logout and queued offline work.

## Non-goals

- Multi-account sessions in one tab; the app stays single-session.
- Server-side refresh-token rotation changes.
- Redesigning the layout or navigation.
- Making offline writes available; capture is still read-only offline.

## Actors, roles, and authorization

All six roles are affected. The bug is most visible between two ANMs on the same
device, but a DHS session left in the cache would also leak district-wide
aggregates to the next user, so the fix is role-independent.

## Functional requirements

- `FR-SESSION-001`: the `QueryClient` is created by an exported factory
  (`createAppQueryClient()`) rather than at module scope, so tests and a
  user switch can construct a clean instance.
- `FR-SESSION-002`: on boot, `["auth", "me"]` is seeded from the cached session
  only when an access token exists. The seed carries `initialDataUpdatedAt`, and
  the auth query is treated as stale immediately (`staleTime: 0`), so it
  refetches on the first mount online instead of trusting a cache entry for five
  minutes.
- `FR-SESSION-003`: on successful login the client calls
  `queryClient.clear()` **before** writing the fresh user to `["auth", "me"]`.
  No component may read the previous user between the response and the
  navigation.
- `FR-SESSION-004`: logout runs in this order and is awaited:
  1. `queryClient.cancelQueries()`
  2. server logout (best effort; an offline failure does not stop the wipe)
  3. clear access token and cached session
  4. clear the local database
  5. `queryClient.clear()`
  6. navigate to `/login` with `replace`
- `FR-SESSION-005`: the role and permission hooks (`useUserRole`,
  `useCanWriteClinical`, and any equivalent) derive only from the
  `["auth", "me"]` query result. `getCachedSession()` may be used to decide
  whether an offline shell can render, never to authorize an action.
- `FR-SESSION-006`: a session-boundary guard compares the signed-in user id with
  the `lastUserId` recorded in the local sync metadata. When they differ, it
  clears the query cache and the local database before the first patient query
  runs. This also covers a token refresh that resolves to a different account.
- `FR-SESSION-007`: logout with queued offline operations does not silently
  discard them. The user is told how many records are waiting and must confirm;
  the confirmation text states that signing out deletes the device copy.
- `FR-SESSION-008`: an expired or rejected token clears the cache and returns to
  `/login` exactly like logout; a 401 never leaves the previous user's dashboard
  on screen.
- `FR-SESSION-009`: no PHI remains after logout: React Query cache, Dexie,
  `localStorage` session, and in-memory patient state are all empty. This
  satisfies `FR-PWA-003` for the query layer, which it did not cover before.
- `FR-SESSION-010`: the device id and device registration are preserved across
  logout, because they identify the handset, not the session.

## Interfaces and data contracts

`packages/client/src/lib/query-client.ts` exports `createAppQueryClient()`.
`packages/client/src/lib/session.ts` exposes the role hooks. `main.tsx` mounts
the factory result; `Login.tsx` and `Layout.tsx` receive it through the
provider's `useQueryClient()`. No API change.

## Audit and privacy

On user switch the server sees a normal logout and a normal login. The client
must not send the previous user's token with the new user's requests; the token
is cleared before navigation. No PHI is written to `localStorage` as part of the
fix.

## Commands, structure, and code style

```powershell
npm run check:fast
npm run test --workspace=packages/client
npm run test:e2e
```

React function components and hooks. No suppression comments; the fix must not
disable `refetchOnWindowFocus` further or add `any`.

## Testing strategy

- Unit: `createAppQueryClient()` returns an empty cache; the boot seeder does not
  write `["auth","me"]` without a token.
- Component: after `queryClient.clear()`, a mounted role consumer re-renders with
  no role rather than the stale one.
- E2E (Playwright, one browser context): log in as ANM A, open the patient list,
  log out, log in as ANM B, assert ANM A's patient names are absent and the
  navigation shows ANM B's items. Repeat A → B where B is a BHM, asserting no
  patient rows from A's facility appear before B's own data loads.
- E2E: logout offline still clears the device and lands on `/login`.
- E2E: logout with a queued operation shows the confirmation and only wipes after
  confirmation.

## Success criteria

- The reported defect no longer reproduces in a single browser context.
- A role switch never renders the previous role, even for one frame.
- Logout leaves no query data or local rows.
- `FR-PWA-003` is verified against the query cache, not just storage.

## Boundaries

Always: clear before seeding, clear on 401, keep the device id. Ask first:
persisting any cross-session cache. Never: render from a cached session without a
token, or authorize from `localStorage`.

## Open questions

1. Should the queued-work confirmation offer "sign out and keep on this device"
   for a shared handset, or is delete-on-signout the only acceptable option for
   PHI?
2. Is a hard reload after login acceptable as a belt-and-braces fallback, or
   should the app stay a single-page transition?
