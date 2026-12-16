import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayAdjustmentView, planPeriodAdjustment, totalsByCurrency } from "./period-adjustment.core";

const closed = [{ day: "2026-12-10", version: 2, fingerprint: "fp-10" }];
const ok = {
  kind: "CORRECTION",
  amountMinor: -5000,
  currency: "EGP",
  originalDay: "2026-12-10",
  originalRef: { type: "REVENUE_ENTRY", id: "rev1" },
  originalCurrency: "EGP",
  originalMagnitudeMinor: 20000,
  priorAdjustedMinor: 0,
  postingDay: "2026-12-14",
  today: "2026-12-14",
  closedDays: closed,
  reason: "wrong fee entered",
};
const code = (patch: Record<string, unknown>) => {
  const r = planPeriodAdjustment({ ...ok, ...patch } as Parameters<typeof planPeriodAdjustment>[0]);
  return r.ok ? "OK" : r.code;
};

describe("V5 period adjustments core", () => {
  it("posts to the open day and records the original reference with the close version and fingerprint it saw", () => {
    const r = planPeriodAdjustment(ok);
    assert.ok(r.ok);
    if (r.ok) {
      assert.deepEqual(r.adjustment, {
        kind: "CORRECTION",
        currency: "EGP",
        amountMinor: -5000,
        originalDay: "2026-12-10",
        originalRef: { type: "REVENUE_ENTRY", id: "rev1" },
        originalCloseVersion: 2,
        originalCloseFingerprint: "fp-10",
        postedDay: "2026-12-14",
        reason: "wrong fee entered",
      });
    }
  });

  it("each refusal has its own explicit code", () => {
    assert.equal(code({ reason: "  " }), "REASON_REQUIRED");
    assert.equal(code({ kind: "MAGIC" }), "KIND_INVALID");
    assert.equal(code({ originalRef: null }), "ORIGINAL_REFERENCE_REQUIRED");
    assert.equal(code({ originalRef: { type: "INVOICE", id: "x" } }), "ORIGINAL_REFERENCE_REQUIRED");
    assert.equal(code({ originalRef: { type: "REVENUE_ENTRY", id: " " } }), "ORIGINAL_REFERENCE_REQUIRED");
    assert.equal(code({ amountMinor: 0 }), "AMOUNT_INVALID");
    assert.equal(code({ amountMinor: 12.5 }), "AMOUNT_INVALID");
    assert.equal(code({ amountMinor: Number.NaN }), "AMOUNT_INVALID");
    assert.equal(code({ amountMinor: Number.MAX_SAFE_INTEGER + 2 }), "AMOUNT_INVALID");
    assert.equal(code({ currency: "" }), "CURRENCY_REQUIRED");
    assert.equal(code({ currency: "EG" }), "CURRENCY_REQUIRED");
    assert.equal(code({ currency: "AED" }), "CURRENCY_MISMATCH");
    assert.equal(code({ originalDay: "2026-13-40" }), "DAY_INVALID");
    assert.equal(code({ postingDay: "yesterday" }), "DAY_INVALID");
    assert.equal(code({ originalDay: "2026-12-09" }), "ORIGINAL_PERIOD_NOT_CLOSED");
    assert.equal(code({ postingDay: "2026-12-15" }), "POSTING_DAY_IN_FUTURE");
    assert.equal(code({ postingDay: "2026-12-10" }), "POSTING_BEFORE_ORIGINAL");
    assert.equal(code({ postingDay: "2026-12-08" }), "POSTING_BEFORE_ORIGINAL");
    assert.equal(code({ closedDays: [...closed, { day: "2026-12-14", version: 1, fingerprint: "fp-14" }] }), "POSTING_PERIOD_CLOSED");
  });

  it("an adjustment may not take back more than the original, counting earlier adjustments; increases are allowed", () => {
    assert.equal(code({ amountMinor: -20001 }), "ADJUSTMENT_EXCEEDS_ORIGINAL");
    assert.equal(code({ amountMinor: -20000 }), "OK");
    assert.equal(code({ amountMinor: -10000, priorAdjustedMinor: -10001 }), "ADJUSTMENT_EXCEEDS_ORIGINAL");
    assert.equal(code({ amountMinor: -10000, priorAdjustedMinor: -10000 }), "OK");
    assert.equal(code({ amountMinor: -15000, priorAdjustedMinor: 5000 }), "OK");
    assert.equal(code({ amountMinor: 999999 }), "OK");
  });

  it("day views: the posting day carries the adjustment, the closed day only lists it as a later correction", () => {
    const rows = [
      { id: "a1", currency: "EGP", amountMinor: -5000, kind: "CORRECTION", originalDay: "2026-12-10", postedDay: "2026-12-14", originalRef: { type: "REVENUE_ENTRY", id: "r" }, reason: "x", createdBy: "u" },
      { id: "a2", currency: "AED", amountMinor: 700, kind: "CORRECTION", originalDay: "2026-12-10", postedDay: "2026-12-14", originalRef: { type: "REVENUE_ENTRY", id: "r2" }, reason: "y", createdBy: "u" },
      { id: "a3", currency: "EGP", amountMinor: -100, kind: "REFUND", originalDay: "2026-12-11", postedDay: "2026-12-15", originalRef: { type: "BILLING_PAYMENT", id: "p" }, reason: "z", createdBy: "u" },
    ];
    const posting = dayAdjustmentView("2026-12-14", rows);
    assert.deepEqual(posting.postedInPeriod.map((r) => r.id), ["a1", "a2"]);
    assert.deepEqual(posting.postedInPeriodTotals, { EGP: { netMinor: -5000, increaseMinor: 0, decreaseMinor: 5000, count: 1 }, AED: { netMinor: 700, increaseMinor: 700, decreaseMinor: 0, count: 1 } });
    assert.equal(posting.correctingThisDay.length, 0);
    const original = dayAdjustmentView("2026-12-10", rows);
    assert.equal(original.postedInPeriod.length, 0);
    assert.deepEqual(original.correctingThisDay.map((r) => r.id), ["a1", "a2"]);
    assert.ok(original.note);
    assert.equal(dayAdjustmentView("2026-12-20", rows).note, null);
  });

  it("totals never add currencies together", () => {
    const t = totalsByCurrency([
      { currency: "EGP", amountMinor: 100 },
      { currency: "AED", amountMinor: -40 },
      { currency: "EGP", amountMinor: -30 },
    ]);
    assert.deepEqual(t, { EGP: { netMinor: 70, increaseMinor: 100, decreaseMinor: 30, count: 2 }, AED: { netMinor: -40, increaseMinor: 0, decreaseMinor: 40, count: 1 } });
  });
});
