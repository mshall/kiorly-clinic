import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  balanceDueMinor,
  foldSnapshots,
  monthlyImpactByCurrency,
  monthlyImpactMinor,
  summarizeRecovery,
  type RecoveryEvent,
} from "../ops-depth/recovery-queue.core";
import { recoveryNetAndDue } from "./financial-integrity.core";

const ev = (id: string, o: Partial<RecoveryEvent> = {}): RecoveryEvent => ({
  id,
  transactionId: o.transactionId ?? id,
  eventVersion: 1,
  kind: "outstanding_balance",
  eligible: true,
  consent: true,
  potentialMinor: 0,
  bookedMinor: 0,
  collectedMinor: 0,
  cancelledMinor: 0,
  refundedMinor: 0,
  ...o,
});

describe("R01 — collected and outstanding share one authoritative fold", () => {
  const v1 = ev("inv-v1", {
    transactionId: "INV-500",
    eventVersion: 1,
    potentialMinor: 50000,
    bookedMinor: 50000,
    obligationMinor: 50000,
    collectedMinor: 30000,
    currency: "EGP",
  });
  const v2 = ev("inv-v2", {
    transactionId: "INV-500",
    eventVersion: 2,
    potentialMinor: 50000,
    bookedMinor: 50000,
    obligationMinor: 50000,
    collectedMinor: 50000,
    currency: "EGP",
  });

  it("R01-ORDER-A: v1 then v2 → collected 500, outstanding 0", () => {
    const r = recoveryNetAndDue([v1, v2]);
    assert.equal(r.netRecoveredMinor, 50000);
    assert.equal(r.openDueMinor, 0);
  });

  it("R01-ORDER-B: v2 then delayed v1 → collected 500, outstanding 0 (not 200)", () => {
    const r = recoveryNetAndDue([v2, v1]);
    assert.equal(r.netRecoveredMinor, 50000);
    assert.equal(r.openDueMinor, 0);
  });

  it("R01-PERMUTATIONS: every arrival order yields the same totals", () => {
    const v3 = ev("inv-v3", { transactionId: "INV-500", eventVersion: 3, potentialMinor: 50000, bookedMinor: 50000, obligationMinor: 50000, collectedMinor: 50000, refundedMinor: 10000, currency: "EGP" });
    const all = [v1, v2, v3];
    const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const p of perms) {
      const r = recoveryNetAndDue(p.map((i) => all[i]!));
      assert.equal(r.netRecoveredMinor, 40000, `perm ${p}`);
      assert.equal(r.openDueMinor, 10000, `perm ${p}`);
    }
  });
});

describe("R02 — no cross-currency aggregation", () => {
  const egp = ev("e1", { transactionId: "T-egp", collectedMinor: 30000, currency: "EGP" });
  const aed = ev("e2", { transactionId: "T-aed", collectedMinor: 20000, currency: "AED" });

  it("R02-BY-CURRENCY: per-currency totals are kept separate", () => {
    assert.deepEqual(monthlyImpactByCurrency([egp, aed]), { AED: 20000, EGP: 30000 });
  });

  it("R02-SINGLE-GUARD: single-currency helper refuses mixed currencies", () => {
    assert.throws(() => monthlyImpactMinor([egp, aed]), /mixed currenc/i);
    assert.equal(monthlyImpactMinor([egp]), 30000);
  });

  it("R02-RECOVERY-DUE: recoveryNetAndDue reports per currency, no scalar for mixed", () => {
    const a = ev("a", { transactionId: "A", obligationMinor: 10000, collectedMinor: 4000, currency: "EGP" });
    const b = ev("b", { transactionId: "B", obligationMinor: 9000, collectedMinor: 1000, currency: "AED" });
    const r = recoveryNetAndDue([a, b]);
    assert.deepEqual(r.netRecoveredByCurrency, { AED: 1000, EGP: 4000 });
    assert.deepEqual(r.openDueByCurrency, { AED: 8000, EGP: 6000 });
    assert.equal(r.netRecoveredMinor, null);
    assert.equal(r.openDueMinor, null);
  });
});

