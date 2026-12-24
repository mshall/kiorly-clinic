import assert from "node:assert/strict";
import { test } from "node:test";
import { reconcileClosedDay, type RecEntry } from "./closed-day-reconciliation.core";

const closedAt = new Date("2031-01-05T10:00:00Z");
const e = (id: string, over: Partial<RecEntry> = {}): RecEntry => ({ id, appointmentId: null, category: "SERVICE", currency: "EGP", netMinor: 10000, status: "POSTED", createdAt: new Date("2031-01-04T09:00:00Z"), ...over });

test("not closed: nothing to reconcile", () => {
  assert.equal(reconcileClosedDay({ closedAt: null, closedFingerprint: null, currentFingerprint: "x", entries: [e("a")] }).action, "NOT_CLOSED");
});
test("closed and unchanged: NONE", () => {
  const r = reconcileClosedDay({ closedAt, closedFingerprint: "f", currentFingerprint: "f", entries: [e("a")] });
  assert.deepEqual([r.drift, r.action, r.lateArrivals.length], [false, "NONE", 0]);
});
test("late arrival after close is reported per currency and never mixed", () => {
  const late = new Date("2031-01-05T12:00:00Z");
  const r = reconcileClosedDay({ closedAt, closedFingerprint: "f", currentFingerprint: "g", entries: [e("a"), e("b", { createdAt: late, netMinor: 500 }), e("c", { createdAt: late, currency: "AED", netMinor: 700 }), e("v", { createdAt: late, status: "VOID" })] });
  assert.equal(r.drift, true);
  assert.deepEqual(r.lateTotalsMinorByCurrency, { EGP: 500, AED: 700 });
  assert.deepEqual(r.lateArrivals.map((x) => x.id), ["b", "c"]);
  assert.equal(r.action, "POST_ADJUSTMENT");
});
test("duplicate candidates: same appointment/category/currency/amount, void ignored, different currency not a duplicate", () => {
  const r = reconcileClosedDay({ closedAt, closedFingerprint: "f", currentFingerprint: "f", entries: [e("a", { appointmentId: "p1" }), e("b", { appointmentId: "p1" }), e("c", { appointmentId: "p1", status: "VOID" }), e("d", { appointmentId: "p1", currency: "AED" }), e("z", { appointmentId: "p2" })] });
  assert.deepEqual(r.duplicateCandidates, [{ appointmentId: "p1", category: "SERVICE", currency: "EGP", netMinor: 10000, entryIds: ["a", "b"] }]);
  assert.equal(r.action, "POST_ADJUSTMENT");
});
test("entry created exactly at close time is not late", () => {
  const r = reconcileClosedDay({ closedAt, closedFingerprint: "f", currentFingerprint: "f", entries: [e("a", { createdAt: closedAt })] });
  assert.equal(r.lateArrivals.length, 0);
});
