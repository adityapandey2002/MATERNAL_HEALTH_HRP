# SPEC-area-scope-referrals

Status: Draft — awaiting approval
Owner: Backend + Security
Depends on: authz-facility-scope, matru-suraksha-roles-and-follow-up

## Objective

Make area isolation provable and make referral routing match clinical reality:
an ANM's referral is a hand-off she initiated, so it must reach the helpdesk that
can act on it, and it must not appear in a colleague's queue merely because the
two share an HSC. A woman who is not referred still appears in the BHM and DHS
patient lists, because care is still needed.

## Scope

- Regression proof for facility-subtree isolation, including two ANMs on one
  HSC.
- Referral read visibility: creator-only for field staff; block and district
  helpdesk by origin and destination.
- Patient visibility for BHM/DHS, which must not be narrowed by this change.
- The seeded block/district accounts from `pilot-access-reset`.

## Non-goals

- Changing patient, visit, or follow-up scope, which is already subtree-based.
- A new referral status workflow; the 15-day block-owned cycle stays authoritative.
- Row-level security in PostgreSQL.
- Cross-district referral analytics.

## Actors, roles, and authorization

| Role | Patient list | Referral list |
|---|---|---|
| ANM | own facility only | referrals she created (`referred_by = actor.userId`) |
| CHO | HWC subtree | referrals originating in her subtree |
| HRP_HELPDESK_BLOCK | block subtree | referrals originating in, or addressed into, the block subtree |
| BHM | block subtree | same as block helpdesk |
| HRP_HELPDESK_DISTRICT | district subtree | referrals touching the district subtree |
| DHS | district subtree | same as district helpdesk |

Supervisors are unchanged: `referralVisibilityPredicate` matches either endpoint
inside the actor's subtree, so a referral from a Raniganj HSC to Sadar block or
to the DH still reaches the Raniganj block helpdesk through its origin, and the
district helpdesk through its destination when inside Araria.

## Functional requirements

- `FR-SCOPE-001`: patients, visits, and follow-ups remain scoped by
  `facilityScopePredicate`. Two ANMs at one HSC share those rows; two ANMs at
  different HSCs cannot read each other's rows. Add explicit fixtures for both
  cases rather than relying on the existing single-actor tests.
- `FR-SCOPE-002`: `referralVisibilityPredicate` restricts the ANM branch to
  `referred_by = actor.userId` instead of `from_facility.path = actor.facilityPath`.
  A colleague's referral is invisible to her, even at the same HSC.
- `FR-SCOPE-003`: CREATE, respond, and close rights are unchanged; only read
  visibility narrows. A referral the ANM cannot read is a 404 on by-id read and
  is absent from list counts.
- `FR-SCOPE-004`: supervisor branches keep matching either endpoint, so the
  helpdesk that must act on a hand-off sees it by origin (block) or destination
  (district/DH).
- `FR-SCOPE-005`: BHM and DHS patient lists are not filtered by referral status.
  A non-referred HRP still appears, with `referred = false`, because supervision
  and care continue.
- `FR-SCOPE-006`: `sync.ts` pull applies the same referral predicate, so the
  device never receives a referral its user cannot read.
- `FR-SCOPE-007`: `assertRequestedScope` keeps rejecting a `facilityId` outside
  the actor's subtree with `SCOPE_WIDENING`; a same-block sibling HSC is not
  reachable from an ANM.
- `FR-SCOPE-008`: the block and district panels continue to show patients from
  every facility in their subtree, including facilities with no referral.

## Interfaces and data contracts

No schema change. `packages/server/src/authz/scope.ts` changes one predicate; the
signature stays `(actor, fromColumn, toColumn)` and gains an optional
`referredByColumn` (default `referrals.referred_by`) for the ANM branch.
`referrals` and `sync` routes already call it and need no change.

## Audit and privacy

An ANM reading a colleague's referral must produce `authz.denied` with the
actor, target, and reason, and no patient fields. Supervisor reads remain
audited as today. The change must not add names or phones to audit metadata.

## Commands, structure, and code style

```powershell
npm run test --workspace=packages/server -- authz
npm run check:task
```

Kysely predicates only. Tests live next to `scope.ts` and in the route
integration suites.

## Testing strategy

- Unit: ANM A cannot match ANM B's referral at the same HSC path; ANM A matches
  her own.
- Unit: block helpdesk matches a referral from its subtree to an out-of-block
  destination; district helpdesk matches a referral to a DH in its district.
- Integration (two ANM fixtures on one HSC): list patients returns both ANMs'
  patients for either actor; list referrals returns only the actor's own.
- Integration: ANM at HSC X cannot read a patient at HSC Y (`404`) or widen
  `facilityId` (`403`/`SCOPE_WIDENING`).
- Integration: BHM list includes a non-referred HRP patient.
- Regression: `sync/pull` returns no foreign referral for an ANM.

## Success criteria

- Two ANMs on one HSC share the patient register and follow-up line list.
- Neither sees the other's referrals.
- A referral to an out-of-block facility is visible to the originating block
  helpdesk and, when in Araria, to the district helpdesk.
- BHM/DHS patient counts are unchanged relative to the pre-change seed.

## Boundaries

Always: scope before pagination and counts. Ask first: letting a CHO read a
colleague's referral, or a helpdesk reading a referral outside its subtree.
Never: widen ANM visibility to the facility or the block.

## Open questions

1. When ANM B at the same HSC opens the patient, should she see that ANM A
   referred her (a read-only referral banner), or should the referral be
   completely invisible to her? This spec assumes completely invisible.
2. Should a referral addressed to a CHC outside Raniganj block notify the
   receiving block's helpdesk, which today cannot see it until it enters their
   subtree?
