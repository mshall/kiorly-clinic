import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  attributeOnce,
  balanceDueMinor,
  foldSnapshots,
  monthlyImpactMinor,
  netRecovered,
  type RecoveryEvent,
} from "./recovery-queue.core";

const e = (id: string, o: Partial<RecoveryEvent> = {}): RecoveryEvent => ({
  id,
  transactionId: o.transactionId ?? id,
  eventVersion: o.eventVersion ?? 1,
  kind: "missed_visit",
  eligible: true,
  consent: true,
  potentialMinor: 50000,
  bookedMinor: 50000,
  collectedMinor: 30000,
  cancelledMinor: 0,
  refundedMinor: 0,
  currency: "EGP",
  ...o,
});

describe("recovery queue", () => {
  it("attributes a unique transaction once and nets refunds", () => {
    const rows = [
      e("a", { transactionId: "T-a", eventVersion: 1 }),
      e("a-dup", { transactionId: "T-a", eventVersion: 1, id: "a" }), // same event idempotent
      e("b", {
        transactionId: "T-b",
        collectedMinor: 20000,
        refundedMinor: 5000,
      }),
      e("c", { transactionId: "T-c", consent: false }),
    ];
    assert.equal(
      attributeOnce(rows)
        .map((x) => x.transactionId)
        .join(","),
      "T-a,T-b",
    );
    assert.equal(monthlyImpactMinor(rows), 30000 + 15000);
  });

  it("V6-008/V6-009: 300 collected then 100 refund → net 200 in any order", () => {
    const original = e("evt-orig", {
      transactionId: "TX-300",
      eventVersion: 1,
      collectedMinor: 30000,
      refundedMinor: 0,
    });
    const updated = e("evt-upd", {
      transactionId: "TX-300",
      eventVersion: 2,
      collectedMinor: 30000,
      refundedMinor: 10000,
    });

    assert.equal(netRecovered(updated), 20000);

    const forward = monthlyImpactMinor([original, updated]);
    const reverse = monthlyImpactMinor([updated, original]);
    assert.equal(forward, 20000);
    assert.equal(reverse, 20000);

    // All permutations of three deliveries (duplicate original)
    const third = { ...original };
    const perms: RecoveryEvent[][] = [
      [original, updated, third],
      [original, third, updated],
      [updated, original, third],
      [updated, third, original],
      [third, original, updated],
      [third, updated, original],
    ];
    for (const p of perms) {
      assert.equal(monthlyImpactMinor(p), 20000, `order failed: ${p.map((x) => x.id).join(">")}`);
    }
  });

  it("V6-010: duplicate event delivery is not double-counted", () => {
    const snap = e("once", {
      transactionId: "TX-1",
      eventVersion: 1,
      collectedMinor: 30000,
      refundedMinor: 10000,
    });
    assert.equal(monthlyImpactMinor([snap, { ...snap }, { ...snap }]), 20000);
  });

  it("conflicting immutable payloads for same eventId are excluded", () => {
    const a = e("same", { transactionId: "TX", eventVersion: 1, collectedMinor: 30000 });
    const b = e("same", { transactionId: "TX", eventVersion: 1, collectedMinor: 99999 });
    const folded = foldSnapshots([a, b]);
    assert.equal(folded.conflicts.length, 1);
    assert.equal(folded.byTransaction.size, 0);
    assert.equal(monthlyImpactMinor([a, b]), 0);
  });

  it("V6-011: invoice 500 collect 300 then 200 leaves balance due 0 via snapshots", () => {
    const partial = e("inv-p", {
      transactionId: "INV-500",
      kind: "outstanding_balance",
      eventVersion: 1,
      potentialMinor: 50000,
      bookedMinor: 50000,
      obligationMinor: 50000,
      collectedMinor: 30000,
    });
    const settled = e("inv-s", {
      transactionId: "INV-500",
      kind: "outstanding_balance",
      eventVersion: 2,
      potentialMinor: 50000,
      bookedMinor: 50000,
      obligationMinor: 50000,
      collectedMinor: 50000,
    });
    assert.equal(balanceDueMinor(partial), 20000);
    assert.equal(balanceDueMinor(settled), 0);
    assert.equal(monthlyImpactMinor([settled, partial]), 50000);
    assert.equal(monthlyImpactMinor([partial, settled]), 50000);
  });

  it("partial then full refund snapshots", () => {
    const v1 = e("r1", { transactionId: "TX-R", eventVersion: 1, collectedMinor: 30000, refundedMinor: 0 });
    const v2 = e("r2", { transactionId: "TX-R", eventVersion: 2, collectedMinor: 30000, refundedMinor: 10000 });
    const v3 = e("r3", { transactionId: "TX-R", eventVersion: 3, collectedMinor: 30000, refundedMinor: 30000 });
    assert.equal(monthlyImpactMinor([v3, v1, v2]), 0);
    assert.equal(monthlyImpactMinor([v1, v2]), 20000);
  });
});
