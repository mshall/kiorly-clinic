import type { CsHealthBand } from "../business-growth.constants";

/**
 * Commercial customer health for provider SaaS accounts.
 * Must not use patient clinical characteristics or medical outcomes.
 */
export type CustomerHealthInput = {
  productUsageFrequency: number; // 0–100
  activeEmployeeRatio: number; // 0–1
  featureAdoption: number; // 0–100
  operationalActivity: number; // 0–100
  subscriptionStatus: "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "PAUSED";
  openPaymentIssues: number;
  openSupportIncidents: number;
  unresolvedMigrationIssues: number;
  trainingCompletion: number; // 0–100
  satisfactionScore: number | null; // 0–100 or null
  accountEngagement: number; // 0–100
  daysToRenewal: number | null;
};

export type CustomerHealthResult = {
  score: number;
  band: CsHealthBand;
  signals: string[];
};

export function scoreCustomerHealth(input: CustomerHealthInput): CustomerHealthResult {
  const signals: string[] = [];
  let score = 0;

  score += input.productUsageFrequency * 0.18;
  score += clamp01(input.activeEmployeeRatio) * 100 * 0.12;
  score += input.featureAdoption * 0.12;
  score += input.operationalActivity * 0.12;
  score += input.trainingCompletion * 0.08;
  score += input.accountEngagement * 0.1;
  if (input.satisfactionScore != null) score += input.satisfactionScore * 0.08;
  else score += 50 * 0.08;

  if (input.subscriptionStatus === "ACTIVE") score += 12;
  else if (input.subscriptionStatus === "TRIAL") score += 6;
  else if (input.subscriptionStatus === "PAST_DUE") {
    score -= 15;
    signals.push("payment_past_due");
  } else if (input.subscriptionStatus === "CANCELLED") {
    score -= 40;
    signals.push("cancelled");
  } else if (input.subscriptionStatus === "PAUSED") {
    score -= 10;
    signals.push("paused");
  }

  if (input.openPaymentIssues > 0) {
    score -= Math.min(20, input.openPaymentIssues * 8);
    signals.push("payment_issues");
  }
  if (input.openSupportIncidents > 2) {
    score -= Math.min(15, (input.openSupportIncidents - 2) * 3);
    signals.push("elevated_support");
  }
  if (input.unresolvedMigrationIssues > 0) {
    score -= Math.min(25, input.unresolvedMigrationIssues * 10);
    signals.push("migration_issues");
  }
  if (input.daysToRenewal != null && input.daysToRenewal <= 30 && input.productUsageFrequency < 40) {
    score -= 8;
    signals.push("renewal_risk_low_usage");
  }
  if (input.productUsageFrequency < 25) signals.push("low_usage");
  if (input.featureAdoption >= 70 && input.productUsageFrequency >= 60) signals.push("expansion_candidate");

  score = Math.round(clamp(score, 0, 100));
  const band: CsHealthBand =
    score >= 80 ? (signals.includes("expansion_candidate") ? "GROWING" : "HEALTHY") : score >= 60 ? "NEEDS_ATTENTION" : score >= 40 ? "AT_RISK" : "CRITICAL";

  return { score, band, signals };
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
function clamp01(n: number): number {
  return clamp(n, 0, 1);
}
