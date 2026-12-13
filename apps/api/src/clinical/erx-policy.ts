import { BadRequestException, ConflictException } from "@nestjs/common";
import { assessControlled } from "@kiorly/erx-core";
import {
  SETTING_MAX_VALIDITY_DAYS, SETTING_MIN_VALIDITY_DAYS, achievedTrust, evaluateTrust, isDrugClass, isValiditySetting, parseTrustPolicy, resolveValidityDays,
  type DrugClass, type TrustDecision,
} from "@kiorly/erx-core";

/**
 * eRx settings (founder decisions 30 Nov 2026).
 *  Validity: org setting (org admin / org ops) > market pack `clinicalConfig.rxValidityDays` (super admin / ops) > 14 days. Bounds 1 to 90.
 *  Minimum signature trust level (D-1): market pack `clinicalConfig.erxTrustPolicy`, edited by super admin / ops per market and drug class;
 *  recommended default L2 for standard and chronic medicines, controlled never. Enforcement is behind `ERX_TRUST_ENFORCE` (default off) because
 *  signature storage and a managed key do not exist yet; turning it on before a key exists would block every prescription (fail closed).
 */
/** Pack `clinicalConfig.rxValidityDays` as a valid setting (1 to 90), else null. */
function marketValidityDays(clinicalConfig: unknown): number | null {
  const cfg = clinicalConfig && typeof clinicalConfig === "object" ? (clinicalConfig as Record<string, unknown>) : {};
  return isValiditySetting(cfg.rxValidityDays) ? cfg.rxValidityDays : null;
}

export function resolveRxValidity(o: { orgDays?: number | null; clinicalConfig?: unknown }) {
  const market = marketValidityDays(o.clinicalConfig);
  return resolveValidityDays({ orgDays: o.orgDays ?? undefined, marketDays: market ?? undefined });
}

export const erxTrustEnforced = (env: NodeJS.ProcessEnv = process.env): boolean => ["1", "true", "on"].includes((env.ERX_TRUST_ENFORCE ?? "").trim().toLowerCase());

/** Validates the eRx keys of a market `clinicalConfig` (used when a market pack is saved). Returns the problems; empty means fine. */
export function validateErxMarketSettings(clinicalConfig: unknown): string[] {
  if (!clinicalConfig || typeof clinicalConfig !== "object" || Array.isArray(clinicalConfig)) return [];
  const cfg = clinicalConfig as Record<string, unknown>;
  const errors: string[] = [];
  if (cfg.rxValidityDays !== undefined && cfg.rxValidityDays !== null && !isValiditySetting(cfg.rxValidityDays)) {
    errors.push(`rxValidityDays must be a whole number from ${SETTING_MIN_VALIDITY_DAYS} to ${SETTING_MAX_VALIDITY_DAYS}`);
  }
  if (cfg.erxControlledIngredients !== undefined && cfg.erxControlledIngredients !== null && (!Array.isArray(cfg.erxControlledIngredients) || cfg.erxControlledIngredients.some((x) => typeof x !== "string"))) {
    errors.push("erxControlledIngredients must be a list of text entries (a deny list: it can only add medicines to the block)");
  }
  if (cfg.erxTrustPolicy !== undefined && cfg.erxTrustPolicy !== null) {
    const r = parseTrustPolicy(cfg.erxTrustPolicy);
    if (!r.ok) errors.push(...r.errors.map((e) => `erxTrustPolicy.${e}`));
  }
  return errors;
}

/** Org-level validity input check (used by the org and platform settings endpoints). */
export function assertValiditySetting(days: unknown): number {
  if (!isValiditySetting(days)) throw new BadRequestException(`erxValidityDays must be a whole number from ${SETTING_MIN_VALIDITY_DAYS} to ${SETTING_MAX_VALIDITY_DAYS}`);
  return days;
}

export type RxSignatureKind = "NONE" | "DEV_KEY" | "MANAGED_KEY" | "PRESCRIBER_KEY" | "NATIONAL";

