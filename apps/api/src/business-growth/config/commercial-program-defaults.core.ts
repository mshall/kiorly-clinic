/**
 * Configurable commercial program templates for Kiorly for Business.
 * These are planning defaults — not authorization to overwrite live pricing or publish offers.
 */

export type CommercialProgramDefaults = {
  version: 1;
  switch: {
    freeStandardMigration: boolean;
    standardRecordLimit: number;
    advancedRequiresQuote: boolean;
  };
  freeTrial: {
    durationDays: number;
    abusePrevention: true;
  };
  foundingPartners: {
    firstYearDiscountPercent: number;
    cohortLimited: true;
  };
  businessLaunch: {
    freeMonths: number;
  };
  /** §08A acquisition campaigns — configurable; no implicit stacking with undercut cohort. */
  acquisitionCampaigns: {
    engineEnabledByDefault: true;
    /** Three free months then discounted paid term (requires configured campaign to activate). */
    freeMonthsThenDiscount: {
      freeMonths: number;
      monthlyDiscountPercent: number;
      annualDiscountPercent: number;
    };
    stackingWithUndercutCohort: false;
  };
  priceLockMonths: number;
  referral: {
    mode: "CUMULATIVE_HIGHEST";
    tiers: { activatedCount: number; freeMonths: number }[];
    partnerProgramAfter: number;
  };
  commissionMilestones: { key: string; portionPercent: number }[];
  budgetAllocationPercent: {
    directSales: number;
    partnerships: number;
    migrationActivation: number;
    referralsAmbassadors: number;
    digitalAdvertising: number;
    conferences: number;
    contentTraining: number;
  };
  kpiTargets: Record<string, number | string>;
  growthTargetsBase: { quarter: string; activeProviders: number }[];
  growthTargetsGrowth: { quarter: string; activeProviders: number }[];
  verticalMixAt1000: Record<string, number>;
  egyptTerritoryTemplates: string[];
  networkReadinessTargets: Record<string, number>;
  teamPlanningTemplate: Record<string, number>;
};

export const DEFAULT_COMMERCIAL_PROGRAMS: CommercialProgramDefaults = {
  version: 1,
  switch: {
    freeStandardMigration: true,
    standardRecordLimit: 5000,
    advancedRequiresQuote: true,
  },
  freeTrial: {
    durationDays: 60,
    abusePrevention: true,
  },
  foundingPartners: {
    firstYearDiscountPercent: 50,
    cohortLimited: true,
  },
  businessLaunch: {
    freeMonths: 3,
  },
  acquisitionCampaigns: {
    engineEnabledByDefault: true,
    freeMonthsThenDiscount: {
      freeMonths: 3,
      monthlyDiscountPercent: 25,
      annualDiscountPercent: 40,
    },
    stackingWithUndercutCohort: false,
  },
  priceLockMonths: 24,
  referral: {
    mode: "CUMULATIVE_HIGHEST",
    tiers: [
      { activatedCount: 1, freeMonths: 1 },
      { activatedCount: 3, freeMonths: 3 },
      { activatedCount: 5, freeMonths: 6 },
      { activatedCount: 10, freeMonths: 12 },
    ],
    partnerProgramAfter: 10,
  },
  commissionMilestones: [
    { key: "FIRST_PAYMENT", portionPercent: 20 },
    { key: "ACTIVATION", portionPercent: 40 },
    { key: "DAY_90_RETAINED", portionPercent: 40 },
  ],
  budgetAllocationPercent: {
    directSales: 35,
    partnerships: 20,
    migrationActivation: 15,
    referralsAmbassadors: 12,
    digitalAdvertising: 8,
    conferences: 5,
    contentTraining: 5,
  },
  kpiTargets: {
    leadToDemoConversionPercent: 25,
    demoToTrialConversionPercent: 50,
    trialToPaidConversionPercent: 35,
    providerActivationRatePercent: 85,
    standardMigrationSuccessPercent: 98,
    criticalReconciliationPercent: 100,
    newBusinessActivationHours: "24-48",
    standardMigrationBusinessDays: "2-7",
    retention90DayPercent: 95,
    monthlyPaidChurnPercentMax: 2,
    cacPaybackMonthsMax: 6,
    ltvCacMin: 3,
    customerSatisfactionPercent: 95,
  },
  growthTargetsBase: [
    { quarter: "Q1", activeProviders: 100 },
    { quarter: "Q2", activeProviders: 250 },
    { quarter: "Q3", activeProviders: 500 },
    { quarter: "Q4", activeProviders: 1000 },
  ],
  growthTargetsGrowth: [
    { quarter: "Q1", activeProviders: 200 },
    { quarter: "Q2", activeProviders: 500 },
    { quarter: "Q3", activeProviders: 1000 },
    { quarter: "Q4", activeProviders: 2000 },
  ],
  verticalMixAt1000: {
    clinicsDoctors: 450,
    pharmacies: 300,
    dental: 120,
    laboratories: 60,
    radiology: 40,
    nursing: 30,
  },
  egyptTerritoryTemplates: [
    "Nasr City",
    "Heliopolis",
    "New Cairo",
    "Maadi",
    "Sheikh Zayed",
    "6th of October",
    "Greater Cairo",
    "Alexandria",
  ],
  networkReadinessTargets: {
    clinicsDoctors: 50,
    pharmacies: 30,
    laboratories: 10,
    radiology: 5,
    dental: 10,
    nursing: 5,
  },
  teamPlanningTemplate: {
    headOfSalesPartnerships: 1,
    fieldSalesReps: 4,
    insideSalesReps: 2,
    onboardingSpecialists: 2,
    migrationSpecialists: 1,
    customerSuccessSpecialists: 2,
    b2bMarketingSpecialist: 1,
  },
};

export function assertBudgetAllocationSumsTo100(alloc: CommercialProgramDefaults["budgetAllocationPercent"]): void {
  const sum = Object.values(alloc).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 0.01) throw new Error(`budget_allocation_must_sum_to_100_got_${sum}`);
}
