import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RecoveryEvent } from "../ops-depth/recovery-queue.core";
import {
  invoiceFromParts,
  invoiceOutstandingMinor,
  monthlyImpactMinor,
  netRecovered,
  settleInvoiceOrderIndependent,
} from "./financial-integrity.core";

const snap = (partial: Partial<RecoveryEvent> & Pick<RecoveryEvent, "id" | "transactionId">): RecoveryEvent => ({
  eventVersion: 1,
  kind: "outstanding_balance",
  eligible: true,
  consent: true,
  potentialMinor: 50000,
  bookedMinor: 50000,
  collectedMinor: 0,
  cancelledMinor: 0,
  refundedMinor: 0,
  currency: "EGP",
  ...partial,
});

describe("financial integrity (enterprise Wave 1)", () => {
  it("ENT-FIN-001: collected 300 + refund 100 → net 200 regardless of snapshot order", () => {
    const v1 = snap({
      id: "e1",
      transactionId: "TX-300",
      eventVersion: 1,
      collectedMinor: 30000,
      refundedMinor: 0,
    });
    const v2 = snap({
      id: "e2",
      transactionId: "TX-300",
      eventVersion: 2,
      collectedMinor: 30000,
      refundedMinor: 10000,
    });
    assert.equal(netRecovered(v2), 20000);
    assert.equal(monthlyImpactMinor([v1, v2]), 20000);
    assert.equal(monthlyImpactMinor([v2, v1]), 20000);
  });

  it("ENT-FIN-002: invoice 500, collect 300 then 200 → outstanding 0 (any payment order)", () => {
    for (const order of [
      [300, 200],
      [200, 300],
    ] as const) {
      const inv = invoiceFromParts(500, order);
      assert.equal(invoiceOutstandingMinor(inv), 0, `payment order ${order.join("+")} (minor units)`);
    }
    const { outstandingMinor, collectedMinor } = settleInvoiceOrderIndependent(50000, [30000, 20000]);
    assert.equal(collectedMinor, 50000);
    assert.equal(outstandingMinor, 0);
    const permChunks = [
      [30000, 20000],
      [20000, 30000],
      [10000, 20000, 20000],
    ];
    for (const chunks of permChunks) {
      assert.equal(settleInvoiceOrderIndependent(50000, chunks).outstandingMinor, 0);
    }
  });

  it("ENT-FIN-003: partial collection leaves correct outstanding until fully paid", () => {
    assert.equal(invoiceOutstandingMinor(invoiceFromParts(500, [300])), 20000);
    assert.equal(settleInvoiceOrderIndependent(50000, [30000]).outstandingMinor, 20000);
  });
});
