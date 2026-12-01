import { format } from "date-fns";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckIcon,
  PlusIcon,
  SyncIcon,
} from "../components/ui/Icons";
import { Panel, PanelBody } from "../components/ui/Panel";
import { useLocalFollowUpItems, useLocalPatients } from "../lib/db/queries";
import { buildFollowUpLineList, isBreached } from "../lib/hrp";
import { useSessionUser } from "../lib/session";
import { syncNow, useSyncStatus } from "../lib/sync/engine";
import { pullCohort } from "../lib/sync/pull";
import { isOnline, onOnlineChange } from "../utils/sw";

/**
 * One sentence pair for the status strip. Kept out of the JSX so the screen
 * stays readable and the wording lives in one place.
 */
function describeSyncStrip({
  online,
  pendingChanges,
  pendingContacts,
  lastError,
}: {
  online: boolean;
  pendingChanges: number;
  pendingContacts: number;
  lastError: string | null;
}): { title: string; detail: string; failed: boolean } {
  const pluralChanges = pendingChanges === 1 ? "change" : "changes";
  if (!online) {
    const title = "Offline — records are saved on this device";
    const detail =
      pendingChanges > 0
        ? `${pendingChanges} ${pluralChanges} will sync when the connection returns.`
        : "Everything recorded here stays on this device until the connection returns.";
    return { title, detail, failed: false };
  }
  // A rejection is not the same as "waiting": the server refused the row, so
  // it will never appear at block level until the worker sees why.
  if (lastError) {
    return {
      title:
        pendingChanges > 0
          ? `${pendingChanges} ${pluralChanges} could not be sent`
          : "A change could not be sent",
      detail: lastError,
      failed: true,
    };
  }
  if (pendingChanges > 0) {
    return {
      title: `${pendingChanges} ${pluralChanges} waiting to sync`,
      detail: "They will be sent automatically. You can also send them now.",
      failed: false,
    };
  }
  return {
    title: "All follow-ups on track",
    detail: `${pendingContacts} pending contact${pendingContacts === 1 ? "" : "s"} in your village list.`,
    failed: false,
  };
}

/**
 * First screen for ANM and CHO.
 *
 * The whole screen is one action: register a case. The only other thing on it
 * is the critical instruction strip at the bottom — an urgent follow-up or a
 * sync prompt — because that is the one message a field worker must not miss.
 *
 * Everything is read from the device cache, so the screen and its counts are
 * correct with no connection.
 */
export default function FieldHome() {
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const patients = useLocalPatients();
  const records = useLocalFollowUpItems();
  const sync = useSyncStatus();
  const user = useSessionUser();

  useEffect(() => {
    setOnline(navigator.onLine);
    return onOnlineChange(setOnline);
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || navigator.onLine) void pullCohort();
  }, []);

  const rows = buildFollowUpLineList(patients ?? [], records ?? []);
  const urgent = rows.filter(
    (row) => row.status !== "COMPLETE" && (row.riskLevel === "RED" || isBreached(row))
  );
  const pending = rows.filter((row) => row.status !== "COMPLETE").length;
  const pendingChanges = sync?.pending ?? 0;

  const lastSync = sync?.lastSync ? new Date(sync.lastSync) : null;
  const strip = describeSyncStrip({
    online,
    pendingChanges,
    pendingContacts: pending,
    lastError: sync?.lastError ?? null,
  });

  const runSync = async () => {
    setSyncing(true);
    setMessage(null);
    try {
      await syncNow();
      setMessage("Sync finished.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Sync failed.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-11rem)] flex-col gap-4">
      <Link
        to="/patients/new"
        className="group relative flex flex-1 flex-col items-center justify-center gap-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#095751] via-[#0d7a73] to-[#044c48] px-6 py-12 text-center text-white shadow-xl shadow-teal-950/15 transition-all hover:brightness-105 active:scale-[0.99]"
        aria-label="Add HRP case — open the registration form"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 rounded-full bg-emerald-400/15 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-4 h-28 w-28 rounded-full bg-teal-300/10 blur-xl"
        />

        <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-200 backdrop-blur-md">
          <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
          Field Register · Offline Ready
        </span>

        <span
          aria-hidden="true"
          className="relative z-10 flex h-20 w-20 items-center justify-center rounded-3xl border border-white/25 bg-white/15 text-white shadow-inner backdrop-blur-md transition-transform group-hover:scale-105"
        >
          <PlusIcon className="h-10 w-10" />
        </span>

        <span className="relative z-10 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Add HRP case
        </span>

        <span className="relative z-10 mt-1 inline-flex min-h-touch items-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-sm font-bold text-teal-950 shadow-md transition-transform group-hover:scale-[1.02]">
          <PlusIcon className="h-4 w-4 text-teal-700" />
          Start registration
        </span>
      </Link>

      <section aria-live="polite" aria-label="Critical instruction">
        {urgent.length > 0 ? (
          <div className="rounded-2xl border border-rose-200 border-l-[5px] border-l-red-600 bg-gradient-to-r from-rose-50/90 to-red-50/60 p-4 shadow-sm">
            <div className="flex flex-wrap items-start gap-3">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-sm"
              >
                <AlertTriangleIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-rose-950">
                  {urgent.length} {urgent.length === 1 ? "HRP needs" : "HRPs need"} follow-up
                  urgently
                </h2>
                <p className="mt-0.5 text-xs text-rose-800">
                  {urgent
                    .slice(0, 2)
                    .map((row) => row.patientName)
                    .join(", ")}
                  {urgent.length > 2 ? ` and ${urgent.length - 2} more` : ""} — red triage or past
                  the 15-day due date.
                </p>
              </div>
              <Link to="/follow-ups" className="btn btn-danger btn-sm">
                Open follow-ups
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div
            className={`rounded-2xl border p-4 shadow-sm ${
              online
                ? "border-teal-100/90 bg-gradient-to-r from-teal-50 via-cyan-50 to-blue-50"
                : "border-amber-200/90 bg-gradient-to-r from-amber-50 via-orange-50 to-yellow-50"
            }`}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span
                aria-hidden="true"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${
                  online
                    ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white"
                    : "bg-gradient-to-br from-amber-500 to-orange-500 text-white"
                }`}
              >
                {online ? <CheckIcon className="h-5 w-5" /> : <SyncIcon className="h-5 w-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-slate-900">{strip.title}</h2>
                <p className="mt-0.5 text-xs text-slate-600">{strip.detail}</p>
                {message ? (
                  <output className="mt-1 block text-xs font-semibold text-teal-800">
                    {message}
                  </output>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {user?.employeeId ? (
                  <span className="badge badge-neutral tnum bg-white">{user.employeeId}</span>
                ) : null}
                {lastSync ? (
                  <span className={online ? "badge badge-green" : "badge badge-amber"}>
                    {online ? "Synced" : "As of"} {format(lastSync, "HH:mm")}
                  </span>
                ) : null}
                {online ? (
                  <button
                    type="button"
                    onClick={() => void runSync()}
                    disabled={syncing}
                    className="btn btn-secondary btn-sm"
                  >
                    <SyncIcon className="h-3.5 w-3.5" />
                    {syncing ? "Syncing…" : "Sync now"}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
