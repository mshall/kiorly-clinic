import "./lib/workspace-context";
import "@/lib/western-digits"; // Western digits 0-9 by default in Arabic; the numerals toggle (data-numerals="arab") stays a user choice
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { Toaster } from "sonner";
import { router } from "@/app/router";
import { localeReady } from "@/lib/i18n";
import "@/styles/globals.css";
import { QUERY_GC, QUERY_STALE } from "@/lib/query-cache-policy";
import { startDeployVersionWatch } from "@/lib/deploy-version-watch";
import { applyThemeFromPersistedStorage } from "@/stores/theme-store";
import { EditionBoot } from "@/features/edition/edition-boot";
import { LatinLocaleFlagSync } from "@/components/latin-locale-support";

/** Default IANA timezone for clinic operations (Frankfurt); matches AWS eu-central-1 + RDS. */
export const APP_TIME_ZONE = "Europe/Berlin";

applyThemeFromPersistedStorage();
startDeployVersionWatch();
// Finish an offline-draft wipe that a sign-out started but a reload or closed tab interrupted (no-op without the sign-out marker).
try {
  if (localStorage.getItem("kiorly-offline-purge-pending") === "1") {
    void import("@/features/patients/onboarding/offline/offline-store").then((m) => m.resumePendingOfflinePurge()).catch(() => undefined);
  }
} catch { /* storage unavailable */ }

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: QUERY_STALE.list,
      gcTime: QUERY_GC,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Arabic sessions wait for their catalogue (a separate chunk) so the first paint is already Arabic; English renders at once.
void localeReady.then(() => createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <EditionBoot />
      <LatinLocaleFlagSync />
      <RouterProvider router={router} />
      <Toaster richColors closeButton position="top-center" style={{ zIndex: 9999 }} />
    </QueryClientProvider>
  </StrictMode>
));
