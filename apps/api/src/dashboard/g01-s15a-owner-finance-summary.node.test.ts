/** G01 S15: the figure envelope rules, pure (no database). Hand-computed expectations. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FIGURE_KINDS,
  available,
  cashBalances,
  fromMinor,
  groupByKind,
  lineDiscountMinor,
  newestUpdate,
  recordedResultMinor,
  toMinor,
  unavailable,
  type FigureCoverage,
  type FigureSpec,
} from "./g01-s15a-owner-finance-summary.core";

const coverage: FigureCoverage = { rows: 3, from: "2027-02-01", to: "2027-02-28", scope: "ORGANISATION", clinicId: null, excluded: [], complete: true, note: null };
const spec = (over: Partial<FigureSpec> = {}): FigureSpec => ({
  key: "k", label: "L", kind: "REVENUE", unit: "MONEY", currency: "EGP", definition: "d", source: { name: "S", filter: "f" }, coverage, lastUpdated: new Date("2027-02-20T10:00:00.000Z"), ...over,
});

describe("G01 S15 figure envelope", () => {
  it("money is converted once, half away from zero, so shares add up to the cent", () => {
    assert.equal(toMinor("400.75"), 40075);
    assert.equal(toMinor(0.005), 1);
    assert.equal(toMinor(-100), -10000);
    assert.equal(toMinor(null), 0);
    assert.equal(fromMinor(100111), 1001.11);
    assert.equal(fromMinor(toMinor("400.75") + toMinor("500") + toMinor("1.11")), 901.86);
    assert.throws(() => toMinor(Number.NaN), /finite/);
  });

  it("an available figure carries its value; an unavailable one carries a reason and no value, never zero", () => {
    const a = available(spec(), 100111);
    assert.equal(a.status, "AVAILABLE");
    assert.equal(a.value, 1001.11);
    assert.equal(a.unavailableReason, null);
    assert.equal(a.lastUpdated, "2027-02-20T10:00:00.000Z");
    const u = unavailable(spec(), "NOT_TRACKED: nothing records it");
    assert.equal(u.status, "UNAVAILABLE");
    assert.equal(u.value, null);
    assert.notEqual(u.value, 0);
    assert.equal(u.coverage.complete, false);
    assert.equal(u.coverage.rows, 0);
    assert.throws(() => unavailable(spec(), "  "), /needs a reason/);
  });

  it("a count is a whole number and carries no currency; a non-finite value is refused", () => {
    const c = available(spec({ unit: "COUNT", currency: "EGP", kind: "CONTROL" }), 3);
    assert.equal(c.value, 3);
    assert.equal(c.currency, null);
    assert.throws(() => available(spec({ unit: "COUNT" }), 2.5), /whole number/);
    assert.throws(() => available(spec(), Number.POSITIVE_INFINITY), /finite/);
  });

  it("the newest update wins and an empty set has none", () => {
    const f = [available(spec({ lastUpdated: "2027-02-01T00:00:00.000Z" }), 1), available(spec({ lastUpdated: "2027-02-09T00:00:00.000Z" }), 1), available(spec({ lastUpdated: null }), 1)];
    assert.equal(newestUpdate(f), "2027-02-09T00:00:00.000Z");
    assert.equal(newestUpdate([available(spec({ lastUpdated: null }), 1)]), null);
  });

  it("cash balances: closing is opening plus in minus out", () => {
    assert.deepEqual(cashBalances(25000, 90075, 10000), { openingMinor: 25000, netMinor: 80075, closingMinor: 105075 });
    assert.deepEqual(cashBalances(0, 0, 500), { openingMinor: 0, netMinor: -500, closingMinor: -500 });
  });

  it("the recorded result is collected less refunds less expenses, and nothing else", () => {
    assert.equal(recordedResultMinor(90186, 10000, 20000), 60186);
    assert.equal(recordedResultMinor(0, 0, 500), -500);
  });

  it("line discount uses invoice rounding for unit price and receipt net amount when given, null only when neither is known", () => {
    assert.equal(lineDiscountMinor({ quantity: 2, unitPrice: 100, discountPercent: 10 }), 2000);
    assert.equal(lineDiscountMinor({ quantity: 1, unitPrice: 33.33, discountPercent: 15 }), 500);
    assert.equal(lineDiscountMinor({ quantity: 1, unitPrice: null, discountPercent: 20 }), null);
    assert.equal(lineDiscountMinor({ quantity: 3, unitPrice: 10, discountPercent: 0 }), 0);
    assert.equal(lineDiscountMinor({ quantity: 1, unitPrice: null, discountPercent: 20, amountPaid: 80 }), 2000);
    assert.equal(lineDiscountMinor({ quantity: 1, unitPrice: null, discountPercent: 10, amountPaid: 90 }), 1000);
    assert.equal(lineDiscountMinor({ quantity: 1, unitPrice: null, discountPercent: 0, amountPaid: 50 }), 0);
  });

  it("figures are grouped by kind so revenue, cash, profit and estimates are never one list", () => {
    const f = [available(spec({ key: "a", kind: "REVENUE" }), 1), available(spec({ key: "b", kind: "CASH" }), 1), available(spec({ key: "c", kind: "ESTIMATE" }), 1)];
    const g = groupByKind(f);
    assert.deepEqual(Object.keys(g), [...FIGURE_KINDS]);
    assert.deepEqual([g.REVENUE, g.CASH, g.ESTIMATE, g.PROFIT], [["a"], ["b"], ["c"], []]);
  });
});
