/**
 * Enterprise Wave 1 — practitioner compensation contract (pure model).
 * Money uses integer minor units. Currency comes from market/tenant resolution, never hard-coded.
 */

export type CollectedRateTier = {
  fromCollectedMinor: number;
  rateBps: number;
};

export type PractitionerCompensationContract = {
  practitionerRef: string;
  currency: string;
  baseSalaryMinor: number;
  collectedRateBps?: number;
  tiers?: readonly CollectedRateTier[];
};

export function compensationCurrency(
  tenantBaseCurrency: string | null | undefined,
  marketDefaultCurrency: string,
): string {
  const fromTenant = tenantBaseCurrency?.trim();
  if (fromTenant) return fromTenant;
  const fromMarket = marketDefaultCurrency.trim();
  if (!fromMarket) {
    throw Object.assign(new Error("CURRENCY_UNAVAILABLE"), { code: "CURRENCY_UNAVAILABLE" });
  }
  return fromMarket;
}

export function validateCompensationContract(contract: PractitionerCompensationContract): void {
  if (!contract.practitionerRef.trim()) throw Object.assign(new Error("PRACTITIONER_REQUIRED"), { code: "PRACTITIONER_REQUIRED" });
  if (!contract.currency.trim()) throw Object.assign(new Error("CURRENCY_REQUIRED"), { code: "CURRENCY_REQUIRED" });
  if (!Number.isInteger(contract.baseSalaryMinor) || contract.baseSalaryMinor < 0) {
    throw Object.assign(new Error("INVALID_BASE_SALARY"), { code: "INVALID_BASE_SALARY" });
  }
  const tiers = contract.tiers ?? [];
  if (tiers.length && contract.collectedRateBps) {
    throw Object.assign(new Error("TIERS_OR_FLAT_NOT_BOTH"), { code: "TIERS_OR_FLAT_NOT_BOTH" });
  }
  for (const t of tiers) {
    if (!Number.isInteger(t.fromCollectedMinor) || t.fromCollectedMinor < 0 || !Number.isInteger(t.rateBps) || t.rateBps < 0) {
      throw Object.assign(new Error("INVALID_TIER"), { code: "INVALID_TIER" });
    }
  }
}

export function variableCompensationMinor(
  collectedNetMinor: number,
  contract: Pick<PractitionerCompensationContract, "collectedRateBps" | "tiers">,
): number {
  if (collectedNetMinor <= 0) return 0;
  const tiers = [...(contract.tiers ?? [])].sort((a, b) => a.fromCollectedMinor - b.fromCollectedMinor);
  if (!tiers.length) {
    const bps = contract.collectedRateBps ?? 0;
    return Math.round((collectedNetMinor * bps) / 10000);
  }
  let variable = 0;
  for (let i = 0; i < tiers.length; i++) {
    const cur = tiers[i]!;
    const nextFrom = tiers[i + 1]?.fromCollectedMinor ?? Number.POSITIVE_INFINITY;
    const bandStart = cur.fromCollectedMinor;
    const bandEnd = Math.min(collectedNetMinor, nextFrom);
    const inBand = Math.max(0, bandEnd - bandStart);
    variable += Math.round((inBand * cur.rateBps) / 10000);
    if (bandEnd >= collectedNetMinor) break;
  }
  return variable;
}

export function computePeriodCompensation(
  contract: PractitionerCompensationContract,
  collectedNetMinor: number,
): { currency: string; baseSalaryMinor: number; variableMinor: number; totalMinor: number } {
  validateCompensationContract(contract);
  const variableMinor = variableCompensationMinor(collectedNetMinor, contract);
  return {
    currency: contract.currency,
    baseSalaryMinor: contract.baseSalaryMinor,
    variableMinor,
    totalMinor: contract.baseSalaryMinor + variableMinor,
  };
}