describe("R03 — potential / booking is never a receivable", () => {
  it("R03-OPPORTUNITY: potential only (no invoice) → due 0", () => {
    assert.equal(balanceDueMinor(ev("o", { potentialMinor: 50000 })), 0);
  });

  it("R03-BOOKING: booked without invoice/obligation → due 0", () => {
    assert.equal(balanceDueMinor(ev("b", { potentialMinor: 50000, bookedMinor: 50000 })), 0);
    assert.equal(recoveryNetAndDue([ev("b", { bookedMinor: 70000 })]).openDueMinor, 0);
  });

  it("R03-INVOICE-LIFECYCLE: issued / partial / full / over-collected", () => {
    const base = { potentialMinor: 99999, bookedMinor: 99999, obligationMinor: 50000 };
    assert.equal(balanceDueMinor(ev("i", { ...base })), 50000);
    assert.equal(balanceDueMinor(ev("p", { ...base, collectedMinor: 30000 })), 20000);
    assert.equal(balanceDueMinor(ev("f", { ...base, collectedMinor: 50000 })), 0);
    assert.equal(balanceDueMinor(ev("x", { ...base, collectedMinor: 60000 })), 0);
  });

  it("R03-REFUND: refund reopens the balance (net of refunds)", () => {
    assert.equal(balanceDueMinor(ev("r", { obligationMinor: 50000, collectedMinor: 50000, refundedMinor: 10000 })), 10000);
  });

  it("R03-VOID: voided obligation → due 0 even with no payments", () => {
    assert.equal(balanceDueMinor(ev("v", { obligationMinor: 50000, obligationVoided: true })), 0);
  });
});

describe("R04 — conflicts are surfaced, never silently finalized", () => {
  const clean = ev("clean", { transactionId: "T-clean", obligationMinor: 10000, collectedMinor: 10000, currency: "EGP" });
  const c1 = ev("c1", { transactionId: "T-c", eventVersion: 1, obligationMinor: 20000, collectedMinor: 5000, currency: "EGP" });
  const c2 = ev("c2", { transactionId: "T-c", eventVersion: 2, obligationMinor: 20000, collectedMinor: 20000, currency: "EGP" });
  const c2Tampered = { ...c2, collectedMinor: 1 };

  it("R04-CONSISTENT: no conflicts → CONSISTENT and finalized", () => {
    const s = summarizeRecovery([clean, c1, c2]);
    assert.equal(s.reconciliationStatus, "CONSISTENT");
    assert.equal(s.finalized, true);
    assert.deepEqual(s.conflicts, []);
  });

  it("R04-CONFLICT: same eventId, different payload → CONFLICT_DETECTED, affected tx not confirmed", () => {
    const s = summarizeRecovery([clean, c1, c2, c2Tampered]);
    assert.equal(s.reconciliationStatus, "CONFLICT_DETECTED");
    assert.equal(s.finalized, false);
    assert.deepEqual(s.conflictedTransactionIds, ["T-c"]);
    assert.equal(s.conflicts.length, 1);
    // confirmed excludes the conflicted transaction
    assert.deepEqual(s.confirmed.netRecoveredByCurrency, { EGP: 10000 });
    assert.deepEqual(s.confirmed.openDueByCurrency, { EGP: 0 });
    // provisional (fallback snapshot) is exposed separately and labelled non-final
    assert.deepEqual(s.provisional.netRecoveredByCurrency, { EGP: 15000 });
  });

  it("R04-PENDING: conflicted tx with no surviving snapshot → PENDING_RECONCILIATION", () => {
    const a = ev("only", { transactionId: "T-only", obligationMinor: 100, collectedMinor: 100, currency: "EGP" });
    const s = summarizeRecovery([clean, a, { ...a, collectedMinor: 5 }]);
    assert.equal(s.reconciliationStatus, "PENDING_RECONCILIATION");
    assert.equal(s.finalized, false);
    assert.deepEqual(s.confirmed.netRecoveredByCurrency, { EGP: 10000 });
  });

  it("R04-ORDER: conflict result independent of arrival order; recoveryNetAndDue exposes status", () => {
    const fwd = summarizeRecovery([clean, c1, c2, c2Tampered]);
    const rev = summarizeRecovery([c2Tampered, c2, c1, clean]);
    assert.deepEqual(fwd, rev);
    const r = recoveryNetAndDue([c2Tampered, c1, c2, clean]);
    assert.equal(r.reconciliationStatus, "CONFLICT_DETECTED");
    assert.equal(r.finalized, false);
    assert.equal(foldSnapshots([c1, c2, c2Tampered]).conflicts.length, 1);
  });
});
