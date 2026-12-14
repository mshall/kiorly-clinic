import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSectorUndercutMatrix,
  pickLowestPaidFloor,
  undercutTargetMinor,
  EG_MARKET_SCAN_SEED_2026_12_14,
} from "./egypt-undercut.core";

describe("08A Egypt undercut math", () => {
  it("floor(reference_minor * 80 / 100) — 24900 → 19920", () => {
    assert.equal(undercutTargetMinor(249_00), 199_20);
    assert.equal(undercutTargetMinor(200_00), 160_00);
    assert.equal(undercutTargetMinor(299_00), 239_20);
    assert.equal(undercutTargetMinor(250_00), 200_00);
  });

  it("rejects non-positive / non-integer reference", () => {
    assert.throws(() => undercutTargetMinor(0), (e: Error & { code?: string }) => e.code === "REFERENCE_MINOR_INVALID");
    assert.throws(() => undercutTargetMinor(10.5), (e: Error & { code?: string }) => e.code === "REFERENCE_MINOR_INVALID");
  });

  it("excludes free plans from paid floor", () => {
    const { lowest, targetMinor, excluded } = pickLowestPaidFloor(
      EG_MARKET_SCAN_SEED_2026_12_14.filter((c) => c.sector === "pharmacy"),
    );
    assert.ok(excluded.some((c) => c.tier.includes("free")));
    assert.equal(lowest?.referenceMinor, 250_00);
    assert.equal(targetMinor, 200_00);
  });

  it("clinic entry floor uses Zahw 200 → 160", () => {
    const row = buildSectorUndercutMatrix().find((r) => r.sector === "clinic");
    assert.equal(row?.referenceMinor, 200_00);
    assert.equal(row?.targetMinor, 160_00);
    assert.equal(row?.lowestVendor, "Zahw");
  });

  it("radiology / lab / nursing seed floors", () => {
    const m = Object.fromEntries(buildSectorUndercutMatrix().map((r) => [r.sector, r]));
    assert.equal(m.radiology?.targetMinor, 239_20);
    assert.equal(m.lab?.targetMinor, 199_20);
    assert.equal(m.nursing?.targetMinor, 199_20);
  });
});
