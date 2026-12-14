import assert from "node:assert/strict";
import { test } from "node:test";
import { scoreCustomerHealth } from "./customer-health.core";

test("healthy growing account", () => {
  const r = scoreCustomerHealth({
    productUsageFrequency: 85,
    activeEmployeeRatio: 0.9,
    featureAdoption: 75,
    operationalActivity: 80,
    subscriptionStatus: "ACTIVE",
    openPaymentIssues: 0,
    openSupportIncidents: 0,
    unresolvedMigrationIssues: 0,
    trainingCompletion: 90,
    satisfactionScore: 95,
    accountEngagement: 80,
    daysToRenewal: 120,
  });
  assert.ok(r.score >= 80);
  assert.ok(r.band === "HEALTHY" || r.band === "GROWING");
});

test("past due + migration issues mark critical/at risk", () => {
  const r = scoreCustomerHealth({
    productUsageFrequency: 20,
    activeEmployeeRatio: 0.2,
    featureAdoption: 10,
    operationalActivity: 15,
    subscriptionStatus: "PAST_DUE",
    openPaymentIssues: 2,
    openSupportIncidents: 5,
    unresolvedMigrationIssues: 2,
    trainingCompletion: 0,
    satisfactionScore: 30,
    accountEngagement: 10,
    daysToRenewal: 10,
  });
  assert.ok(r.score < 40);
  assert.ok(r.signals.includes("payment_past_due"));
  assert.ok(r.signals.includes("migration_issues"));
});
