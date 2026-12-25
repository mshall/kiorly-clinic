import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REVERSAL_REASON_CODES, SupplierPayableError, planPaymentReversal } from "./g01-w521-supplier-payables.core";

const codeOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof SupplierPayableError) return e.code;
    return `OTHER:${String(e)}`;
  }
  return "NO_ERROR";
};

describe("FG-12 planPaymentReversal pure rules", () => {
  it("reversal reason codes are a closed list of four", () => {
    assert.deepEqual([...REVERSAL_REASON_CODES], ["ENTERED_IN_ERROR", "DUPLICATE_PAYMENT", "WRONG_BILL", "AMOUNT_ERROR"]);
  });

  it("reversing sole payment returns bill to OPEN with zero paid and negative effect equal to payment", () => {
    const r = planPaymentReversal({ status: "PARTLY_PAID", totalMinor: 100_000, paidMinor: 60_000 }, 60_000, false);
    assert.deepEqual(r, { paidMinor: 0, status: "OPEN", openMinor: 100_000, reversalAmountMinor: -60_000 });
  });

  it("reversing one of two payments on a PAID bill leaves PARTLY_PAID with exact minor arithmetic", () => {
    const r = planPaymentReversal({ status: "PAID", totalMinor: 100_000, paidMinor: 100_000 }, 60_123, false);
    assert.deepEqual(r, { paidMinor: 39_877, status: "PARTLY_PAID", openMinor: 60_123, reversalAmountMinor: -60_123 });
  });

  it("already reversed, void bill, invalid amount or paid below payment fail closed with core codes", () => {
    assert.equal(codeOf(() => planPaymentReversal({ status: "PAID", totalMinor: 1000, paidMinor: 1000 }, 1000, true)), "PAYMENT_ALREADY_REVERSED");
    assert.equal(codeOf(() => planPaymentReversal({ status: "VOID", totalMinor: 1000, paidMinor: 0 }, 1000, false)), "BILL_VOID");
    assert.equal(codeOf(() => planPaymentReversal({ status: "PAID", totalMinor: 1000, paidMinor: 1000 }, 0, false)), "AMOUNT_INVALID");
    assert.equal(codeOf(() => planPaymentReversal({ status: "PAID", totalMinor: 1000, paidMinor: 1000 }, -5, false)), "AMOUNT_INVALID");
    assert.equal(codeOf(() => planPaymentReversal({ status: "PAID", totalMinor: 1000, paidMinor: 1000 }, 1.5, false)), "AMOUNT_INVALID");
    assert.equal(codeOf(() => planPaymentReversal({ status: "PARTLY_PAID", totalMinor: 1000, paidMinor: 400 }, 500, false)), "AMOUNT_INVALID");
  });

  it("deterministic sweep: reversing any single payment leaves exactly the sum of remaining payments and matching status", () => {
    for (const [total, pays] of [[1000, [100, 200, 300]], [1000, [400, 600]], [1000, [1000]], [1000, [250, 250, 250]]] as Array<[number, number[]]>) {
      const totalPaid = pays.reduce((a, b) => a + b, 0);
      const curStatus = totalPaid >= total ? "PAID" : totalPaid === 0 ? "OPEN" : "PARTLY_PAID";
      for (let idx = 0; idx < pays.length; idx += 1) {
        const remSum = pays.filter((_, i) => i !== idx).reduce((a, b) => a + b, 0);
        const expectedStatus = remSum === 0 ? "OPEN" : remSum >= total ? "PAID" : "PARTLY_PAID";
        const r = planPaymentReversal({ status: curStatus, totalMinor: total, paidMinor: totalPaid }, pays[idx]!, false);
        assert.equal(r.paidMinor, remSum);
        assert.equal(r.status, expectedStatus);
        assert.equal(r.openMinor, total - remSum);
        assert.equal(r.reversalAmountMinor, -pays[idx]!);
      }
    }
  });
});
