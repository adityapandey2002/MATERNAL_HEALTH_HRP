import { z } from "zod";
import { HrpReason } from "./hrp-reasons.js";
import {
  AnemiaGrade,
  BooleanInput,
  DangerSign,
  DateInput,
  FacilityLevel,
  FacilitySchema,
  HrpComplication,
  PatientSchema,
  ReferralFacilityType,
  ReferralSchema,
  RiskLevel,
  SupervisionAlertSchema,
  SyncQueueSchema,
  UserRole,
  UserSchema,
  VisitSchema,
} from "./types.js";

/**
 * Create payloads.
 *
 * `facility_id` and the acting user are derived from the access token on the
 * server, so they are not part of the client-supplied contract. Accepting
 * them would let a client record data against another facility.
 *
 * The payload stays a ZodObject (rather than being wrapped in `.superRefine`)
 * so `partial()` and `extend()` keep working for updates and sync. The
 * cross-field vitals rule is applied to the create schema only.
 */
const PatientWriteSchema = PatientSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  riskLevel: true,
  riskScore: true,
  isHighRisk: true,
  facilityId: true,
  registeredBy: true,
  anmName: true,
});

function selectedComplications(value: {
  hrpComplication?: HrpComplication | null;
  hrpComplications?: HrpComplication[];
}): HrpComplication[] {
  const listed = value.hrpComplications ?? [];

  if (value.hrpComplication && !listed.includes(value.hrpComplication)) {
    return [...listed, value.hrpComplication];
  }

  return listed;
}

/**
 * A complication selects the measurement that defines it. Only the create
 * path enforces this: historical rows and partial updates may hold any subset.
 */
function validateRegistrationVitals(
  value: z.infer<typeof PatientWriteSchema>,
  ctx: z.RefinementCtx
): void {
  const systolic = value.registrationBpSystolic ?? null;
  const diastolic = value.registrationBpDiastolic ?? null;
  const complications = selectedComplications(value);

  if ((systolic === null) !== (diastolic === null)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [systolic === null ? "registrationBpSystolic" : "registrationBpDiastolic"],
      message: "Record both systolic and diastolic blood pressure",
    });
  }

  if (systolic !== null && diastolic !== null && systolic <= diastolic) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["registrationBpSystolic"],
      message: "Systolic pressure must be higher than diastolic pressure",
    });
  }

  if (complications.includes("ANEMIA") && (value.registrationHb ?? null) === null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["registrationHb"],
      message: "Haemoglobin is required when anaemia is selected",
    });
  }

  if (complications.includes("PIH") && (systolic === null || diastolic === null)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["registrationBpSystolic"],
      message: "Blood pressure is required when PIH is selected",
    });
  }

  if (complications.includes("GDM") && (value.registrationBloodSugar ?? null) === null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["registrationBloodSugar"],
      message: "Blood sugar is required when gestational diabetes is selected",
    });
  }
}

export const CreatePatientSchema = PatientWriteSchema.superRefine(validateRegistrationVitals);

export const UpdatePatientSchema = PatientWriteSchema.partial();

export const CreateVisitSchema = VisitSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  facilityId: true,
  conductedBy: true,
});

export const UpdateVisitSchema = CreateVisitSchema.partial();

export const CreateReferralSchema = ReferralSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  status: true,
  respondedAt: true,
  respondedBy: true,
  fromFacilityId: true,
  referredBy: true,
});

