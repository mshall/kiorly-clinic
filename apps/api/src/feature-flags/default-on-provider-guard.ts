import { providerMode, type ProviderKind } from "../common/provider-mode";

/**
 * Integration/Commercial flags that default ON but whose capability reaches a real provider when the provider mode is `real`.
 * The flag ON is only acceptable while the provider stays mock (CLAUDE.md "providers stay mock"; D-C: default ON never overrides
 * a security, regulatory, clinical or launch gate). Used by `default-on-provider-guard.node.test.ts`.
 */
export const DEFAULT_ON_PROVIDER_FLAGS: Readonly<Record<string, ProviderKind>> = {
  card_payments: "psp",
  instapay: "psp",
  fawry: "psp",
  "clinic.kiorly_pay_deposits": "psp",
  whatsapp_reminders: "whatsapp",
  "clinic.whatsapp_inbound": "whatsapp",
  "nurse.family_updates": "whatsapp",
  "patients.whatsapp_onboarding": "whatsapp",
};

/** Flag keys that would be ON by default while their provider is real (empty = safe). */
export function defaultOnFlagsWithRealProvider(): string[] {
  return Object.entries(DEFAULT_ON_PROVIDER_FLAGS)
    .filter(([, kind]) => providerMode(kind) === "real")
    .map(([key]) => key)
    .sort();
}
