import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compensationCurrency,
  computePeriodCompensation,
  type PractitionerCompensationContract,
  variableCompensationMinor,
} from "./practitioner-compensation.core";

describe("practitioner compensation contract", () => {
  it("currency resolves tenant override then market default (no Egypt hardcode)", () => {
    assert.equal(compensationCurrency("SAR", "EGP"), "SAR");
    assert.equal(compensationCurrency(null, "AED"), "AED");
    assert.throws(() => compensationCurrency("", ""), (e: Error & { code?: string }) => e.code === "CURRENCY_UNAVAILABLE");
  });

  it("flat collected % on net revenue", () => {
    const contract: PractitionerCompensationContract = {
      practitionerRef: "doc-1",
      currency: "EGP",
      baseSalaryMinor: 500000,
      collectedRateBps: 2500,
    };
    const period = computePeriodCompensation(contract, 200000);
    assert.deepEqual(period, {
      currency: "EGP",
      baseSalaryMinor: 500000,
      variableMinor: 50000,
      totalMinor: 550000,
    });
  });

  it("tiered collected % uses marginal brackets", () => {
    const contract: PractitionerCompensationContract = {
      practitionerRef: "doc-2",
      currency: "SAR",
      baseSalaryMinor: 0,
      tiers: [
        { fromCollectedMinor: 0, rateBps: 2000 },
        { fromCollectedMinor: 100000, rateBps: 3000 },
      ],
    };
    assert.equal(variableCompensationMinor(50000, contract), 10000);
    assert.equal(variableCompensationMinor(150000, contract), 20000 + 5000 * 3);
  });

  it("rejects flat rate and tiers together", () => {
    assert.throws(
      () =>
        computePeriodCompensation(
          {
            practitionerRef: "x",
            currency: "EGP",
            baseSalaryMinor: 0,
            collectedRateBps: 1000,
            tiers: [{ fromCollectedMinor: 0, rateBps: 2000 }],
          },
          10000,
        ),
      (e: Error & { code?: string }) => e.code === "TIERS_OR_FLAT_NOT_BOTH",
    );
  });
});
