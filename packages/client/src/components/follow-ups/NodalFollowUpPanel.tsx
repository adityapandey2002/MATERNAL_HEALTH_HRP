import {
  ANEMIA_GRADE_BADGE,
  ANEMIA_GRADE_LABEL,
  HRP_FOLLOW_UP_STATUSES,
  type HrpFollowUpStatus,
  type HrpFollowUpTrack,
  getHrpComplicationLabel,
  getHrpStatusBadge,
  getHrpStatusLabel,
  getHrpTrackLabel,
  getPatientDisplayId,
  isFcmIndicated,
} from "@hrp/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import {
  type FollowUpRow,
  attributionLabel,
  buildFollowUpLineList,
  formatShortDate,
  isEscalated,
  summariseFollowUps,
} from "../../lib/hrp";
import { useCanWriteClinical, useIsDistrictRole } from "../../lib/session";
import { getCachedSession } from "../../lib/session-cache";
import { EmptyState } from "../ui/EmptyState";
import { SearchIcon } from "../ui/Icons";
import { PageHeader } from "../ui/PageHeader";
import { Panel, PanelHeader } from "../ui/Panel";
import { SegmentedControl } from "../ui/SegmentedControl";
import { StatTile } from "../ui/Stat";
import { RecordFollowUpVisitModal } from "./RecordFollowUpVisitModal";

type StatusFilter = HrpFollowUpStatus | "ALL";
type StageFilter = HrpFollowUpTrack | "ALL";

interface UpdateStatusVariables {
  followUpId: string | null;
  patientId: string;
  patientName: string;
  status: HrpFollowUpStatus;
  fcmAdministered?: boolean;
}

/**
 * Block and district shared line list.
 *
 * Every woman is one row, regardless of which stage of the 15-day cycle she is
 * in, so the block can see the whole cohort in one place. The status dropdown
 * writes straight to the follow-up record, which stamps the acting user as the
 * completer and leaves an audit trail on the row.
 */
