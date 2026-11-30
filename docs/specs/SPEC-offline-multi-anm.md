# SPEC-offline-multi-anm

Status: Draft — awaiting approval
Owner: Frontend + Backend
Depends on: pilot-access-reset, session-isolation, area-scope-referrals

## Objective

Make the two-ANM-one-HSC arrangement behave predictably online and offline. Both
ANMs serve the same catchment, so they must see the same register at the block
and district level, while each phone keeps its own copy and its own session.
This spec also closes the pull gaps that would otherwise make a freshly seeded
pilot look empty on a device.

## Scope

- Device-local data ownership when two ANMs share an HSC.
- First-login and user-switch behaviour of the local database and sync metadata.
- Pull payload completeness for the newly seeded dataset.
- Documented offline limits for the pilot.

## Non-goals

- Shipping offline writes; the write queue remains future work.
- Real-time push between the two devices.
- Conflict resolution changes beyond what exists today.
- Background sync while the app is closed.

## Actors, roles, and authorization

Both ANMs at `PACHIRA_KAJRA` are scoped to the same facility id, so the server
returns the same patient, visit, and follow-up rows to either. Each device still
authorizes independently: a device that signs in as ANM B pulls with ANM B's
token, and the local copy is only as broad as that token's scope.

## Functional requirements

- `FR-OFFLINE-001`: the server treats two users at one facility as one service
  area for patients, visits, and follow-ups. No per-user filter is added to
  those queries; the shared dashboard is the intended behaviour.
- `FR-OFFLINE-002`: each device stores its own Dexie copy. A row created by ANM A
  becomes visible to ANM B only after B pulls; no shared storage or cross-device
  channel is introduced.
- `FR-OFFLINE-003`: the local database records `lastUserId` in sync metadata on
  every successful pull. On login, if the signed-in user differs, the device
  wipes its local rows and pulls from scratch before rendering patients. This
  prevents ANM B from seeing ANM A's cached list on a shared handset.
- `FR-OFFLINE-004`: first login must be online, because there is no cached
  cohort to render for a new user. The login screen states this instead of
  showing an empty dashboard.
- `FR-OFFLINE-005`: the pull payload includes referrals visible to the actor
  under `referralVisibilityPredicate`, and `pullCohort()` stores them. Today the
  client ignores the `referrals` array, so the referral screen is empty offline
  even when the server returned rows.
- `FR-OFFLINE-006`: `toLocalVisit` reads the fields the server actually sends.
  `serializeVisit` emits `hb`, while the client reads `hemoglobin`, so pulled
  visits lose haemoglobin; the mapper accepts both names during the transition
  and writes `hemoglobin`.
- `FR-OFFLINE-007`: pulled patients carry `registrationBpSystolic`,
  `registrationBpDiastolic`, and `registrationBloodSugar` into
  `LocalPatient` so the offline detail view matches the online one.
- `FR-OFFLINE-008`: the follow-up line list on a device is built from the same
  scoped pull, so both ANMs at one HSC see the same open cycles after syncing.
- `FR-OFFLINE-009`: a pull is incremental by `updatedAt` as today; a user switch
  is a full reset, not an incremental merge, because the scope may have changed.
- `FR-OFFLINE-010`: the app surfaces the sync timestamp and the signed-in
  employee id together, so a worker can tell whose device view they are looking
  at before trusting an offline list.

## Interfaces and data contracts

`packages/client/src/lib/sync/pull.ts` gains referral mapping and the vitals
fields; `packages/server/src/routes/sync.ts` already returns referrals and needs
only the predicate from `area-scope-referrals`. Local metadata keys:
`lastPulledAt` (exists), `lastUserId` (new). No API version change.

## Audit and privacy

A user switch wipes the previous user's local copy, which is the required PHI
behaviour for a shared handset. The wipe happens before any new pull, and no
previous-user rows are written to the new user's metadata. Referrals pulled to a
device obey the same visibility rule as the online list.

## Commands, structure, and code style

```powershell
npm run check:fast
npm run test --workspace=packages/client
npm run test:e2e
```

Dexie repositories stay the only local persistence layer; components never touch
`db` directly.

## Testing strategy

- Integration: pull as ANM A and as ANM B at the same HSC; both payloads contain
  the same patients and follow-ups but different referral sets.
- Integration: pull as ANM at HSC X never returns a patient at HSC Y.
- Client unit: `toLocalVisit` maps `hb` to `hemoglobin`; `toLocalPatient` maps the
  three registration vitals.
- Client unit: a pull with a new `userId` clears rows before inserting.
- E2E: sign in as ANM A online, go offline, confirm the list renders; sign out,
  sign in as ANM B online, confirm A's rows are gone and B's catchment loads.
- E2E: two browser contexts (one per ANM) show the same patient after both pull.

## Success criteria

- Both PACHIRA (KAJRA) ANMs see the same catchment after signing in online.
- No device shows another user's cached rows after a switch.
- Pulled visits show haemoglobin; pulled patients show BP and sugar.
- The referral list is populated offline for the referrals the user may read.
- Offline limits are stated in the runbook: read-only capture, first login
  online, one service area per facility.

## Boundaries

Always: scope the pull by the actor's token, wipe on user switch. Ask first:
sharing a device between two ANMs without a wipe, or adding a background sync.
Never: merge two users' local caches, or pull data outside the token scope.

## Open questions

1. Should a shared handset be supported at all, or should the pilot require one
   phone per ANM and treat a second login on the same phone as an error?
2. When ANM A registers a patient offline and ANM B pulls before A syncs, B will
   not see the patient until A reconnects. Is that acceptable for the pilot, or
   does the block helpdesk need a manual "call the ANM" step in the runbook?
