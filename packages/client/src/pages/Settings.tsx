import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import { BrandMark } from "../components/ui/BrandMark";
import { BellIcon, CheckIcon, InfoIcon, SyncIcon, UserIcon } from "../components/ui/Icons";
import { PageHeader } from "../components/ui/PageHeader";
import { Panel, PanelBody, PanelHeader } from "../components/ui/Panel";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { IS_NATIVE_APP, api } from "../lib/api";
import { copyDiagnostics } from "../lib/diagnostics";
import { wipeDevice } from "../lib/lock";
import { initialsFor } from "../lib/nav";
import { ROLE_LABEL } from "../lib/session";
import { syncNow, useSyncStatus } from "../lib/sync/engine";

type SettingsTab = "profile" | "sync" | "notifications" | "about";

/** Version baked into the build by the release workflow. */
const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? "dev";
const APP_GIT_SHA = import.meta.env.VITE_GIT_SHA;

const NOTIFICATION_PREFS = [
  {
    id: "due_visits",
    label: "Due visit reminders",
    description: "Get notified when ANC visits are due",
  },
  {
    id: "high_risk",
    label: "High-risk alerts",
    description: "Immediate alerts for red-flagged patients",
  },
  {
    id: "sync_status",
    label: "Sync status",
    description: "Know when sync completes or fails",
  },
] as const;

type NotificationId = (typeof NOTIFICATION_PREFS)[number]["id"];

const DEFAULT_PREFS: Record<NotificationId, boolean> = {
  due_visits: true,
  high_risk: true,
  sync_status: true,
};

function readPrefs(): Record<NotificationId, boolean> {
  try {
    const stored = localStorage.getItem("hrp.notificationPrefs");
    if (!stored) return DEFAULT_PREFS;
    const parsed = JSON.parse(stored) as Partial<Record<NotificationId, boolean>>;
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return DEFAULT_PREFS;
  }
}

function pluralChanges(count: number): string {
  return `${count} ${count === 1 ? "change" : "changes"}`;
}

/**
 * One honest sentence about the device, in the order that matters to a field
 * worker: a conflict needs a human, then "you are offline", then "still
 * sending", and only then "all clear".
 */
