# Pilot Access Reset Runbook — Araria / Raniganj

Owner: Operations / Tech Lead  
Target service: `hrp-pilot-api` (`https://hrp-pilot-api.onrender.com`)  
Companion capability map: [`CAPABILITY-MAP-pilot-reset.md`](../specs/CAPABILITY-MAP-pilot-reset.md)  
Source of truth: [`packages/server/src/db/seed-raniganj.ts`](../../packages/server/src/db/seed-raniganj.ts)

> **Warning — irreversible reset:** `db:seed:raniganj` (`db:seed:pilot`) deletes all rows in `devices`, `field_level_lists`, `follow_ups`, `user_nodal_designations`, `responsibilities`, `sync_queue`, `supervision_alerts`, `referrals`, `visits`, `patients`, `users`, and `facilities`. Without a verified backup taken first, existing pilot data cannot be recovered.

---

## 1. Back up the pilot database first

Take a logical dump before running migrations or the destructive seed. See [`backup-restore.md`](./backup-restore.md) for the full restore drill procedure.

### PowerShell

```powershell
$env:DATABASE_URL = "<pilot-postgres-connection-string>"
$dumpFile = "hrp-pilot-$(Get-Date -Format yyyyMMdd-HHmmss).dump"
pg_dump --format=custom --no-owner --no-privileges --file $dumpFile $env:DATABASE_URL
```

### Bash

```bash
export DATABASE_URL="<pilot-postgres-connection-string>"
DUMP_FILE="hrp-pilot-$(date +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --no-owner --no-privileges --file "$DUMP_FILE" "$DATABASE_URL"
```

Verify the dump archive is readable before proceeding:

```powershell
pg_restore --list $dumpFile | Select-Object -First 20
```

---

## 2. Run pending migrations and the pilot reset seed

Required environment variables:

| Variable | Value | Purpose |
|---|---|---|
| `DATABASE_URL` | Pilot Postgres connection string | Target database for migrations and seed |
| `ALLOW_PRODUCTION_SEED` | `true` | Explicit opt-in required when `NODE_ENV=production` |

### PowerShell

```powershell
$env:DATABASE_URL = "<pilot-postgres-connection-string>"
$env:ALLOW_PRODUCTION_SEED = "true"
npm run db:migrate
npm run db:seed:raniganj --workspace=packages/server
```

### Bash

```bash
export DATABASE_URL="<pilot-postgres-connection-string>"
export ALLOW_PRODUCTION_SEED="true"
npm run db:migrate
npm run db:seed:pilot --workspace=packages/server
```

### Expected output

The seed prints the target host (never credentials) before deleting, followed by the seeded counts:

```text
Seeding the Araria pilot dataset into <target-db-host>
Seeded 9 ANMs, 8 CHOs, 4 supervisory accounts, 8 HSCs and 47 villages/wards.
Default password for all accounts: Araria@2026
ANM and CHO employee IDs: AR_<HSC>_01 (ANM) and AR_<HSC>_CHO_01 (CHO)
```

### Adding villages/wards to a database that is already in use

The seed above resets every table, so it cannot run once the pilot holds real
patients. `db:seed:villages` writes only the 47 `VILLAGE` facilities from
`ANM_RANIGANJ.xlsx` and leaves every other row alone. It is safe to re-run: a
second run inserts nothing.

```powershell
$env:DATABASE_URL = "<pilot-postgres-connection-string>"
npm run db:seed:villages --workspace=packages/server
```

```text
Villages/wards: inserted 47, already present 0.
```

It refuses to guess: if an HSC from the spreadsheet is missing it stops with
`No HSC <code> in this database. Run db:seed:raniganj first.`

---

## 3. Account sheet (21 accounts, 58 facilities)

Facility hierarchy created: `BIHAR` (`STATE`) → `ARARIA` (`DISTRICT`) → `ARR_RANIGANJ` (`BLOCK`) → 8 × `HSC` → 47 × `VILLAGE`.

Each HSC carries the villages/wards the spreadsheet lists under it, so the ANM's
"Village / HWC" picker on the intake form offers her own list instead of the HSC
row she is already signed in to. The counts per HSC: Gharbandha 7, Mohni 8,
Mohni (Harpur) 5, Kumhra (Nandanpur) 2, Kamalpur (Hansha) 8, Pachira (Kajra) 6,
Dumariya (Hasanpur) 8, Jagta (Kharsahi) 3.

**Shared initial bootstrap password:** `Araria@2026`  
**Mandatory hand-over step:** Rotate this bootstrap credential for each supervisory and field account after distribution; never commit a real `DATABASE_URL` or live credentials to git or environment files.

### ANM accounts (9)

