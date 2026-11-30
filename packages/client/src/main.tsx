import type { QueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { isNativeApp, registerNativeLifecycle } from "./lib/native";
import { createAppQueryClient, seedAuthFromCache, setAppQueryClient } from "./lib/query-client";
import { getCachedSession } from "./lib/session-cache";
import { enforceSessionBoundary } from "./lib/session-isolation";
import { startAutoSync } from "./lib/sync/auto";
import { registerSW } from "./utils/sw";
import "./styles/index.css";

function renderApp(queryClient: QueryClient): void {
  const rootElement = document.getElementById("root");
  if (!rootElement) throw new Error("Root element not found");

  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <ErrorBoundary label="root">
            <App />
          </ErrorBoundary>
        </BrowserRouter>
      </QueryClientProvider>
    </React.StrictMode>
  );
}

/**
 * Boot in order: build the cache, seed it from the cached session (only with a
 * token), then confirm the local rows belong to that user. The boundary check
 * runs before the first render so a previous account's patients never flash on
 * screen.
 */
async function boot(): Promise<void> {
  const queryClient = createAppQueryClient();
  setAppQueryClient(queryClient);
  seedAuthFromCache(queryClient);

  try {
    await enforceSessionBoundary(getCachedSession()?.user.id, queryClient);
  } catch {
    // A closed or unavailable database must not block the app shell; the next
    // successful sign-in re-runs the same check.
  }

  // The APK ships its own shell, so a service worker adds nothing there; the
  // native build relies on the bundled assets and its own lifecycle hooks.
  if ("serviceWorker" in navigator && !isNativeApp()) {
    registerSW();
  }

  void registerNativeLifecycle();

  // One automatic sync path for the web and the APK: reconnect, app resume and a
  // slow retry tick all push the queue and refresh the cohort without a tap.
  startAutoSync();

  // A field device must not lose unsynced records to cache eviction.
  if (navigator.storage?.persist) {
    void navigator.storage.persist();
  }

  renderApp(queryClient);
}

void boot();
