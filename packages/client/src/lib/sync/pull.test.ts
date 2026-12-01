import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/local-db";
import {
  clearAllLocalData,
  followUpRepo,
  metaRepo,
  patientRepo,
  referralRepo,
  visitRepo,
} from "../db/repositories";
import { enforceSessionBoundary } from "../session-isolation";

const mocks = vi.hoisted(() => ({
  pull: vi.fn(),
  hasAccessToken: vi.fn(() => true),
  canUseLocalData: vi.fn(() => true),
  getCachedSession: vi.fn(),
}));

vi.mock("../api", () => ({ api: { sync: { pull: mocks.pull } } }));
vi.mock("../token-store", () => ({ hasAccessToken: mocks.hasAccessToken }));
vi.mock("../crypto", async () => {
  const actual = await vi.importActual<typeof import("../crypto")>("../crypto");
  return { ...actual, canUseLocalData: mocks.canUseLocalData };
});
vi.mock("../session-cache", () => ({ getCachedSession: mocks.getCachedSession }));

import { pullCohort } from "./pull";

beforeEach(async () => {
  vi.clearAllMocks();
  await db.delete();
  await db.open();
  await clearAllLocalData();
  mocks.hasAccessToken.mockReturnValue(true);
  mocks.canUseLocalData.mockReturnValue(true);
  mocks.getCachedSession.mockReturnValue({
    user: {
      id: "anm-1",
      employeeId: "AR_PACHIRA_KAJRA_01",
      name: "SIMA KUMARI",
      phone: "7631381401",
      role: "ANM",
      facilityId: "fac-pachira",
      language: "hi",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    cachedAt: Date.now(),
  });
});

describe("pullCohort", () => {
  it("maps registration vitals, visit hb, referrals, and lastUserId into Dexie", async () => {
    mocks.pull.mockResolvedValue({
      patients: [
        {
          id: "pat-1",
          facilityId: "fac-pachira",
          registeredBy: "anm-1",
          anmName: "SIMA KUMARI",
          name: "Meera Devi",
          age: 24,
          phone: "9876543210",
          address: "Pachira",
          hrpReason: "HYPERTENSION",
          hrpComplication: "PIH",
          hrpComplications: ["PIH", "GDM"],
          registrationHb: 10.2,
          registrationBpSystolic: 152,
          registrationBpDiastolic: 96,
          registrationBloodSugar: 168,
          anemiaGrade: "MILD",
          referred: true,
          referralFacilityType: "CHC_FRU",
          isHrp: true,
          followUpStatus: "PENDING",
          riskFactors: [],
          riskLevel: "RED",
          riskScore: 70,
          isHighRisk: true,
          createdAt: "2026-11-01T00:00:00.000Z",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
      ],
      visits: [
        {
          id: "vis-1",
          patientId: "pat-1",
          facilityId: "fac-pachira",
          conductedBy: "anm-1",
          visitNumber: 1,
          visitDate: "2026-11-02T00:00:00.000Z",
          gestationalWeeks: 28,
          bpSystolic: 148,
          bpDiastolic: 92,
          hb: 9.4,
          weight: 54,
          dangerSigns: ["HYPERTENSION"],
          ifaGiven: true,
          calciumGiven: true,
          albendazoleGiven: false,
          fcmAdministered: false,
          referred: false,
          notes: "Checked BP",
          createdAt: "2026-11-02T00:00:00.000Z",
          updatedAt: "2026-11-02T00:00:00.000Z",
        },
      ],
      referrals: [
        {
          id: "ref-1",
          patientId: "pat-1",
          fromFacilityId: "fac-pachira",
          toFacilityId: "fac-raniganj",
          referredBy: "anm-1",
          reason: "PIH",
          urgency: "RED",
          status: "PENDING",
          respondedAt: null,
          respondedBy: null,
          createdAt: "2026-11-02T00:00:00.000Z",
          updatedAt: "2026-11-02T00:00:00.000Z",
        },
      ],
      followUps: [
        {
          id: "fu-1",
          patientId: "pat-1",
          assignedToUserId: "anm-1",
          assignedByUserId: "bhm-1",
          level: "BLOCK",
          track: "FIELD_15_DAY",
          status: "PENDING",
          scheduledDate: "2026-11-15T00:00:00.000Z",
          completedAt: null,
          completedByUserId: null,
          notes: null,
          createdAt: "2026-11-02T00:00:00.000Z",
          updatedAt: "2026-11-02T00:00:00.000Z",
        },
      ],
      serverTimestamp: "2026-11-02T12:00:00.000Z",
    });

    await pullCohort();

    const pat = await patientRepo.get("pat-1");
    expect(pat?.registrationBpSystolic).toBe(152);
    expect(pat?.registrationBpDiastolic).toBe(96);
    expect(pat?.registrationBloodSugar).toBe(168);
    expect(pat?.hrpComplications).toEqual(["PIH", "GDM"]);

    const vis = await visitRepo.get("vis-1");
    expect(vis?.hemoglobin).toBe(9.4);
    expect(vis?.supplements).toEqual({ ifa: true, calcium: true, albendazole: false });

    const refs = await referralRepo.listForPatient("pat-1");
    expect(refs).toHaveLength(1);
    expect(refs[0]?.id).toBe("ref-1");

    const fus = await followUpRepo.list();
    expect(fus).toHaveLength(1);

    expect(await metaRepo.get("lastPulledAt")).toBe("2026-11-02T12:00:00.000Z");
    expect(await metaRepo.get("lastUserId")).toBe("anm-1");
  });

  it("wipes prior user's local rows before pulling when userId changes", async () => {
    mocks.pull.mockResolvedValueOnce({
      patients: [
        {
          id: "pat-old",
          facilityId: "fac-gharb",
          registeredBy: "anm-old",
          name: "Old Patient",
          age: 23,
          referred: false,
          isHrp: true,
          followUpStatus: "PENDING",
          riskFactors: [],
          riskLevel: "AMBER",
          riskScore: 40,
          isHighRisk: true,
          createdAt: "2026-11-01T00:00:00.000Z",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
      ],
      visits: [],
      referrals: [],
      followUps: [],
      serverTimestamp: "2026-11-01T00:00:00.000Z",
    });
    mocks.getCachedSession.mockReturnValueOnce({
      user: {
        id: "anm-old",
        employeeId: "AR_GHARBANDHA_01",
        name: "PUJA KUMARI",
        phone: "8540973073",
        role: "ANM",
        facilityId: "fac-gharb",
        language: "hi",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      cachedAt: Date.now(),
    });
    await pullCohort();
    expect(await patientRepo.list()).toHaveLength(1);

    const switched = await enforceSessionBoundary("anm-new");
    expect(switched).toBe(true);
    expect(await patientRepo.list()).toHaveLength(0);
    expect(await metaRepo.get("lastPulledAt")).toBeNull();

    mocks.pull.mockResolvedValueOnce({
      patients: [],
      visits: [],
      referrals: [],
      followUps: [],
      serverTimestamp: "2026-11-03T00:00:00.000Z",
    });
    mocks.getCachedSession.mockReturnValueOnce({
      user: {
        id: "anm-new",
        employeeId: "AR_MOHNI_01",
        name: "REKHA KUMARI",
        phone: "8210697726",
        role: "ANM",
        facilityId: "fac-mohni",
        language: "hi",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      cachedAt: Date.now(),
    });

    await pullCohort();
    expect(mocks.pull).toHaveBeenLastCalledWith(undefined);
    expect(await metaRepo.get("lastUserId")).toBe("anm-new");
  });
});
