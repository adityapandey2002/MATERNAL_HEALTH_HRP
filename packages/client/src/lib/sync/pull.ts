import { api } from "../api";
import { canUseLocalData } from "../crypto";
import type { LocalFollowUp, LocalPatient, LocalReferral, LocalVisit } from "../db/local-db";
import { followUpRepo, metaRepo, patientRepo, referralRepo, visitRepo } from "../db/repositories";
import { getCachedSession } from "../session-cache";
import { hasAccessToken } from "../token-store";

/**
 * The pull endpoint has historically returned both camelCase and snake_case
 * keys. Read either spelling and fall back to the column default.
 */
function pick<T>(row: Record<string, unknown>, camel: string, snake: string, fallback: T): T {
  return (row[camel] ?? row[snake] ?? fallback) as T;
}

function complicationsOf(row: Record<string, unknown>): string[] {
  const listed = row.hrpComplications ?? row.hrp_complications;

  if (Array.isArray(listed)) return listed as string[];

  const single = row.hrpComplication ?? row.hrp_complication;
  return single ? [String(single)] : [];
}

function toLocalPatient(p: Record<string, unknown>): LocalPatient {
  return {
    id: String(p.id),
    abhaId: pick(p, "abhaId", "abha_id", null),
    facilityId: String(p.facilityId ?? p.facility_id),
    registeredBy: String(p.registeredBy ?? p.registered_by),
    anmName: pick(p, "anmName", "anm_name", null),
    name: String(p.name ?? ""),
    age: Number(p.age ?? 0),
    phone: pick(p, "phone", "phone", null),
    address: pick(p, "address", "address", null),
    hrpReason: pick(p, "hrpReason", "hrp_reason", null),
    hrpComplication: pick(p, "hrpComplication", "hrp_complication", null),
    hrpComplications: complicationsOf(p),
    registrationHb: pick(p, "registrationHb", "registration_hb", null),
    registrationBpSystolic: pick(p, "registrationBpSystolic", "registration_bp_systolic", null),
    registrationBpDiastolic: pick(p, "registrationBpDiastolic", "registration_bp_diastolic", null),
    registrationBloodSugar: pick(p, "registrationBloodSugar", "registration_blood_sugar", null),
    anemiaGrade: pick(p, "anemiaGrade", "anemia_grade", null),
    ashaName: pick(p, "ashaName", "asha_name", null),
    ashaPhone: pick(p, "ashaPhone", "asha_phone", null),
    referred: Boolean(p.referred),
    referralFacilityType: pick(p, "referralFacilityType", "referral_facility_type", null),
    isHrp: Boolean(p.isHrp ?? p.is_hrp),
    followUpTrack: pick(p, "followUpTrack", "follow_up_track", null),
    followUpScheduledDate: pick(p, "followUpScheduledDate", "follow_up_scheduled_date", null),
    followUpStatus: String(p.followUpStatus ?? p.follow_up_status ?? "PENDING"),
    lmp: pick(p, "lmp", "lmp", null),
    edd: pick(p, "edd", "edd", null),
    gravida: Number(p.gravida ?? 0),
    para: Number(p.para ?? 0),
    abortions: Number(p.abortions ?? 0),
    riskFactors: pick(p, "riskFactors", "risk_factors", []),
    riskLevel: String(p.riskLevel ?? p.risk_level ?? "GREEN"),
    riskScore: Number(p.riskScore ?? p.risk_score ?? 0),
    isHighRisk: Boolean(p.isHighRisk ?? p.is_high_risk),
    createdAt: String(p.createdAt ?? p.created_at),
    updatedAt: String(p.updatedAt ?? p.updated_at),
    syncStatus: "synced",
  };
}

