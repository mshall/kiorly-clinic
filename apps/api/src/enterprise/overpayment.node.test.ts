import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cairoDayKey,
  dayCloseSplit,
  newExcessLedger,
  planPayment,
  resolveExcess,
} from "./overpayment.core";

describe("V5 FIN-05 overpayment: EGP 600 received vs 500 outstanding", () => {
  const base = { currency: "EGP", outstandingMinor: 50000, receivedMinor: 60000, paymentId: "p1", nowMs: Date.parse("2026-12-15T10:00:00Z"), owner: "cashier-1" };

  it("PREVENT: refuses before capture, zero movement", () => {
    const r = planPayment({ ...base, policy: "PREVENT" });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "OVERPAYMENT_PREVENTED");
  });

  it("UNAPPLIED_CREDIT: 500 applied + 100 unapplied credit; journal balances to 600", () => {
    const r = planPayment({ ...base, policy: "UNAPPLIED_CREDIT" });
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.equal(r.appliedMinor, 50000);
    assert.equal(r.excessMinor, 10000);
    const dr = r.journal.filter((l) => l.side === "DR").reduce((s, l) => s + l.minor, 0);
    const cr = r.journal.filter((l) => l.side === "CR").reduce((s, l) => s + l.minor, 0);
    assert.equal(dr, 60000);
    assert.equal(cr, 60000);
    assert.ok(r.journal.some((l) => l.account === "UNAPPLIED_CREDIT_LIABILITY" && l.minor === 10000));
    assert.deepEqual(r.receipt, { appliedMinor: 50000, excessMinor: 10000, totalMinor: 60000, currency: "EGP" });
    assert.equal(r.exception, undefined);
  });

  it("CAPTURED: keeps full movement and routes 100 to exception queue with owner, age, preview, approval, compensating entry", () => {
    const r = planPayment({ ...base, policy: "CAPTURED" });
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.equal(r.capturedMinor, 60000);
    assert.ok(r.exception);
    assert.equal(r.exception!.excessMinor, 10000);
    assert.equal(r.exception!.owner, "cashier-1");
    assert.equal(r.exception!.status, "OPEN");
    assert.equal(r.exception!.openedAtMs, base.nowMs);
    assert.equal(r.exception!.adjustmentPreview.refundMinor, 10000);
    assert.equal(r.exception!.requiresApproval, true);
    assert.equal(r.exception!.compensatingEntry.account, "SUSPENSE_EXCESS");
  });

  it("exact payment has no excess; zero/negative/unsafe/fractional inputs refused", () => {
    const ok = planPayment({ ...base, receivedMinor: 50000, policy: "PREVENT" });
    assert.ok(ok.ok && ok.excessMinor === 0);
    for (const bad of [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 2]) {
      assert.equal(planPayment({ ...base, receivedMinor: bad, policy: "CAPTURED" }).ok, false, String(bad));
    }
    assert.equal(planPayment({ ...base, currency: "", policy: "CAPTURED" }).ok, false);
    assert.equal(planPayment({ ...base, currency: "USD", policy: "CAPTURED" }).ok, false);
  });

  it("apply or return exactly once, replay after branch close returns the original entry", () => {
    const ledger = newExcessLedger();
    const r = planPayment({ ...base, policy: "CAPTURED" });
    assert.ok(r.ok && r.exception);
    ledger.open(r.exception!);
    const a = resolveExcess(ledger, { exceptionId: r.exception!.id, action: "REFUND", approvedBy: "mgr-1", nowMs: base.nowMs + 1, branchClosed: false });
    assert.ok(a.ok && !a.replay);
    const b = resolveExcess(ledger, { exceptionId: r.exception!.id, action: "REFUND", approvedBy: "mgr-1", nowMs: base.nowMs + 9, branchClosed: true });
    assert.ok(b.ok && b.replay);
    assert.equal(ledger.entries().length, 1);
    const c = resolveExcess(ledger, { exceptionId: r.exception!.id, action: "APPLY", approvedBy: "mgr-1", nowMs: base.nowMs + 9, branchClosed: true });
    assert.equal(c.ok, false);
    if (!c.ok) assert.equal(c.code, "ALREADY_RESOLVED_DIFFERENTLY");
  });

  it("resolution needs a distinct approver and an open exception", () => {
    const ledger = newExcessLedger();
    const r = planPayment({ ...base, policy: "CAPTURED" });
    assert.ok(r.ok && r.exception);
    ledger.open(r.exception!);
    const self = resolveExcess(ledger, { exceptionId: r.exception!.id, action: "REFUND", approvedBy: "cashier-1", nowMs: 1, branchClosed: false });
    assert.equal(self.ok, false);
    const missing = resolveExcess(ledger, { exceptionId: "nope", action: "REFUND", approvedBy: "m", nowMs: 1, branchClosed: false });
    assert.equal(missing.ok, false);
  });

  it("day close splits revenue / unapplied credit / open exceptions; suspense never in confirmed revenue", () => {
    const ledger = newExcessLedger();
    const cap = planPayment({ ...base, policy: "CAPTURED" });
    const cred = planPayment({ ...base, paymentId: "p2", policy: "UNAPPLIED_CREDIT" });
    assert.ok(cap.ok && cred.ok && cap.exception);
    ledger.open(cap.exception!);
    const s = dayCloseSplit([cap, cred], ledger);
    assert.equal(s.confirmedRevenueMinor, 100000); // 500 + 500
    assert.equal(s.unappliedCreditMinor, 10000);
    assert.equal(s.suspenseExcessMinor, 10000);
    assert.equal(s.confirmedRevenueMinor! + s.unappliedCreditMinor! + s.suspenseExcessMinor!, 120000);
  });
});

describe("V5 FIN-05 Cairo business day", () => {
  it("Cairo midnight is the day boundary regardless of process TZ (UTC/LA/Tokyo)", () => {
    // Cairo UTC+2 in December: 22:00Z = 00:00 next day
    assert.equal(cairoDayKey(Date.parse("2026-12-14T21:59:59.999Z")), "2026-12-14");
    assert.equal(cairoDayKey(Date.parse("2026-12-14T22:00:00.000Z")), "2026-12-15");
    for (const tz of ["UTC", "America/Los_Angeles", "Asia/Tokyo", "Africa/Cairo"]) {
      const orig = process.env.TZ;
      process.env.TZ = tz;
      assert.equal(cairoDayKey(Date.parse("2026-12-14T22:00:00.000Z")), "2026-12-15", tz);
      process.env.TZ = orig;
    }
  });
  it("DST: summer Cairo is UTC+3", () => {
    assert.equal(cairoDayKey(Date.parse("2026-07-14T20:59:59Z")), "2026-07-14");
    assert.equal(cairoDayKey(Date.parse("2026-07-14T21:00:00Z")), "2026-07-15");
  });
  it("rejects invalid time", () => {
    assert.throws(() => cairoDayKey(NaN));
  });
});
