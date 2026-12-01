import type { UserRole } from "@hrp/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { clearAllLocalData, opRepo } from "../lib/db/repositories";
import {
  type NavItem,
  type NavSection,
  initialsFor,
  isFieldRole,
  isNavActive,
  mobileOverflowFor,
  mobileTabsFor,
  navFor,
  pageTitleFor,
} from "../lib/nav";
import { ROLE_LABEL, useSessionUser } from "../lib/session";
import { clearCachedSession } from "../lib/session-cache";
import { clearAccessToken } from "../lib/token-store";
import { buildLabel } from "../lib/version";
import { isOnline, onOnlineChange } from "../utils/sw";
import { BrandLockup, BrandMark } from "./ui/BrandMark";
import { LogoutIcon, MoreHorizontalIcon } from "./ui/Icons";
import { Sheet } from "./ui/Sheet";

const SECTION_ORDER: NavSection[] = ["Field work", "Oversight", "Account"];

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [moreOpen, setMoreOpen] = useState(false);
  const [online, setOnline] = useState(true);

  const user = useSessionUser();

  const { data: facilities } = useQuery({
    queryKey: ["facilities"],
    queryFn: () => api.facilities.list(),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    setOnline(navigator.onLine);
    return onOnlineChange(setOnline);
  }, []);

  const role: UserRole = user?.role ?? "ANM";
  const nav = navFor(role);
  const tabs = mobileTabsFor(role);
  const overflow = mobileOverflowFor(role);
  const title = pageTitleFor(location.pathname, role);
  // A failed or malformed facilities response must not take down the shell.
  const facilityList = Array.isArray(facilities) ? facilities : [];
  const facilityName = facilityList.find((f) => f.id === user?.facilityId)?.name;
  const subtitle = facilityName ?? "Araria district · High-risk pregnancy tracking";

  const grouped = useMemo(
    () =>
      SECTION_ORDER.map((section) => ({
        section,
        items: nav.filter((item) => item.section === section),
      })).filter((group) => group.items.length > 0),
    [nav]
  );

  const handleLogout = async () => {
    // Signing out removes every cached patient record. The PIN and its wrapped
    // data key are deliberately kept so the device stays locked and usable
    // after the next sign-in; wiping the key would orphan the local database.
    //
    // Unsynced work is deleted with the device copy, so ask first when there is
    // any. A dismissed prompt leaves the session untouched.
    const pending = await opRepo.count().catch(() => 0);
    if (pending > 0) {
      const confirmed = window.confirm(
        `${pending} ${pending === 1 ? "record is" : "records are"} waiting to sync. Signing out deletes the copy on this device. Sign out anyway?`
      );
      if (!confirmed) return;
    }

    await queryClient.cancelQueries();

    try {
      await api.auth.logout();
    } catch {
      // Offline sign-out is expected in the field. The local wipe below is the
      // part that matters; the server cookie expires on its own.
    }

    clearAccessToken();
    clearCachedSession();
    try {
      await clearAllLocalData();
    } catch {
      // A closed or unavailable database must not trap the user in the app.
    }
    queryClient.clear();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-canvas lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <aside className="hidden border-r border-slate-200/80 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-60 lg:flex-col">
        <div className="flex h-16 shrink-0 items-center border-b border-slate-100 px-4">
          <BrandLockup />
        </div>

        <div className="shrink-0 px-3 py-3">
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
              online
                ? "border-teal-100 bg-gradient-to-r from-teal-50 via-cyan-50 to-blue-50 text-teal-900"
                : "border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50 to-yellow-50 text-amber-950"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${
                online ? "animate-pulse bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <p className="truncate text-[11px] font-bold uppercase tracking-wide">
              {online
                ? "Field sync · normal"
                : isFieldRole(role)
                  ? "Offline · saved on device"
                  : "Offline · read-only"}
            </p>
          </div>
        </div>

        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 pb-4">
          {grouped.map((group) => (
            <div key={group.section}>
              <p className="px-2.5 pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {group.section}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li key={`${item.section}-${item.path}-${item.label}`}>
                    <SidebarLink item={item} pathname={location.pathname} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-slate-100 p-3">
          <div className="mb-2.5 rounded-2xl border border-teal-200/70 bg-gradient-to-br from-teal-50 to-emerald-50/70 px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-teal-800">
              Assigned facility
            </p>
            <p className="truncate text-sm font-bold text-slate-900">
              {facilityName ?? "Araria district"}
            </p>
          </div>
          <div className="flex items-center gap-2.5 px-1">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0d7a73] to-[#044c48] text-xs font-bold text-white shadow-sm"
            >
              {initialsFor(user?.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900">
                {user?.name ?? "Health worker"}
              </p>
              <p className="truncate text-[11px] font-medium text-slate-500">{ROLE_LABEL[role]}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="btn btn-ghost min-h-control min-w-touch rounded-xl px-2"
              aria-label="Sign out"
            >
              <LogoutIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md pt-safe">
          <div className="flex h-14 items-center gap-2.5 px-3 sm:h-16 sm:gap-3 sm:px-6">
            <span className="lg:hidden">
              <BrandMark size={30} variant="compact" title={null} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold leading-tight text-slate-900 sm:text-base">
                {title}
              </p>
              <p className="hidden truncate text-[11px] font-medium leading-tight text-slate-500 sm:block">
                {subtitle}
              </p>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
                online
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  online ? "animate-pulse bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {online ? "Online" : "Offline"}
            </span>

            <Link
              to="/settings"
              aria-label={`Signed in as ${user?.name ?? "health worker"}. Open settings.`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0d7a73] to-[#044c48] text-2xs font-bold text-white shadow-sm"
            >
              {initialsFor(user?.name)}
            </Link>
          </div>
        </header>

        {!online && (
          <output className="block bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-sm sm:px-6">
            {isFieldRole(role)
              ? "Offline — records save on this device and sync when the connection returns."
              : "Offline — showing the last data this device received. Changes need a connection."}
          </output>
        )}

        <main id="main-content" className="flex-1 px-4 pb-tabbar pt-4 sm:px-6 sm:pt-6 lg:pb-10">
          <div className="mx-auto w-full max-w-content">
            <Outlet />
          </div>
        </main>
      </div>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.05)] backdrop-blur-md lg:hidden"
      >
        <ul className="grid grid-cols-4">
          {tabs.map((item) => (
            <li key={`${item.path}-${item.label}`}>
              <NavLink
                to={item.path}
                end={item.path === "/" || item.path === "/patients"}
                className={({ isActive }) =>
                  `flex min-h-touch flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-bold transition-colors ${
                    isActive ? "text-[#0d7a73]" : "text-slate-500"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`flex items-center justify-center rounded-xl px-3 py-1 transition-colors ${
                        isActive ? "bg-teal-50 text-[#0d7a73]" : ""
                      }`}
                    >
                      <item.icon className={`h-5 w-5 ${isActive ? "" : "opacity-75"}`} />
                    </span>
                    <span className="truncate">{item.shortLabel}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className="flex min-h-touch w-full flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-bold text-slate-500"
            >
              <span className="flex items-center justify-center rounded-xl px-3 py-1">
                <MoreHorizontalIcon className="h-5 w-5 opacity-75" />
              </span>
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More"
        description={`${user?.name ?? "Health worker"} · ${ROLE_LABEL[role]}`}
        footer={<>Matru Suraksha {buildLabel()}</>}
      >
        <ul className="space-y-1">
          {overflow.map((item) => (
            <li key={`${item.path}-${item.label}`}>
              <NavLink
                to={item.path}
                end={item.path === "/" || item.path === "/patients"}
                onClick={() => setMoreOpen(false)}
                className="flex min-h-[3.25rem] items-center gap-3 rounded-xl px-3 text-base font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                <item.icon className="h-5 w-5 text-teal-700" />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="my-2 border-t border-slate-100" />
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-[3.25rem] w-full items-center gap-3 rounded-xl px-3 text-base font-semibold text-rose-700 transition-colors hover:bg-rose-50"
        >
          <LogoutIcon className="h-5 w-5" />
          Sign out
        </button>
      </Sheet>
    </div>
  );
}

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isNavActive(item, pathname);
  return (
    <Link
      to={item.path}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-control items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-all ${
        active
          ? "bg-gradient-to-r from-[#0d7a73] to-[#095751] text-white shadow-sm shadow-teal-900/15"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      <item.icon className={`h-5 w-5 shrink-0 ${active ? "text-white" : "text-slate-400"}`} />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}
