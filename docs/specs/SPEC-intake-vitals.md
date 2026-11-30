# SPEC-intake-vitals

Status: Draft — awaiting approval
Owner: Clinical + Frontend + Backend
Depends on: database-lifecycle, authz-facility-scope

## Objective

When an ANM or CHO registers a high-risk pregnancy, the registration form asks
for the measurement that defines the complication selected: haemoglobin for
anaemia, blood pressure for pregnancy-induced hypertension, and blood sugar for
gestational diabetes. Today only haemoglobin is captured, so a PIH or GDM
registration is clinically incomplete and block/district staff cannot see the
value that triggered the referral.

## Scope

- Three nullable registration columns on `patients`.
- Conditional validation and inputs in the registration form.
- Carrier through the API, local database, sync pull, and patient detail.
- Display of the recorded value on the patient record and the ANM list.

## Non-goals

- Changing the visit form; visits already record `bp_systolic`,
  `bp_diastolic`, and `hb`, and the request was scoped to new registration.
- BP or sugar trend charts, alerts, or risk-score changes.
- Units other than mg/dL and mmHg; no unit selector in the pilot.
- Diagnosing PIH/GDM; the ANM selects the complication, the app records the
  supporting measurement.

## Actors, roles, and authorization

ANM and CHO write at registration through `patient:write`, already gated by
facility scope. Block helpdesk, BHM, district helpdesk, and DHS read the values
inside their subtree and audit the read like any other patient field. No new
permission is introduced.

## Functional requirements

- `FR-VITAL-001`: `patients` gains nullable columns
  `registration_bp_systolic smallint`, `registration_bp_diastolic smallint`,
  `registration_blood_sugar smallint`, with checks
  `60–260`, `30–160`, `20–600`, and
  `systolic > diastolic` when both are present.
- `FR-VITAL-002`: `PatientSchema` gains `registrationBpSystolic`,
  `registrationBpDiastolic`, and `registrationBloodSugar`, all
  `number | null`, so `CreatePatientSchema` inherits them.
- `FR-VITAL-003`: `CreatePatientSchema` validates conditionally:
  - `ANEMIA` selected → `registrationHb` required (existing behaviour).
  - `PIH` selected → both BP values required.
  - `GDM` selected → `registrationBloodSugar` required.
  - A BP value present without its pair is rejected.
  - A measurement supplied for a complication that is not selected is kept,
    not rejected, so a clinician can record an incidental finding.
- `FR-VITAL-004`: the base `PatientSchema` stays permissive. Conditional
  requirements live on the create schema only, so historical rows and partial
  updates still parse.
- `FR-VITAL-005`: the registration form renders the matching input as soon as
  the complication is selected, with the unit in the label ("Blood pressure
  (mmHg)", "Blood sugar (mg/dL)"), and clears the requirement message when the
  complication is deselected. Keyboard order follows the complication list.
- `FR-VITAL-006`: the server mapper writes the snake_case columns on create and
  update; the serializer emits camelCase; nothing else is derived server-side.
- `FR-VITAL-007`: the sync pull payload and `toLocalPatient` carry the three
  fields, and `LocalPatient` declares them optional so an older cached device
  keeps working after the deploy.
- `FR-VITAL-008`: the patient detail view shows "BP 150/95 mmHg" and
  "Blood sugar 168 mg/dL" when present, in the same vitals block as Hb; the
  ANM list shows a compact BP chip only when a value exists.
- `FR-VITAL-009`: offline registration stores the values locally and queues the
  same payload shape the online path sends; no field is dropped between the
  form and `pendingOps`.
- `FR-VITAL-010`: GDM and PIH remain valid HRP complications with their current
  `hrpReasonForComplication` mapping; no enum change.

## Interfaces and data contracts

New migration `012_registration_vitals.sql` (idempotent, `add column if not
exists`; `011` already holds the visit FCM/referral columns). Request bodies keep
the camelCase contract. Example:

```json
{
  "name": "…",
  "hrpComplications": ["PIH", "GDM"],
  "registrationBpSystolic": 152,
  "registrationBpDiastolic": 96,
  "registrationBloodSugar": 168
}
```

## Audit and privacy

The new fields are PHI and follow the existing patient read/write audit rules.
They are never logged in plain text and never included in audit metadata, only
in the record itself.

## Commands, structure, and code style

```powershell
npm run db:migrate
npm run check:fast
npm run check:task
```

Migration in `packages/server/migrations/`, type in `packages/shared/src/types.ts`,
validation in `packages/shared/src/schemas.ts`, mapping in
`packages/server/src/lib/mappers.ts` and `serializers.ts`, form in
`packages/client/src/pages/AddPatient.tsx`.

## Testing strategy

- Unit: create-schema accepts a PIH registration with BP, rejects it without
  BP, rejects a lone systolic value, and accepts a GDM registration only with
  sugar.
- Unit: range boundaries (59/60/260/261 for systolic, 19/20/600/601 for sugar).
- Integration: POST a registration with all three values, read it back, assert
  the response and the row.
- Integration: migration applies twice without error.
- Client: `toLocalPatient` maps the three fields; a pulled patient renders the
  BP and sugar rows.
- E2E: register a PIH patient offline, reconnect, and confirm the value arrives
  at the block panel.

## Success criteria

- A PIH registration cannot be saved without a BP reading.
- A GDM registration cannot be saved without a blood-sugar reading.
- Values survive form → queue → server → pull → detail view.
- Existing registrations and the visit form are unchanged.

## Boundaries

Always: validate on the server, keep fields nullable, preserve old payloads.
Ask first: new complications, more than one sugar reading, unit selection.
Never: make a clinical field required globally, or derive a diagnosis from the
value.

## Open questions

1. Should the visit form also capture blood sugar, so a GDM pregnancy can be
   trended across the 15-day cycle? Recommended for the next slice, not this
   one.
2. Is 20–600 mg/dL the right plausible range for this setting, or should the
   upper bound be lower to catch typos?
