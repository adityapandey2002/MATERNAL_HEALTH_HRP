import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalFollowUp, LocalPatient } from "../lib/db/local-db";
import { db } from "../lib/db/local-db";
import { clearAllLocalData, opRepo, visitRepo } from "../lib/db/repositories";
import FollowUpsPage from "./FollowUps";

vi.mock("../lib/api", () => ({
  ApiError: class ApiError extends Error {
    constructor(
      public status: number,
      public data: unknown,
      message: string
    ) {
      super(message);
    }
  },
  api: {
    auth: { me: vi.fn() },
    hrp: {
      followUps: {
        list: vi.fn(),
        update: vi.fn(),
        recordVisit: vi.fn().mockRejectedValue(new Error("offline in test")),
      },
      patients: { list: vi.fn() },
    },
    patients: { list: vi.fn(), get: vi.fn() },
    visits: { byPatient: vi.fn() },
    sync: {
      pull: vi.fn().mockRejectedValue(new Error("offline in test")),
      push: vi.fn(),
    },
  },
}));

const PATIENT_ID = "11111111-1111-4111-8111-111111111111";
const ANM_ID = "33333333-3333-4333-8333-333333333333";

function makePatient(overrides: Partial<LocalPatient> = {}): LocalPatient {
  return {
    id: PATIENT_ID,
    abhaId: null,
    facilityId: "22222222-2222-4222-8222-222222222222",
    registeredBy: ANM_ID,
    anmName: "Asha Ben",
    name: "Patient",
    age: 24,
    phone: "9876543210",
    address: "Shivrajpur",
    hrpReason: "HYPERTENSION",
    hrpComplication: "PIH",
    registrationHb: null,
    anemiaGrade: null,
    ashaName: null,
    ashaPhone: null,
    referred: false,
    isHrp: true,
    followUpTrack: "FIELD_15_DAY",
    followUpScheduledDate: new Date().toISOString(),
    followUpStatus: "PENDING",
    lmp: "2026-08-01T00:00:00.000Z",
    edd: "2027-05-08T00:00:00.000Z",
    gravida: 1,
    para: 0,
    abortions: 0,
    riskFactors: [],
    riskLevel: "AMBER",
    riskScore: 40,
    isHighRisk: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    syncStatus: "synced",
    ...overrides,
  };
}

function makeFollowUp(overrides: Partial<LocalFollowUp> = {}): LocalFollowUp {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    patientId: PATIENT_ID,
    assignedToUserId: ANM_ID,
    assignedByUserId: "55555555-5555-4555-8555-555555555555",
    level: "ANM",
    track: "FIELD_15_DAY",
    status: "PENDING",
    scheduledDate: new Date().toISOString(),
    completedAt: null,
    completedByUserId: null,
    notes: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    syncStatus: "synced",
    fcmAdministered: null,
    ...overrides,
  };
}

const createWrapper = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
};

