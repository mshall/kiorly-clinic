import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attributeOnce, monthlyImpactMinor, type RecoveryEvent } from "./recovery-queue.core";

const e = (id: string, o: Partial<RecoveryEvent> = {}): RecoveryEvent => ({
  id,
  kind: "missed_visit",
  eligible: true,
  consent: true,
  potentialMinor: 50000,
  bookedMinor: 50000,
  collectedMinor: 30000,
  cancelledMinor: 0,
  refundedMinor: 0,
  ...o,
});

describe("recovery queue", () => {
  it("attributes a unique event once and nets refunds", () => {
    const rows = [e("a"), e("a"), e("b", { collectedMinor: 20000, refundedMinor: 5000 }), e("c", { consent: false })];
    assert.equal(attributeOnce(rows).map((x) => x.id).join(","), "a,b");
    assert.equal(monthlyImpactMinor(rows), 30000 + 15000);
  });
});
