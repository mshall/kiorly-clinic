/**
 * Egypt Launch V2 §08A — integer undercut math for TEST cohort pricing.
 * floor(reference_minor * 80 / 100). Never extrapolate solo → enterprise.
 */

export type EgyptUndercutCandidate = {
  sector: "clinic" | "dental" | "pharmacy" | "lab" | "radiology" | "nursing";
  vendor: string;
  tier: string;
  url: string;
  /** Confirmed list price in minor units (EGP piastres). */
  referenceMinor: number;
  billingPeriod: "MONTHLY" | "ANNUAL";
  notes?: string;
  /** When true, excluded from paid SaaS minima (free/trial/promo-only). */
  excludeFromFloor?: boolean;
};

export function undercutTargetMinor(referenceMinor: number): number {
  if (!Number.isInteger(referenceMinor) || referenceMinor <= 0) {
    throw Object.assign(new Error("REFERENCE_MINOR_INVALID"), { code: "REFERENCE_MINOR_INVALID", referenceMinor });
  }
  return Math.floor((referenceMinor * 80) / 100);
}

export function pickLowestPaidFloor(candidates: readonly EgyptUndercutCandidate[]): {
  lowest: EgyptUndercutCandidate | null;
  targetMinor: number | null;
  considered: EgyptUndercutCandidate[];
  excluded: EgyptUndercutCandidate[];
} {
  const excluded = candidates.filter((c) => c.excludeFromFloor || c.referenceMinor <= 0);
  const considered = candidates.filter((c) => !c.excludeFromFloor && c.referenceMinor > 0);
  if (considered.length === 0) return { lowest: null, targetMinor: null, considered, excluded };
  const lowest = considered.reduce((a, b) => (b.referenceMinor < a.referenceMinor ? b : a));
  return { lowest, targetMinor: undercutTargetMinor(lowest.referenceMinor), considered, excluded };
}

/** Snapshot captured 14 Dec 2026 (execution-time refresh via scripts/egypt-market-scan.sh). */
export const EG_MARKET_SCAN_SEED_2026_12_14: readonly EgyptUndercutCandidate[] = [
  {
    sector: "clinic",
    vendor: "Zahw",
    tier: "single plan (1 doctor + 3 staff)",
    url: "https://zahw.app/pricing",
    referenceMinor: 200_00,
    billingPeriod: "MONTHLY",
    notes: "Verified 16 Nov 2026 page; annual 200000 (10 months)",
  },
  {
    sector: "clinic",
    vendor: "Kashf w Roshetta",
    tier: "booking link",
    url: "https://kashfwroshetta.com/pricing",
    referenceMinor: 300_00,
    billingPeriod: "MONTHLY",
    notes: "Intro first 3 months then standard; booking-only capability",
  },
  {
    sector: "clinic",
    vendor: "Kashf w Roshetta",
    tier: "system",
    url: "https://kashfwroshetta.com/pricing",
    referenceMinor: 600_00,
    billingPeriod: "MONTHLY",
  },
  {
    sector: "clinic",
    vendor: "Kashf w Roshetta",
    tier: "full (system+booking)",
    url: "https://kashfwroshetta.com/pricing",
    referenceMinor: 800_00,
    billingPeriod: "MONTHLY",
  },
  {
    sector: "pharmacy",
    vendor: "Dose",
    tier: "single branch (launch promo 50%)",
    url: "https://doseshq.com/pricing",
    referenceMinor: 250_00,
    billingPeriod: "MONTHLY",
    notes: "Promo from 500; free forever plan tracked separately",
  },
  {
    sector: "pharmacy",
    vendor: "Dose",
    tier: "free forever",
    url: "https://doseshq.com/pricing",
    referenceMinor: 0,
    billingPeriod: "MONTHLY",
    excludeFromFloor: true,
    notes: "Free/trial excluded from paid SaaS minima",
  },
  {
    sector: "pharmacy",
    vendor: "Dose",
    tier: "two branches (launch promo)",
    url: "https://doseshq.com/pricing",
    referenceMinor: 400_00,
    billingPeriod: "MONTHLY",
  },
  {
    sector: "lab",
    vendor: "Dopa",
    tier: "laboratory starting",
    url: "https://dopa.care/clinic-laboratory",
    referenceMinor: 249_00,
    billingPeriod: "MONTHLY",
    notes: "Page updated 2026-12-13; confirm module inclusion",
  },
  {
    sector: "radiology",
    vendor: "MultiStore / Starsoft",
    tier: "radiology center from",
    url: "https://store.starsoftapp.com/systems/radiology-center",
    referenceMinor: 299_00,
    billingPeriod: "MONTHLY",
    notes: "Scheduling/billing/basic ops; PACS hosting separate",
  },
  {
    sector: "nursing",
    vendor: "Dopa",
    tier: "homecare starting",
    url: "https://dopa.care/clinic-homecare",
    referenceMinor: 249_00,
    billingPeriod: "MONTHLY",
    notes: "Seed reference; verify workforce/agency edition",
  },
  {
    sector: "dental",
    vendor: "ZAD (seed)",
    tier: "starter",
    url: "https://zad-book.com/clinic/dental/",
    referenceMinor: 200_00,
    billingPeriod: "MONTHLY",
    notes: "Owner seed 14 Dec 2026; ZAD public pages often quote-only — re-verify",
  },
];

export type SectorUndercutRow = {
  sector: EgyptUndercutCandidate["sector"];
  lowestVendor: string | null;
  lowestTier: string | null;
  referenceMinor: number | null;
  targetMinor: number | null;
  targetMajorEgp: string | null;
  kiorlyPriorListMinor: number | null;
  gapNote: string;
};

/** Prior contractual public list (null-cohort) — never overwrite for grandfathered subs. */
export const KIORLY_PRIOR_LIST_MONTHLY_MINOR: Partial<Record<EgyptUndercutCandidate["sector"], number>> = {
  clinic: 699_00,
  dental: 699_00, // shared Solo SKU
  pharmacy: 599_00, // draft Basic
  lab: 499_00, // draft Basic
  radiology: 1499_00, // pilot standalone
  nursing: 999_00, // pilot Agency
};

export function buildSectorUndercutMatrix(
  candidates: readonly EgyptUndercutCandidate[] = EG_MARKET_SCAN_SEED_2026_12_14,
): SectorUndercutRow[] {
  const sectors: EgyptUndercutCandidate["sector"][] = [
    "clinic",
    "dental",
    "pharmacy",
    "lab",
    "radiology",
    "nursing",
  ];
  return sectors.map((sector) => {
    const { lowest, targetMinor } = pickLowestPaidFloor(candidates.filter((c) => c.sector === sector));
    const prior = KIORLY_PRIOR_LIST_MONTHLY_MINOR[sector] ?? null;
    let gapNote = "";
    if (!lowest || targetMinor == null) {
      gapNote = "No qualifying paid floor — retain prior contractual / scoped quote";
    } else if (prior != null && targetMinor >= prior) {
      gapNote = "Undercut target ≥ prior list — keep prior list; document campaign separately";
    } else if (prior != null && targetMinor < prior) {
      gapNote = "TEST cohort TEST_EG_UNDERCUT_20 for new business only; grandfathered planPriceId frozen";
    }
    return {
      sector,
      lowestVendor: lowest?.vendor ?? null,
      lowestTier: lowest?.tier ?? null,
      referenceMinor: lowest?.referenceMinor ?? null,
      targetMinor,
      targetMajorEgp: targetMinor == null ? null : (targetMinor / 100).toFixed(2),
      kiorlyPriorListMinor: prior,
      gapNote,
    };
  });
}
