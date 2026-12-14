import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { raceHolds, tryAcquireHold } from "./radiology-resource-lock.core";

describe("§04 Radiology resource conflict", () => {
  it("simultaneous room requests: earlier arrival wins; not lexicographic id", () => {
    const t0 = Date.parse("2026-12-14T10:00:00Z");
    const t1 = t0 + 30 * 60_000;
    const a = { holdId: "zzz-late-id", resourceId: "room-1", startsAtMs: t0, endsAtMs: t1 };
    const b = { holdId: "aaa-early-id", resourceId: "room-1", startsAtMs: t0, endsAtMs: t1 };
    // Arrival order: a first despite zzz id, then b
    const raced = raceHolds([], [a, b]);
    assert.equal(raced.accepted.length, 1);
    assert.equal(raced.accepted[0]!.holdId, "zzz-late-id");
    assert.equal(raced.rejected.length, 1);
    assert.equal(raced.rejected[0]!.holdId, "aaa-early-id");
    assert.equal(raced.rejected[0]!.winnerHoldId, "zzz-late-id");
  });

  it("non-overlapping holds both succeed", () => {
    const t0 = Date.parse("2026-12-14T10:00:00Z");
    const h1 = { holdId: "h1", resourceId: "room-1", startsAtMs: t0, endsAtMs: t0 + 60_000 };
    const h2 = { holdId: "h2", resourceId: "room-1", startsAtMs: t0 + 60_000, endsAtMs: t0 + 120_000 };
    assert.equal(tryAcquireHold([h1], h2).ok, true);
  });
});
