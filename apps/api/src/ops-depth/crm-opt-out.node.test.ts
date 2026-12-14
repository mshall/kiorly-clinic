import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyMarketingOptOut } from "./crm-opt-out.core";

describe("P1.28 CRM marketing opt-out", () => {
  it("cancels queued marketing; keeps operational; never erases ledger", () => {
    const ledger = [{ id: "L1", patientId: "p1", amountMinor: 50_000 }];
    const { consent, queue, ledger: outLedger } = applyMarketingOptOut(
      { patientId: "p1", marketingOptIn: true, channels: ["SMS", "EMAIL"] },
      [
        { id: "m1", patientId: "p1", channel: "SMS", kind: "MARKETING", status: "QUEUED" },
        { id: "m2", patientId: "p1", channel: "SMS", kind: "OPERATIONAL", status: "QUEUED" },
        { id: "m3", patientId: "p2", channel: "EMAIL", kind: "MARKETING", status: "QUEUED" },
      ],
      ledger,
    );
    assert.equal(consent.marketingOptIn, false);
    assert.equal(queue.find((m) => m.id === "m1")?.status, "CANCELLED");
    assert.equal(queue.find((m) => m.id === "m2")?.status, "QUEUED");
    assert.equal(queue.find((m) => m.id === "m3")?.status, "QUEUED");
    assert.deepEqual(outLedger, ledger);
  });
});
