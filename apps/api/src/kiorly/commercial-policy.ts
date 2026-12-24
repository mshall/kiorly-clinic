import { createHash } from "node:crypto";

/**
 * D-AP / D-AQ (founder, 25 Dec 2026): pure commercial policy helpers. No database, no network, no central runtime dependency.
 * Rates and agreement wording are NEVER defined here: the accepted-agreement registry lists only versions the platform already ships
 * (see the equality test against the connect terms version), and every rule below is data read from the market's `featureDefaults`
 * (empty by default = no integration eligibility, no expiry, nothing revoked). Counsel owns the wording; these are carriers.
 */
export const MARKETPLACE_AGREEMENT_ID = "KIORLY_MARKETPLACE_TERMS";
/** Versions the product ships today. Must equal `MARKETPLACE_TERMS_VERSION` (asserted in a test), so a new version cannot be accepted without a registry change. */
export const KNOWN_MARKETPLACE_AGREEMENT_VERSIONS: readonly string[] = ["2026-11"];

export interface IntegrationEligibilityRule {
  ruleId: string;
  version: string;
  /** ISO date, inclusive. */
  effectiveFrom: string;
  /** ISO date, exclusive; null = open ended. */
  effectiveTo: string | null;
  /** Empty = every organisation of the market; otherwise only these tenants (a provider-specific contract). */
  tenantIds: string[];
}

export interface CommercialPolicy {
  integrationRules: IntegrationEligibilityRule[];
  /** agreement version -> ISO date from which it no longer applies to NEW attendances. */
  agreementExpiry: Record<string, string>;
  /** agreement versions that are invalid regardless of acceptance. */
  revokedAgreementVersions: string[];
}

export const EMPTY_COMMERCIAL_POLICY: CommercialPolicy = { integrationRules: [], agreementExpiry: {}, revokedAgreementVersions: [] };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isoOrNull = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

/** Reads `featureDefaults.kiorly.commercialPolicy` of the market. Malformed or absent input yields the empty policy (never an invented rule). */
export function resolveCommercialPolicy(featureDefaults: unknown): CommercialPolicy {
  const k = isObj(featureDefaults) && isObj(featureDefaults.kiorly) ? featureDefaults.kiorly : {};
  const p = isObj(k.commercialPolicy) ? k.commercialPolicy : {};
  const rules: IntegrationEligibilityRule[] = [];
  if (Array.isArray(p.integrationRules)) {
    for (const r of p.integrationRules) {
      if (!isObj(r) || typeof r.ruleId !== "string" || !r.ruleId.trim() || r.version == null) continue;
      const from = isoOrNull(r.effectiveFrom);
      if (!from) continue; // a rule without an effective date is not applicable
      rules.push({
        ruleId: r.ruleId.trim(),
        version: String(r.version),
        effectiveFrom: from,
        effectiveTo: isoOrNull(r.effectiveTo),
        tenantIds: Array.isArray(r.tenantIds) ? r.tenantIds.filter((t): t is string => typeof t === "string") : [],
      });
    }
  }
  const expiry: Record<string, string> = {};
  if (isObj(p.agreementExpiry)) for (const [v, d] of Object.entries(p.agreementExpiry)) { const iso = isoOrNull(d); if (iso) expiry[v] = iso; }
  const revoked = Array.isArray(p.revokedAgreementVersions) ? p.revokedAgreementVersions.filter((v): v is string => typeof v === "string") : [];
  return { integrationRules: rules, agreementExpiry: expiry, revokedAgreementVersions: revoked };
}

/** The explicit contractual rule (if any) that makes an external-integration booking commission-eligible for this organisation at `at`. */
export function integrationRuleFor(policy: CommercialPolicy, tenantId: string, at: Date): IntegrationEligibilityRule | null {
  const t = at.getTime();
  const hit = policy.integrationRules
    .filter((r) => Date.parse(r.effectiveFrom) <= t && (!r.effectiveTo || Date.parse(r.effectiveTo) > t) && (r.tenantIds.length === 0 || r.tenantIds.includes(tenantId)))
    // a provider-specific rule outranks a market-wide one; then the newest effective date; then rule id (deterministic)
    .sort((a, b) => Number(b.tenantIds.length > 0) - Number(a.tenantIds.length > 0) || Date.parse(b.effectiveFrom) - Date.parse(a.effectiveFrom) || a.ruleId.localeCompare(b.ruleId));
  return hit[0] ?? null;
}

export type AgreementStatus = "VALID" | "MISSING" | "EXPIRED" | "INVALID";

export interface AgreementEvidence {
  status: AgreementStatus;
  agreementId: string;
  version: string | null;
  /** sha256 of the canonical agreement REFERENCE (id, version, the fee card the provider acknowledged). The full wording hash is a NEEDS_FOUNDER_COUNSEL item. */
  hash: string | null;
  consentRef: string | null;
  acceptedAt: string | null;
}

/** Canonical JSON: sorted keys, no whitespace. Same value => same bytes. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
}
export const sha256Hex = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex");

export interface ConnectConsentFacts { at?: unknown; termsVersion?: unknown; feeAcknowledged?: unknown; feeSnapshot?: unknown }

/**
 * Verifies the accepted marketplace agreement that applies to ONE transaction. `consent` is the organisation's connect consent record.
 * The current acceptance is never used for a transaction that happened before it was given (INVALID: not in force at `at`).
 */
export function verifyAgreement(args: { consent: ConnectConsentFacts | null | undefined; tenantId: string; policy: CommercialPolicy; at: Date }): AgreementEvidence {
  const none = (status: AgreementStatus, version: string | null = null, acceptedAt: string | null = null): AgreementEvidence => ({ status, agreementId: MARKETPLACE_AGREEMENT_ID, version, hash: null, consentRef: null, acceptedAt });
  const c = args.consent;
  if (!c || typeof c.at !== "string" || typeof c.termsVersion !== "string") return none("MISSING");
  const version = c.termsVersion;
  const acceptedMs = Date.parse(c.at);
  if (Number.isNaN(acceptedMs)) return none("INVALID", version);
  const hash = sha256Hex(canonicalJson({ agreementId: MARKETPLACE_AGREEMENT_ID, version, feeSnapshot: c.feeSnapshot ?? null }));
  const base: AgreementEvidence = { status: "VALID", agreementId: MARKETPLACE_AGREEMENT_ID, version, hash, consentRef: `connect-consent:${args.tenantId}:${c.at}`, acceptedAt: c.at };
  if (c.feeAcknowledged !== true || !KNOWN_MARKETPLACE_AGREEMENT_VERSIONS.includes(version) || args.policy.revokedAgreementVersions.includes(version)) return { ...base, status: "INVALID" };
  if (acceptedMs > args.at.getTime()) return { ...base, status: "INVALID" };
  const exp = args.policy.agreementExpiry[version];
  if (exp && Date.parse(exp) <= args.at.getTime()) return { ...base, status: "EXPIRED" };
  return base;
}
