/**
 * S05-R056 / S05-R057: hand-calculated three-way fixture. Every expected number below was worked out on paper (see the arithmetic in each comment),
 * independently of the implementation, in integer minor units (1.00 = 100). Statement figures also go through the real `computeStatement`.
 *
 * Invoice INV-7 (one visit, one practitioner on a 40 % rule, all collected):
 *   INV-7-CONS  Consultation  500.00
 *   INV-7-LAB   Laboratory    300.00
 *   INV-7-DRESS Dressing      200.00      invoice total = 500 + 300 + 200 = 1000.00
 * Ledger (collected revenue): the same three amounts. Statement lines: the same three nets.
 * Practitioner share = 40 % of 1000.00 = 400.00 (200.00 + 120.00 + 80.00); clinic keeps 600.00.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeStatement, type ShareLine, type ShareRule } from "./revenue-share-engine";
import { reconcileThreeWay, toMinor, type ThreeWayInput } from "./three-way-reconcile.core";

const L = (ref: string, minor: number) => ({ ref, minor });
const books = (): ThreeWayInput => ({
  statement: [L("INV-7-CONS", 50000), L("INV-7-LAB", 30000), L("INV-7-DRESS", 20000)],
  invoice: [L("INV-7-CONS", 50000), L("INV-7-LAB", 30000), L("INV-7-DRESS", 20000)],
  ledger: [L("INV-7-CONS", 50000), L("INV-7-LAB", 30000), L("INV-7-DRESS", 20000)],
});

describe("S05-R057 hand-calculated fixture (statement, invoice, ledger)", () => {
  it("balanced books: 3 / 3 / 3 lines, 100000 each, zero difference, reconciled", () => {
    const r = reconcileThreeWay(books());
    assert.deepEqual(r.counts, { statement: 3, invoice: 3, ledger: 3 });
    assert.deepEqual(r.totalsMinor, { statement: 100000, invoice: 100000, ledger: 100000 }); // 500 + 300 + 200 = 1000.00
    assert.deepEqual(r.netDifferenceMinor, { invoiceVsLedger: 0, statementVsLedger: 0 });
    assert.deepEqual(r.differences, []);
    assert.equal(r.reconciled, true);
  });

  it("the statement side of the fixture is the real engine's answer: 40 % of 1000.00 is 400.00, clinic 600.00", () => {
    const rule: ShareRule = { id: "r40", clinicianId: "dr", clinicId: null, appointmentTypeId: null, revenueCategory: null, payerKey: null, ruleType: "PERCENT", percent: 40, fixedAmount: null, roomRental: false, priority: 0, createdAt: new Date("2026-01-01T00:00:00Z") };
    const mk = (id: string, net: number): ShareLine => ({ id, clinicianId: "dr", clinicId: "c", appointmentTypeId: null, category: "VISIT_FEE", payerKey: "PATIENT", visitKey: "v-7", gross: net, net });
    const t = computeStatement([mk("INV-7-CONS", 500), mk("INV-7-LAB", 300), mk("INV-7-DRESS", 200)], [rule], [], []);
    assert.equal(t.collectedNet, 1000);
    assert.equal(t.doctorShare, 400); // 200 + 120 + 80
    assert.equal(t.clinicShare, 600);
    assert.equal(t.lineCount, 3);
    assert.equal(toMinor(t.collectedNet), 100000);
  });
});

describe("S05-R056 any difference is flagged, never netted off", () => {
  it("a short statement line, an uncollected ledger line and a stray statement line are each listed", () => {
    // statement LAB 290.00 (should be 300.00); DRESS never collected so absent from ledger and statement; STRAY-9 exists only on the statement.
    const r = reconcileThreeWay({
      statement: [L("INV-7-CONS", 50000), L("INV-7-LAB", 29000), L("STRAY-9", 1500)],
      invoice: [L("INV-7-CONS", 50000), L("INV-7-LAB", 30000), L("INV-7-DRESS", 20000)],
      ledger: [L("INV-7-CONS", 50000), L("INV-7-LAB", 30000)],
    });
    // totals: statement 500 + 290 + 15 = 805.00; invoice 1000.00; ledger 800.00
    assert.deepEqual(r.totalsMinor, { statement: 80500, invoice: 100000, ledger: 80000 });
    assert.deepEqual(r.netDifferenceMinor, { invoiceVsLedger: 20000, statementVsLedger: 500 });
    assert.deepEqual(r.differences, [
      { ref: "INV-7-DRESS", statementMinor: null, invoiceMinor: 20000, ledgerMinor: null, issues: ["MISSING_IN_STATEMENT", "MISSING_IN_LEDGER"] },
      { ref: "INV-7-LAB", statementMinor: 29000, invoiceMinor: 30000, ledgerMinor: 30000, issues: ["AMOUNT_MISMATCH"] },
      { ref: "STRAY-9", statementMinor: 1500, invoiceMinor: null, ledgerMinor: null, issues: ["MISSING_IN_INVOICE", "MISSING_IN_LEDGER"] },
    ]);
    assert.equal(r.reconciled, false);
  });

  it("equal totals do not hide a swap: 100 + 200 against 200 + 100 on the same refs is two mismatches", () => {
    const r = reconcileThreeWay({
      statement: [L("A", 10000), L("B", 20000)],
      invoice: [L("A", 20000), L("B", 10000)],
      ledger: [L("A", 20000), L("B", 10000)],
    });
    assert.deepEqual(r.netDifferenceMinor, { invoiceVsLedger: 0, statementVsLedger: 0 });
    assert.deepEqual(r.differences.map((d) => [d.ref, d.issues]), [["A", ["AMOUNT_MISMATCH"]], ["B", ["AMOUNT_MISMATCH"]]]);
    assert.equal(r.reconciled, false);
  });

  it("a duplicated ledger entry (same ref twice) is flagged even when the totals still tie out", () => {
    const r = reconcileThreeWay({
      statement: [L("A", 20000)],
      invoice: [L("A", 20000)],
      ledger: [L("A", 10000), L("A", 10000)],
    });
    assert.equal(r.counts.ledger, 2);
    assert.equal(r.differences[0]?.issues.includes("DUPLICATE_REF"), true);
    assert.equal(r.reconciled, false);
  });

  it("toMinor has no float drift on two-decimal amounts", () => {
    assert.equal(toMinor(0.1 + 0.2), 30);
    assert.equal(toMinor(1000.01), 100001);
  });
});
