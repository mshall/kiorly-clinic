import { DEFAULT_REFERRAL_REWARD_TIERS } from "../business-growth.constants";

export type ReferralRewardTierMode = "CUMULATIVE_HIGHEST" | "MUTUALLY_EXCLUSIVE";

export type ReferralRewardTier = {
  activatedCount: number;
  freeMonths: number;
};

/**
 * B2B software customer acquisition referral rewards only.
 * Must never be linked to patient referrals, prescriptions, or clinical inducements.
 */
export function resolveReferralRewardMonths(args: {
  qualifiedActivatedReferrals: number;
  tiers?: readonly ReferralRewardTier[];
  mode?: ReferralRewardTierMode;
  partnerProgramThreshold?: number;
}): { freeMonths: number; partnerEligible: boolean; tierActivatedCount: number | null } {
  const count = Math.max(0, Math.floor(args.qualifiedActivatedReferrals));
  const tiers = [...(args.tiers ?? DEFAULT_REFERRAL_REWARD_TIERS)].sort((a, b) => a.activatedCount - b.activatedCount);
  const threshold = args.partnerProgramThreshold ?? 10;
  const partnerEligible = count > threshold;
  const mode = args.mode ?? "CUMULATIVE_HIGHEST";

  if (mode === "MUTUALLY_EXCLUSIVE") {
    const exact = tiers.find((t) => t.activatedCount === count);
    return {
      freeMonths: exact?.freeMonths ?? 0,
      partnerEligible,
      tierActivatedCount: exact?.activatedCount ?? null,
    };
  }

  let best: ReferralRewardTier | null = null;
  for (const t of tiers) {
    if (count >= t.activatedCount) best = t;
  }
  return {
    freeMonths: best?.freeMonths ?? 0,
    partnerEligible,
    tierActivatedCount: best?.activatedCount ?? null,
  };
}

/**
 * Anti-self-referral (already enforced in BusinessGrowthService.attributeAcquisitionReferral):
 * when a referrerTenantId is supplied, its org key must not equal the referred org key.
 */
export function isSelfReferral(referrerOrgKey: string, referredOrgKey: string): boolean {
  return normalizeOrgKey(referrerOrgKey) === normalizeOrgKey(referredOrgKey) && normalizeOrgKey(referrerOrgKey).length > 0;
}

export function normalizeOrgKey(name: string): string {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim();
}

/** Trim + uppercase partner/ambassador referral codes; empty after trim is invalid. */
export function normalizeReferrerCode(code: string): string {
  return String(code ?? "")
    .normalize("NFKC")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}
