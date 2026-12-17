import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bucketByDay, clampDays, trendDates } from "./dashboard-trend";

describe("dashboard trend helpers", () => {
  it("builds 2n oldest-first dates in the clinic zone", () => {
    const d = trendDates("Africa/Cairo", 7, new Date("2026-12-17T10:00:00Z"));
    assert.equal(d.length, 14); assert.equal(d[13], "2026-12-17"); assert.equal(d[0], "2026-12-04");
  });
  it("converts from UTC before taking the day (22:30Z is already tomorrow in Cairo)", () => {
    const dates = ["2026-12-16", "2026-12-17"];
    const out = bucketByDay(dates, "Africa/Cairo", [{ at: new Date("2026-12-16T22:30:00Z"), value: 1 }, { at: new Date("2026-12-16T21:30:00Z"), value: 1 }]);
    assert.deepEqual(out, [1, 1]);
  });
  it("quiet days are zeros and out-of-window rows are ignored", () => {
    assert.deepEqual(bucketByDay(["2026-12-16", "2026-12-17"], "UTC", [{ at: new Date("2026-01-01T00:00:00Z"), value: 5 }]), [0, 0]);
  });
  it("clamps days to 7..30, default 14", () => {
    assert.deepEqual([clampDays(), clampDays("2"), clampDays("90"), clampDays("21")], [14, 7, 30, 21]);
  });
});
