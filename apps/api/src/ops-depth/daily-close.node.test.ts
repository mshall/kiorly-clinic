import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDailyClose, closeDay, reconcileExport, reopenWithCorrection, type ExportRow, type LedgerEntry, type VisitFact } from "./daily-close.core";

const at = new Date("2026-12-12T09:00:00Z");
const e = (id: string, type: LedgerEntry["type"], amountMinor: number, o: Partial<LedgerEntry> = {}): LedgerEntry => ({ id, at, branchId: "b1", type, amountMinor, currency: "EGP", ...o });

const ledger: LedgerEntry[] = [
  // v1: 500.00 charge, 50.00 discount, split cash 200 + card 250 (group g1)
  e("c1", "CHARGE", 50000, { visitId: "v1" }), e("d1", "DISCOUNT", 5000, { visitId: "v1" }),
  e("p1a", "PAYMENT", 20000, { visitId: "v1", method: "CASH", paymentGroupId: "g1" }), e("p1b", "PAYMENT", 25000, { visitId: "v1", method: "CARD", paymentGroupId: "g1" }),
  // v2: 400.00 charge paid in cash, 100.00 of the charge reversed, 100.00 refunded
  e("c2", "CHARGE", 40000, { visitId: "v2" }), e("p2", "PAYMENT", 40000, { visitId: "v2", method: "CASH" }), e("rv2", "REVERSAL", 10000, { visitId: "v2", reversesEntryId: "c2" }), e("rf2", "REFUND", 10000, { visitId: "v2", method: "CASH" }),
  // v3: marketplace booking in b2, 300.00 by card, commission 30.00 (data), payout 200.00 made
  e("c3", "CHARGE", 30000, { visitId: "v3", branchId: "b2" }), e("p3", "PAYMENT", 30000, { visitId: "v3", branchId: "b2", method: "CARD", source: "MARKETPLACE" }),
  e("cm3", "COMMISSION", 3000, { visitId: "v3", branchId: "b2", source: "MARKETPLACE" }), e("po3", "PAYOUT", 20000, { branchId: "b2", payoutId: "po1" }),
  // v4: 200.00 charge unpaid
  e("c4", "CHARGE", 20000, { visitId: "v4", branchId: "b2" }),
];
const visits: VisitFact[] = [
  { visitId: "v1", appointmentId: "a1", branchId: "b1", scheduledValueMinor: 50000, attended: true, recovered: false, day: "2026-12-12" },
  { visitId: "v2", appointmentId: "a2", branchId: "b1", scheduledValueMinor: 40000, attended: true, recovered: false, day: "2026-12-12" },
  { visitId: "v3", appointmentId: "a3", branchId: "b2", scheduledValueMinor: 30000, attended: true, recovered: true, day: "2026-12-12" },
  { visitId: "v4", appointmentId: "a4", branchId: "b2", scheduledValueMinor: 20000, attended: false, recovered: true, day: "2026-12-12" },
];

