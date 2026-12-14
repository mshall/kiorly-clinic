import assert from "node:assert/strict";
import { test } from "node:test";
import { scoreLead } from "./lead-scoring.core";

test("paper clinic scores as P1 with high conversion signal", () => {
  const r = scoreLead({
    vertical: "CLINIC",
    organizationSizeBand: "SMALL",
    digitalReadiness: "PAPER",
    migrationComplexity: "STANDARD",
    estimatedMonthlyRevenuePotential: 8000,
    branchCount: 1,
    decisionMakerReached: true,
    marketplaceInterest: "NONE",
  });
  assert.equal(r.priority, "P1");
  assert.ok(r.score >= 60);
  assert.ok(r.conversionProbability >= 70);
  assert.ok(r.reasons.includes("paper_or_excel_high_conversion"));
});

test("blocked migration depresses score", () => {
  const r = scoreLead({
    vertical: "MULTI_BRANCH",
    organizationSizeBand: "ENTERPRISE",
    digitalReadiness: "MODERN_SAAS",
    migrationComplexity: "BLOCKED",
    estimatedMonthlyRevenuePotential: 50000,
    branchCount: 12,
    decisionMakerReached: false,
    marketplaceInterest: "UNKNOWN",
  });
  assert.ok(r.migrationReadiness === 0);
  assert.ok(r.reasons.includes("migration_blocked"));
});
