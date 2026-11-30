# SPEC-pilot-access-reset

Status: Draft — awaiting approval
Owner: Backend + Operations
Depends on: database-lifecycle, district-administration

## Objective

Reset the pilot database to a known baseline and issue the real Raniganj/Araria
accounts from `ANM_RANIGANJ.xlsx`, so field staff can sign in and see only their
own catchment. One command must be able to take a populated pilot database to
this state without manual SQL and without foreign-key failures.

## Scope

- A foreign-key-safe reset used by both the pilot seed and the demo bootstrap.
- One seed module that replaces `seed-raniganj.ts` in place.
- 11 facilities, 21 accounts, one shared initial password.
- A guard that makes the destructive seed refuse to run in production unless
  explicitly opted in.

## Non-goals

- Migrating existing patients or users to the new dataset.
- Password rotation, MFA, or per-user random passwords.
- Changing the six-role hierarchy.
- Facility import from a spreadsheet at runtime; the dataset is code.

## Actors, roles, and authorization

The seed writes rows directly, so it bypasses the provisioning policy. Every
seeded account must still be valid under `resolveActor`, which rejects a role
that is not allowed at its facility level.

`CHO` is currently allowed at `HWC`, `PHC`, and `CHC` only. The sheet's
facilities are seeded as `HSC`, so a CHO placed there fails every scoped request
with `ROLE_FACILITY_MISMATCH`. The seed therefore cannot add CHOs until
`HSC` joins the CHO allow-list (see `area-scope-referrals` and the open
question); this is the first functional requirement below, not a workaround in
the seed.

## Functional requirements

- `FR-RESET-001`: `CHO` may be assigned to an `HSC` facility. Rationale: the
  sheet's column is "HSC/HWC", a CHO is the field supervisor of the ANM posted
  there, and ANM already accepts `HSC`. Add `HSC` to `ROLE_FACILITY_LEVELS.CHO`
  and cover it in `scope.test.ts` and `policy.test.ts`.
- `FR-RESET-002`: one exported `resetPilotData()` deletes rows in dependency
  order:

  `devices` → `field_level_lists` → `user_nodal_designations` → `follow_ups` →
  `responsibilities` → `sync_queue` → `supervision_alerts` → `referrals` →
  `visits` → `patients` → `users` → `facilities`.

  `seed-raniganj.ts` and `demo-bootstrap.ts` both call it; neither keeps its own
  delete list. Today both delete `patients` before `follow_ups` and never touch
  `devices`, so a re-run on a populated database fails on foreign keys.
- `FR-RESET-003`: the seed refuses to run when `NODE_ENV=production` unless
  `ALLOW_PRODUCTION_SEED=true` is set (the existing `assertSeedAllowed` guard),
and logs the target database host (never
  the URL or password) before deleting.
- `FR-RESET-004`: facilities are rebuilt as

  `BIHAR` (STATE) → `ARARIA` (DISTRICT) → `ARR_RANIGANJ` (BLOCK) → 8 × `HSC`.

  Paths are built with `facilityPathFor`, so each HSC path is
  `BIHAR.ARARIA.ARR_RANIGANJ.<CODE>`. No facility row may carry a bare code as
  its path (regression guard for migration 009).
- `FR-RESET-005`: the 8 HSC codes are `GHARBANDHA`, `MOHNI`, `MOHNI_HARPUR`,
  `KUMHRA_NANDANPUR`, `KAMALPUR_HANSHA`, `PACHIRA_KAJRA`,
  `DUMARIYA_HASANPUR`, `JAGTA_KHARSAHI`. Display names keep the sheet spelling
  with parentheses trimmed.
