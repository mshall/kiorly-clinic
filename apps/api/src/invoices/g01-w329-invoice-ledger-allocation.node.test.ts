/**
 * G01 S05 / pay-finance: hand-calculated allocation of ONE ledger entry across invoice lines (integer minor units, 1.00 = 100).
 * Every expected number was worked out on paper before the implementation existed.
 *
 *  Lines 500.00 / 300.00 / 200.00 (total 1000.00), entry 600.00:   600 x 500/1000 = 300.00, 600 x 300/1000 = 180.00, 600 x 200/1000 = 120.00
 *  Refund entry -100.00:                                            -50.00, -30.00, -20.00
 *  Odd cents: lines 1.00 / 1.00 / 1.00 and entry 1.00 (100): 100/3 = 33 each, remainder 1 goes to the first line (equal fractions, order tie-break): 34 / 33 / 33
 *  Largest remainder: lines 100 / 200 (300 total), entry 100: floor(33.3)=33, floor(66.6)=66, remainder 1 goes to the larger fraction (.66) => 33 / 67
 *  Unequal weights, negative: entry -100 over 100 / 200: -(33 / 67) => -33 / -67
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allocateAcrossLines, expectedEntryMinor, plannedLinkRows } from "./g01-w329-invoice-ledger-allocation.core";

const L = (id: string, weightMinor: number, order = 0) => ({ id, weightMinor, order });

describe("allocateAcrossLines (hand-calculated)", () => {
  it("proportional split of a collection: 600.00 over 500/300/200 is 300/180/120", () => {
    const r = allocateAcrossLines(60000, [L("a", 50000, 0), L("b", 30000, 1), L("c", 20000, 2)])!;
    assert.deepEqual([r.get("a"), r.get("b"), r.get("c")], [30000, 18000, 12000]);
  });
  it("a refund is allocated with the same weights and a negative sign: -100.00 is -50/-30/-20", () => {
    const r = allocateAcrossLines(-10000, [L("a", 50000, 0), L("b", 30000, 1), L("c", 20000, 2)])!;
    assert.deepEqual([r.get("a"), r.get("b"), r.get("c")], [-5000, -3000, -2000]);
  });
  it("odd cent: 1.00 over three equal lines is 34/33/33 (first line by order takes the spare cent)", () => {
    const r = allocateAcrossLines(100, [L("c", 100, 2), L("a", 100, 0), L("b", 100, 1)])!;
    assert.deepEqual([r.get("a"), r.get("b"), r.get("c")], [34, 33, 33]);
  });
  it("largest remainder: 1.00 over 1.00 / 2.00 is 33/67", () => {
    const r = allocateAcrossLines(100, [L("a", 100, 0), L("b", 200, 1)])!;
    assert.deepEqual([r.get("a"), r.get("b")], [33, 67]);
    const n = allocateAcrossLines(-100, [L("a", 100, 0), L("b", 200, 1)])!;
    assert.deepEqual([n.get("a"), n.get("b")], [-33, -67]);
  });
  it("shares always add up to the entry exactly (no cent lost or invented) over a sweep of awkward totals", () => {
    const lines = [L("a", 3333, 0), L("b", 6667, 1), L("c", 1, 2), L("d", 12345, 3)];
    for (const total of [1, 2, 7, 99, 101, 12345, 99999, -1, -7, -12345, 1_000_000_007]) {
      const r = allocateAcrossLines(total, lines)!;
      assert.equal([...r.values()].reduce((s, v) => s + v, 0), total, `total ${total}`);
    }
  });
  it("no weights, or only non-positive weights, cannot be allocated (null, nothing invented)", () => {
    assert.equal(allocateAcrossLines(100, []), null);
    assert.equal(allocateAcrossLines(100, [L("a", 0)]), null);
    assert.equal(allocateAcrossLines(100, [L("a", -500)]), null);
  });
  it("a zero entry allocates zero to every line", () => {
    const r = allocateAcrossLines(0, [L("a", 100), L("b", 200)])!;
    assert.deepEqual([r.get("a"), r.get("b")], [0, 0]);
  });
  it("exact for very large amounts (no float drift): 9,999,999,999,999.99 over 1:2 is 3,333,333,333,333.33 + 6,666,666,666,666.66", () => {
    const r = allocateAcrossLines(999_999_999_999_999, [L("a", 1, 0), L("b", 2, 1)])!;
    assert.deepEqual([r.get("a"), r.get("b")], [333_333_333_333_333, 666_666_666_666_666]);
  });
});

describe("expectedEntryMinor: what an entry contributes to the invoice side", () => {
  it("only collected (POSTED, not rejected) rows count; receivables, voids and rejected transfers contribute zero", () => {
    assert.equal(expectedEntryMinor({ status: "POSTED", netMinor: 60000, transferRejected: false }), 60000);
    assert.equal(expectedEntryMinor({ status: "POSTED", netMinor: -10000, transferRejected: false }), -10000);
    assert.equal(expectedEntryMinor({ status: "RECEIVABLE", netMinor: 40000, transferRejected: false }), 0);
    assert.equal(expectedEntryMinor({ status: "VOID", netMinor: 0, transferRejected: false }), 0);
    assert.equal(expectedEntryMinor({ status: "POSTED", netMinor: 5000, transferRejected: true }), 0);
  });
});

describe("plannedLinkRows: append-only, idempotent planning", () => {
  const lines = [L("a", 50000, 0), L("b", 50000, 1)];
  it("first sync inserts one SYNC row per line with key line:entry:0", () => {
    const rows = plannedLinkRows({ entryId: "e1", expectedMinor: 60000, lines, existing: new Map() });
    assert.deepEqual(rows, [
      { invoiceLineId: "a", revenueEntryId: "e1", allocatedMinor: 30000, source: "SYNC", linkKey: "a:e1:0" },
      { invoiceLineId: "b", revenueEntryId: "e1", allocatedMinor: 30000, source: "SYNC", linkKey: "b:e1:0" },
    ]);
  });
  it("a second sync with nothing changed plans nothing (idempotent)", () => {
    const existing = new Map([["a", { sumMinor: 30000, count: 1 }], ["b", { sumMinor: 30000, count: 1 }]]);
    assert.deepEqual(plannedLinkRows({ entryId: "e1", expectedMinor: 60000, lines, existing }), []);
  });
  it("when the entry later grows to 800.00 an ADJUSTMENT of +100.00 per line is planned, key sequence 1, never an update", () => {
    const existing = new Map([["a", { sumMinor: 30000, count: 1 }], ["b", { sumMinor: 30000, count: 1 }]]);
    const rows = plannedLinkRows({ entryId: "e1", expectedMinor: 80000, lines, existing });
    assert.deepEqual(rows.map((r) => [r.invoiceLineId, r.allocatedMinor, r.source, r.linkKey]), [["a", 10000, "ADJUSTMENT", "a:e1:1"], ["b", 10000, "ADJUSTMENT", "b:e1:1"]]);
  });
  it("a voided entry (expected 0) is cancelled by negative adjustments so the pair sums to zero", () => {
    const existing = new Map([["a", { sumMinor: 30000, count: 1 }], ["b", { sumMinor: 30000, count: 1 }]]);
    const rows = plannedLinkRows({ entryId: "e1", expectedMinor: 0, lines, existing });
    assert.deepEqual(rows.map((r) => r.allocatedMinor), [-30000, -30000]);
  });
  it("an entry that cannot be allocated (no positive line) plans nothing", () => {
    assert.deepEqual(plannedLinkRows({ entryId: "e1", expectedMinor: 100, lines: [L("a", 0)], existing: new Map() }), []);
  });
});
