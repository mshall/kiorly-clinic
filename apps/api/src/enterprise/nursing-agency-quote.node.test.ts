import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertAgencyQuoteInvariants, buildMandateAgencyQuote, egpMajorToMinor } from "./nursing-agency-quote.core";

describe("§04 Nursing agency quote example", () => {
  it("EGP 1,000 − 200 − 600 = 200 net; six periods recover 1,200 setup", () => {
    const q = buildMandateAgencyQuote();
    assert.equal(q.revenueMinor, egpMajorToMinor(1_000));
    assert.equal(q.costAMinor, egpMajorToMinor(200));
    assert.equal(q.costBMinor, egpMajorToMinor(600));
    assert.equal(q.netMinor, egpMajorToMinor(200));
    assert.equal(q.setupMinor, egpMajorToMinor(1_200));
    assert.equal(q.periodsToRecoverSetup, 6);
    assertAgencyQuoteInvariants(q);
  });
});
