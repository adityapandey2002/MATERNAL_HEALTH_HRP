# SPEC-pilot-reset-docs

Status: Draft — awaiting approval
Owner: Operations + Tech Lead
Depends on: pilot-access-reset, intake-vitals, area-scope-referrals,
session-isolation, offline-multi-anm

## Objective

Give the pilot team one authoritative, repeatable procedure for resetting the
Raniganj dataset, handing out the 21 accounts, verifying that each panel sees the
right catchment, and recovering if the reset goes wrong. A future operator must
be able to do this without reading the source.

## Scope

- `docs/runbooks/pilot-reset-araria.md`: backup, reset, verify, hand-over.
- An account sheet with employee IDs, roles, facility, and panel.
- A verification checklist mapping each requirement to an observable result.
- Updates to the capability map and project map so the new modules are indexed.

## Non-goals

- A self-service admin UI for resetting data.
- Real staff onboarding or government approval workflow.
- Training material, translations, or printed job aids.
- Storing any patient data in documentation.

## Actors, roles, and authorization

The runbook is for whoever holds the pilot `DATABASE_URL` (tech lead or ops).
Account holders are the 9 ANMs, 8 CHOs, block BHM, block helpdesk, district
helpdesk, and DHS described in `pilot-access-reset`. The runbook states what each
role can and cannot see; it is not a grant of access.

## Functional requirements

- `FR-DOCS-001`: the runbook starts with a backup step and states that the reset
  is irreversible without it.
- `FR-DOCS-002`: it names the exact commands, required environment variables
  (`DATABASE_URL`, `ALLOW_PRODUCTION_SEED`), and the expected log line with the
  target host.
- `FR-DOCS-003`: it contains the account table exactly as seeded, including the
  shared initial password and an explicit instruction to rotate it after
  hand-over.
- `FR-DOCS-004`: a verification section lists, per account class, what must be
  visible after login: an ANM sees only her facility's patients; both PACHIRA
  ANMs see the same register; block helpdesk and BHM see every facility in
  Raniganj; district helpdesk and DHS see the whole district.
- `FR-DOCS-005`: a referral check states that a referral created by an ANM
  appears for the block helpdesk when addressed into the block, and for the
  district helpdesk when addressed to the DH, and that a non-referred patient
  still appears in the BHM/DHS patient list.
- `FR-DOCS-006`: a user-switch check states that signing out and in as a second
  employee must not show the first employee's patients.
- `FR-DOCS-007`: an offline section states the current limits: first login
  online, read-only offline, device copy wiped on sign-out, one service area per
  facility, and what to do when a phone has no cached data.
- `FR-DOCS-008`: a rollback section restores the backup and re-runs migrations,
  and a troubleshooting table covers `28P01` (stale password), a sleeping Render
  instance, and a migration that has already been applied.
- `FR-DOCS-009`: `docs/specs/CAPABILITY-MAP-pilot-reset.md` is marked Approved
  with the six module ids and their build order, and links each spec.
- `FR-DOCS-010`: `docs/PROJECT_MAP.md` gains the new runbook and specs under the
  existing documentation section; no duplicate index is created.

## Interfaces and data contracts

Documentation only. Commands are copy-pasteable PowerShell and bash. The account
table is the single source of truth mirrored from `PILOT_ACCOUNTS` in
`seed-raniganj.ts`; if they diverge, the seed wins and the doc is corrected.

## Audit and privacy

The runbook contains staff names and official phone numbers from the roster, and
the shared pilot password. It contains no patient data, no production secrets,
and no real `DATABASE_URL`. The password is labelled as a pilot bootstrap
credential and is rotated after distribution.

## Commands, structure, and code style

```powershell
npm run check:fast
```

Markdown with fenced commands, tables for accounts and troubleshooting. Follow
the structure of `docs/runbooks/offline-pilot.md` and
`docs/runbooks/free-demo-deploy.md`.

## Testing strategy

- Every relative link in the new documents resolves to a file that exists.
- A dry run of the runbook against a scratch database by someone who did not
  write it; every command runs as written.
- Verification steps are executed once and their observed output is recorded in
  the PR description, not in the runbook.
- Secret scan confirms no connection string or token is committed.

## Success criteria

- An operator can reset the pilot database and hand out accounts using only the
  runbook.
- Every verification item can be checked in under fifteen minutes.
- No documentation file contains patient data or a real credential URL.
- The capability map indexes all six new specs.

## Boundaries

Always: back up first, state what is irreversible, keep the doc in sync with the
seed. Ask first: publishing staff phone numbers outside the repo. Never: put a
real `DATABASE_URL`, JWT secret, or patient record in documentation.

## Open questions

1. Should the account sheet live in the repo or in a restricted operations
   document, given it contains staff phone numbers?
2. Who signs off that the 21 accounts were distributed and the shared password
   rotated?
