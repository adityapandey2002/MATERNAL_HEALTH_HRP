# Capability Map: Pilot Access Reset & Multi-ANM Area Scope

Status: Approved
Owner: Product / Tech Lead
Last reviewed: 2026-11-30
Inputs: `ANM_RANIGANJ.xlsx` (8 HSC/HWC rows, 9 ANMs), current `seed-raniganj.ts`,
`docs/specs/CAPABILITY-MAP.md`, `docs/specs/SPEC-authz-facility-scope.md`

## Objective

Replace the current pilot dataset with a clean Araria/Raniganj dataset built from
`ANM_RANIGANJ.xlsx`, issue the four supervisory accounts, make ANM/CHO intake
capture the vital that matches each HRP complication, and fix the
logout → login-as-another-user bleed. Document the resulting model, including
offline behaviour for two ANMs who share one HSC.

## Confirmed input from the spreadsheet

| HSC / HWC | ANM(s) | Villages / wards in sheet |
|---|---|---|
| GHARBANDHA | PUJA KUMARI | 7 |
| MOHNI | REKHA KUMARI | 8 |
| MOHNI (HARPUR) | SHARMILA KUMARI | 5 |
| KUMHRA (NANDANPUR) | MONIKA KUMARI | 2 |
| KAMALPUR (HANSHA) | RANI KUMARI | 8 |
| PACHIRA (KAJRA) | SIMA KUMARI, ANSHU BHARTI | 6 (both ANMs cover the same set) |
| DUMARIYA (HASANPUR) | MANISHA KUMARI | 8 |
| JAGTA (KHARSAHI) | SANGITA KUMARI | 3 |

Counts are de-duplicated: the sheet spells the same ward several ways (`Harpur
WARD 02` / `HARPUR WARD NO 02`, `KAJRA WARD NO10` / `KAJRA WARD NO 09`) and
`KAJRA WARD NO 10 11` is one session covering wards 10 and 11.
`PILOT_VILLAGES` in `packages/server/src/db/seed-raniganj.ts` is the canonical
47-row list; each row becomes a `VILLAGE` facility under its HSC, which is what
fills the intake form's "Village / HWC" picker.

Block: `ARR_RANIGANJ` · District: `ARARIA` · State: `BIHAR`.

Requested accounts:

| Employee ID | Role | Facility |
|---|---|---|
| `BHM_RANIGANJ_01` | BHM | `ARR_RANIGANJ` (BLOCK) |
| `HELPDESK_RANIGANJ_01` | HRP_HELPDESK_BLOCK | `ARR_RANIGANJ` (BLOCK) |
| `HELPDESK_ARARIA_01` | HRP_HELPDESK_DISTRICT | `ARARIA` (DISTRICT) |
| `DHS_ARARIA_01` | DHS | `ARARIA` (DISTRICT) |

Shared initial password: `Araria@2026` (confirmed; rotate after hand-over).

## Findings: what already works

1. **Area isolation is facility-path based.** `facilityScopePredicate()` scopes
   patients, visits, follow-ups and supervision to `actor.facilityPath` or its
   descendants. Two ANMs on different HSCs cannot see each other's patients.
2. **Two ANMs on one HSC already share one dashboard.** Both are scoped to the
   same HSC facility id, so the register, visits and follow-up line list are
   shared by design — the requested behaviour, not a bug.
3. **The 15-day hierarchy exists.** A referred HRP's first cycle is owned by the
   block helpdesk (district helpdesk for DH referrals, BHM fallback); later
   cycles return to the registering ANM/CHO (`.server/src/services/hrp-follow-up.ts`).
   Overdue cycles surface at block/district level.
4. **Block and district panels already read their full subtree**, including
   all ANM registrations below them.
5. **Login accepts employee IDs.** No email is required.

## Findings: defects to fix

1. **Session bleed on the same browser (reported bug).** `QueryClient` is a
   module singleton with no user scope. On logout `Layout` clears tokens,
   cached session and Dexie, but not the React Query cache. `["auth","me"]`
   keeps the previous role for up to 5 minutes, and `["patients","dashboard"]`
   keeps the previous ANM's rows. Logging in as a second ANM therefore renders
   the first ANM's session and data until a hard reload. `refetchOnWindowFocus`
   is `false`, so nothing corrects it.
2. **`seed-raniganj.ts` is not safe to reset with.** It deletes `patients`
   before `follow_ups`, and never deletes `devices`, `follow_ups`,
   `user_nodal_designations` or `field_level_lists`, so a re-run on a populated
   pilot database fails on foreign keys. It also seeds 59 HSCs, not the 8 in
   the new sheet.
