import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { foldSnapshots, monthlyImpactMinor, type RecoveryEvent } from "./recovery-queue.core";

/** Mirrors Nest ingest fold: prior DB row + new events → same net regardless of order. */
describe("V6 recovery ingest fold (L3 semantics)", () => {
  it("prior v1 300 collected then v2 refund 100 yields 200 either arrival order", () => {
    const prior: RecoveryEvent = {
      id: "db-evt",
      transactionId: "TX-1",
      eventVersion: 1,
      kind: "outstanding_balance",
      eligible: true,
      consent: true,
      potentialMinor: 30000,
      bookedMinor: 30000,
      collectedMinor: 30000,
      cancelledMinor: 0,
      refundedMinor: 0,
      currency: "EGP",
    };
    const update: RecoveryEvent = {
      ...prior,
      id: "new-evt",
      eventVersion: 2,
      refundedMinor: 10000,
    };
    assert.equal(monthlyImpactMinor([prior, update]), 20000);
    assert.equal(monthlyImpactMinor([update, prior]), 20000);
    const { byTransaction } = foldSnapshots([update, prior]);
    assert.equal(byTransaction.get("TX-1")!.eventVersion, 2);
    assert.equal(byTransaction.get("TX-1")!.refundedMinor, 10000);
  });
});
