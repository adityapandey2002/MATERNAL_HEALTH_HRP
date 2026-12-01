import type { Facility, Patient } from "@hrp/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import type { LocalPatient } from "../lib/db/local-db";
import { clearAllLocalData, patientRepo } from "../lib/db/repositories";
import AddPatientPage from "./AddPatient";

vi.mock("../lib/api", () => ({
  api: {
    auth: { me: vi.fn() },
    facilities: { list: vi.fn() },
    hrp: {
      patients: {
        create: vi.fn(),
      },
    },
  },
}));

const patient: Patient = {
  id: "11111111-1111-4111-8111-111111111111",
  abhaId: null,
  facilityId: "22222222-2222-4222-8222-222222222222",
  registeredBy: "33333333-3333-4333-8333-333333333333",
  anmName: "Asha Ben",
  name: "Sita Devi",
  age: 24,
  phone: "9988776655",
  address: "Shivrajpur HSC",
  hrpComplication: "PIH",
  hrpReason: "HYPERTENSION",
  ashaName: null,
  ashaPhone: null,
  referred: false,
  isHrp: true,
  followUpStatus: "PENDING",
  lmp: new Date("2026-08-01"),
  edd: new Date("2027-05-08"),
  gravida: 0,
  para: 0,
  abortions: 0,
  riskFactors: [],
  riskLevel: "AMBER",
  riskScore: 40,
  isHighRisk: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const facility = (
  overrides: Partial<Facility> & Pick<Facility, "id" | "name" | "level">
): Facility => ({
  code: overrides.id.toUpperCase(),
  state: "Bihar",
  district: "Araria",
  block: "Raniganj",
  parentId: null,
  path: overrides.id,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const createWrapper = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/patients/new"]}>
        <Routes>
          <Route path="/patients/new" element={children} />
          <Route path="/follow-ups" element={<p>Follow-ups page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe("AddPatientPage", () => {
  beforeEach(async () => {
    await clearAllLocalData();
    vi.clearAllMocks();
    vi.mocked(api.auth.me).mockResolvedValue({
      id: "111",
      name: "Radha",
      employeeId: "ANM001",
      phone: "9988776655",
      role: "ANM",
      facilityId: "fac1",
      language: "en",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(api.facilities.list).mockResolvedValue([
      {
        id: "fac-1",
        code: "HSC001",
        name: "Shivrajpur HSC",
        level: "HSC",
        state: "Bihar",
        district: "Araria",
        block: "Araria",
        parentId: null,
        path: "fac-1",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    vi.mocked(api.hrp.patients.create).mockResolvedValue(patient);
  });

  it("shows the simplified 7-field intake form", () => {
    render(<AddPatientPage />, { wrapper: createWrapper() });

    expect(screen.getByRole("heading", { name: "Add case" })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Mother's full name/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Mobile number/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Age \(completed years\)/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Village \/ HWC/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^LMP/)).toBeInTheDocument();
    expect(screen.getByText(/^Complications/)).toBeInTheDocument();
    expect(screen.getByText(/Referring or not\?/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to HRP register" })).toBeInTheDocument();
  });

  it("requires mandatory fields before saving", () => {
    render(<AddPatientPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getByRole("button", { name: "Add to HRP register" }));

    expect(screen.getByText("Enter the mother's full name")).toBeInTheDocument();
    expect(screen.getByText("Enter her 10-digit mobile number")).toBeInTheDocument();
    expect(screen.getByText("Enter her age in completed years")).toBeInTheDocument();
    expect(screen.getByText("Select at least one HRP complication")).toBeInTheDocument();
    expect(api.hrp.patients.create).not.toHaveBeenCalled();
  });

  it("lists the ANM's own village wards instead of the HSC row", async () => {
    localStorage.getItem = vi.fn((key: string) => {
      if (key !== "hrp-cached-session") return null;
      return JSON.stringify({
        user: {
          id: "111",
          name: "Radha",
          employeeId: "ANM001",
          phone: "9988776655",
          role: "ANM",
          facilityId: "fac-1",
          language: "en",
          isActive: true,
        },
        cachedAt: Date.now(),
      });
    });

    vi.mocked(api.facilities.list).mockResolvedValue([
      facility({ id: "fac-1", code: "GHARBANDHA", name: "Gharbandha", level: "HSC" }),
      facility({
        id: "vil-04",
        code: "GHARBANDHA_WARD_NO_04",
        name: "Gharbandha Ward No 04",
        level: "VILLAGE",
        parentId: "fac-1",
      }),
      facility({
        id: "vil-13",
        code: "GHARBANDHA_WARD_NO_13",
        name: "Gharbandha Ward No 13",
        level: "VILLAGE",
        parentId: "fac-1",
      }),
      facility({
        id: "vil-mohni",
        code: "MOHNI_WARD_NO_06",
        name: "Mohni Ward No 06",
        level: "VILLAGE",
        parentId: "fac-other",
      }),
    ]);

    render(<AddPatientPage />, { wrapper: createWrapper() });

    expect(
      await screen.findByRole("option", { name: "Gharbandha Ward No 04" })
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Gharbandha Ward No 13" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Gharbandha$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Mohni Ward No 06" })).not.toBeInTheDocument();
  });

  it("saves the registration and navigates to follow-ups", async () => {
    render(<AddPatientPage />, { wrapper: createWrapper() });

    await screen.findByRole("option", { name: /Shivrajpur HSC/i });

    fireEvent.change(screen.getByLabelText(/^Mother's full name/), {
      target: { value: "Sita Devi" },
    });
    fireEvent.change(screen.getByLabelText(/^Mobile number/), {
      target: { value: "9988776655" },
    });
    fireEvent.change(screen.getByLabelText(/^Age \(completed years\)/), {
      target: { value: "24" },
    });
    fireEvent.change(screen.getByLabelText(/^Village \/ HWC/), {
      target: { value: "fac-1" },
    });
    fireEvent.change(screen.getByLabelText(/^LMP/), {
      target: { value: "2026-08-01" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /PIH/i }));

    fireEvent.change(screen.getByLabelText(/Systolic/i), { target: { value: "148" } });
    fireEvent.change(screen.getByLabelText(/Diastolic/i), { target: { value: "94" } });

    fireEvent.click(screen.getByRole("button", { name: "Add to HRP register" }));

    await vi.waitFor(() => {
      expect(screen.getByText("Follow-ups page")).toBeInTheDocument();
    });
  });

  it("warns when the same name is already registered at the facility", async () => {
    localStorage.getItem = vi.fn((key: string) => {
      if (key !== "hrp-cached-session") return null;
      return JSON.stringify({
        user: {
          id: "111",
          name: "Radha",
          employeeId: "ANM001",
          phone: "9988776655",
          role: "ANM",
          facilityId: "fac1",
          language: "en",
          isActive: true,
        },
        cachedAt: Date.now(),
      });
    });

    const existing: LocalPatient = {
      id: "existing-1",
      abhaId: null,
      facilityId: "fac1",
      registeredBy: "111",
      anmName: "Radha",
      name: "Sita Devi",
      age: 24,
      phone: "9988776655",
      address: null,
      hrpComplication: "PIH",
      hrpReason: "HYPERTENSION",
      registrationHb: null,
      anemiaGrade: null,
      ashaName: null,
      ashaPhone: null,
      referred: false,
      isHrp: true,
      followUpTrack: null,
      followUpScheduledDate: null,
      followUpStatus: "PENDING",
      lmp: null,
      edd: null,
      gravida: 0,
      para: 0,
      abortions: 0,
      riskFactors: [],
      riskLevel: "AMBER",
      riskScore: 40,
      isHighRisk: true,
      createdAt: "2026-10-31T00:00:00Z",
      updatedAt: "2026-10-31T00:00:00Z",
      syncStatus: "synced",
    };
    await patientRepo.upsert(existing);

    render(<AddPatientPage />, { wrapper: createWrapper() });

    const nameInput = screen.getByLabelText(/^Mother's full name/);
    fireEvent.change(nameInput, { target: { value: "  sita   devi " } });
    fireEvent.blur(nameInput);

    expect(await screen.findByText(/already registered at this facility/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sita Devi" })).toHaveAttribute(
      "href",
      "/patients/existing-1"
    );

    await clearAllLocalData();
  });

  it("shows referral destination dropdown when Yes is selected", async () => {
    render(<AddPatientPage />, { wrapper: createWrapper() });

    expect(screen.queryByLabelText(/Referral destination facility/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/Yes — Refer case/i));

    const select = screen.getByLabelText(/Referral destination facility/i);
    expect(select).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /CHC \/ FRU/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /DH \/ Sadar Hospital/i })).toBeInTheDocument();
  });

  it("displays the generated unique patient ID on the intake form", () => {
    render(<AddPatientPage />, { wrapper: createWrapper() });
    expect(screen.getByText(/Unique Patient ID:/i)).toBeInTheDocument();
    expect(screen.getByText(/MS-2026-/i)).toBeInTheDocument();
  });

  it("shows Hb input and validates single-line anemia grade when complication includes ANEMIA", () => {
    render(<AddPatientPage />, { wrapper: createWrapper() });

    expect(screen.queryByLabelText(/Haemoglobin \(Hb\)/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: /^Anemia/i }));

    const hbInput = screen.getByLabelText(/Haemoglobin \(Hb\)/i);
    expect(hbInput).toBeInTheDocument();

    fireEvent.change(hbInput, { target: { value: "6.5" } });
    expect(screen.getByText("Severe Anemia · < 7 g/dL")).toBeInTheDocument();

    fireEvent.change(hbInput, { target: { value: "7.8" } });
    expect(screen.getByText("Moderate Anemia · 7–9.9 g/dL")).toBeInTheDocument();

    fireEvent.change(hbInput, { target: { value: "10.4" } });
    expect(screen.getByText("Mild Anemia · 10–10.9 g/dL")).toBeInTheDocument();

    fireEvent.change(hbInput, { target: { value: "12.0" } });
    expect(screen.getByText("Normal · ≥ 11 g/dL")).toBeInTheDocument();

    // Verify verbose multi-line reference box is removed
    expect(screen.queryByText(/NHM Anemia Classification/i)).not.toBeInTheDocument();
  });

  it("submits multiple complications, referralFacilityType, and registrationHb", async () => {
    render(<AddPatientPage />, { wrapper: createWrapper() });

    await screen.findByRole("option", { name: /Shivrajpur HSC/i });

    fireEvent.change(screen.getByLabelText(/^Mother's full name/), {
      target: { value: "Anjali Kumari" },
    });
    fireEvent.change(screen.getByLabelText(/^Mobile number/), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText(/^Age \(completed years\)/), {
      target: { value: "22" },
    });
    fireEvent.change(screen.getByLabelText(/^Village \/ HWC/), {
      target: { value: "fac-1" },
    });
    fireEvent.change(screen.getByLabelText(/^LMP/), {
      target: { value: "2026-08-01" },
    });

    // Multi-select complications: Anemia and PIH
    fireEvent.click(screen.getByRole("checkbox", { name: /^Anemia/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /PIH/i }));

    const hbInput = screen.getByLabelText(/Haemoglobin \(Hb\)/i);
    fireEvent.change(hbInput, { target: { value: "6.8" } });

    fireEvent.change(screen.getByLabelText(/Systolic/i), { target: { value: "150" } });
    fireEvent.change(screen.getByLabelText(/Diastolic/i), { target: { value: "96" } });

    // Select referral to DH (District Sadar Hospital)
    fireEvent.click(screen.getByLabelText(/Yes — Refer case/i));
    fireEvent.change(screen.getByLabelText(/Referral destination facility/i), {
      target: { value: "DH" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Add to HRP register" }));

    await vi.waitFor(async () => {
      const all = await patientRepo.list();
      expect(all).toHaveLength(1);
      const saved = all[0];
      if (!saved) {
        throw new Error("Patient not saved in repository");
      }
      expect(saved.name).toBe("Anjali Kumari");
      expect(saved.hrpComplication).toBe("ANEMIA");
      expect(saved.hrpComplications).toContain("ANEMIA");
      expect(saved.hrpComplications).toContain("PIH");
      expect(saved.registrationHb).toBe(6.8);
      expect(saved.registrationBpSystolic).toBe(150);
      expect(saved.registrationBpDiastolic).toBe(96);
      expect(saved.anemiaGrade).toBe("SEVERE");
      expect(saved.referred).toBe(true);
      expect(saved.referralFacilityType).toBe("DH");
    });
  });

  it("requires the measurement that matches each selected complication", async () => {
    render(<AddPatientPage />, { wrapper: createWrapper() });

    await screen.findByRole("option", { name: /Shivrajpur HSC/i });

    const fillBasics = () => {
      fireEvent.change(screen.getByLabelText(/^Mother's full name/), {
        target: { value: "Meena Devi" },
      });
      fireEvent.change(screen.getByLabelText(/^Mobile number/), {
        target: { value: "9876543210" },
      });
      fireEvent.change(screen.getByLabelText(/^Age \(completed years\)/), {
        target: { value: "26" },
      });
      fireEvent.change(screen.getByLabelText(/^Village \/ HWC/), {
        target: { value: "fac-1" },
      });
      fireEvent.change(screen.getByLabelText(/^LMP/), {
        target: { value: "2026-08-01" },
      });
    };

    fillBasics();
    fireEvent.click(screen.getByRole("checkbox", { name: /^PIH/ }));
    expect(screen.getByLabelText(/Systolic/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add to HRP register" }));
    expect(screen.getByText("Enter the systolic pressure")).toBeInTheDocument();
    expect(screen.getByText("Enter the diastolic pressure")).toBeInTheDocument();
    expect(await patientRepo.list()).toHaveLength(0);

    fireEvent.change(screen.getByLabelText(/Systolic/i), { target: { value: "90" } });
    fireEvent.change(screen.getByLabelText(/Diastolic/i), { target: { value: "95" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to HRP register" }));
    expect(screen.getByText("Systolic must be higher than diastolic")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Systolic/i), { target: { value: "150" } });
    fireEvent.change(screen.getByLabelText(/Diastolic/i), { target: { value: "96" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /^GDM/ }));

    const sugarInput = screen.getByLabelText(/Blood sugar — mg\/dL/);
    expect(sugarInput).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add to HRP register" }));
    expect(screen.getByText("Enter the blood sugar value (mg/dL)")).toBeInTheDocument();

    fireEvent.change(sugarInput, { target: { value: "168" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to HRP register" }));

    await vi.waitFor(async () => {
      const [saved] = await patientRepo.list();
      expect(saved?.registrationBpSystolic).toBe(150);
      expect(saved?.registrationBpDiastolic).toBe(96);
      expect(saved?.registrationBloodSugar).toBe(168);
    });
  });
});
