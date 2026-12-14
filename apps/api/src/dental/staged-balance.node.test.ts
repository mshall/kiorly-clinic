import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertStagedBalanceInvariants, buildSixStageDisplayExample, egpMajorToMinor } from "./staged-balance.core";

describe("§04 Dental staged balance display example", () => {
  it("EGP 35,000 total · 15,000 paid · 20,000 due across six stages", () => {
    const b = buildSixStageDisplayExample();
    assert.equal(b.totalMinor, egpMajorToMinor(35_000));
    assert.equal(b.paidMinor, egpMajorToMinor(15_000));
    assert.equal(b.dueMinor, egpMajorToMinor(20_000));
    assert.equal(b.stages.length, 6);
    assertStagedBalanceInvariants(b);
  });

  it("stage amounts sum exactly to total (integer remainder distributed)", () => {
    const b = buildSixStageDisplayExample({ totalMajor: 35_000, paidMajor: 15_000 });
    const sum = b.stages.reduce((a, s) => a + s.amountMinor, 0);
    assert.equal(sum, 3_500_000);
  });
});
