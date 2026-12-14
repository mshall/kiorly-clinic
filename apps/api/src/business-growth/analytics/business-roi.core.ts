/**
 * Extended business ROI models for Kiorly for Business.
 * Distinguishes estimated outcomes from verified results — never guarantees revenue.
 * Marketplace contribution remains optional and separable from standalone SaaS value.
 */

export type RoiScenario = "CONSERVATIVE" | "BASE" | "OPTIMISTIC";

export type ClinicBusinessRoiInput = {
  monthlyAppointmentVolume: number;
  averageConsultationPrice: number;
  noShowRate: number;
  estimatedNoShowReduction: number; // 0–1 of current no-shows
  currentSoftwareMonthlyCost: number;
  adminHoursSavedPerWeek: number;
  adminHourlyCost: number;
  kiorlySubscriptionMonthly: number;
  migrationCostOneTime: number;
  marketplacePatientsPerMonth: number;
  contributionPerMarketplacePatient: number;
  scenario?: RoiScenario;
};

export type PharmacyBusinessRoiInput = {
  monthlySales: number;
  averageInventoryValue: number;
  expirationLossRate: number; // fraction of inventory value / year
  estimatedExpirationReduction: number; // 0–1
  shrinkageRate: number;
  estimatedShrinkageReduction: number;
  currentSoftwareMonthlyCost: number;
  kiorlySubscriptionMonthly: number;
  migrationCostOneTime: number;
  scenario?: RoiScenario;
};

export type BusinessRoiResult = {
  scenario: RoiScenario;
  additionalRevenueMonthly: number;
  operationalSavingsMonthly: number;
  softwareCostDeltaMonthly: number;
  marketplaceContributionMonthly: number;
  netMonthlyBenefit: number;
  annualNetBenefit: number;
  totalImplementationCost: number;
  paybackMonths: number | null;
  roiPercentYear1: number | null;
  disclaimer: "ESTIMATED_NOT_GUARANTEED";
};

const SCENARIO_FACTOR: Record<RoiScenario, number> = {
  CONSERVATIVE: 0.7,
  BASE: 1,
  OPTIMISTIC: 1.25,
};

export function computeClinicBusinessRoi(input: ClinicBusinessRoiInput): BusinessRoiResult {
  const scenario = input.scenario ?? "BASE";
  const f = SCENARIO_FACTOR[scenario];
  const noShowSavings =
    Math.max(0, input.monthlyAppointmentVolume) *
    Math.max(0, input.noShowRate) *
    Math.max(0, Math.min(1, input.estimatedNoShowReduction)) *
    Math.max(0, input.averageConsultationPrice) *
    f;
  const adminSavings = Math.max(0, input.adminHoursSavedPerWeek) * 4.333 * Math.max(0, input.adminHourlyCost) * f;
  const marketplace =
    Math.max(0, input.marketplacePatientsPerMonth) * Math.max(0, input.contributionPerMarketplacePatient) * f;
  const softwareDelta = Math.max(0, input.currentSoftwareMonthlyCost) - Math.max(0, input.kiorlySubscriptionMonthly);
  return finalize({
    scenario,
    additionalRevenueMonthly: round2(noShowSavings),
    operationalSavingsMonthly: round2(adminSavings),
    softwareCostDeltaMonthly: round2(softwareDelta),
    marketplaceContributionMonthly: round2(marketplace),
    migrationCostOneTime: Math.max(0, input.migrationCostOneTime),
    subscriptionMonthly: Math.max(0, input.kiorlySubscriptionMonthly),
  });
}

export function computePharmacyBusinessRoi(input: PharmacyBusinessRoiInput): BusinessRoiResult {
  const scenario = input.scenario ?? "BASE";
  const f = SCENARIO_FACTOR[scenario];
  const expirationSavings =
    (Math.max(0, input.averageInventoryValue) * Math.max(0, input.expirationLossRate) * Math.max(0, Math.min(1, input.estimatedExpirationReduction)) * f) /
    12;
  const shrinkageSavings =
    (Math.max(0, input.averageInventoryValue) * Math.max(0, input.shrinkageRate) * Math.max(0, Math.min(1, input.estimatedShrinkageReduction)) * f) / 12;
  const softwareDelta = Math.max(0, input.currentSoftwareMonthlyCost) - Math.max(0, input.kiorlySubscriptionMonthly);
  return finalize({
    scenario,
    additionalRevenueMonthly: 0,
    operationalSavingsMonthly: round2(expirationSavings + shrinkageSavings),
    softwareCostDeltaMonthly: round2(softwareDelta),
    marketplaceContributionMonthly: 0,
    migrationCostOneTime: Math.max(0, input.migrationCostOneTime),
    subscriptionMonthly: Math.max(0, input.kiorlySubscriptionMonthly),
  });
}

function finalize(args: {
  scenario: RoiScenario;
  additionalRevenueMonthly: number;
  operationalSavingsMonthly: number;
  softwareCostDeltaMonthly: number;
  marketplaceContributionMonthly: number;
  migrationCostOneTime: number;
  subscriptionMonthly: number;
}): BusinessRoiResult {
  const netMonthlyBenefit = round2(
    args.additionalRevenueMonthly +
      args.operationalSavingsMonthly +
      args.softwareCostDeltaMonthly +
      args.marketplaceContributionMonthly,
  );
  const annualNetBenefit = round2(netMonthlyBenefit * 12);
  const totalImplementationCost = round2(args.migrationCostOneTime);
  const paybackMonths =
    netMonthlyBenefit > 0
      ? round2((totalImplementationCost + args.subscriptionMonthly) / netMonthlyBenefit)
      : netMonthlyBenefit === 0 && totalImplementationCost === 0
        ? 0
        : null;
  const year1Cost = totalImplementationCost + args.subscriptionMonthly * 12;
  const roiPercentYear1 = year1Cost > 0 ? round2(((annualNetBenefit - totalImplementationCost) / year1Cost) * 100) : null;
  return {
    scenario: args.scenario,
    additionalRevenueMonthly: args.additionalRevenueMonthly,
    operationalSavingsMonthly: args.operationalSavingsMonthly,
    softwareCostDeltaMonthly: args.softwareCostDeltaMonthly,
    marketplaceContributionMonthly: args.marketplaceContributionMonthly,
    netMonthlyBenefit,
    annualNetBenefit,
    totalImplementationCost,
    paybackMonths,
    roiPercentYear1,
    disclaimer: "ESTIMATED_NOT_GUARANTEED",
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
