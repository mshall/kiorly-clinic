/**
 * E09 / OB-23: Clinic and Nurse ON-04 provider-policy advice through the ONE engine helper (`providerOnboarding.adviceFor`, engines 0.14.0); the local
 * copy of the vertical → pack → seed → risk → gates mapping is gone. CR-01 activation in OnboardingService stays authoritative for SaaS go-live; the
 * advice never approves a credential or a marketplace listing (ADR-109). Shown only while clinic.onboarding_provider_policy is ON (OB-22).
 *  - organisation type from what the organisation is: a solo doctor or a solo nurse is an INDEPENDENT_PROFESSIONAL (no commercial registration asked),
 *    one branch with staff is SINGLE_BRANCH, more branches MULTI_BRANCH;
 *  - the physiotherapy pack maps to the PHYSIO vertical, the Nurse edition to NURSE;
 *  - the organisation's market is honoured; an unknown market fails closed (PolicyPackError UNKNOWN_MARKET, the caller shows no advice).
 */
import { providerOnboarding } from "@kiorly/engines";

export type ClinicProviderPolicyDto = {
  policyVersion: string;
  countryCode: string;
  vertical: providerOnboarding.VerticalKind;
  verticals: providerOnboarding.VerticalKind[];
  operatingMode: providerOnboarding.OperatingMode;
  organizationType: providerOnboarding.OrganizationType;
  documents: Array<{ key: string; kind: string; required: boolean }>;
  credentials: Array<{ key: string; kind: string; required: boolean; registry?: string }>;
  activationGates: providerOnboarding.ActivationGates;
  gateReasons: providerOnboarding.ProviderPolicyAdvice["gateReasons"];
  unmetMandatory: string[];
  risk: { tier: providerOnboarding.RiskTier; reasons: string[]; forceManualReview: boolean };
  /** Always false while verification is FIXTURE/SIMULATED. */
  straightThroughEligible: boolean;
  regulatoryReview: providerOnboarding.ProviderPolicyAdvice["regulatoryReview"];
  productionVerificationRequired: true;
  governmentRegistryIntegration: providerOnboarding.GovernmentRegistryIntegrationStatus;
};

export type ClinicPolicyInput = {
  edition: "CLINIC" | "NURSE";
  nurseKind?: "SOLO" | "AGENCY" | null;
  marketCode?: string | null;
  /** STANDALONE SaaS vs marketplace connect intent from kiorlyConnect.status. */
  kiorlyConnectStatus?: string | null;
  clinicCount: number;
  /** Staff besides the owner (members or open invites). */
  hasStaff?: boolean;
  physioPack?: boolean;
  doctorVerified: boolean;
  agreementsSigned?: boolean;
  subscriptionReady?: boolean;
};

export function clinicVerticals(i: Pick<ClinicPolicyInput, "edition" | "physioPack">): providerOnboarding.VerticalKind[] {
  if (i.edition === "NURSE") return ["NURSE"];
  return i.physioPack ? ["CLINIC", "PHYSIO"] : ["CLINIC"];
}

export function clinicOrganizationType(i: Pick<ClinicPolicyInput, "edition" | "nurseKind" | "clinicCount" | "hasStaff">): providerOnboarding.OrganizationType {
  if (i.clinicCount > 1) return "MULTI_BRANCH";
  if (i.edition === "NURSE") return i.nurseKind === "AGENCY" ? "SINGLE_BRANCH" : "INDEPENDENT_PROFESSIONAL";
  return i.hasStaff ? "SINGLE_BRANCH" : "INDEPENDENT_PROFESSIONAL";
}

export function clinicProviderPolicy(input: ClinicPolicyInput): ClinicProviderPolicyDto {
  const connect = (input.kiorlyConnectStatus ?? "").toUpperCase();
  const marketplaceIntent = ["REQUESTED", "CHANGES_REQUESTED", "APPROVED", "PAUSED", "LIVE"].includes(connect);
  const verticals = clinicVerticals(input);
  const a = providerOnboarding.adviceFor({
    verticals,
    market: input.marketCode ?? null,
    organizationType: clinicOrganizationType(input),
    operatingMode: marketplaceIntent ? "COMBINED" : "KIORLY_STANDALONE",
    // what the Clinic recorded through its own human review (PA-03); verification mode stays FIXTURE: manual review, never auto-activation
    verification: {
      tasks: input.doctorVerified ? { professional_licence: "VERIFIED", ems_licence: "SUBMITTED" } : {},
      agreementsSigned: Boolean(input.agreementsSigned),
      subscriptionReady: Boolean(input.subscriptionReady),
      workspaceProvisioned: true,
      marketplaceEligible: marketplaceIntent && input.doctorVerified,
    },
    status: "CONFIGURATION_IN_PROGRESS",
  });
  return {
    policyVersion: a.policyVersion,
    countryCode: a.countryCode,
    vertical: a.vertical,
    verticals: a.verticals,
    operatingMode: a.operatingMode,
    organizationType: a.organizationType,
    documents: a.documents,
    credentials: a.credentials,
    activationGates: a.activationGates,
    gateReasons: a.gateReasons,
    unmetMandatory: a.unmetMandatory,
    risk: a.risk,
    straightThroughEligible: a.straightThroughEligible,
    regulatoryReview: a.regulatoryReview,
    productionVerificationRequired: true,
    governmentRegistryIntegration: a.governmentRegistryIntegration,
  };
}
