import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeVatInclusiveBreakdown } from "./vat-breakdown";

describe("computeVatInclusiveBreakdown", () => {
  it("returns the total unchanged as subtotalExVat and vatAmount 0 for zero VAT rate", () => {
    const result = computeVatInclusiveBreakdown(100, 0);
    assert.strictEqual(result.subtotalExVat, 100);
    assert.strictEqual(result.vatAmount, 0);
    assert.strictEqual(result.totalInclVat, 100);
    assert.strictEqual(result.vatPercent, 0);
  });

  it("treats negative VAT rate as no VAT", () => {
    const result = computeVatInclusiveBreakdown(100, -5);
    assert.strictEqual(result.subtotalExVat, 100);
    assert.strictEqual(result.vatAmount, 0);
    assert.strictEqual(result.totalInclVat, 100);
    assert.strictEqual(result.vatPercent, -5);
  });

  it("clamps negative total to 0", () => {
    const result = computeVatInclusiveBreakdown(-10, 14);
    assert.strictEqual(result.subtotalExVat, 0);
    assert.strictEqual(result.vatAmount, 0);
    assert.strictEqual(result.totalInclVat, 0);
    assert.strictEqual(result.vatPercent, 14);
  });

  it("calculates correct amounts for 14 percent VAT on 114", () => {
    const result = computeVatInclusiveBreakdown(114, 14);
    assert.ok(Math.abs(result.subtotalExVat - 100) < 1e-9);
    assert.ok(Math.abs(result.vatAmount - 14) < 1e-9);
    assert.strictEqual(result.totalInclVat, 114);
    assert.strictEqual(result.vatPercent, 14);
  });

  it("calculates correct amounts for 0 percent VAT on 100", () => {
    const result = computeVatInclusiveBreakdown(100, 0);
    assert.strictEqual(result.subtotalExVat, 100);
    assert.strictEqual(result.vatAmount, 0);
    assert.strictEqual(result.totalInclVat, 100);
    assert.strictEqual(result.vatPercent, 0);
  });

  it("ensures subtotalExVat + vatAmount equals totalInclVat within 1e-9 for several cases", () => {
    const testCases = [
      { total: 100, rate: 10 },
      { total: 200, rate: 5 },
      { total: 150, rate: 20 },
      { total: 50, rate: 15 }
    ];

    for (const { total, rate } of testCases) {
      const result = computeVatInclusiveBreakdown(total, rate);
      assert.ok(Math.abs(result.subtotalExVat + result.vatAmount - result.totalInclVat) < 1e-9);
    }
  });

  it("returns the input vatPercent in the output", () => {
    const result = computeVatInclusiveBreakdown(100, 14);
    assert.strictEqual(result.vatPercent, 14);
  });
});
