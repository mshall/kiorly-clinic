import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assembleClinicAdoptionSnapshot, utcDay } from "./adoption-signals.core";

describe("CLOSE-020 clinic adoption-signals.core", () => {
  it("utcDay truncates to UTC date only", () => {
    assert.equal(utcDay(new Date("2026-12-14T23:59:59.000Z")), "2026-12-14");
  });

  it("assembleClinicAdoptionSnapshot emits guards + signal rows without extra keys", () => {
    const snap = assembleClinicAdoptionSnapshot({
      market: "eg",
      windowDays: 30,
      rows: [
        {
          tenantId: "t1",
          vertical: "CLINIC",
          workflowsInWindow: 3,
          firstAt: new Date("2026-11-01T10:00:00.000Z"),
          lastAt: new Date("2026-12-01T10:00:00.000Z"),
        },
      ],
      asOf: new Date("2026-12-14T00:00:00.000Z"),
    });
    assert.equal(snap.schema, "kiorly.adoption-signals-snapshot.v1");
    assert.equal(snap.market, "EG");
    assert.equal(snap.guards.aggregateCountsOnly, true);
    assert.equal(snap.signals.length, 1);
    assert.equal(snap.signals[0]?.workflowKind, "CLINIC_COMPLETED_VISIT");
    assert.equal(snap.signals[0]?.firstWorkflowOn, "2026-11-01");
    assert.equal(Object.prototype.hasOwnProperty.call(snap.signals[0], "patientId"), false);
  });

  it("skips zero-count rows", () => {
    const snap = assembleClinicAdoptionSnapshot({
      market: "EG",
      windowDays: 7,
      rows: [{ tenantId: "t2", vertical: "NURSING", workflowsInWindow: 0, firstAt: null, lastAt: null }],
    });
    assert.deepEqual(snap.signals, []);
  });
});