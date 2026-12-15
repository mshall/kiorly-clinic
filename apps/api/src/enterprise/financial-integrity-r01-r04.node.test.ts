import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertIntegerMinor,
  assertNonNegativeMinor,
  assertPostableCurrency,
  assertRefundWithinCollected,
  balanceDueMinor,
  foldSnapshots,
  monthlyImpactByCurrency,
  monthlyImpactMinor,
  netRecovered,
  summarizeRecovery,
  type RecoveryEvent,
} from "../ops-depth/recovery-queue.core";
import { recoveryNetAndDue, settleInvoiceOrderIndependent } from "./financial-integrity.core";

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

  it("R04-EQUAL-VERSION: T @ v1 with delivery A=30000 and B=50000 never picks by lexicographic id", () => {
    const obligation = {
      transactionId: "T",
      eventVersion: 1,
      obligationMinor: 50000,
      potentialMinor: 50000,
      bookedMinor: 50000,
      currency: "EGP" as const,
    };
    const deliveryA = ev("delivery-A", { ...obligation, collectedMinor: 30000 });
    const deliveryB = ev("delivery-Z", { ...obligation, collectedMinor: 50000 });
    // Reverse id order so lexicographic-max would prefer Z=50000 — that must NOT finalize.
    for (const order of [
      [deliveryA, deliveryB],
      [deliveryB, deliveryA],
    ]) {
      const s = summarizeRecovery([clean, ...order]);
      // No surviving snapshot for T → PENDING_RECONCILIATION (not a silent lexicographic pick).
      assert.equal(s.reconciliationStatus, "PENDING_RECONCILIATION", `order ${order.map((x) => x.id).join(">")}`);
      assert.equal(s.finalized, false);
      assert.deepEqual(s.conflictedTransactionIds, ["T"]);
      assert.ok(s.conflicts.every((c) => c.reason === "EQUAL_VERSION_DIVERGENT_PAYLOAD"));
      assert.equal(foldSnapshots(order).byTransaction.has("T"), false);
      // Confirmed excludes T (clean alone remains).
      assert.deepEqual(s.confirmed.netRecoveredByCurrency, { EGP: 10000 });
      assert.equal(s.confirmed.openDueByCurrency.EGP ?? 0, 0);
    }
  });

  it("R04-V1-THEN-DIVERGENT-V2: confirmed and monthlyImpact exclude INV (never keep v1 collected 300)", () => {
    // §08C / P0.03: invoice 500, v1 collected 300; two divergent v2 (500 vs 200).
    const v1 = ev("v1", {
      transactionId: "INV",
      eventVersion: 1,
      obligationMinor: 50000,
      potentialMinor: 50000,
      bookedMinor: 50000,
      collectedMinor: 30000,
      currency: "EGP",
    });
    const v2a = ev("v2a", {
      transactionId: "INV",
      eventVersion: 2,
      obligationMinor: 50000,
      potentialMinor: 50000,
      bookedMinor: 50000,
      collectedMinor: 50000,
      currency: "EGP",
    });
    const v2b = ev("v2b", {
      transactionId: "INV",
      eventVersion: 2,
      obligationMinor: 50000,
      potentialMinor: 50000,
      bookedMinor: 50000,
      collectedMinor: 20000,
      currency: "EGP",
    });
    for (const order of [
      [v1, v2a, v2b],
      [v2b, v2a, v1],
      [v2a, v1, v2b],
    ]) {
      const s = summarizeRecovery([clean, ...order]);
      assert.equal(s.finalized, false, `order ${order.map((x) => x.id).join(">")}`);
      assert.ok(
        s.reconciliationStatus === "PENDING_RECONCILIATION" || s.reconciliationStatus === "CONFLICT_DETECTED",
      );
      assert.deepEqual(s.conflictedTransactionIds, ["INV"]);
      assert.equal(foldSnapshots(order).byTransaction.has("INV"), false);
      // Confirmed excludes INV; clean alone remains. Never report INV as collected 300.
      assert.deepEqual(s.confirmed.netRecoveredByCurrency, { EGP: 10000 });
      assert.deepEqual(monthlyImpactByCurrency([clean, ...order]), { EGP: 10000 });
      assert.equal(monthlyImpactMinor([clean, ...order]), 10000);
    }
  });

  it("R04-EQUAL-VERSION-IDEMPOTENT: same version + identical payload across delivery ids stays consistent", () => {
    const a = ev("d1", {
      transactionId: "T-same",
      eventVersion: 1,
      obligationMinor: 50000,
      collectedMinor: 30000,
      currency: "EGP",
    });
    const b = ev("d2", {
      transactionId: "T-same",
      eventVersion: 1,
      obligationMinor: 50000,
      collectedMinor: 30000,
      currency: "EGP",
    });
    const s = summarizeRecovery([a, b]);
    assert.equal(s.reconciliationStatus, "CONSISTENT");
    assert.equal(s.finalized, true);
    assert.deepEqual(s.confirmed.netRecoveredByCurrency, { EGP: 30000 });
    assert.deepEqual(s.confirmed.openDueByCurrency, { EGP: 20000 });
  });
});

