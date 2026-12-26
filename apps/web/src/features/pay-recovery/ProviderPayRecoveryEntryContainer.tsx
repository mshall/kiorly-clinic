import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/stores/auth-store";
import { useEffectiveFlags } from "@/features/flags/use-effective-flags";
import { showNavItem } from "@/lib/nav-policy";
import "./pay-recovery-i18n";
import { PROVIDER_VIEWS_FLAG_KEY } from "./pay-recovery-model";
import { ProviderPayRecoveryEntryLinkView } from "./ProviderPayRecoveryEntryLink";

export function ProviderPayRecoveryEntryContainer() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const navTabKeys = useAuthStore((s) => s.user?.navTabKeys);
  const roleNavTabKeys = useAuthStore((s) => s.user?.roleNavTabKeys);
  const employeePrivilegeGrants = useAuthStore((s) => s.user?.employeePrivilegeGrants);
  const planEntitlements = useAuthStore((s) => s.user?.entitlements);
  const planKey = useAuthStore((s) => s.user?.plan?.key ?? null);
  const allRoles = useAuthStore((s) => s.user?.roles);
  const flags = useEffectiveFlags();

  const navAllowed =
    showNavItem(role, "revenue", navTabKeys, roleNavTabKeys, employeePrivilegeGrants, allRoles, planEntitlements, planKey) ||
    showNavItem(role, "admin", navTabKeys, roleNavTabKeys, employeePrivilegeGrants, allRoles, planEntitlements, planKey);
  const flagValue = flags.data?.flags.find((f) => f.key === PROVIDER_VIEWS_FLAG_KEY)?.effective;

  return <ProviderPayRecoveryEntryLinkView navAllowed={navAllowed} flagValue={flagValue} label={t("providerDesk.title")} />;
}