- `FR-RESET-006`: the seed creates exactly 21 users, all with password hash of
  `Araria@2026` (`bcrypt`, 10 rounds), `language = 'hi'`, and
  `is_active = true`:

  | Employee ID | Role | Facility |
  |---|---|---|
  | `AR_GHARBANDHA_01` | ANM | GHARBANDHA |
  | `AR_MOHNI_01` | ANM | MOHNI |
  | `AR_MOHNI_HARPUR_01` | ANM | MOHNI (HARPUR) |
  | `AR_KUMHRA_NANDANPUR_01` | ANM | KUMHRA (NANDANPUR) |
  | `AR_KAMALPUR_HANSHA_01` | ANM | KAMALPUR (HANSHA) |
  | `AR_PACHIRA_KAJRA_01` | ANM | PACHIRA (KAJRA) — SIMA KUMARI |
  | `AR_PACHIRA_KAJRA_02` | ANM | PACHIRA (KAJRA) — ANSHU BHARTI |
  | `AR_DUMARIYA_HASANPUR_01` | ANM | DUMARIYA (HASANPUR) |
  | `AR_JAGTA_KHARSAHI_01` | ANM | JAGTA (KHARSAHI) |
  | `AR_<HSC>_CHO_01` × 8 | CHO | the same 8 HSCs |
  | `BHM_RANIGANJ_01` | BHM | `ARR_RANIGANJ` |
  | `HELPDESK_RANIGANJ_01` | HRP_HELPDESK_BLOCK | `ARR_RANIGANJ` |
  | `HELPDESK_ARARIA_01` | HRP_HELPDESK_DISTRICT | `ARARIA` |
  | `DHS_ARARIA_01` | DHS | `ARARIA` |

- `FR-RESET-007`: helpdesk accounts carry an `email`
  (`helpdesk.raniganj@araria.gov.in`, `helpdesk.araria@araria.gov.in`) but sign
  in by employee ID. No account requires email to log in.
- `FR-RESET-008`: the seed ends with 0 patients, 0 visits, 0 referrals, 0
  follow-ups, and a printed summary of counts plus the employee-ID pattern.
- `FR-RESET-009`: `npm run db:seed:raniganj` stays the entry point; a
  `db:seed:pilot` alias is added. The command is idempotent: running it twice
  leaves the same 21 users and 11 facilities.

## Interfaces and data contracts

`packages/server/src/db/seed-raniganj.ts` exports `seedRaniganj()` and a
`PILOT_ACCOUNTS` table used by both the seed and the runbook. `resetPilotData()`
lives next to it and is imported by `demo-bootstrap.ts`. No new HTTP surface.

## Audit and privacy

The seed contains staff names and phone numbers from an official roster, not
patient data. It logs counts and the database host only. The runbook records the
shared initial password because it is a pilot bootstrap credential; it must be
rotated after hand-over and is never committed to an environment file.

## Commands, structure, and code style

```powershell
$env:DATABASE_URL = "<pilot connection string>"
$env:ALLOW_PRODUCTION_SEED = "true"
npm run db:seed:raniganj
```

Kysely queries only; no string-built SQL. Seed data stays in the module as
typed constants, with one `AnmSeed`/`StaffSeed` record per account.

## Testing strategy

- Unit: `resetPilotData` delete order matches the FK graph (a fake Kysely or a
  table list assertion), and the production guard throws without the opt-in.
- Integration (testcontainers): seed an empty database, assert 11 facilities,
  21 users, every `facilities.path` equals its parent path plus its code, and
  every account resolves through `resolveActor`.
- Integration: insert a patient, visit, follow-up, referral, device, and
  designation row, then run `resetPilotData` and assert all tables are empty.
- Integration: run the seed twice; counts stay at 21/11.
- Login smoke: each of the 21 employee IDs authenticates and receives a scope
  matching its facility.

## Success criteria

- One command takes a populated pilot database to the 21-account baseline.
- No foreign-key error on a database that has follow-ups, devices, or
  designations.
- Every seeded account signs in and lands on the correct panel.
- `npm run check:task` passes with changed-line coverage ≥ 80%.

## Boundaries

Always: delete children before parents, log host not credentials, keep paths
absolute. Ask first: adding roles or facilities outside this table. Never: run
the destructive seed against production without the explicit opt-in, or commit
a real `DATABASE_URL`.

## Open questions

1. Must CHO really be added at `HSC` (recommended), or should the 8 facilities
   be seeded as `HWC` instead, leaving the role matrix untouched?
2. Should the pilot seed also create one `REFERRAL_NODAL` responsibility grant
   per helpdesk account, or is the role enough for referral visibility?
