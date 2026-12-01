import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import Layout from "./components/Layout";
import { LockGate } from "./components/LockGate";
import { UpdatePrompt } from "./components/UpdatePrompt";
import { api } from "./lib/api";
import { isFieldRole } from "./lib/nav";
import { clearCachedSession, getCachedSession, setCachedSession } from "./lib/session-cache";
import AddPatient from "./pages/AddPatient";
import Dashboard from "./pages/Dashboard";
import Devices from "./pages/Devices";
import FollowUps from "./pages/FollowUps";
import Home from "./pages/Home";
import Login from "./pages/Login";
import NewVisit from "./pages/NewVisit";
import Offline from "./pages/Offline";
import PatientDetail from "./pages/PatientDetail";
import Patients from "./pages/Patients";
import Settings from "./pages/Settings";
import Supervision from "./pages/Supervision";
import TeamAccess from "./pages/TeamAccess";
import { isOnline, onOnlineChange } from "./utils/sw";

function LoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#095751] via-[#0d7a73] to-[#044c48] text-lg font-bold text-white shadow-lg shadow-teal-950/20">
        MS
      </div>
      <div>
        <h1 className="text-base font-bold text-slate-900">Matru Suraksha</h1>
        <p className="text-sm text-slate-500">High-risk pregnancy care · Araria</p>
      </div>
      <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-gradient-to-r from-teal-50 via-cyan-50 to-blue-50 px-4 py-1.5 text-xs font-semibold text-teal-900">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
        <span>Waking up the server…</span>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      setAuthed(false);
      return;
    }
    // While offline, trust the cached session instead of hitting the network.
    if (!navigator.onLine) {
      setAuthed(getCachedSession() !== null);
      return;
    }
    api.auth
      .me()
      .then((user) => {
        setCachedSession(user);
        setAuthed(true);
      })
      .catch(() => setAuthed(false));
  }, []);

  if (authed === null) return <LoadingScreen />;
  if (!authed) return <Navigate to="/login" replace />;

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      setAuthed(false);
      return;
    }
    if (!navigator.onLine) {
      // Offline: if we have a cached session, treat as authenticated.
      setAuthed(getCachedSession() !== null);
      return;
    }
    api.auth
      .me()
      .then((user) => {
        setCachedSession(user);
        setAuthed(true);
      })
      .catch(() => setAuthed(false));
  }, []);

  if (authed === null) return <LoadingScreen />;
  if (authed) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/**
 * Field roles work fully offline (D5), so nothing may block them when the
 * connection drops. Oversight screens read from the server, so those roles get
 * an explicit notice instead of a screen full of failed requests.
 */
function OfflineGate({ children }: { children: React.ReactNode }) {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    return onOnlineChange(setOnline);
  }, []);
  if (online) return <>{children}</>;
  const role = getCachedSession()?.user.role;
  if (role && isFieldRole(role)) return <>{children}</>;
  return <Offline />;
}

export default function App() {
  return (
    <OfflineGate>
      <LockGate>
        <UpdatePrompt />
        <ErrorBoundary label="app">
          <Routes>
            <Route
              path="/login"
              element={
                <PublicRoute>
                  <Login />
                </PublicRoute>
              }
            />
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<Home />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/follow-ups" element={<FollowUps />} />
              <Route path="/team" element={<TeamAccess />} />
              <Route path="/patients" element={<Patients />} />
              <Route path="/patients/new" element={<AddPatient />} />
              <Route path="/patients/:id" element={<PatientDetail />} />
              <Route path="/patients/:id/visit" element={<NewVisit />} />
              <Route path="/supervision" element={<Supervision />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/devices" element={<Devices />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ErrorBoundary>
      </LockGate>
    </OfflineGate>
  );
}