describe("FollowUpsPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(localStorage.getItem).mockReset();
    // Clear tables instead of closing the database: a live query from the
    // previous test may still be settling, and closing under it raises an
    // unhandled DatabaseClosedError.
    await clearAllLocalData();
  });

  it("renders the assigned follow-up contacts for the 15-day stage from the device cache", async () => {
    await db.patients.put(makePatient({ name: "Urgent Woman" }));
    await db.followUps.put(makeFollowUp());

    render(<FollowUpsPage />, { wrapper: createWrapper() });

    expect(await screen.findByText("Urgent Woman")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Mark complete for Urgent Woman/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Mark not reachable for Urgent Woman/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Call mother/i })).toBeInTheDocument();
  });

  it("writes a completion to the local store and queues it for sync", async () => {
    await db.patients.put(makePatient({ name: "Urgent Woman" }));
    const followUp = makeFollowUp();
    await db.followUps.put(followUp);

    render(<FollowUpsPage />, { wrapper: createWrapper() });

    fireEvent.click(await screen.findByRole("button", { name: /Mark complete for Urgent Woman/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Save & Complete Follow-up/i }));

    await vi.waitFor(async () => {
      const local = await db.followUps.get(followUp.id);
      expect(local?.status).toBe("COMPLETE");
      expect(local?.completedAt).not.toBeNull();
      expect(local?.syncStatus).toBe("pending");
    });

    const ops = await opRepo.list();
    expect(
      ops.some(
        (op) => op.entityType === "followUp" && op.entityId === followUp.id && op.op === "update"
      )
    ).toBe(true);
  });

  it("shows a referred woman's first cycle as awaiting block review", async () => {
    await db.patients.put(
      makePatient({ name: "Referred Woman", referred: true, followUpTrack: "BLOCK_15_DAY" })
    );
    await db.followUps.put(
      makeFollowUp({
        id: "66666666-6666-4666-8666-666666666666",
        assignedToUserId: "77777777-7777-4777-8777-777777777777",
        level: "BLOCK_NODAL",
        track: "BLOCK_15_DAY",
      })
    );

    render(<FollowUpsPage />, { wrapper: createWrapper() });

    expect(await screen.findByText("Referred Woman")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Awaiting block review/i })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Mark complete for Referred Woman/i })
    ).not.toBeInTheDocument();
  });

  it("shows the empty state when no follow-ups are assigned", async () => {
    render(<FollowUpsPage />, { wrapper: createWrapper() });

    expect(await screen.findByText("No follow-up list assigned yet")).toBeInTheDocument();
  });

  it("updates Dexie and pulls the next cycle on online save", async () => {
    const { api } = await import("../lib/api");
    vi.mocked(localStorage.getItem).mockImplementation((key: string) =>
      key === "accessToken" ? "token-1" : null
    );
    await db.patients.put(makePatient({ name: "Online Woman", lmp: "2026-06-01T00:00:00.000Z" }));
    const followUp = makeFollowUp();
    await db.followUps.put(followUp);

    const nextDue = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
    vi.mocked(api.patients.get).mockResolvedValue({
      id: PATIENT_ID,
      abhaId: null,
      facilityId: "22222222-2222-4222-8222-222222222222",
      registeredBy: ANM_ID,
      anmName: "Asha Ben",
      name: "Online Woman",
      age: 24,
      phone: "9876543210",
      address: "Shivrajpur",
      hrpReason: "HYPERTENSION",
      hrpComplication: "PIH",
      ashaName: null,
      ashaPhone: null,
      referred: false,
      isHrp: true,
      followUpTrack: "FIELD_15_DAY",
      followUpScheduledDate: new Date(),
      followUpStatus: "PENDING",
      lmp: new Date("2026-06-01T00:00:00.000Z"),
      edd: new Date("2027-03-08T00:00:00.000Z"),
      gravida: 1,
      para: 0,
      abortions: 0,
      riskFactors: [],
      riskLevel: "AMBER",
      riskScore: 40,
      isHighRisk: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(api.visits.byPatient).mockResolvedValue([]);
    vi.mocked(api.sync.pull)
      .mockResolvedValueOnce({
        patients: [],
        visits: [],
        referrals: [],
        followUps: [],
        serverTimestamp: new Date(),
      })
      .mockResolvedValueOnce({
        patients: [],
        visits: [],
        referrals: [],
        followUps: [
          {
            ...followUp,
            status: "COMPLETE",
            completedAt: new Date().toISOString(),
          },
          {
            ...followUp,
            id: "88888888-8888-4888-8888-888888888888",
            status: "PENDING",
            scheduledDate: nextDue,
          },
        ],
        serverTimestamp: new Date(),
      });
    vi.mocked(api.hrp.followUps.recordVisit).mockResolvedValueOnce({
      visit: {
        id: "77777777-7777-4777-8777-777777777777",
        patientId: PATIENT_ID,
        facilityId: "22222222-2222-4222-8222-222222222222",
        conductedBy: ANM_ID,
        visitNumber: 1,
        gestationalWeeks: 26,
        visitDate: new Date(),
        bpSystolic: null,
        bpDiastolic: null,
        hb: null,
        weight: null,
        fundalHeight: null,
        fetalHeartRate: null,
        dangerSigns: [],
        ifaGiven: true,
        calciumGiven: true,
        albendazoleGiven: false,
        fcmAdministered: false,
        referred: false,
        referralFacilityType: null,
        referralReason: null,
        referralFacilityId: null,
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      followUpId: followUp.id,
    });

    render(<FollowUpsPage />, { wrapper: createWrapper() });

    fireEvent.click(await screen.findByRole("button", { name: /Mark complete for Online Woman/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Save & Complete Follow-up/i }));

    expect(
      await screen.findByText(/Follow-up visit recorded\. The next 15-day check-up is scheduled\./)
    ).toBeInTheDocument();

    expect(vi.mocked(api.hrp.followUps.recordVisit)).toHaveBeenCalledWith(
      expect.objectContaining({
        patientId: PATIENT_ID,
        followUpId: followUp.id,
      })
    );
    expect(await visitRepo.byPatient(PATIENT_ID)).toHaveLength(1);
    expect((await db.followUps.get(followUp.id))?.status).toBe("COMPLETE");
    expect((await db.followUps.get("88888888-8888-4888-8888-888888888888"))?.status).toBe(
      "PENDING"
    );
    expect(await screen.findByText(/Completed .* · next due/)).toBeInTheDocument();
  });

  it("surfaces server validation errors instead of silently queuing offline", async () => {
    const { ApiError, api } = await import("../lib/api");
    await db.patients.put(makePatient({ name: "Error Woman" }));
    const followUp = makeFollowUp();
    await db.followUps.put(followUp);

    vi.mocked(api.hrp.followUps.recordVisit).mockRejectedValueOnce(
      new ApiError(400, null, "Bad request")
    );

    render(<FollowUpsPage />, { wrapper: createWrapper() });

    fireEvent.click(await screen.findByRole("button", { name: /Mark complete for Error Woman/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Save & Complete Follow-up/i }));

    expect(
      await screen.findByText(
        /Could not save the visit record\. Please check the values and retry\./
      )
    ).toBeInTheDocument();
    expect(await opRepo.count()).toBe(0);
    expect((await db.followUps.get(followUp.id))?.status).toBe("PENDING");
  });
});