describe("R02b — reject empty / whitespace / unsupported currencies before posting", () => {
  it("R02b-EMPTY: empty or whitespace currency throws CURRENCY_REQUIRED", () => {
    for (const currency of ["", "   ", undefined]) {
      assert.throws(
        () => summarizeRecovery([ev("bad", { obligationMinor: 50000, collectedMinor: 30000, currency: currency as never })]),
        (e: Error & { code?: string }) => e.code === "CURRENCY_REQUIRED",
      );
    }
  });

  it("R02b-UNSUPPORTED: unknown currency throws CURRENCY_UNSUPPORTED", () => {
    assert.throws(
      () => summarizeRecovery([ev("bad", { obligationMinor: 100, collectedMinor: 100, currency: "XYZ" })]),
      (e: Error & { code?: string }) => e.code === "CURRENCY_UNSUPPORTED",
    );
  });

  it("R02b-MIXED: EGP and AED stay separate; no single-number total", () => {
    const egp = ev("e", { transactionId: "E", obligationMinor: 50000, collectedMinor: 30000, currency: "EGP" });
    const aed = ev("a", { transactionId: "A", obligationMinor: 10000, collectedMinor: 10000, currency: "AED" });
    const r = recoveryNetAndDue([egp, aed]);
    assert.deepEqual(r.netRecoveredByCurrency, { AED: 10000, EGP: 30000 });
    assert.equal(r.netRecoveredMinor, null);
  });

  it("R02b-SAME-TX-CURRENCY-SWITCH: T v1 EGP 30000 then v2 AED 50000 cannot finalize", () => {
    const prior = ev("prior-ok", {
      transactionId: "OTHER",
      obligationMinor: 10000,
      collectedMinor: 10000,
      currency: "EGP",
    });
    const v1 = ev("t-v1", {
      transactionId: "T",
      eventVersion: 1,
      obligationMinor: 30000,
      collectedMinor: 30000,
      currency: "EGP",
    });
    const v2 = ev("t-v2", {
      transactionId: "T",
      eventVersion: 2,
      obligationMinor: 50000,
      collectedMinor: 50000,
      currency: "AED",
    });
    for (const order of [
      [prior, v1, v2],
      [prior, v2, v1],
      [v2, v1, prior],
    ]) {
      const s = summarizeRecovery(order);
      assert.equal(s.finalized, false, `order ${order.map((x) => x.id).join(">")}`);
      assert.deepEqual(s.conflictedTransactionIds, ["T"]);
      assert.ok(s.conflicts.some((c) => c.reason === "CURRENCY_IDENTITY_VIOLATION"));
      assert.equal(foldSnapshots(order).byTransaction.has("T"), false);
      // Sibling balances unchanged — prior remains confirmed EGP 10000.
      assert.deepEqual(s.confirmed.netRecoveredByCurrency, { EGP: 10000 });
      assert.deepEqual(monthlyImpactByCurrency(order), { EGP: 10000 });
    }
  });

  it("R02b-FRACTIONAL-MINOR: 30000.25 rejected before fold; balances unchanged", () => {
    assert.throws(() => assertIntegerMinor(30000.25, "collectedMinor"), (e: Error & { code?: string }) => e.code === "FRACTIONAL_MINOR");
    assert.equal(assertIntegerMinor(0, "zero"), 0);
    assert.equal(assertIntegerMinor(30000, "ok"), 30000);
    assert.throws(() => assertIntegerMinor(Number.MAX_SAFE_INTEGER + 1, "overflow"), (e: Error & { code?: string }) => e.code === "UNSAFE_INTEGER_MINOR");

    const prior = ev("keep", { transactionId: "KEEP", obligationMinor: 10000, collectedMinor: 10000, currency: "EGP" });
    const bad = ev("frac", {
      transactionId: "BAD",
      obligationMinor: 50000,
      collectedMinor: 30000.25 as unknown as number,
      currency: "EGP",
    });
    assert.throws(
      () => summarizeRecovery([prior, bad]),
      (e: Error & { code?: string }) => e.code === "FRACTIONAL_MINOR",
    );
    // Prior alone still folds cleanly after rejection path (no silent mutation of sibling).
    const alone = summarizeRecovery([prior]);
    assert.equal(alone.finalized, true);
    assert.deepEqual(alone.confirmed.netRecoveredByCurrency, { EGP: 10000 });
  });

  it("R02b-CURRENCY-PRECISION: assertPostableCurrency normalises and gates", () => {
    assert.equal(assertPostableCurrency(" egp "), "EGP");
    assert.equal(assertPostableCurrency("AED"), "AED");
    assert.throws(() => assertPostableCurrency("usd"), (e: Error & { code?: string }) => e.code === "CURRENCY_UNSUPPORTED");
  });
});

