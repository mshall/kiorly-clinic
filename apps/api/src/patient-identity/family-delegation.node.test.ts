import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canAccess, isDelegationActive, revoke, type Delegation } from "./family-delegation.core";

describe("P2.38 family delegation", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  const base: Delegation = {
    id: "d1",
    patientId: "p1",
    delegateUserId: "fam1",
    purposes: ["BOOKING", "RESULTS"],
    expiresAtMs: now + 86400_000,
    revokedAtMs: null,
  };

  it("allows purpose-limited access while active", () => {
    assert.equal(isDelegationActive(base, now), true);
    assert.equal(canAccess(base, "RESULTS", now).ok, true);
    assert.equal(canAccess(base, "INVOICES", now).ok, false);
  });

  it("never exposes private notes", () => {
    const withNotes: Delegation = { ...base, purposes: ["BOOKING", "RESULTS", "PRIVATE_NOTES"] };
    const r = canAccess(withNotes, "PRIVATE_NOTES", now);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "PURPOSE_DENIED");
  });

  it("revoke and expiry stop future reads", () => {
    const rev = revoke(base, now);
    assert.equal(canAccess(rev, "RESULTS", now).ok, false);
    const expired = { ...base, expiresAtMs: now - 1 };
    assert.equal(canAccess(expired, "RESULTS", now).ok, false);
  });
});
