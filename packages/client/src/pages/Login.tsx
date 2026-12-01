import type { Login } from "@hrp/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BrandMark } from "../components/ui/BrandMark";
import { CheckIcon, ShieldCheckIcon } from "../components/ui/Icons";
import { type ApiError, api } from "../lib/api";
import { setCachedSession } from "../lib/session-cache";
import { enforceSessionBoundary } from "../lib/session-isolation";
import { pullCohort } from "../lib/sync/pull";

const CAPABILITIES = [
  "Register high-risk pregnancies at the village level",
  "Record ANC vitals and danger signs offline",
  "Follow every HRP on a repeating 15-day cycle",
];

/** Shared demo logins must never ship in the pilot APK. */
const SHOW_DEMO_ACCESS = import.meta.env.VITE_DEMO_MODE !== "false";

export default function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState<Login>({ employeeId: "", password: "" });
  const [error, setError] = useState("");

  const loginMutation = useMutation({
    mutationFn: api.auth.login,
    onSuccess: async (data) => {
      // Clear first, then publish the new user. A component that reads
      // ["auth", "me"] between the response and the navigation must never see
      // the account that was signed in a moment ago.
      queryClient.clear();

      localStorage.setItem("accessToken", data.accessToken);
      setCachedSession(data.user);

      try {
        // The device may have last belonged to a colleague. Remove their rows
        // before this session can read the local database.
        await enforceSessionBoundary(data.user.id, queryClient);
      } catch {
        // A closed or unavailable database must not block sign-in; the boot
        // check runs again on the next load.
      }

      queryClient.setQueryData(["auth", "me"], data.user);
      void pullCohort();
      navigate("/", { replace: true });
    },
    onError: (err: ApiError) => {
      setError(err.message || "Invalid credentials");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    loginMutation.mutate(formData);
  };

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#095751] via-[#0d7a73] to-[#044c48] px-10 py-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -right-12 h-72 w-72 rounded-full bg-emerald-400/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-12 top-12 h-44 w-44 rounded-full bg-teal-300/15 blur-2xl"
        />

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-white/20 bg-white/10 p-1 shadow-inner backdrop-blur-md">
              <BrandMark size={42} variant="full" title={null} />
            </div>
            <div>
              <p className="text-base font-bold leading-tight text-white">Matru Suraksha</p>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                Araria district
              </p>
            </div>
          </div>

          <h1 className="mt-12 max-w-md text-3xl font-bold leading-tight tracking-tight text-white">
            Every high-risk pregnancy, followed to the last mile.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-emerald-100/90">
            A field-first register for ANMs, CHOs and district officers. Built to work when the
            network does not.
          </p>

          <ul className="mt-8 space-y-3">
            {CAPABILITIES.map((item) => (
              <li
                key={item}
                className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-sm font-medium text-white backdrop-blur-md"
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-400/25 text-emerald-200"
                >
                  <CheckIcon className="h-3.5 w-3.5" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 mt-12 flex items-start gap-2.5 rounded-2xl border border-white/20 bg-black/20 px-4 py-3.5 backdrop-blur-md">
          <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          <p className="text-xs leading-relaxed text-emerald-100/90">
            This public deployment carries synthetic demo data only. Do not enter real patient
            information.
          </p>
        </div>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-md space-y-4">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#095751] via-[#0d7a73] to-[#044c48] p-5 text-white shadow-xl shadow-teal-950/15 lg:hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-8 -right-6 h-32 w-32 rounded-full bg-emerald-400/15 blur-2xl"
            />
            <div className="relative z-10 flex items-center gap-3">
              <div className="rounded-2xl border border-white/20 bg-white/15 p-1 backdrop-blur-md">
                <BrandMark size={38} variant="full" title={null} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight text-white">Matru Suraksha</p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  Araria district · Field Care
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Sign in to your account
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Use the employee ID issued by your facility.
            </p>

            {error && (
              <div
                className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
                role="alert"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="employeeId" className="label">
                  Employee ID
                </label>
                <input
                  id="employeeId"
                  type="text"
                  autoComplete="username"
                  className="input mt-1.5 h-12"
                  value={formData.employeeId}
                  onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                  required
                  disabled={loginMutation.isPending}
                  placeholder="e.g. ANM001"
                />
              </div>
              <div>
                <label htmlFor="password" className="label">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  className="input mt-1.5 h-12"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                  disabled={loginMutation.isPending}
                  placeholder="Enter your password"
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-lg btn-block h-13"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                    />
                    Signing in…
                  </>
                ) : (
                  "Sign In"
                )}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl border border-teal-100 bg-gradient-to-r from-teal-50 via-cyan-50 to-blue-50 px-3 py-2.5 text-center text-xs font-semibold text-teal-900">
              <CheckIcon className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Sign in once with a connection to enable offline viewing.</span>
            </div>
          </div>

          {SHOW_DEMO_ACCESS ? (
            <div className="rounded-2xl border border-slate-200/80 border-l-[5px] border-l-teal-600 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                Demo access
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                ANM001 or CHO001 · password <span className="tnum font-bold">password123</span>.
                Synthetic data only.
              </p>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
