import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clinicDay, clinicMonth } from "./clinic-day";

describe("clinic day", () => {
  it("after midnight in Cairo is already the new day, whatever the server's zone", () => {
    const d = clinicDay("Africa/Cairo", new Date("2026-12-09T23:30:00Z"));
    assert.equal(d.date, "2026-12-10");
    assert.equal(d.start.toISOString(), "2026-12-09T22:00:00.000Z");
    assert.equal(d.end.toISOString(), "2026-12-10T22:00:00.000Z");
  });
  it("reads a calendar date in the clinic's zone", () => {
    assert.equal(clinicDay("Asia/Dubai", "2026-12-10").start.toISOString(), "2026-12-09T20:00:00.000Z");
  });
  it("falls back to UTC for an unknown zone", () => {
    assert.equal(clinicDay("Nowhere/City", "2026-12-10").start.toISOString(), "2026-12-10T00:00:00.000Z");
  });
});

describe("clinic month", () => {
  it("2027-01-01 00:30 Africa/Cairo belongs to January, not December by UTC", () => {
    const m = clinicMonth("Africa/Cairo", new Date("2026-12-31T22:30:00Z"));
    assert.equal(m.month, "2027-01");
    assert.equal(m.from.toISOString(), "2026-12-31T22:00:00.000Z");
    assert.equal(m.to.toISOString(), "2027-01-31T22:00:00.000Z");
  });
  it("keeps half-open local bounds across an Egyptian DST change", () => {
    const m = clinicMonth("Africa/Cairo", new Date("2027-04-15T12:00:00Z"));
    assert.equal(m.month, "2027-04");
    assert.equal(m.from.toISOString(), "2027-03-31T22:00:00.000Z");
    assert.equal(m.to.toISOString(), "2027-04-30T21:00:00.000Z");
  });
  it("reads a calendar month in the clinic's zone", () => {
    const m = clinicMonth("Asia/Dubai", "2026-12");
    assert.equal(m.month, "2026-12");
    assert.equal(m.from.toISOString(), "2026-11-30T20:00:00.000Z");
    assert.equal(m.to.toISOString(), "2026-12-31T20:00:00.000Z");
  });
  it("falls back to UTC for an unknown zone", () => {
    assert.equal(clinicMonth("Nowhere/City", new Date("2026-12-15T12:00:00Z")).from.toISOString(), "2026-12-01T00:00:00.000Z");
  });
});
