import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { receiptDiscountMinor } from "./line-discount.contract";

describe("receiptDiscountMinor (FG-10 shared receipt net-amount price derivation)", () => {
  it("derives exact discount from net receipt charge and discount percent (VAT-inclusive net after discount)", () => {
    assert.equal(receiptDiscountMinor(80, 20), 2000);
    assert.equal(receiptDiscountMinor(90, 10), 1000);
    assert.equal(receiptDiscountMinor(50, 0), 0);
  });
  it("returns null for invalid or non-positive-charge-derivable inputs and guards 100% discount", () => {
    for (const bad of [
      [80, 100], [80, 120], [80, -5], [0, 20], [-10, 20], [NaN, 10], [80, NaN], [Infinity, 10],
    ] as const) assert.equal(receiptDiscountMinor(bad[0], bad[1]), null);
  });
});