| Employee ID | Name | Phone | Role | Facility (`HSC`) | Panel |
|---|---|---|---|---|---|
| `AR_GHARBANDHA_01` | PUJA KUMARI | `8540973073` | `ANM` | `GHARBANDHA` (Gharbandha) | Field Home |
| `AR_MOHNI_01` | REKHA KUMARI | `8210697726` | `ANM` | `MOHNI` (Mohni) | Field Home |
| `AR_MOHNI_HARPUR_01` | SHARMILA KUMARI | `8544444987` | `ANM` | `MOHNI_HARPUR` (Mohni (Harpur)) | Field Home |
| `AR_KUMHRA_NANDANPUR_01` | MONIKA KUMARI | `9123117665` | `ANM` | `KUMHRA_NANDANPUR` (Kumhra (Nandanpur)) | Field Home |
| `AR_KAMALPUR_HANSHA_01` | RANI KUMARI | `6200353507` | `ANM` | `KAMALPUR_HANSHA` (Kamalpur (Hansha)) | Field Home |
| `AR_PACHIRA_KAJRA_01` | SIMA KUMARI | `7631381401` | `ANM` | `PACHIRA_KAJRA` (Pachira (Kajra)) | Field Home |
| `AR_PACHIRA_KAJRA_02` | ANSHU BHARTI | `9570340178` | `ANM` | `PACHIRA_KAJRA` (Pachira (Kajra)) | Field Home |
| `AR_DUMARIYA_HASANPUR_01` | MANISHA KUMARI | `6206782658` | `ANM` | `DUMARIYA_HASANPUR` (Dumariya (Hasanpur)) | Field Home |
| `AR_JAGTA_KHARSAHI_01` | SANGITA KUMARI | `9771355139` | `ANM` | `JAGTA_KHARSAHI` (Jagta (Kharsahi)) | Field Home |

### CHO accounts (8)

| Employee ID | Name | Phone | Role | Facility (`HSC`) | Panel |
|---|---|---|---|---|---|
| `AR_GHARBANDHA_CHO_01` | CHO Gharbandha | `9100000001` | `CHO` | `GHARBANDHA` (Gharbandha) | Field Home + Supervision |
| `AR_MOHNI_CHO_01` | CHO Mohni | `9100000002` | `CHO` | `MOHNI` (Mohni) | Field Home + Supervision |
| `AR_MOHNI_HARPUR_CHO_01` | CHO Mohni (Harpur) | `9100000003` | `CHO` | `MOHNI_HARPUR` (Mohni (Harpur)) | Field Home + Supervision |
| `AR_KUMHRA_NANDANPUR_CHO_01` | CHO Kumhra (Nandanpur) | `9100000004` | `CHO` | `KUMHRA_NANDANPUR` (Kumhra (Nandanpur)) | Field Home + Supervision |
| `AR_KAMALPUR_HANSHA_CHO_01` | CHO Kamalpur (Hansha) | `9100000005` | `CHO` | `KAMALPUR_HANSHA` (Kamalpur (Hansha)) | Field Home + Supervision |
| `AR_PACHIRA_KAJRA_CHO_01` | CHO Pachira (Kajra) | `9100000006` | `CHO` | `PACHIRA_KAJRA` (Pachira (Kajra)) | Field Home + Supervision |
| `AR_DUMARIYA_HASANPUR_CHO_01` | CHO Dumariya (Hasanpur) | `9100000007` | `CHO` | `DUMARIYA_HASANPUR` (Dumariya (Hasanpur)) | Field Home + Supervision |
| `AR_JAGTA_KHARSAHI_CHO_01` | CHO Jagta (Kharsahi) | `9100000008` | `CHO` | `JAGTA_KHARSAHI` (Jagta (Kharsahi)) | Field Home + Supervision |

### Supervisory accounts (4)

| Employee ID | Name | Phone | Email | Role | Facility | Panel |
|---|---|---|---|---|---|---|
| `BHM_RANIGANJ_01` | BHM Raniganj | `9000000002` | — | `BHM` | `ARR_RANIGANJ` (`BLOCK`) | Block Nodal Dashboard |
| `HELPDESK_RANIGANJ_01` | Helpdesk Block Raniganj | `9000000003` | `helpdesk.raniganj@araria.gov.in` | `HRP_HELPDESK_BLOCK` | `ARR_RANIGANJ` (`BLOCK`) | Block Nodal Dashboard |
| `HELPDESK_ARARIA_01` | Helpdesk District Araria | `9000000004` | `helpdesk.araria@araria.gov.in` | `HRP_HELPDESK_DISTRICT` | `ARARIA` (`DISTRICT`) | District Dashboard |
| `DHS_ARARIA_01` | DHS Araria | `9000000005` | — | `DHS` | `ARARIA` (`DISTRICT`) | District Dashboard |

All accounts sign in by Employee ID (`employeeId` + password). No account requires email to log in.

---

## 4. Post-reset verification checklist

Run these checks against the deployed pilot URL after reset (allow up to 60s if the Render instance was asleep):

