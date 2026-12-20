import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyLifecycle } from "./lifecycle.core";
import { aggregateSegments } from "./segment.core";

const d = (iso: string) => new Date(iso);

describe("patient CRM lifecycle", () => {
  it("NEW within 90 days and at most one visit", () => {
    assert.equal(classifyLifecycle({ registeredAt: d("2026-12-01"), lastCompletedVisitAt: null, completedVisitCount: 0, now: d("2026-12-10") }), "NEW");
  });
  it("ACTIVE when last visit within 180 days", () => {
    assert.equal(classifyLifecycle({ registeredAt: d("2025-01-01"), lastCompletedVisitAt: d("2026-11-01"), completedVisitCount: 4, now: d("2026-12-10") }), "ACTIVE");
  });
  it("REACTIVATION_CANDIDATE when lapsed but had repeat visits", () => {
    assert.equal(classifyLifecycle({ registeredAt: d("2024-01-01"), lastCompletedVisitAt: d("2026-05-01"), completedVisitCount: 3, now: d("2026-12-10") }), "REACTIVATION_CANDIDATE");
  });
  it("LAPSED one-time visitor gone cold", () => {
    assert.equal(classifyLifecycle({ registeredAt: d("2025-01-01"), lastCompletedVisitAt: d("2025-06-01"), completedVisitCount: 1, now: d("2026-12-10") }), "LAPSED");
  });
});

describe("segment aggregation", () => {
  it("groups by lifecycle and acquisition channel without exposing clinical data", () => {
    const now = d("2026-12-10");
    const { segments, total } = aggregateSegments(
      [
        { patientId: "a", registeredAt: d("2026-12-01"), lastCompletedVisitAt: null, completedVisitCount: 0, acquisitionChannel: "KIORLY", now },
        { patientId: "b", registeredAt: d("2025-01-01"), lastCompletedVisitAt: d("2026-11-01"), completedVisitCount: 2, acquisitionChannel: "DOCTOR_REFERRAL", now },
      ],
      now,
    );
    assert.equal(total, 2);
    assert.ok(segments.some((s) => s.key === "NEW:KIORLY" && s.count === 1));
    assert.ok(segments.some((s) => s.key === "ACTIVE:DOCTOR_REFERRAL" && s.count === 1));
  });
});