3. **Registration captures Hb only.** `AddPatient` records Hb when ANEMIA is
   selected. It does not record BP for PIH or blood sugar for GDM, and there is
   no `blood_sugar` column anywhere.
4. **ANM referral visibility is facility-wide.** `referralVisibilityPredicate`
   matches `from_facility.path = actor.facilityPath` for ANMs, so the second ANM
   at the same HSC can read a referral created by their colleague.
5. **Logout discards unsynced work silently.** `clearAllLocalData()` clears
   `pendingOps`; a field worker who signs out with queued records loses them
   with no warning.
6. **Pulled visits lose Hb.** `serializeVisit` emits `hb`, while
   `toLocalVisit` reads `hemoglobin` and `supplements`, so a pulled visit shows
   no Hb/supplement data on the device.
7. **No filter/scope on React Query keys.** Even with a cleared cache, queries
   such as `["patients","dashboard"]` are not tied to the signed-in user, so a
   background refetch after a user switch can still paint the prior user's data.

## Modules

| Order | Module id | Responsibility | Depends on |
|---:|---|---|---|
| 1 | `pilot-access-reset` | FK-safe reset script + new 8-HSC/9-ANM/4-supervisor seed, all IDs and the shared password | `database-lifecycle` |
| 2 | `intake-vitals` | Conditional Hb / BP / blood-sugar capture at registration, DB columns, sync, display | `database-lifecycle` |
| 3 | `area-scope-referrals` | Prove facility-subtree isolation; restrict ANM referral reads to their own referrals; keep block/district panels | `authz-facility-scope` |
| 4 | `session-isolation` | Clear and re-key the query cache on login/logout, wipe local data, block silent loss of queued ops | `pwa-privacy` |
| 5 | `offline-multi-anm` | Document and verify shared-HSC / separate-device behaviour, offline pull after login, two-ANM semantics | `pilot-access-reset`, `session-isolation` |
| 6 | `pilot-reset-docs` | Module specs, reset runbook, account sheet, offline notes | 1–5 |

Build order: `pilot-access-reset` → `intake-vitals` → `area-scope-referrals`
→ `session-isolation` → `offline-multi-anm` → `pilot-reset-docs`.

Each module has a spec:
- [`SPEC-pilot-access-reset.md`](./SPEC-pilot-access-reset.md)
- [`SPEC-intake-vitals.md`](./SPEC-intake-vitals.md)
- [`SPEC-area-scope-referrals.md`](./SPEC-area-scope-referrals.md)
- [`SPEC-session-isolation.md`](./SPEC-session-isolation.md)
- [`SPEC-offline-multi-anm.md`](./SPEC-offline-multi-anm.md)
- [`SPEC-pilot-reset-docs.md`](./SPEC-pilot-reset-docs.md)

## Additional defect found during specification

`ROLE_FACILITY_LEVELS.CHO` is `HWC | PHC | CHC`, but the sheet's facilities are
seeded as `HSC`. A CHO account created at one of those facilities fails every
scoped request with `ROLE_FACILITY_MISMATCH`, including login. This affects the
live provisioning path (`staff.ts`), not only the seed: a BHM cannot today create
a CHO for an HSC. `pilot-access-reset` closes it by allowing CHO at `HSC`, with
test coverage.

## Decisions (2026-11-30)

- Reset target: the Render pilot API database (`hrp-pilot-api`).
- ANM employee IDs: `AR_<HSC>_01` (and `_02` where two ANMs share an HSC).
- Accounts: 9 ANMs, one CHO per facility, `BHM_RANIGANJ_01`,
  `HELPDESK_RANIGANJ_01`, `HELPDESK_ARARIA_01`, `DHS_ARARIA_01`; shared initial
  password `Araria@2026`.
- Blood sugar: a single reading in mg/dL, required only when GDM is selected at
  registration.
- Reset scope: delete everything, then rebuild Bihar > Araria > Raniganj plus the
  8 sheet facilities.
- Referrals: an ANM sees only the referrals she created. The helpdesk sees a
  referral by its destination (block or DH), and a woman who is not referred
  still appears in the BHM/DHS patient list because care continues.

## Out of scope for this initiative

- Write-queue/offline capture beyond what exists today (read-only offline).
- The Capacitor APK build itself.
- A patient-level consent/retention redesign.
- Changing the six-role hierarchy.

## Open questions (remaining)

1. CHO at `HSC` (recommended) versus seeding the 8 facilities as `HWC`?
2. Does the pilot seed need `REFERRAL_NODAL` grants for helpdesk accounts?
3. Shared handset: support it with a wipe on sign-in, or require one phone per ANM?
4. Should the visit form also capture blood sugar in a later slice?
