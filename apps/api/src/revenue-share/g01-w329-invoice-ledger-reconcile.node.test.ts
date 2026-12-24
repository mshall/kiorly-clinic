/** Hand-calculated checks of the pure reconcile helpers (cents). 500.00 billed: 0 paid UNPAID, 400.75 PARTIAL with 99.25 outstanding, 500.00 PAID, 510.00 OVERPAID by 10.00. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyUnlinked, collectionState } from "./g01-w329-invoice-ledger-reconcile.core";

describe("collectionState", () => {
  it("unpaid, partial (the K1 figure 400.75 of 500.00), paid, overpaid", () => {
    assert.deepEqual(collectionState(50000, 0), { totalMinor: 50000, collectedMinor: 0, outstandingMinor: 50000, excessMinor: 0, state: "UNPAID" });
    assert.deepEqual(collectionState(50000, 40075), { totalMinor: 50000, collectedMinor: 40075, outstandingMinor: 9925, excessMinor: 0, state: "PARTIAL" });
    assert.deepEqual(collectionState(50000, 50000), { totalMinor: 50000, collectedMinor: 50000, outstandingMinor: 0, excessMinor: 0, state: "PAID" });
    assert.deepEqual(collectionState(50000, 51000), { totalMinor: 50000, collectedMinor: 51000, outstandingMinor: 0, excessMinor: 1000, state: "OVERPAID" });
  });
  it("a fully refunded invoice (collected back to zero) is UNPAID again, a zero invoice with no money is NOT_BILLED, money on a zero invoice is OVERPAID", () => {
    assert.equal(collectionState(50000, 0).state, "UNPAID");
    assert.equal(collectionState(0, 0).state, "NOT_BILLED");
    assert.equal(collectionState(0, 100).state, "OVERPAID");
  });
  it("a refund larger than what was collected leaves outstanding equal to the whole invoice, never more", () => {
    const s = collectionState(50000, -2000);
    assert.deepEqual([s.outstandingMinor, s.state], [50000, "UNPAID"]);
  });
});

describe("classifyUnlinked", () => {
  it("names the cause of a missing invoice side", () => {
    assert.equal(classifyUnlinked({ hasVisitReference: false, invoiceCountForVisit: 0 }), "NO_VISIT_REFERENCE");
    assert.equal(classifyUnlinked({ hasVisitReference: true, invoiceCountForVisit: 0 }), "VISIT_HAS_NO_INVOICE");
    assert.equal(classifyUnlinked({ hasVisitReference: true, invoiceCountForVisit: 2 }), "NOT_LINKED_YET");
  });
});