describe("daily close (T22): figures explained by ledger entries", () => {
  const c = buildDailyClose("2026-12-12", "EGP", ledger, visits, { g1: 45000 });
  it("explains billed, discounts, reversals, collections by method, refunds and outstanding", () => {
    assert.equal(c.chargesGross.minor, 140000);
    assert.equal(c.discounts.minor, 5000);
    assert.equal(c.reversedCharges.minor, 10000);
    assert.equal(c.netBilled.minor, 125000);
    assert.equal(c.collectedByMethod["CASH"]!.minor, 60000);
    assert.equal(c.collectedByMethod["CARD"]!.minor, 55000);
    assert.equal(c.collectedGross.minor, 115000);
    assert.equal(c.refunds.minor, 10000);
    assert.equal(c.collectedNet.minor, 105000);
    assert.equal(c.outstanding.minor, 20000);
    assert.deepEqual(c.outstanding.byVisit, [{ visitId: "v4", minor: 20000 }]);
    assert.deepEqual(c.problems, []);
  });
  it("net billed minus collected net equals outstanding (the books close)", () => {
    assert.equal(c.netBilled.minor - c.collectedNet.minor, c.outstanding.minor);
  });
  it("every figure lists the entry ids behind it, and those entries add up to it", () => {
    const byId = new Map(ledger.map((x) => [x.id, x]));
    const total = (ids: string[]) => ids.reduce((s, id) => s + byId.get(id)!.amountMinor, 0);
    assert.deepEqual(c.collectedByMethod["CASH"]!.entryIds.sort(), ["p1a", "p2"]);
    assert.equal(total(c.collectedGross.entryIds), c.collectedGross.minor);
    assert.equal(total(c.discounts.entryIds), c.discounts.minor);
    assert.equal(total(c.refunds.entryIds), c.refunds.minor);
  });
  it("branch totals add up to the grand totals", () => {
    assert.deepEqual(c.branchTotals, [
      { branchId: "b1", netBilledMinor: 75000, collectedNetMinor: 75000, outstandingMinor: 0 },
      { branchId: "b2", netBilledMinor: 50000, collectedNetMinor: 30000, outstandingMinor: 20000 },
    ]);
    assert.equal(c.branchTotals.reduce((s, b) => s + b.netBilledMinor, 0), c.netBilled.minor);
    assert.equal(c.branchTotals.reduce((s, b) => s + b.collectedNetMinor, 0), c.collectedNet.minor);
  });
  it("commission is read from entries and facility payout is collected via marketplace minus commission minus payouts made", () => {
    assert.equal(c.commission.minor, 3000);
    assert.deepEqual(c.commission.bySource, { MARKETPLACE: 3000 });
    assert.deepEqual(c.facilityPayout, { collectedViaMarketplaceMinor: 30000, commissionMinor: 3000, payableMinor: 27000, payoutsMadeMinor: 20000, unpaidMinor: 7000 });
  });
  it("scheduled value is its own line and is never counted as collected; recovered counts only after attendance", () => {
    assert.equal(c.scheduled.valueMinor, 140000);
    assert.notEqual(c.scheduled.valueMinor, c.collectedNet.minor);
    assert.deepEqual(c.recovered, { attendedCount: 1, attendedValueMinor: 30000, scheduledNotAttendedCount: 1 });
  });
  it("a split payment that does not add up to its declared total is reported, not hidden", () => {
    const bad = buildDailyClose("2026-12-12", "EGP", ledger, visits, { g1: 50000 });
    assert.deepEqual(bad.problems, [{ code: "SPLIT_PAYMENT_MISMATCH", paymentGroupId: "g1", partsMinor: 45000, expectedMinor: 50000 }]);
  });
  it("a replayed entry (duplicate id) is counted once and reported; mixed currency and negative amounts are excluded and reported", () => {
    const dup = buildDailyClose("2026-12-12", "EGP", [...ledger, ledger[0]!, e("usd", "PAYMENT", 100, { currency: "USD" }), e("neg", "PAYMENT", -5)], visits);
    assert.equal(dup.netBilled.minor, 125000);
    assert.deepEqual(dup.problems.map((p) => p.code).sort(), ["CURRENCY_MIXED", "DUPLICATE_ENTRY_ID", "NEGATIVE_AMOUNT"]);
    assert.equal(dup.fingerprint, buildDailyClose("2026-12-12", "EGP", ledger, visits).fingerprint);
  });
  it("reversals: a reversed payment re-opens the balance; one that exceeds its original, or names nothing, is refused and reported", () => {
    const rp = buildDailyClose("2026-12-12", "EGP", [...ledger, e("rvp", "REVERSAL", 25000, { visitId: "v1", reversesEntryId: "p1b" })], visits);
    assert.equal(rp.reversedPayments.minor, 25000);
    assert.equal(rp.collectedNet.minor, 80000);
    assert.deepEqual(rp.outstanding.byVisit, [{ visitId: "v1", minor: 25000 }, { visitId: "v4", minor: 20000 }]);
    assert.equal(rp.netBilled.minor - rp.collectedNet.minor, rp.outstanding.minor);
    const bad = buildDailyClose("2026-12-12", "EGP", [...ledger, e("x1", "REVERSAL", 99999, { reversesEntryId: "c1" }), e("x2", "REVERSAL", 1, { reversesEntryId: "nope" })], visits);
    assert.deepEqual(bad.problems.map((p) => p.code).sort(), ["REVERSAL_EXCEEDS_ORIGINAL", "REVERSAL_TARGET_MISSING"]);
    assert.equal(bad.netBilled.minor, 125000);
    assert.equal(bad.netBilled.minor - bad.collectedNet.minor, bad.outstanding.minor);
  });
  it("an overpayment is a listed credit, not negative outstanding", () => {
    const over = buildDailyClose("2026-12-12", "EGP", [e("c", "CHARGE", 1000, { visitId: "v9" }), e("p", "PAYMENT", 1500, { visitId: "v9", method: "CASH" })], []);
    assert.equal(over.outstanding.minor, 0);
    assert.deepEqual(over.outstanding.credits, [{ visitId: "v9", minor: 500 }]);
  });
  it("a payout larger than what is payable is flagged", () => {
    const x = buildDailyClose("2026-12-12", "EGP", [...ledger, e("po9", "PAYOUT", 50000, { branchId: "b2" })], visits);
    assert.ok(x.problems.some((p) => p.code === "PAYOUT_EXCEEDS_PAYABLE"));
  });
});

