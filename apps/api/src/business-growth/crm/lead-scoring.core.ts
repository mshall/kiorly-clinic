import type { AcquisitionPriority, HealthcareVertical } from "../business-growth.constants";

/**
 * Lead scoring uses only legitimate business attributes.
 * Never score on protected personal characteristics or patient clinical data.
 */
export type LeadScoreInput = {
  vertical: HealthcareVertical;
  organizationSizeBand: "SOLO" | "SMALL" | "MEDIUM" | "LARGE" | "ENTERPRISE" | "UNKNOWN";
  // UNKNOWN is a neutral business size — not a protected characteristic.
  digitalReadiness: "PAPER" | "EXCEL" | "DESKTOP_LEGACY" | "MODERN_SAAS" | "UNKNOWN";
  migrationComplexity: "STANDARD" | "ADVANCED" | "COMPLEX" | "ENTERPRISE" | "BLOCKED" | "UNKNOWN";
  // UNKNOWN = not yet assessed.
  estimatedMonthlyRevenuePotential: number;
  branchCount: number;
  decisionMakerReached: boolean;
  marketplaceInterest: "NONE" | "OPTIONAL" | "REQUIRED_BY_PROSPECT" | "UNKNOWN";
};

export type LeadScoreResult = {
  score: number;
  priority: AcquisitionPriority;
  conversionProbability: number;
  commercialPotential: number;
  migrationReadiness: number;
  acquisitionEffort: number;
  reasons: string[];
};

const P1_VERTICALS = new Set<HealthcareVertical>(["CLINIC", "DOCTOR", "PHARMACY"]);

export function scoreLead(input: LeadScoreInput): LeadScoreResult {
  const reasons: string[] = [];
  let conversion = 40;
  let commercial = Math.min(100, Math.max(0, input.estimatedMonthlyRevenuePotential / 500));
  let migration = 50;
  let effort = 40;

  if (input.digitalReadiness === "PAPER" || input.digitalReadiness === "EXCEL") {
    conversion += 18;
    migration += 20;
    effort -= 10;
    reasons.push("paper_or_excel_high_conversion");
  } else if (input.digitalReadiness === "DESKTOP_LEGACY") {
    conversion += 12;
    migration += 5;
    reasons.push("legacy_desktop");
  } else if (input.digitalReadiness === "MODERN_SAAS") {
    conversion -= 8;
    effort += 15;
    reasons.push("competitor_saas_switch");
  }

  if (input.organizationSizeBand === "SOLO" || input.organizationSizeBand === "SMALL") {
    conversion += 10;
    effort -= 8;
    reasons.push("small_org_fast_cycle");
  } else if (input.organizationSizeBand === "ENTERPRISE" || input.organizationSizeBand === "LARGE") {
    conversion -= 5;
    commercial += 20;
    effort += 25;
    reasons.push("enterprise_longer_cycle");
  }

  if (input.migrationComplexity === "STANDARD") {
    migration += 25;
    effort -= 10;
  } else if (input.migrationComplexity === "BLOCKED") {
    migration = 0;
    conversion -= 30;
    reasons.push("migration_blocked");
  } else if (input.migrationComplexity === "ENTERPRISE" || input.migrationComplexity === "COMPLEX") {
    migration -= 15;
    effort += 20;
  }

  if (input.decisionMakerReached) {
    conversion += 15;
    reasons.push("decision_maker_reached");
  }

  if (input.marketplaceInterest === "REQUIRED_BY_PROSPECT") {
    // Marketplace remains optional for Kiorly for Business; interest is informational only.
    reasons.push("marketplace_optional_interest");
  }

  if (P1_VERTICALS.has(input.vertical) && (input.digitalReadiness === "PAPER" || input.digitalReadiness === "EXCEL" || input.digitalReadiness === "DESKTOP_LEGACY")) {
    reasons.push("priority1_template_match");
  }

  conversion = clamp(conversion, 0, 100);
  commercial = clamp(commercial, 0, 100);
  migration = clamp(migration, 0, 100);
  effort = clamp(effort, 0, 100);

  const score = Math.round(conversion * 0.35 + commercial * 0.3 + migration * 0.2 + (100 - effort) * 0.15);
  const priority: AcquisitionPriority =
    score >= 70 || (P1_VERTICALS.has(input.vertical) && input.organizationSizeBand !== "ENTERPRISE" && input.digitalReadiness !== "MODERN_SAAS")
      ? "P1"
      : score >= 45
        ? "P2"
        : "P3";

  return {
    score,
    priority,
    conversionProbability: conversion,
    commercialPotential: Math.round(commercial),
    migrationReadiness: migration,
    acquisitionEffort: effort,
    reasons,
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