describe("V4-P0-FIN — refuse invalid money semantics (no silent CONSISTENT clamp)", () => {
  it("V4-P0-FIN-01: obligation 50k / collected 30k / refunded 40k refuses OVER_REFUND (never CONSISTENT net 0)", () => {
    const bad = ev("over-refund", {
      transactionId: "TX-OR",
      obligationMinor: 50000,
      collectedMinor: 30000,
      refundedMinor: 40000,
      currency: "EGP",
    });
    assert.throws(() => assertRefundWithinCollected(bad), (e: Error & { code?: string }) => e.code === "OVER_REFUND");
    assert.throws(() => netRecovered(bad), (e: Error & { code?: string }) => e.code === "OVER_REFUND");
    assert.throws(() => summarizeRecovery([bad]), (e: Error & { code?: string }) => e.code === "OVER_REFUND");
    assert.throws(() => recoveryNetAndDue([bad]), (e: Error & { code?: string }) => e.code === "OVER_REFUND");
  });

  it("V4-P0-FIN-02: collectedMinor=-200 rejected as NEGATIVE_MINOR", () => {
    assert.throws(() => assertNonNegativeMinor(-200, "collectedMinor"), (e: Error & { code?: string }) => e.code === "NEGATIVE_MINOR");
    const bad = ev("neg-collect", {
      transactionId: "TX-NEG",
      obligationMinor: 50000,
      collectedMinor: -200,
      currency: "EGP",
    });
    assert.throws(() => summarizeRecovery([bad]), (e: Error & { code?: string }) => e.code === "NEGATIVE_MINOR");
    assert.throws(() => netRecovered(bad), (e: Error & { code?: string }) => e.code === "NEGATIVE_MINOR");
  });

  it("V4-P0-FIN-03: MAX_SAFE_INTEGER + 2 aggregate refuses (exact 9007199254740993 not representable as Number)", () => {
    const a = ev("max-a", {
      transactionId: "TX-A",
      collectedMinor: Number.MAX_SAFE_INTEGER,
      currency: "EGP",
    });
    const b = ev("max-b", {
      transactionId: "TX-B",
      collectedMinor: 2,
      currency: "EGP",
    });
    assert.throws(
      () => summarizeRecovery([a, b]),
      (e: Error & { code?: string }) => e.code === "UNSAFE_INTEGER_MINOR",
    );
    assert.throws(
      () => settleInvoiceOrderIndependent(Number.MAX_SAFE_INTEGER, [Number.MAX_SAFE_INTEGER, 2]),
      (e: Error & { code?: string }) => e.code === "UNSAFE_INTEGER_MINOR",
    );
    // Exact bigint proof for the mandate denominator
    assert.equal((BigInt(Number.MAX_SAFE_INTEGER) + 2n).toString(), "9007199254740993");
  });
});