describe("export reconciliation and corrected close", () => {
  const rows = (): ExportRow[] => ledger.map((x) => ({ entryId: x.id, type: x.type, amountMinor: x.amountMinor, branchId: x.branchId }));
  it("a complete export reconciles by count, ids and totals", () => {
    const r = reconcileExport(ledger, rows());
    assert.equal(r.ok, true);
    assert.equal(r.rowCountLedger, ledger.length);
  });
  it("a missing row, an extra row, a changed amount and a duplicated row each fail it", () => {
    const missing = rows().slice(1);
    assert.deepEqual(reconcileExport(ledger, missing).missingFromExport, ["c1"]);
    assert.deepEqual(reconcileExport(ledger, [...rows(), { entryId: "zz", type: "CHARGE", amountMinor: 1, branchId: "b1" }]).extraInExport, ["zz"]);
    const changed = rows(); changed[0]!.amountMinor += 1;
    assert.deepEqual(reconcileExport(ledger, changed).amountMismatch, ["c1"]);
    assert.equal(reconcileExport(ledger, [...rows(), rows()[0]!]).ok, false);
  });
  it("closing twice with the same figures is a no-op; reopening needs a reason and keeps history", () => {
    const c1 = buildDailyClose("2026-12-12", "EGP", ledger, visits);
    const rec = closeDay(undefined, c1, "fin1", at);
    assert.equal(closeDay(rec, c1, "fin2", at), rec);
    const corrected = buildDailyClose("2026-12-12", "EGP", [...ledger, e("late", "PAYMENT", 20000, { visitId: "v4", branchId: "b2", method: "CASH" })], visits);
    assert.throws(() => closeDay(rec, corrected, "fin1", at), /reopen with a reason/);
    assert.throws(() => reopenWithCorrection(rec, corrected, "  ", "fin1", at), /REASON_REQUIRED/);
    const v2 = reopenWithCorrection(rec, corrected, "late cash for visit 4", "fin1", at);
    assert.equal(v2.version, 2);
    assert.equal(v2.history.length, 2);
    assert.equal(v2.history[0]!.fingerprint, c1.fingerprint);
    assert.equal(corrected.outstanding.minor, 0);
  });
});