/** Signer mode from `ERX_SIGNER` mapped to what it produces; unknown modes are treated as no signature (fail closed). */
export function signatureKindFromEnv(env: NodeJS.ProcessEnv = process.env): RxSignatureKind {
  switch ((env.ERX_SIGNER ?? "off").trim().toLowerCase()) {
    case "aws-kms": case "huawei-kms": return "MANAGED_KEY";
    case "local-dev": return "DEV_KEY";
    default: return "NONE";
  }
}

/** Decision for one prescription line class. Pure; `enforced` false returns an allowed decision with `enforced: false` so callers can log without blocking. */
export function decideRxTrust(o: { clinicalConfig?: unknown; market?: string | null; drugClass: DrugClass | string; env?: NodeJS.ProcessEnv }): { enforced: boolean; decision: TrustDecision } {
  const env = o.env ?? process.env;
  const cfg = o.clinicalConfig && typeof o.clinicalConfig === "object" ? (o.clinicalConfig as Record<string, unknown>) : {};
  const achieved = achievedTrust({ signature: signatureKindFromEnv(env), hasToken: true });
  return { enforced: erxTrustEnforced(env), decision: evaluateTrust({ policy: cfg.erxTrustPolicy, market: o.market, drugClass: isDrugClass(o.drugClass) ? o.drugClass : "UNKNOWN", achieved }) };
}

/** Throws 409 ERX_TRUST_LEVEL_TOO_LOW (fail closed) when enforcement is on and the decision denies. */
export function assertRxTrust(o: Parameters<typeof decideRxTrust>[0]): void {
  const { enforced, decision } = decideRxTrust(o);
  if (!enforced || decision.allowed) return;
  throw new ConflictException({ code: "ERX_TRUST_LEVEL_TOO_LOW", reason: decision.code, required: decision.required, achieved: decision.achieved, message: "This prescription cannot be issued: the signature trust level required by policy is not met" });
}

/**
 * E16 safety P0: controlled medicines are never issued as an electronic prescription. Always on: no flag, no setting, no market row can lift it.
 * A medication is controlled when its catalogue product states a controlled schedule (anything but a "not scheduled" word), or when its name or one of its
 * ingredients contains an entry of the market pack list `clinicalConfig.erxControlledIngredients` (a deny list: it can only add to the block).
 * Unclassified free text is not assumed controlled; the Pharmacy re-checks against its own catalogue at intake and dispense.
 */
export function erxControlledIngredients(clinicalConfig: unknown): string[] {
  const cfg = clinicalConfig && typeof clinicalConfig === "object" && !Array.isArray(clinicalConfig) ? (clinicalConfig as Record<string, unknown>) : {};
  const raw = cfg.erxControlledIngredients;
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 3) : [];
}

export type ControlledCheckMedication = { drugName: string; product?: { controlledSchedule?: string | null; ingredientNames?: string[] } | null };

export function controlledMedicationBlockers(meds: readonly ControlledCheckMedication[], clinicalConfig: unknown): ControlledCheckMedication[] {
  const deny = erxControlledIngredients(clinicalConfig);
  return meds.filter((m) => {
    if (assessControlled({ schedule: m.product?.controlledSchedule ?? undefined }).blocked) return true;
    const hay = [m.drugName, ...(m.product?.ingredientNames ?? [])].map((x) => x.toLowerCase());
    return deny.some((d) => hay.some((h) => h.includes(d)));
  });
}

export function assertNoControlledMedication(meds: readonly ControlledCheckMedication[], clinicalConfig: unknown): void {
  const hit = controlledMedicationBlockers(meds, clinicalConfig);
  if (hit.length) throw new ConflictException({ code: "CONTROLLED_NOT_PERMITTED", message: "Controlled medicines cannot be prescribed electronically. Use the paper prescription path for this visit.", count: hit.length });
}