function toLocalVisit(v: Record<string, unknown>): LocalVisit {
  return {
    id: String(v.id),
    patientId: String(v.patientId ?? v.patient_id),
    facilityId: String(v.facilityId ?? v.facility_id),
    conductedBy: String(v.conductedBy ?? v.conducted_by),
    visitNumber: Number(v.visitNumber ?? v.visit_number ?? 1),
    visitDate: String(v.visitDate ?? v.visit_date),
    gestationalWeeks: Number(v.gestationalWeeks ?? v.gestational_weeks ?? 0),
    bpSystolic: (v.bpSystolic ?? v.bp_systolic ?? null) as number | null,
    bpDiastolic: (v.bpDiastolic ?? v.bp_diastolic ?? null) as number | null,
    hemoglobin: (v.hb ?? v.hemoglobin ?? null) as number | null,
    weight: (v.weight ?? null) as number | null,
    dangerSigns: (v.dangerSigns ?? v.danger_signs ?? []) as string[],
    supplements: (v.supplements ?? {
      ifa: Boolean(v.ifaGiven ?? v.ifa_given),
      calcium: Boolean(v.calciumGiven ?? v.calcium_given),
      albendazole: Boolean(v.albendazoleGiven ?? v.albendazole_given),
    }) as Record<string, boolean>,
    fcmAdministered: Boolean(v.fcmAdministered ?? v.fcm_administered),
    referred: Boolean(v.referred),
    notes: (v.notes ?? null) as string | null,
    createdAt: String(v.createdAt ?? v.created_at),
    updatedAt: String(v.updatedAt ?? v.updated_at),
    syncStatus: "synced",
  };
}

function toLocalReferral(r: Record<string, unknown>): LocalReferral {
  return {
    id: String(r.id),
    patientId: String(r.patientId ?? r.patient_id),
    fromFacilityId: String(r.fromFacilityId ?? r.from_facility_id),
    toFacilityId: String(r.toFacilityId ?? r.to_facility_id),
    referredBy: String(r.referredBy ?? r.referred_by),
    reason: String(r.reason ?? ""),
    urgency: String(r.urgency ?? "RED"),
    status: String(r.status ?? "PENDING"),
    respondedAt: (r.respondedAt ?? r.responded_at ?? null) as string | null,
    respondedBy: (r.respondedBy ?? r.responded_by ?? null) as string | null,
    createdAt: String(r.createdAt ?? r.created_at),
    updatedAt: String(r.updatedAt ?? r.updated_at),
    syncStatus: "synced",
  };
}
function toLocalFollowUp(f: Record<string, unknown>): LocalFollowUp {
  return {
    id: String(f.id),
    patientId: String(f.patientId ?? f.patient_id),
    assignedToUserId: String(f.assignedToUserId ?? f.assigned_to_user_id),
    assignedByUserId: String(f.assignedByUserId ?? f.assigned_by_user_id),
    level: String(f.level),
    track: String(f.track),
    status: (f.status ?? "PENDING") as LocalFollowUp["status"],
    scheduledDate: String(f.scheduledDate ?? f.scheduled_date),
    completedAt: (f.completedAt ?? f.completed_at ?? null) as string | null,
    completedByUserId: (f.completedByUserId ?? f.completed_by_user_id ?? null) as string | null,
    notes: (f.notes ?? null) as string | null,
    createdAt: String(f.createdAt ?? f.created_at),
    updatedAt: String(f.updatedAt ?? f.updated_at),
    fcmAdministered: (f.fcmAdministered ?? f.fcm_administered ?? null) as boolean | null,
    referralFacilityType: (f.referralFacilityType ?? f.referral_facility_type ?? null) as
      | "CHC_FRU"
      | "DH"
      | null,
    syncStatus: "synced",
  };
}

export async function pullCohort(): Promise<void> {
  if (!hasAccessToken()) return;
  if (!canUseLocalData()) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  try {
    const sinceRaw = await metaRepo.get("lastPulledAt");
    const since = sinceRaw ? new Date(sinceRaw) : undefined;
    const res = await api.sync.pull(since);
    for (const p of res.patients ?? [])
      await patientRepo.upsert(toLocalPatient(p as Record<string, unknown>));
    for (const v of res.visits ?? [])
      await visitRepo.upsert(toLocalVisit(v as Record<string, unknown>));
    for (const r of res.referrals ?? [])
      await referralRepo.upsert(toLocalReferral(r as Record<string, unknown>));
    for (const f of res.followUps ?? [])
      await followUpRepo.upsert(toLocalFollowUp(f as Record<string, unknown>));
    if (res.serverTimestamp)
      await metaRepo.set("lastPulledAt", new Date(res.serverTimestamp).toISOString());
    const cached = getCachedSession();
    if (cached?.user.id) await metaRepo.set("lastUserId", cached.user.id);
  } catch (err) {
    // Leave the existing cache intact; surface via sync status later.
    console.warn("[sync] pull failed:", err instanceof Error ? err.message : err);
  }
}