1. **Facility & role visibility**
   - [ ] Sign in as `AR_GHARBANDHA_01`: register starts empty (`0` patients); patients created at `MOHNI` are never visible.
   - [ ] On the intake form, the "Village / HWC" picker lists only that HSC's wards (Gharbandha: 7). `BHM_RANIGANJ_01` and `DHS_ARARIA_01` see all 47 villages/wards across the 8 HSCs.
   - [ ] Sign in as `AR_PACHIRA_KAJRA_01` and register one PIH patient (`152/96 mmHg`) and one GDM patient (`168 mg/dL`); sign out and sign in as `AR_PACHIRA_KAJRA_02` and verify **both** women appear in the shared `PACHIRA_KAJRA` register and follow-up line list, with BP and blood sugar visible on patient detail.
   - [ ] Sign in as `HELPDESK_RANIGANJ_01` and `BHM_RANIGANJ_01`: verify patients from all 8 Raniganj HSCs appear in the block dashboard.
   - [ ] Sign in as `HELPDESK_ARARIA_01` and `DHS_ARARIA_01`: verify district-wide visibility across Araria block/HSCs.
2. **Referral routing & non-referred care**
   - [ ] Create a referral as `AR_PACHIRA_KAJRA_01`: verify `AR_PACHIRA_KAJRA_02` does **not** see that referral, while `HELPDESK_RANIGANJ_01` sees referrals originating in or addressed to Raniganj block, and `HELPDESK_ARARIA_01` sees referrals addressed into Araria district / DH.
   - [ ] Register a woman with `referred = false` (non-referred HRP): verify she still appears in `BHM_RANIGANJ_01` and `DHS_ARARIA_01` patient lists with `Referred: No`.
3. **Session isolation on user switch**
   - [ ] On a single browser context, sign in as `AR_GHARBANDHA_01`, open the patient list, sign out, and sign in as `AR_MOHNI_01`. Verify none of Gharbandha's patients, cached counts, or navigation items appear.
   - [ ] Repeat switching from an ANM to `BHM_RANIGANJ_01` and back to an ANM; verify the navigation and scope switch cleanly with no stale cache flash.

---

## 5. Offline limits & field guidance

- **First login must be online:** a fresh device or freshly signed-in worker has no cached cohort until the first online login completes `pullCohort()`. The login screen states this explicitly.
- **Read-only vs local capture scope:** refer to [`offline-pilot.md`](./offline-pilot.md) for APK build details. For browser/pilot reset verification, note that offline views are scoped to the last pulled cohort for that single signed-in worker.
- **Wipe on sign-out and user switch:** signing out clears tokens, React Query cache, and the local IndexedDB database (`clearAllLocalData()`). If unsynced changes remain queued, the app prompts for confirmation before discarding the device copy. On a shared handset, signing in as a second employee triggers `enforceSessionBoundary()` and wipes any prior user's local rows before pulling the new user's cohort.
- **One service area per facility:** two ANMs at `PACHIRA_KAJRA` share the same server register, visits, and follow-up line list; each phone maintains its own local cache synchronized only when that phone syncs online.
- **Phone with no cached data:** connect to mobile data or Wi-Fi, sign in (or open Field Home / Settings → Sync → **Send now** / pull), and wait for the sync timestamp badge together with the signed-in Employee ID to update before going offline.

---

## 6. Rollback and troubleshooting

### Rollback procedure

If the reset failed partway or restored the wrong dataset, restore from the pre-reset dump taken in Step 1 and re-run migrations:

```powershell
$env:DATABASE_URL = "<pilot-postgres-connection-string>"
pg_restore --clean --if-exists --no-owner --no-privileges --dbname $env:DATABASE_URL $dumpFile
npm run db:migrate
```

Verify `/ready` returns `200` and row counts match expectations using `npm run db:inspect`.

### Troubleshooting

| Symptom / Error | Cause | Resolution |
|---|---|---|
| `password authentication failed for user ...` (`28P01`) | Stale or rotated `DATABASE_URL` password, or wrong Neon branch password | Copy the fresh pooled `DATABASE_URL` from the Neon console, update `$env:DATABASE_URL`, and retry |
| Timeout / 502 on first login or `/ready` after inactivity | Render free-tier web service (`hrp-pilot-api`) or Neon compute spun down | Wait 30–60s for cold start, hit `/ready` until `200`, or check `.github/workflows/keepalive.yml` |
| `0 migrations applied` or schema already up to date | Migration (e.g. `012_registration_vitals.sql`) was already recorded in `schema_migrations` | Expected idempotent behaviour; confirm the latest migration name via `/ready` or `npm run db:inspect` |
| `Refusing destructive seed in production` | `NODE_ENV=production` without `ALLOW_PRODUCTION_SEED=true` | Set `$env:ALLOW_PRODUCTION_SEED = "true"` only after confirming `DATABASE_URL` points to the pilot DB |
| `ROLE_FACILITY_MISMATCH` on CHO login | Outdated server build prior to allowing `CHO` at `HSC` | Redeploy `hrp-pilot-api` from the latest commit and confirm `/api/version` |