export default function NodalFollowUpPanel() {
  const queryClient = useQueryClient();
  const districtRole = useIsDistrictRole();
  const canWriteClinical = useCanWriteClinical();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [stageFilter, setStageFilter] = useState<StageFilter>("ALL");
  const [villageFilter, setVillageFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [recordModalRow, setRecordModalRow] = useState<FollowUpRow | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const {
    data: recordsData,
    isLoading: recordsLoading,
    isError,
  } = useQuery({
    queryKey: ["hrp", "follow-ups", "nodal-panel"],
    queryFn: () => api.hrp.followUps.list({ page: 1, limit: 100 }),
  });

  const { data: patientsData, isLoading: patientsLoading } = useQuery({
    queryKey: ["patients", "follow-ups"],
    queryFn: () => api.hrp.patients.list({ page: 1, limit: 100 }),
  });

  const records = recordsData?.data ?? [];
  const patients = patientsData?.data ?? [];
  const rows = buildFollowUpLineList(patients, records);
  const summary = summariseFollowUps(rows);
  const fieldPending = summary.byStage.FIELD_15_DAY.pending;
  const showBlockColumn = districtRole && rows.some((row) => row.blockName);

  const villages = useMemo(
    () =>
      [
        ...new Set(
          rows.map((row) => row.village).filter((value): value is string => Boolean(value))
        ),
      ]
        .sort((a, b) => a.localeCompare(b))
        .map((village) => ({ value: village, label: village })),
    [rows]
  );

  const visible = rows.filter((row) => {
    if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
    if (stageFilter !== "ALL" && row.track !== stageFilter) return false;
    if (villageFilter !== "ALL" && row.village !== villageFilter) return false;
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      const matches =
        row.patientName.toLowerCase().includes(term) ||
        (row.village ?? "").toLowerCase().includes(term) ||
        (row.blockName ?? "").toLowerCase().includes(term) ||
        (row.phone ?? "").includes(term);
      if (!matches) return false;
    }
    return true;
  });

  const loading = recordsLoading || patientsLoading;

  const statusMutation = useMutation({
    mutationFn: ({ followUpId, patientId, status, fcmAdministered }: UpdateStatusVariables) =>
      followUpId
        ? api.hrp.followUps.update(followUpId, { status, fcmAdministered })
        : api.hrp.followUps.upsertStatus({ patientId, status, fcmAdministered }),
    onMutate: async ({ followUpId, patientId, status, fcmAdministered }) => {
      setSavedNotice(null);
      await queryClient.cancelQueries({ queryKey: ["hrp", "follow-ups", "nodal-panel"] });
      await queryClient.cancelQueries({ queryKey: ["patients", "follow-ups"] });
      const previous = queryClient.getQueryData(["hrp", "follow-ups", "nodal-panel"]);
      const previousPatients = queryClient.getQueryData(["patients", "follow-ups"]);
      const me = getCachedSession()?.user ?? null;
      const now = new Date().toISOString();

      if (followUpId) {
        queryClient.setQueryData(["hrp", "follow-ups", "nodal-panel"], (old: unknown) => {
          if (!old || typeof old !== "object") return old;
          const previousData = (old as { data?: unknown[] }).data;
          if (!Array.isArray(previousData)) return old;
          return {
            ...old,
            data: previousData.map((row) => {
              if (!row || typeof row !== "object" || (row as { id?: unknown }).id !== followUpId) {
                return row;
              }
              const record = row as Record<string, unknown>;
              return {
                ...record,
                status,
                ...(fcmAdministered !== undefined ? { fcmAdministered } : {}),
                completedAt: status === "COMPLETE" ? now : null,
                completedByUserId: status === "COMPLETE" ? (me?.id ?? null) : null,
                completedByName: status === "COMPLETE" ? (me?.name ?? null) : null,
                completedByRole: status === "COMPLETE" ? (me?.role ?? null) : null,
                updatedAt: now,
              };
            }),
          };
        });
      } else {
        queryClient.setQueryData(["patients", "follow-ups"], (old: unknown) => {
          if (!old || typeof old !== "object") return old;
          const previousData = (old as { data?: unknown[] }).data;
          if (!Array.isArray(previousData)) return old;
          return {
            ...old,
            data: previousData.map((row) => {
              if (!row || typeof row !== "object" || (row as { id?: unknown }).id !== patientId) {
                return row;
              }
              return {
                ...(row as Record<string, unknown>),
                followUpStatus: status,
                updatedAt: now,
              };
            }),
          };
        });
      }

      return { previous, previousPatients };
    },
    onSuccess: (_data, variables) => {
      if (variables.fcmAdministered !== undefined) {
        setSavedNotice(
          variables.fcmAdministered
            ? `FCM marked administered for ${variables.patientName}.`
            : `FCM status cleared for ${variables.patientName}.`
        );
      } else if (variables.status === "COMPLETE") {
        setSavedNotice(
          `Follow-up completed for ${variables.patientName}. The next 15-day cycle is scheduled.`
        );
      } else {
        setSavedNotice(
          `Follow-up status updated to ${getHrpStatusLabel(variables.status)} for ${variables.patientName}.`
        );
      }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(["hrp", "follow-ups", "nodal-panel"], context.previous);
      }
      if (context?.previousPatients !== undefined) {
        queryClient.setQueryData(["patients", "follow-ups"], context.previousPatients);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["hrp", "follow-ups"] });
      queryClient.invalidateQueries({ queryKey: ["patients"] });
    },
  });

  const setStatus = (row: FollowUpRow, status: HrpFollowUpStatus) => {
    if (status === "COMPLETE" && canWriteClinical) {
      setRecordModalRow(row);
      return;
    }
    statusMutation.mutate({
      followUpId: row.followUpId,
      patientId: row.patientId,
      patientName: row.patientName,
      status,
    });
  };

  const toggleFcm = (row: FollowUpRow, fcmAdministered: boolean) => {
    statusMutation.mutate({
      followUpId: row.followUpId,
      patientId: row.patientId,
      patientName: row.patientName,
      status: row.status,
      fcmAdministered,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Oversight"
        title="Follow-up to be done"
        description={
          districtRole
            ? "Every block's shared line list, with the stage and attribution for each contact"
            : "The shared block line list, with the stage and attribution for each contact"
        }
        actions={
          <Link to="/" className="btn btn-secondary">
            Back to dashboard
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <StatTile label="In the line list" value={summary.total} hint="Women with a contact" />
        <StatTile
          label="Block review pending"
          value={summary.awaitingBlockReview}
          hint="Owned by the block helpdesk"
          tone="amber"
        />
        <StatTile
          label="Field pending"
          value={fieldPending}
          hint={summary.breached > 0 ? `${summary.breached} past the window` : "Inside the window"}
          tone={summary.breached > 0 ? "red" : "amber"}
        />
        <StatTile
          label="Escalated"
          value={summary.escalated}
          hint="Open and past the due date"
          tone={summary.escalated > 0 ? "red" : "green"}
        />
      </div>

      {savedNotice ? (
        <output className="block rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3 shadow-sm">
          <p className="text-sm font-bold text-emerald-800">{savedNotice}</p>
        </output>
      ) : null}

      {statusMutation.isError ? (
        <div
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 shadow-sm"
          role="alert"
        >
          <p className="text-sm font-bold text-red-800">
            {statusMutation.error instanceof Error && statusMutation.error.message
              ? `Could not save that status change: ${statusMutation.error.message}`
              : "Could not save that status change. The audit entry was not written."}
          </p>
        </div>
      ) : null}

      <Panel aria-labelledby="line-list-heading">
        <PanelHeader
          id="line-list-heading"
          title="All women"
          description={`${visible.length} of ${rows.length} rows match the filters`}
          action={
            <SegmentedControl
              label="Filter by follow-up status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "ALL", label: "All", count: summary.total },
                { value: "PENDING", label: "Pending", count: summary.pending },
                { value: "COMPLETE", label: "Complete", count: summary.complete },
                {
                  value: "NOT_REACHABLE",
                  label: "Not reachable",
                  count: summary.notReachable,
                },
              ]}
            />
          }
        />

        <div className="flex flex-col gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search women by name, village, block or phone</span>
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              className="input min-h-control pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, village, block or phone"
            />
          </label>
          <select
            className="input min-h-control w-full py-1.5 sm:w-auto"
            aria-label="Filter by follow-up stage"
            value={stageFilter}
            onChange={(event) => setStageFilter(event.target.value as StageFilter)}
          >
            <option value="ALL">All stages</option>
            <option value="BLOCK_15_DAY">Block review</option>
            <option value="FIELD_15_DAY">Field 15-day</option>
          </select>
          <select
            className="input min-h-control w-full py-1.5 sm:w-auto"
            aria-label="Filter by village or sub-center"
            value={villageFilter}
            onChange={(event) => setVillageFilter(event.target.value)}
          >
            <option value="ALL">All villages</option>
            {villages.map((village) => (
              <option key={village.value} value={village.value}>
                {village.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="space-y-2 p-3 sm:p-4" aria-busy="true" aria-label="Loading line list">
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} className="h-14 animate-pulse rounded bg-line-soft" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState
            title="Line list could not load"
            description="The register is unavailable. It will reappear when the server responds."
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No follow-ups match these filters"
            description="Clear the status, stage or village filter to see the rest of the cohort."
          />
        ) : (
          <>
            <ul className="divide-y divide-line-soft xl:hidden">
              {visible.map((row) => (
                <NodalMobileCard
                  key={row.key}
                  row={row}
                  showBlockColumn={showBlockColumn}
                  canRecordVisit={canWriteClinical}
                  isPending={statusMutation.isPending}
                  onSetStatus={setStatus}
                  onToggleFcm={toggleFcm}
                  onOpenRecordModal={setRecordModalRow}
                />
              ))}
            </ul>

            <div className="table-container hidden xl:block">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Woman</th>
                    <th scope="col">Village / sub-center</th>
                    {showBlockColumn ? <th scope="col">Block</th> : null}
                    <th scope="col">Stage</th>
                    <th scope="col">Attribution</th>
                    <th scope="col">Due</th>
                    <th scope="col">Last update</th>
                    <th scope="col">Status & Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <NodalDesktopRow
                      key={row.key}
                      row={row}
                      showBlockColumn={showBlockColumn}
                      canRecordVisit={canWriteClinical}
                      isPending={statusMutation.isPending}
                      onSetStatus={setStatus}
                      onToggleFcm={toggleFcm}
                      onOpenRecordModal={setRecordModalRow}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      <RecordFollowUpVisitModal
        open={Boolean(recordModalRow)}
        row={recordModalRow}
        onClose={() => setRecordModalRow(null)}
        onSuccess={() => {
          setSavedNotice("Follow-up visit recorded. The next 15-day cycle is scheduled.");
          queryClient.invalidateQueries({ queryKey: ["hrp"] });
          queryClient.invalidateQueries({ queryKey: ["patients"] });
          queryClient.invalidateQueries({ queryKey: ["visits"] });
        }}
      />
    </div>
  );
}

function NodalMobileCard({
  row,
  showBlockColumn,
  canRecordVisit,
  isPending,
  onSetStatus,
  onToggleFcm,
  onOpenRecordModal,
}: {
  row: FollowUpRow;
  showBlockColumn: boolean;
  canRecordVisit: boolean;
  isPending: boolean;
  onSetStatus: (row: FollowUpRow, status: HrpFollowUpStatus) => void;
  onToggleFcm: (row: FollowUpRow, fcm: boolean) => void;
  onOpenRecordModal: (row: FollowUpRow) => void;
}) {
  const accent = isEscalated(row)
    ? "border-l-red-600"
    : row.status === "COMPLETE"
      ? "border-l-emerald-500"
      : "border-l-teal-600";

  return (
    <li className={`border-l-[5px] px-4 py-3.5 sm:px-5 ${accent}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link
              to={`/patients/${row.patientId}`}
              className="block truncate text-sm font-bold text-slate-900 hover:text-teal-700 hover:underline"
            >
              {row.patientName}
            </Link>
            <span className="badge badge-gray font-mono text-2xs">
              {getPatientDisplayId(row.patientId)}
            </span>
          </div>
          <p className="tnum mt-0.5 text-xs text-slate-500">
            {row.age} yrs · {row.village ?? "Village not recorded"}
            {showBlockColumn && row.blockName ? ` · ${row.blockName}` : ""}
          </p>
          <p className="mt-0.5 text-xs font-medium text-slate-600">
            {getHrpTrackLabel(row.track)} · due {formatShortDate(row.scheduledDate)}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`badge ${getHrpStatusBadge(row.status)}`}>
            {getHrpStatusLabel(row.status)}
          </span>
          {isEscalated(row) ? <span className="badge badge-red">Escalated</span> : null}
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {row.complications && row.complications.length > 0 ? (
          row.complications.map((comp) => (
            <span key={comp} className="badge badge-gray text-2xs">
              {getHrpComplicationLabel(comp)}
            </span>
          ))
        ) : row.complication ? (
          <span className="badge badge-gray text-2xs">
            {getHrpComplicationLabel(row.complication)}
          </span>
        ) : null}
        {row.referralFacilityType ? (
          <span className="badge badge-purple text-2xs">
            {row.referralFacilityType === "DH" ? "Ref: Sadar DH" : "Ref: CHC/FRU"}
          </span>
        ) : null}
        {row.anemiaGrade ? (
          <span className={`badge ${ANEMIA_GRADE_BADGE[row.anemiaGrade]} text-2xs`}>
            {ANEMIA_GRADE_LABEL[row.anemiaGrade]}
          </span>
        ) : null}
      </div>
      {isFcmIndicated(row.anemiaGrade, row.complication, row.complications) && (
        <div className="mt-2.5 flex items-center justify-between rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50/70 px-3 py-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-teal-950">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-teal-400 text-teal-600 focus:ring-teal-500"
              checked={row.fcmAdministered === true}
              disabled={isPending}
              onChange={(e) => onToggleFcm(row, e.target.checked)}
            />
            <span>FCM Administered</span>
          </label>
          {row.fcmAdministered ? (
            <span className="badge badge-green text-2xs">Administered</span>
          ) : (
            <span className="badge badge-amber text-2xs">Required</span>
          )}
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">{attributionLabel(row)}</p>
      {row.lastCompletedAt && row.status !== "COMPLETE" ? (
        <p className="mt-1 text-xs font-semibold text-emerald-700">
          Completed {format(row.lastCompletedAt, "d MMM")}
          {row.lastCompletedByName ? ` by ${row.lastCompletedByName}` : ""} · next due{" "}
          {format(row.scheduledDate, "d MMM")}
        </p>
      ) : null}
      <div className="mt-2.5 flex items-center gap-2">
        <label className="flex-1">
          <span className="sr-only">Status for {row.patientName}</span>
          <select
            className="input min-h-control py-1.5"
            value={row.status}
            disabled={isPending}
            onChange={(event) => onSetStatus(row, event.target.value as HrpFollowUpStatus)}
          >
            {HRP_FOLLOW_UP_STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
        {canRecordVisit && row.status !== "COMPLETE" && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenRecordModal(row)}
          >
            Record Visit
          </button>
        )}
        <Link
          to={`/patients/${row.patientId}`}
          className="btn btn-secondary btn-sm"
          aria-label={`Open record for ${row.patientName}`}
        >
          Open
        </Link>
      </div>
    </li>
  );
}

function NodalDesktopRow({
  row,
  showBlockColumn,
  canRecordVisit,
  isPending,
  onSetStatus,
  onToggleFcm,
  onOpenRecordModal,
}: {
  row: FollowUpRow;
  showBlockColumn: boolean;
  canRecordVisit: boolean;
  isPending: boolean;
  onSetStatus: (row: FollowUpRow, status: HrpFollowUpStatus) => void;
  onToggleFcm: (row: FollowUpRow, fcm: boolean) => void;
  onOpenRecordModal: (row: FollowUpRow) => void;
}) {
  return (
    <tr>
      <td>
        <div className="flex items-center gap-1.5">
          <Link
            to={`/patients/${row.patientId}`}
            className="font-medium text-ink hover:text-primary hover:underline"
          >
            {row.patientName}
          </Link>
          <span className="badge badge-gray font-mono text-2xs">
            {getPatientDisplayId(row.patientId)}
          </span>
        </div>
        <p className="tnum text-2xs text-ink-subtle">{row.age} yrs</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {row.complications && row.complications.length > 0 ? (
            row.complications.map((comp) => (
              <span key={comp} className="badge badge-gray text-2xs">
                {getHrpComplicationLabel(comp)}
              </span>
            ))
          ) : row.complication ? (
            <span className="badge badge-gray text-2xs">
              {getHrpComplicationLabel(row.complication)}
            </span>
          ) : null}
          {row.referralFacilityType ? (
            <span className="badge badge-purple text-2xs">
              {row.referralFacilityType === "DH" ? "Ref: Sadar DH" : "Ref: CHC/FRU"}
            </span>
          ) : null}
          {row.anemiaGrade ? (
            <span className={`badge ${ANEMIA_GRADE_BADGE[row.anemiaGrade]} text-2xs`}>
              {ANEMIA_GRADE_LABEL[row.anemiaGrade]}
            </span>
          ) : null}
        </div>
      </td>
      <td className="text-ink-muted">{row.village ?? "—"}</td>
      {showBlockColumn ? <td className="text-ink-muted">{row.blockName ?? "—"}</td> : null}
      <td className="text-ink-muted">{getHrpTrackLabel(row.track)}</td>
      <td className="max-w-64 text-2xs text-ink-muted">
        {attributionLabel(row)}
        {row.lastCompletedAt && row.status !== "COMPLETE" ? (
          <span className="ml-1 font-medium text-triage-green">
            · completed {format(row.lastCompletedAt, "d MMM")}
          </span>
        ) : null}
      </td>
      <td className="tnum whitespace-nowrap text-ink-muted">
        {format(row.scheduledDate, "d MMM yyyy")}
        {isEscalated(row) ? <span className="badge badge-red ml-2">Escalated</span> : null}
      </td>
      <td className="tnum whitespace-nowrap text-2xs text-ink-subtle">
        {row.lastAttemptAt ? format(row.lastAttemptAt, "d MMM, HH:mm") : "—"}
      </td>
      <td>
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <select
              className="input min-h-control w-auto py-1.5 text-xs"
              aria-label={`Follow-up status for ${row.patientName}`}
              value={row.status}
              disabled={isPending}
              onChange={(event) => onSetStatus(row, event.target.value as HrpFollowUpStatus)}
            >
              {HRP_FOLLOW_UP_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
            {canRecordVisit && row.status !== "COMPLETE" && (
              <button
                type="button"
                className="btn btn-primary btn-xs whitespace-nowrap"
                onClick={() => onOpenRecordModal(row)}
              >
                Record Visit
              </button>
            )}
          </div>
          {isFcmIndicated(row.anemiaGrade, row.complication, row.complications) && (
            <label className="flex items-center gap-1.5 cursor-pointer text-2xs font-medium text-ink bg-primary-light border border-primary-ring rounded px-2 py-0.5">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 rounded border-line text-primary focus:ring-primary-ring"
                checked={row.fcmAdministered === true}
                disabled={isPending}
                onChange={(e) => onToggleFcm(row, e.target.checked)}
              />
              <span>FCM Administered</span>
            </label>
          )}
        </div>
      </td>
    </tr>
  );
}
