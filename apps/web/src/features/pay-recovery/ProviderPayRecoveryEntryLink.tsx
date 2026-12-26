import { Link } from "react-router-dom";
import { providerPayEntryVisible } from "./pay-recovery-model";

export function ProviderPayRecoveryEntryLinkView({ navAllowed, flagValue, label }: { readonly navAllowed: boolean; readonly flagValue?: boolean | null; readonly label: string }) {
  if (!providerPayEntryVisible({ navAllowed, flagValue })) return null;
  return (
    <div className="rounded-xl border p-4" data-testid="pay-recovery-entry-card">
      <Link to="/pay/provider-recovery" data-testid="pay-provider-recovery-entry" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">{label}</Link>
    </div>
  );
}

export const ProviderPayRecoveryEntryLink = ProviderPayRecoveryEntryLinkView;
