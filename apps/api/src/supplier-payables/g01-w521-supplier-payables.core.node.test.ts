/** G01 S15 FG-04 (W521): pure supplier payable rules, hand-computed. Minor units are integers; nothing here touches a database or a clock. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SupplierPayableError,
  agingBasisOf,
  ageBucketOf,
  billStatusFor,
  minorToText,
  openMinorOf,
  parseDay,
  parseMoneyMinor,
  planPayment,
  planVoid,
  supplierKeyOf,
} from "./g01-w521-supplier-payables.core";

const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof SupplierPayableError) return e.code;
    throw e;
  }
  return "NO_ERROR";
};

describe("W521 money parsing (integer minor units, strict)", () => {
  it("accepts numbers and decimal strings with at most two decimals", () => {
    assert.equal(parseMoneyMinor(1250.5), 125050);
    assert.equal(parseMoneyMinor("1250.50"), 125050);
    assert.equal(parseMoneyMinor("0.01"), 1);
    assert.equal(parseMoneyMinor(100), 10000);
    assert.equal(parseMoneyMinor("99999999999.99"), 9_999_999_999_999);
  });
  it("is exact where floating point is not (0.1 + 0.2, 1.005, 4.35 * 100)", () => {
    assert.equal(parseMoneyMinor("4.35"), 435);
    assert.equal(parseMoneyMinor(4.35), 435);
    assert.equal(parseMoneyMinor("1.10"), 110);
    assert.equal(parseMoneyMinor(0.07), 7);
  });
  it("refuses zero, negatives, three decimals, exponents, junk and amounts above the column", () => {
    for (const bad of [0, "0", "0.00", -5, "-1.00", "1.005", 1.005, "1e3", "abc", "", " ", NaN, Infinity, null, undefined, {}, [], "100000000000.00", "1,000.00"]) {
      assert.equal(code(() => parseMoneyMinor(bad)), "AMOUNT_INVALID", `value ${String(bad)}`);
    }
  });
  it("formats minor units back to text without float maths", () => {
    assert.equal(minorToText(0), "0.00");
    assert.equal(minorToText(5), "0.05");
    assert.equal(minorToText(125050), "1250.50");
    assert.equal(minorToText(-1), "-0.01");
  });
});

describe("W521 supplier key and dates", () => {
  it("normalises the supplier name so the same supplier typed twice is one key", () => {
    assert.equal(supplierKeyOf("  Al  Nour   Medical "), "al nour medical");
    assert.equal(supplierKeyOf("AL NOUR MEDICAL"), "al nour medical");
    assert.notEqual(supplierKeyOf("Al Nour"), supplierKeyOf("Al Noor"));
  });
  it("refuses an empty or over-long supplier name", () => {
    assert.equal(code(() => supplierKeyOf("   ")), "SUPPLIER_INVALID");
    assert.equal(code(() => supplierKeyOf("x".repeat(201))), "SUPPLIER_INVALID");
  });
  it("parses real calendar days only, as UTC midnight", () => {
    assert.equal(parseDay("2027-02-28", "billDate").toISOString(), "2027-02-28T00:00:00.000Z");
    assert.equal(parseDay("2027-02-28T23:59:00+02:00", "billDate").toISOString(), "2027-02-28T00:00:00.000Z");
    assert.equal(code(() => parseDay("2027-02-30", "billDate")), "DATE_INVALID");
    assert.equal(code(() => parseDay("28/02/2027", "billDate")), "DATE_INVALID");
    assert.equal(code(() => parseDay("", "billDate")), "DATE_INVALID");
  });
});

describe("W521 bill status and payment planning", () => {
  it("derives the status from total and paid, never from a flag", () => {
    assert.equal(billStatusFor(10000, 0), "OPEN");
    assert.equal(billStatusFor(10000, 1), "PARTLY_PAID");
    assert.equal(billStatusFor(10000, 9999), "PARTLY_PAID");
    assert.equal(billStatusFor(10000, 10000), "PAID");
  });
  it("open balance is total minus paid and never negative", () => {
    assert.equal(openMinorOf({ status: "OPEN", totalMinor: 10000, paidMinor: 2500 }), 7500);
    assert.equal(openMinorOf({ status: "PAID", totalMinor: 10000, paidMinor: 10000 }), 0);
    assert.equal(openMinorOf({ status: "VOID", totalMinor: 10000, paidMinor: 0 }), 0);
  });
  it("plans a part payment then the closing payment", () => {
    const first = planPayment({ status: "OPEN", totalMinor: 10000, paidMinor: 0 }, 2500);
    assert.deepEqual(first, { paidMinor: 2500, status: "PARTLY_PAID", openMinor: 7500 });
    const last = planPayment({ status: "PARTLY_PAID", totalMinor: 10000, paidMinor: 2500 }, 7500);
    assert.deepEqual(last, { paidMinor: 10000, status: "PAID", openMinor: 0 });
  });
  it("refuses an overpayment by one minor unit, a payment on a paid or void bill, and a non-positive amount", () => {
    assert.equal(code(() => planPayment({ status: "PARTLY_PAID", totalMinor: 10000, paidMinor: 2500 }, 7501)), "OVERPAYMENT");
    assert.equal(code(() => planPayment({ status: "PAID", totalMinor: 10000, paidMinor: 10000 }, 1)), "BILL_ALREADY_PAID");
    assert.equal(code(() => planPayment({ status: "VOID", totalMinor: 10000, paidMinor: 0 }, 1)), "BILL_VOID");
    assert.equal(code(() => planPayment({ status: "OPEN", totalMinor: 10000, paidMinor: 0 }, 0)), "AMOUNT_INVALID");
    assert.equal(code(() => planPayment({ status: "OPEN", totalMinor: 10000, paidMinor: 0 }, 1.5)), "AMOUNT_INVALID");
  });
  it("a bill can be voided only while nothing was paid against it and only once", () => {
    assert.equal(code(() => planVoid({ status: "OPEN", paidMinor: 0 })), "NO_ERROR");
    assert.equal(code(() => planVoid({ status: "PARTLY_PAID", paidMinor: 100 })), "BILL_HAS_PAYMENTS");
    assert.equal(code(() => planVoid({ status: "PAID", paidMinor: 10000 })), "BILL_HAS_PAYMENTS");
    assert.equal(code(() => planVoid({ status: "VOID", paidMinor: 0 })), "BILL_VOID");
  });
});

describe("W521 aging: by due date, else by bill date, and the row says which", () => {
  const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
  it("picks the due date when present", () => {
    assert.deepEqual(agingBasisOf({ billDate: day("2027-01-01"), dueDate: day("2027-01-31") }), { date: day("2027-01-31"), basis: "DUE_DATE" });
    assert.deepEqual(agingBasisOf({ billDate: day("2027-01-01"), dueDate: null }), { date: day("2027-01-01"), basis: "BILL_DATE" });
  });
  it("buckets whole days past the basis date; a basis in the future is not yet due and sits in the first bucket", () => {
    const asOf = day("2027-04-01");
    const at = (s: string) => ageBucketOf(day(s), asOf);
    assert.deepEqual(at("2027-04-02"), { ageDays: 0, bucket: "0-30", notYetDue: true });
    assert.deepEqual(at("2027-04-01"), { ageDays: 0, bucket: "0-30", notYetDue: false });
    assert.equal(at("2027-03-02").bucket, "0-30"); // 30 days
    assert.equal(at("2027-03-01").bucket, "31-60"); // 31 days
    assert.equal(at("2027-01-31").bucket, "31-60"); // 60 days
    assert.equal(at("2027-01-30").bucket, "61-90"); // 61 days
    assert.equal(at("2027-01-01").bucket, "61-90"); // 90 days
    assert.equal(at("2026-12-31").bucket, "90+"); // 91 days
  });
});
