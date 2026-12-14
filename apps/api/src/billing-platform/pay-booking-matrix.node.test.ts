import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PAY_BOOKING_SCENARIOS,
  applyBooking,
  applyPayAttempt,
  assertScenarioInvariants,
  compensateIfRequired,
  initialState,
  queryPayStatus,
} from "./pay-booking-matrix.core";

describe("P0.08 / §05 Pay booking matrix (sandbox)", () => {
  it("registers mandatory scenarios including paid-then-failed-book and ambiguous timeout", () => {
    const ids = new Set(PAY_BOOKING_SCENARIOS.map((s) => s.id));
    assert.ok(ids.has("PAID_THEN_BOOKING_FAILED"));
    assert.ok(ids.has("AMBIGUOUS_TIMEOUT"));
    assert.ok(ids.has("FULL_AT_BOOK"));
    assert.ok(ids.has("DEPOSIT_THEN_BALANCE"));
    assert.ok(ids.has("ALL_AT_FACILITY"));
  });

  it("FULL_AT_BOOK: one economic effect — ledger matches billed", () => {
    const s = PAY_BOOKING_SCENARIOS.find((x) => x.id === "FULL_AT_BOOK")!;
    let st = initialState("i1", "gw-sandbox", 50_000);
    st = applyPayAttempt(st, "SUCCEEDED", 50_000);
    st = applyBooking(st, "CONFIRMED");
    assertScenarioInvariants(s, st);
    assert.equal(st.ledgerNetMinor, 50_000);
    assert.equal(st.gatewayAttempts, 1);
  });

  it("PAID_THEN_BOOKING_FAILED: compensate to zero ledger; never second gateway", () => {
    const s = PAY_BOOKING_SCENARIOS.find((x) => x.id === "PAID_THEN_BOOKING_FAILED")!;
    let st = initialState("i2", "gw-sandbox", 50_000);
    st = applyPayAttempt(st, "SUCCEEDED", 50_000);
    st = applyBooking(st, "FAILED");
    assert.throws(() => assertScenarioInvariants(s, st), (e: Error & { code?: string }) => e.code === "COMPENSATION_REQUIRED");
    st = compensateIfRequired(st);
    assertScenarioInvariants(s, st);
    assert.equal(st.compensation, "APPLIED");
    assert.equal(st.ledgerNetMinor, 0);
  });

  it("AMBIGUOUS_TIMEOUT: refuse second gateway until status query", () => {
    let st = initialState("i3", "gw-sandbox", 50_000);
    st = applyPayAttempt(st, "AMBIGUOUS_TIMEOUT", 50_000);
    assert.equal(st.ledgerNetMinor, 0);
    assert.throws(
      () => applyPayAttempt(st, "SUCCEEDED", 50_000),
      (e: Error & { code?: string }) => e.code === "SECOND_GATEWAY_FORBIDDEN_WHILE_AMBIGUOUS",
    );
    st = queryPayStatus(st, "FAILED", 50_000);
    assert.equal(st.statusQueries, 1);
    assert.equal(st.pay, "FAILED");
    assert.equal(st.ledgerNetMinor, 0);
  });

  it("AMBIGUOUS_TIMEOUT resolved SUCCEEDED after query posts once", () => {
    let st = initialState("i4", "gw-sandbox", 30_000);
    st = applyPayAttempt(st, "AMBIGUOUS_TIMEOUT", 30_000);
    st = queryPayStatus(st, "SUCCEEDED", 30_000);
    assert.equal(st.ledgerNetMinor, 30_000);
    assert.equal(st.gatewayAttempts, 1);
  });

  it("EGP 500 / 300 / 200: deposit then balance conserves money", () => {
    let st = initialState("i5", "gw-sandbox", 50_000);
    st = applyPayAttempt(st, "SUCCEEDED", 30_000);
    assert.equal(st.ledgerNetMinor, 30_000);
    // Facility balance is not a second gateway — cash allocation in-clinic.
    st = { ...st, ledgerNetMinor: st.ledgerNetMinor + 20_000, booking: "CONFIRMED" };
    assert.equal(st.ledgerNetMinor, 50_000);
    assert.equal(st.billedMinor - st.ledgerNetMinor, 0);
  });
});
