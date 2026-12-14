import assert from "node:assert/strict";
import { test } from "node:test";
import { computeClinicBusinessRoi, computePharmacyBusinessRoi } from "./business-roi.core";
import { assertBudgetAllocationSumsTo100, DEFAULT_COMMERCIAL_PROGRAMS } from "../config/commercial-program-defaults.core";

test("clinic ROI is estimated and never guarantees", () => {
  const r = computeClinicBusinessRoi({
    monthlyAppointmentVolume: 400,
    averageConsultationPrice: 200,
    noShowRate: 0.15,
    estimatedNoShowReduction: 0.3,
    currentSoftwareMonthlyCost: 1500,
    adminHoursSavedPerWeek: 8,
    adminHourlyCost: 80,
    kiorlySubscriptionMonthly: 999,
    migrationCostOneTime: 0,
    marketplacePatientsPerMonth: 0,
    contributionPerMarketplacePatient: 0,
    scenario: "BASE",
  });
  assert.equal(r.disclaimer, "ESTIMATED_NOT_GUARANTEED");
  assert.ok(r.netMonthlyBenefit > 0);
});

test("pharmacy ROI separates expiration savings", () => {
  const r = computePharmacyBusinessRoi({
    monthlySales: 200000,
    averageInventoryValue: 500000,
    expirationLossRate: 0.04,
    estimatedExpirationReduction: 0.25,
    shrinkageRate: 0.01,
    estimatedShrinkageReduction: 0.2,
    currentSoftwareMonthlyCost: 2000,
    kiorlySubscriptionMonthly: 1200,
    migrationCostOneTime: 5000,
    scenario: "CONSERVATIVE",
  });
  assert.equal(r.scenario, "CONSERVATIVE");
  assert.ok(r.operationalSavingsMonthly > 0);
});

test("default budget allocation sums to 100", () => {
  assertBudgetAllocationSumsTo100(DEFAULT_COMMERCIAL_PROGRAMS.budgetAllocationPercent);
});
