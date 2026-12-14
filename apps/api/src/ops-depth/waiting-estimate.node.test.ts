import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { estimateAdmission } from "./waiting-estimate.core";

describe("P2.40 waiting estimates", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");

  it("omits estimate when sample insufficient", () => {
    const r = estimateAdmission({
      bookedTimeMs: now,
      nowMs: now,
      samples: [{ bookedAtMs: now - 600_000, admittedAtMs: now - 300_000 }],
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "INSUFFICIENT_SAMPLE");
  });

  it("returns median-based estimate with uncertainty when enough samples", () => {
    const samples = Array.from({ length: 6 }, (_, i) => ({
      bookedAtMs: now - 3_600_000,
      admittedAtMs: now - 3_600_000 + (i + 1) * 300_000,
    }));
    const r = estimateAdmission({ bookedTimeMs: now, nowMs: now, samples });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.ok(r.estimatedAdmissionMs > now);
      assert.equal(r.sampleSize, 6);
      assert.ok(r.uncertaintyMs >= 0);
    }
  });
});
