import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateOp } from "./standalone-resilience.core";

describe("P0.14 standalone resilience under dependency outage", () => {
  it("marketplace down: staff local book still works; marketplace book refused", () => {
    const state = { marketplaceUp: false, messagingUp: true, paymentAmbiguous: false };
    assert.equal(evaluateOp(state, { kind: "STAFF_BOOK_LOCAL" }).ok, true);
    const m = evaluateOp(state, { kind: "MARKETPLACE_BOOK" });
    assert.equal(m.ok, false);
    if (!m.ok) assert.equal(m.code, "MARKETPLACE_UNAVAILABLE");
  });

  it("messaging down: notification queued; encounter id retained in op", () => {
    const state = { marketplaceUp: true, messagingUp: false, paymentAmbiguous: false };
    const r = evaluateOp(state, { kind: "SEND_NOTIFICATION", encounterId: "enc-1" });
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.code, "MESSAGING_QUEUED");
      assert.equal(r.queued, true);
    }
  });

  it("payment ambiguous: reconciliation; second gateway forbidden", () => {
    const state = { marketplaceUp: true, messagingUp: true, paymentAmbiguous: true };
    const cap = evaluateOp(state, { kind: "CAPTURE_PAYMENT" });
    assert.equal(cap.ok, false);
    if (!cap.ok) assert.equal(cap.code, "PENDING_RECONCILIATION");
    const retry = evaluateOp(state, { kind: "RETRY_PAYMENT_SECOND_GATEWAY" });
    assert.equal(retry.ok, false);
    if (!retry.ok) assert.equal(retry.code, "SECOND_GATEWAY_FORBIDDEN");
  });
});