export const LoginSchema = z.object({
  employeeId: z.string().min(1),
  password: z.string().min(6),
  fcmToken: z.string().optional(),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export const PaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export const PatientFilterSchema = z.object({
  facilityId: z.string().uuid().optional(),
  registeredBy: z.string().uuid().optional(),
  anmName: z.string().optional(),
  hrpReason: HrpReason.optional(),
  riskLevel: RiskLevel.optional(),
  isHighRisk: BooleanInput.optional(),
  search: z.string().optional(),
  gestationalWeeksMin: z.coerce.number().optional(),
  gestationalWeeksMax: z.coerce.number().optional(),
});

export const VisitFilterSchema = z.object({
  patientId: z.string().uuid().optional(),
  facilityId: z.string().uuid().optional(),
  conductedBy: z.string().uuid().optional(),
  dateFrom: DateInput.optional(),
  dateTo: DateInput.optional(),
});

export const SupervisionFilterSchema = z.object({
  facilityId: z.string().uuid().optional(),
  type: SupervisionAlertSchema.shape.type.optional(),
  severity: RiskLevel.optional(),
  acknowledged: BooleanInput.optional(),
  dateFrom: DateInput.optional(),
  dateTo: DateInput.optional(),
});

export const ReferralFilterSchema = z.object({
  status: z.enum(["PENDING", "ACCEPTED", "REJECTED", "COMPLETED"]).optional(),
  patientId: z.string().uuid().optional(),
  fromFacilityId: z.string().uuid().optional(),
  toFacilityId: z.string().uuid().optional(),
});

export const SyncPatientSchema = PatientWriteSchema.extend({
  id: z.string().uuid().optional(),
  updatedAt: DateInput.optional(),
});

export const SyncVisitSchema = CreateVisitSchema.extend({
  id: z.string().uuid().optional(),
  updatedAt: DateInput.optional(),
});

export const SyncReferralSchema = CreateReferralSchema.extend({
  id: z.string().uuid().optional(),
  updatedAt: DateInput.optional(),
});

export const SyncFollowUpSchema = z.object({
  id: z.string().uuid().optional(),
  patientId: z.string().uuid(),
  status: z.enum(["COMPLETE", "PENDING", "NOT_REACHABLE"]).optional(),
  notes: z.string().nullable().optional(),
  completedAt: DateInput.optional(),
  updatedAt: DateInput.optional(),
});

export const SyncPayloadSchema = z.object({
  patients: z.array(SyncPatientSchema).max(100).optional(),
  visits: z.array(SyncVisitSchema).max(100).optional(),
  referrals: z.array(SyncReferralSchema).max(100).optional(),
  followUps: z.array(SyncFollowUpSchema).max(100).optional(),
  lastSyncTimestamp: DateInput.optional(),
});

export const SyncPullQuerySchema = z.object({
  since: DateInput.optional(),
});

export const SyncResponseSchema = z.object({
  patients: z.array(PatientSchema).optional(),
  visits: z.array(VisitSchema).optional(),
  referrals: z.array(ReferralSchema).optional(),
  followUps: z.array(z.any()).optional(),
  serverTimestamp: z.date(),
  conflicts: z
    .array(
      z.object({
        entityType: z.string(),
        entityId: z.string(),
        serverVersion: z.unknown(),
        clientVersion: z.unknown(),
      })
    )
    .optional(),
  rejected: z
    .array(
      z.object({
        entityType: z.string(),
        entityId: z.string().optional(),
        reason: z.string(),
      })
    )
    .optional(),
});

export type CreatePatient = z.infer<typeof CreatePatientSchema>;
export type UpdatePatient = z.infer<typeof UpdatePatientSchema>;
export type CreateVisit = z.infer<typeof CreateVisitSchema>;
export type UpdateVisit = z.infer<typeof UpdateVisitSchema>;
export type CreateReferral = z.infer<typeof CreateReferralSchema>;
export type Login = z.infer<typeof LoginSchema>;
export type RefreshToken = z.infer<typeof RefreshTokenSchema>;
export type Pagination = z.infer<typeof PaginationSchema>;
export type PatientFilter = z.infer<typeof PatientFilterSchema>;
export type VisitFilter = z.infer<typeof VisitFilterSchema>;
export type SupervisionFilter = z.infer<typeof SupervisionFilterSchema>;
export type ReferralFilter = z.infer<typeof ReferralFilterSchema>;
export type SyncPatient = z.infer<typeof SyncPatientSchema>;
export type SyncFollowUp = z.infer<typeof SyncFollowUpSchema>;
export type SyncVisit = z.infer<typeof SyncVisitSchema>;
export type SyncReferral = z.infer<typeof SyncReferralSchema>;
export type SyncPayload = z.infer<typeof SyncPayloadSchema>;
export type SyncResponse = z.infer<typeof SyncResponseSchema>;
export type SyncPullQuery = z.infer<typeof SyncPullQuerySchema>;

/* ============================================================================
 * HRP follow-up schemas
 * ============================================================================ */

export const CreateFollowUpSchema = z.object({
  patientId: z.string().uuid(),
  assignedToUserId: z.string().uuid(),
  assignedByUserId: z.string().uuid(),
  level: z.enum(["BLOCK_NODAL", "CHO", "ANM"]),
  track: z.enum(["BLOCK_15_DAY", "FIELD_15_DAY"]),
  scheduledDate: z.string().datetime(),
  notes: z.string().nullable().optional(),
});

export const UpdateFollowUpSchema = z.object({
  status: z.enum(["COMPLETE", "PENDING", "NOT_REACHABLE"]),
  notes: z.string().nullable().optional(),
  completedAt: DateInput.optional(),
  /**
   * FCM (Ferric Carboxymaltose) administered during this follow-up contact.
   * Only applicable for SEVERE or MODERATE anemia patients.
   * Block and district helpdesk staff can record this.
   */
  fcmAdministered: z.boolean().nullable().optional(),
});

export const UpsertFollowUpStatusSchema = UpdateFollowUpSchema.extend({
  patientId: z.string().uuid(),
});

export const FollowUpFilterSchema = z.object({
  status: z.enum(["COMPLETE", "PENDING", "NOT_REACHABLE"]).optional(),
  track: z.enum(["BLOCK_15_DAY", "FIELD_15_DAY"]).optional(),
  assignedToUserId: z.string().uuid().optional(),
  patientId: z.string().uuid().optional(),
  facilityId: z.string().uuid().optional(),
  dueBefore: z.string().datetime().optional(),
  dueAfter: z.string().datetime().optional(),
});

export const ScheduleFollowUpSchema = z.object({
  patientId: z.string().uuid(),
  identifiedDate: z.string().datetime(),
});

export const NodalDashboardSchema = z.object({
  facilityId: z.string().uuid(),
  nodalLevel: z.enum(["BLOCK", "DISTRICT"]),
});

export const FieldLevelActivateSchema = z.object({
  facilityId: z.string().uuid(),
  districtListId: z.string().uuid(),
});

export const FieldLevelDeactivateSchema = z.object({
  facilityId: z.string().uuid(),
});

export type CreateFollowUp = z.infer<typeof CreateFollowUpSchema>;
export type UpdateFollowUp = z.infer<typeof UpdateFollowUpSchema>;
export type UpsertFollowUpStatus = z.infer<typeof UpsertFollowUpStatusSchema>;
export type FollowUpFilter = z.infer<typeof FollowUpFilterSchema>;
export type ScheduleFollowUp = z.infer<typeof ScheduleFollowUpSchema>;
export type NodalDashboardParams = z.infer<typeof NodalDashboardSchema>;
export type FieldLevelActivate = z.infer<typeof FieldLevelActivateSchema>;
export type FieldLevelDeactivate = z.infer<typeof FieldLevelDeactivateSchema>;
export type FollowUp = Omit<z.infer<typeof CreateFollowUpSchema>, "scheduledDate"> & {
  id: string;
  status: "COMPLETE" | "PENDING" | "NOT_REACHABLE";
  completedAt: Date | string | null;
  completedByUserId: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  scheduledDate: Date | string;
  fcmAdministered?: boolean | null;
  referralFacilityType?: ReferralFacilityType | null;
};

/**
 * A follow-up row with the patient and attribution context the shared line
 * list needs. The server joins these in; the client never re-fetches users to
 * label a row.
 */
export interface FollowUpListItem extends FollowUp {
  patientName: string;
  patientAge: number;
  patientPhone: string | null;
  patientRiskLevel: RiskLevel;
  hrpComplication: HrpComplication | null;
  /** Multi-select complications for this patient. */
  hrpComplications?: HrpComplication[] | null;
  /** Hb recorded at registration — drives anemia badge and FCM eligibility. */
  registrationHb: number | null;
  /** Computed anemia grade for this patient (from registrationHb). */
  anemiaGrade: AnemiaGrade | null;
  village: string | null;
  /** Block the patient's facility belongs to, for district roll-ups. */
  blockName: string | null;
  /** Referral facility type (CHC_FRU or DH) if referred. */
  referralFacilityType?: ReferralFacilityType | null;
  assignedToName: string | null;
  assignedToRole: string | null;
  completedByName: string | null;
  completedByRole: string | null;
  /** Whether FCM was administered in the most recent completed contact. */
  fcmAdministered: boolean | null;
}

export const DispatchFollowUpSchema = z.object({
  patientIds: z.array(z.string().uuid()).min(1).max(100),
  assignedToUserId: z.string().uuid(),
  scheduledDate: z.string().datetime().optional(),
  notes: z.string().nullable().optional(),
});

export type DispatchFollowUp = z.infer<typeof DispatchFollowUpSchema>;

export const RecordFollowUpVisitSchema = z.object({
  patientId: z.string().uuid(),
  followUpId: z.string().uuid().nullable().optional(),
  visitDate: DateInput,
  visitNumber: z.number().int().min(1),
  gestationalWeeks: z.number().min(0).max(45),
  bpSystolic: z.number().int().nullable().optional(),
  bpDiastolic: z.number().int().nullable().optional(),
  hb: z.number().nullable().optional(),
  weight: z.number().nullable().optional(),
  fundalHeight: z.number().nullable().optional(),
  fetalHeartRate: z.number().int().nullable().optional(),
  dangerSigns: z.array(DangerSign).default([]),
  ifaGiven: z.boolean().default(false),
  calciumGiven: z.boolean().default(false),
  albendazoleGiven: z.boolean().default(false),
  fcmAdministered: z.boolean().default(false),
  referred: z.boolean().default(false),
  referralFacilityType: ReferralFacilityType.nullable().optional(),
  referralReason: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export type RecordFollowUpVisit = z.infer<typeof RecordFollowUpVisitSchema>;

/* ============================================================================
 * Staff provisioning — delegated account creation down the hierarchy
 * ============================================================================ */

/** Roles a BHM or DHS may provision, per the final hierarchy. */
export const ProvisionableRole = z.enum([
  "ANM",
  "CHO",
  "HRP_HELPDESK_BLOCK",
  "BHM",
  "HRP_HELPDESK_DISTRICT",
]);

export const CreateStaffSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(120),
  phone: z.string().regex(/^\d{10}$/),
  password: z.string().min(8).max(72),
  role: ProvisionableRole,
  facilityId: z.string().uuid(),
});

export type CreateStaff = z.infer<typeof CreateStaffSchema>;

export const UpdateStaffSchema = z
  .object({
    name: z.string().min(2).max(120).optional(),
    email: z.string().email().max(120).optional(),
    phone: z.string().regex(/^\d{10}$/).optional(),
    facilityId: z.string().uuid().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: "Provide at least one field to update",
  });

export type UpdateStaff = z.infer<typeof UpdateStaffSchema>;

export const STAFF_ROLE_LABEL: Record<z.infer<typeof ProvisionableRole>, string> = {
  ANM: "ANM · village",
  CHO: "CHO · facility",
  HRP_HELPDESK_BLOCK: "HRP Helpdesk · block",
  BHM: "BHM · block nodal officer",
  HRP_HELPDESK_DISTRICT: "HRP Helpdesk · district",
};

export const StaffMemberSchema = z.object({
  id: z.string().uuid(),
  employeeId: z.string().min(1),
  name: z.string().min(1),
  email: z.string().nullable().optional(),
  phone: z.string().min(1),
  role: UserRole,
  facilityId: z.string().uuid(),
  facilityName: z.string().nullable().optional(),
  isActive: z.boolean(),
  createdAt: DateInput,
});

export type StaffMember = z.infer<typeof StaffMemberSchema>;

/* ============================================================================
 * Extended patient filter with HRP-specific fields
 * ============================================================================ */

export const HrpPatientFilterSchema = PatientFilterSchema.extend({
  isHrp: BooleanInput.optional(),
  isReferred: BooleanInput.optional(),
  hrpComplication: HrpComplication.optional(),
  followUpStatus: z.enum(["COMPLETE", "PENDING", "NOT_REACHABLE"]).optional(),
});

export type HrpPatientFilter = z.infer<typeof HrpPatientFilterSchema>;

export const apiSchemas = {
  patient: {
    create: CreatePatientSchema,
    update: UpdatePatientSchema,
    filter: PatientFilterSchema,
    hrpFilter: HrpPatientFilterSchema,
  },
  visit: { create: CreateVisitSchema, update: UpdateVisitSchema, filter: VisitFilterSchema },
  referral: { create: CreateReferralSchema, filter: ReferralFilterSchema },
  followUp: {
    create: CreateFollowUpSchema,
    update: UpdateFollowUpSchema,
    upsertStatus: UpsertFollowUpStatusSchema,
    filter: FollowUpFilterSchema,
    schedule: ScheduleFollowUpSchema,
    dispatch: DispatchFollowUpSchema,
    recordVisit: RecordFollowUpVisitSchema,
  },
  nodal: { dashboard: NodalDashboardSchema },
  fieldLevel: {
    activate: FieldLevelActivateSchema,
    deactivate: FieldLevelDeactivateSchema,
  },
  auth: {
    login: LoginSchema,
    refresh: RefreshTokenSchema,
    staff: CreateStaffSchema,
    staffUpdate: UpdateStaffSchema,
  },
  pagination: PaginationSchema,
  supervision: { filter: SupervisionFilterSchema },
  sync: { payload: SyncPayloadSchema, response: SyncResponseSchema, pull: SyncPullQuerySchema },
} as const;
