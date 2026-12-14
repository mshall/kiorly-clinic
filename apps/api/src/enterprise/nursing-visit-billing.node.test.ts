import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertSingleBillPerAppointment,
  buildCompletedVisitBill,
  reconcileTravelCost,
} from "./nursing-visit-billing.core";

describe("Enterprise §30.1 nursing visit billing (pure)", () => {
  it("ENT-NU-BILL-001: one bill with service + travel lines (BR56)", () => {
    const bill = buildCompletedVisitBill({ appointmentId: "a1", baseFeeMajor: 300, travelSurchargeMajor: 50 });
    assert.equal(bill.lines.length, 2);
    assert.equal(bill.totalMinor, 35000);
    assert.deepEqual(bill.lines.map((l) => l.kind), ["SERVICE", "TRAVEL"]);
    assertSingleBillPerAppointment([bill], "a1");
  });

  it("ENT-NU-BILL-002: travel reconcile accepts flat allowance matching surcharge", () => {
    const r = reconcileTravelCost({ modeledTravelMinutes: 42, travelSurchargeMajor: 50 });
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.expectedTravelMajor, 50);
  });

  it("ENT-NU-BILL-003: travel reconcile flags mismatch", () => {
    const r = reconcileTravelCost({ modeledTravelMinutes: 30, travelSurchargeMajor: 40, freeMinutes: 0, majorPerBilledMinute: 2 });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "TRAVEL_SURCHARGE_MISMATCH");
  });

  it("ENT-NU-BILL-004: duplicate bills for one appointment are refused", () => {
    const b = buildCompletedVisitBill({ appointmentId: "x", baseFeeMajor: 100, travelSurchargeMajor: 0 });
    assert.throws(() => assertSingleBillPerAppointment([b, b], "x"), /ENT-NU-BILL/);
  });
});