import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  amountStringToMinor,
  assembleClinicBillingReadSnapshot,
  monthlyEquivalentMinor,
  projectClinicSubscription,
  type ClinicSubscriptionFact,
  verticalForEdition,
} from "./billing-projection.core";

const asOf = new Date("2026-12-14T12:00:00.000Z");

function fact(over: Partial<ClinicSubscriptionFact> = {}): ClinicSubscriptionFact {
  return {
    subscriptionId: "sub_1",
    tenantId: "org_1",
    edition: "CLINIC",
    status: "ACTIVE",
    interval: "MONTHLY",
    planKey: "PRO",
    planPriceVersion: 2,
    planPriceAmount: "1599.00",
    planPriceCurrency: "EGP",
    planPriceInterval: "MONTHLY",
    marketCode: "EG",
    activatedAt: "2026-01-01T00:00:00.000Z",
    currentPeriodStart: "2026-12-01T00:00:00.000Z",
    currentPeriodEnd: "2027-01-01T00:00:00.000Z",
    trialEndsAt: null,
    cancelAtPeriodEnd: false,
    invoiceRefs: ["KI-1"],
    ...over,
  };
}

describe("FINAL-017 Clinic billing projection core", () => {
  it("maps Nurse edition to NURSING vertical", () => {
    assert.equal(verticalForEdition("NURSE"), "NURSING");
    assert.equal(verticalForEdition("CLINIC"), "CLINIC");
  });

  it("parses amounts and annual→monthly half-up", () => {
    assert.equal(amountStringToMinor("1599.00"), 159900);
    assert.equal(monthlyEquivalentMinor(159900, "MONTHLY"), 159900);
    assert.equal(monthlyEquivalentMinor(1918800, "ANNUAL"), 159900);
  });

  it("projects authoritative contracted amount — never estimated catalogue×count", () => {
    const row = projectClinicSubscription(fact(), asOf);
    assert.equal(row.schema, "kiorly.billing-subscription-projection.v1");
    assert.equal(row.revenueKind, "contracted_authoritative");
    assert.equal(row.authority, "authoritative");
    assert.equal(row.contractedRecurringMinor, 159900);
    assert.equal(row.renewalAt, "2027-01-01T00:00:00.000Z");
    assert.deepEqual(row.invoiceRefs, ["KI-1"]);
  });

  it("leaves contractedRecurringMinor null when PlanPrice missing (never 0)", () => {
    const row = projectClinicSubscription(
      fact({ planPriceAmount: null, planPriceInterval: null, planPriceCurrency: null }),
      asOf,
    );
    assert.equal(row.contractedRecurringMinor, null);
    assert.equal(row.reasonCode, "SUBSCRIPTION_MISSING_PLAN_PRICE");
    assert.equal(row.revenueKind, "unavailable");
  });

  it("aggregates recognized MRR for paid statuses only; trials excluded", () => {
    const snap = assembleClinicBillingReadSnapshot({
      market: "EG",
      asOf,
      facts: [
        fact({ subscriptionId: "a", status: "ACTIVE", planPriceAmount: "100.00" }),
        fact({
          subscriptionId: "b",
          tenantId: "org_2",
          status: "TRIALING",
          planPriceAmount: "200.00",
          edition: "NURSE",
        }),
        fact({
          subscriptionId: "c",
          tenantId: "org_3",
          status: "CANCELLED",
          planPriceAmount: "300.00",
        }),
      ],
    });
    assert.equal(snap.aggregates.paidSubscriptionCount, 1);
    assert.equal(snap.aggregates.trialSubscriptionCount, 1);
    assert.equal(snap.aggregates.recognizedMrrMinor, 10000);
    assert.equal(snap.aggregates.contractedAuthoritativeMrrMinor, 10000);
    assert.equal(snap.subscriptions.filter((s) => s.vertical === "NURSING").length, 1);
    assert.equal(snap.guards.orgCountTimesCatalogueIsNotAuthoritativeContractedMrr, true);
  });

  it("empty market yields measured zero aggregates, not fabricated unavailable money", () => {
    const snap = assembleClinicBillingReadSnapshot({ market: "EG", asOf, facts: [] });
    assert.equal(snap.aggregates.recognizedMrrMinor, 0);
    assert.equal(snap.aggregates.paidSubscriptionCount, 0);
    assert.equal(snap.subscriptions.length, 0);
  });
});