function describeSyncState({
  online,
  pendingChanges,
  conflicts,
}: {
  online: boolean;
  pendingChanges: number;
  conflicts: number;
}): { title: string; detail: string; tone: "green" | "amber" | "red" } {
  if (conflicts > 0) {
    return {
      title: "Some changes need your review",
      detail:
        "The server kept a newer version of these records. Your copy is still on this device — open the patient, check the details, and re-enter anything that is still missing.",
      tone: "red",
    };
  }
  if (!online) {
    return {
      title: "Offline — records are saved on this device",
      detail:
        pendingChanges > 0
          ? `${pluralChanges(pendingChanges)} will be sent automatically when the connection returns.`
          : "Anything you record now stays on this phone and syncs later.",
      tone: "amber",
    };
  }
  if (pendingChanges > 0) {
    return {
      title: `${pluralChanges(pendingChanges)} waiting to sync`,
      detail: "They are sent automatically. You can also send them now.",
      tone: "amber",
    };
  }
  return {
    title: "Everything is synced",
    detail: "No records are waiting on this device.",
    tone: "green",
  };
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const [prefs, setPrefs] = useState<Record<NotificationId, boolean>>(DEFAULT_PREFS);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [diagnosticsMessage, setDiagnosticsMessage] = useState<string | null>(null);
  const [wiping, setWiping] = useState(false);

  useEffect(() => {
    setPrefs(readPrefs());
  }, []);

  const { data: user } = useQuery({ queryKey: ["auth", "me"], queryFn: api.auth.me });
  const { data: facilities } = useQuery({ queryKey: ["facilities"], queryFn: api.facilities.list });
  const sync = useSyncStatus();

  const pendingChanges = sync?.pending ?? 0;
  const conflicts = sync?.conflicts ?? 0;
  const online = sync?.online ?? true;
  const syncState = describeSyncState({ online, pendingChanges, conflicts });

  const runSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    await syncNow();
    setSyncMessage("Sync finished. Anything rejected stays here until you resend it.");
    setSyncing(false);
  };

  const copySupportDiagnostics = async () => {
    setDiagnosticsMessage(null);
    const text = await copyDiagnostics({
      pendingChanges,
      conflicts,
      lastSync: sync?.lastSync ?? null,
      lastError: sync?.lastError ?? null,
    });
    setDiagnosticsMessage(
      "Copied. Paste it into the support ticket — no patient data is included."
    );
    // Keep the text around for environments without a clipboard API.
    try {
      localStorage.setItem("hrp.lastDiagnostics", text);
    } catch {
      // ignore
    }
  };

  const wipeThisDevice = async () => {
    if (!window.confirm("Erase all records on this device? The server keeps its copy.")) return;
    setWiping(true);
    try {
      await wipeDevice();
    } finally {
      setWiping(false);
    }
  };

  const facilityList = Array.isArray(facilities) ? facilities : [];
  const facilityName = facilityList.find((f) => f.id === user?.facilityId)?.name;

  const togglePref = (id: NotificationId, value: boolean) => {
    const next = { ...prefs, [id]: value };
    setPrefs(next);
    try {
      localStorage.setItem("hrp.notificationPrefs", JSON.stringify(next));
    } catch {
      // A full or blocked storage quota must not break the settings screen.
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Your profile, device sync and notification preferences"
      />

      <div className="grid gap-4 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <Panel className="lg:sticky lg:top-20">
            <div className="p-2">
              <SegmentedControl
                className="lg:hidden"
                label="Settings sections"
                value={activeTab}
                onChange={setActiveTab}
                options={[
                  { value: "profile", label: "Profile" },
                  { value: "sync", label: "Sync" },
                  { value: "notifications", label: "Alerts" },
                  { value: "about", label: "About" },
                ]}
              />
              <nav aria-label="Settings sections" className="hidden lg:block">
                <ul className="space-y-0.5">
                  {[
                    { id: "profile" as const, label: "Profile", icon: UserIcon },
                    { id: "sync" as const, label: "Sync", icon: SyncIcon },
                    { id: "notifications" as const, label: "Notifications", icon: BellIcon },
                    { id: "about" as const, label: "About", icon: InfoIcon },
                  ].map((tab) => {
                    const selected = activeTab === tab.id;
                    return (
                      <li key={tab.id}>
                        <button
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          aria-pressed={selected}
                          className={`flex min-h-touch w-full items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-all ${
                            selected
                              ? "bg-gradient-to-r from-[#0d7a73] to-[#095751] text-white shadow-sm shadow-teal-900/15"
                              : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          }`}
                        >
                          <tab.icon
                            className={`h-4 w-4 ${selected ? "text-white" : "text-slate-400"}`}
                          />
                          {tab.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </div>
          </Panel>
        </div>

        <div className="lg:col-span-3">
          {activeTab === "profile" && (
            <Panel>
              <PanelHeader title="Profile" description="Identity issued by your facility" />
              <PanelBody className="space-y-5">
                <div className="flex items-center gap-4">
                  <span
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#095751] via-[#0d7a73] to-[#044c48] text-lg font-bold text-white shadow-md shadow-teal-900/15"
                  >
                    {initialsFor(user?.name)}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold text-slate-900">
                      {user?.name ?? "Health Worker"}
                    </h2>
                    <p className="text-sm font-medium text-teal-800">
                      {user ? ROLE_LABEL[user.role] : "Field worker"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Employee ID: {user?.employeeId ?? "—"}
                    </p>
                  </div>
                </div>

                <dl className="grid gap-x-6 sm:grid-cols-2">
                  <div className="field-row">
                    <dt>Phone</dt>
                    <dd>{user?.phone ?? "Not set"}</dd>
                  </div>
                  <div className="field-row">
                    <dt>Facility</dt>
                    <dd className="truncate">{facilityName ?? "Not assigned"}</dd>
                  </div>
                  <div className="field-row">
                    <dt>Language</dt>
                    <dd>{user?.language ?? "Hindi"}</dd>
                  </div>
                  <div className="field-row">
                    <dt>Account status</dt>
                    <dd>
                      {user?.isActive === false ? (
                        <span className="badge badge-red">Inactive</span>
                      ) : (
                        <span className="badge badge-green">Active</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </PanelBody>
            </Panel>
          )}

          {activeTab === "sync" && (
            <Panel>
              <PanelHeader
                title="Sync"
                description="What is on this device and what the server has"
              />
              <PanelBody className="space-y-5">
                <div
                  className={
                    syncState.tone === "red"
                      ? "rounded-2xl border border-rose-200 border-l-[5px] border-l-red-600 bg-gradient-to-r from-rose-50 to-red-50/70 px-4 py-3.5"
                      : syncState.tone === "amber"
                        ? "rounded-2xl border border-amber-200 border-l-[5px] border-l-amber-500 bg-gradient-to-r from-amber-50 to-orange-50/70 px-4 py-3.5"
                        : "rounded-2xl border border-emerald-200 border-l-[5px] border-l-emerald-500 bg-gradient-to-r from-emerald-50 to-teal-50/70 px-4 py-3.5"
                  }
                >
                  <h3
                    className={
                      syncState.tone === "red"
                        ? "text-sm font-bold text-rose-900"
                        : syncState.tone === "amber"
                          ? "text-sm font-bold text-amber-900"
                          : "text-sm font-bold text-emerald-900"
                    }
                  >
                    {syncState.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{syncState.detail}</p>
                </div>

                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                  <div className="field-row">
                    <dt>Waiting to sync</dt>
                    <dd className="tnum">{pluralChanges(pendingChanges)}</dd>
                  </div>
                  <div className="field-row">
                    <dt>Needs review</dt>
                    <dd className="tnum">{conflicts > 0 ? `${conflicts} to review` : "Nothing"}</dd>
                  </div>
                  <div className="field-row">
                    <dt>Last successful sync</dt>
                    <dd className="tnum">
                      {sync?.lastSync ? format(new Date(sync.lastSync), "d MMM, HH:mm") : "Not yet"}
                    </dd>
                  </div>
                  <div className="field-row">
                    <dt>Signed in as</dt>
                    <dd className="tnum">{user?.employeeId ?? "—"}</dd>
                  </div>
                  <div className="field-row">
                    <dt>Records stored</dt>
                    <dd>This device only</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={() => void runSync()}
                  disabled={syncing || !online}
                >
                  {syncing ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                      />
                      Sending…
                    </>
                  ) : (
                    <>
                      <SyncIcon className="h-4 w-4" />
                      Send now
                    </>
                  )}
                </button>

                {syncMessage ? (
                  <output className="flex items-center justify-center gap-1.5 text-sm font-semibold text-emerald-700">
                    <CheckIcon className="h-4 w-4" />
                    {syncMessage}
                  </output>
                ) : null}

                {sync?.lastError ? (
                  <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                    Last attempt could not reach the server. Nothing was lost: those records stay on
                    this device and are retried automatically.
                  </p>
                ) : null}
              </PanelBody>
            </Panel>
          )}

          {activeTab === "notifications" && (
            <Panel>
              <PanelHeader
                title="Notification preferences"
                description="Saved on this device only"
              />
              <PanelBody>
                <div className="space-y-2.5">
                  {NOTIFICATION_PREFS.map((pref) => (
                    <label
                      key={pref.id}
                      htmlFor={`pref-${pref.id}`}
                      className="flex min-h-touch cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-3 transition-colors hover:bg-white"
                    >
                      <span>
                        <span className="block text-sm font-bold text-slate-900">{pref.label}</span>
                        <span className="block text-xs text-slate-500">{pref.description}</span>
                      </span>
                      <input
                        id={`pref-${pref.id}`}
                        type="checkbox"
                        checked={prefs[pref.id]}
                        onChange={(e) => togglePref(pref.id, e.target.checked)}
                        className="h-5 w-5 shrink-0 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                    </label>
                  ))}
                </div>
              </PanelBody>
            </Panel>
          )}

          {activeTab === "about" && (
            <Panel>
              <PanelHeader title="About" description="Build and platform information" />
              <PanelBody className="space-y-5">
                <div className="flex items-center gap-4 rounded-2xl border border-teal-100 bg-gradient-to-r from-teal-50 via-cyan-50 to-blue-50 p-4">
                  <BrandMark size={44} variant="full" title={null} />
                  <div>
                    <h2 className="text-sm font-bold text-teal-950">Matru Suraksha</h2>
                    <p className="text-xs font-medium text-teal-800">
                      High-risk pregnancy care · Araria · Version {APP_VERSION}
                    </p>
                  </div>
                </div>

                <dl className="grid gap-x-6 sm:grid-cols-2">
                  <div className="field-row">
                    <dt>Build</dt>
                    <dd>
                      {APP_VERSION}
                      {APP_GIT_SHA ? ` (${APP_GIT_SHA.slice(0, 7)})` : ""}
                    </dd>
                  </div>
                  <div className="field-row">
                    <dt>Platform</dt>
                    <dd>{IS_NATIVE_APP ? "Android APK (offline-first)" : "PWA (offline-first)"}</dd>
                  </div>
                  <div className="field-row">
                    <dt>Database</dt>
                    <dd>IndexedDB + PostgreSQL</dd>
                  </div>
                  <div className="field-row">
                    <dt>Sync</dt>
                    <dd>Background / manual</dd>
                  </div>
                </dl>

                <div className="flex flex-wrap gap-2 border-t border-line-soft pt-4">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void copySupportDiagnostics()}
                  >
                    Copy diagnostics
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void wipeThisDevice()}
                    disabled={wiping}
                  >
                    {wiping ? "Erasing..." : "Erase this device"}
                  </button>
                </div>

                {diagnosticsMessage ? (
                  <output className="block text-xs text-triage-green">{diagnosticsMessage}</output>
                ) : null}

                <p className="border-t border-line-soft pt-4 text-xs leading-relaxed text-ink-subtle">
                  Built for India's National Health Mission. This deployment carries synthetic demo
                  data only and must not be used for real patient records.
                </p>
              </PanelBody>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
