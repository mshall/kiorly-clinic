import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/http";
import { currentOrgHint } from "@/lib/sign-in-default";

type MarketplaceConfig = { enabled: boolean; edition?: "CLINIC" | "NURSE"; defaultSignIn?: "KIORLY_PASSPORT" | "PASSWORD"; passportAvailable?: boolean; defaultMethod?: "PASSWORD" | "PASSPORT" };

/** `GET /auth/kiorly/config`: Passport availability plus the preselected method for the organisation identified before login (`?org=`, remembered org) or the deployment/edition default. */
export function useMarketplaceConfig() {
  const org = currentOrgHint();
  return useQuery({
    queryKey: ["auth", "kiorly", "config", org],
    queryFn: () => apiGet<MarketplaceConfig>(`/api/v1/auth/kiorly/config${org ? `?org=${encodeURIComponent(org)}` : ""}`),
    staleTime: 60_000,
    retry: false,
  });
}
