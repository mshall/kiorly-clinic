import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clinicLocalDate, clinicLocalInstant, startTodayInClinic } from "../../e2e/support/clinic-clock";

// Cairo: UTC+2 in winter, UTC+3 in summer (DST). Instants below are chosen around clinic midnight.
const cairo = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", dateStyle: "short", timeStyle: "short", hourCycle: "h23" }).format(d);

describe("e2e clinic clock (W203)", () => {
  it("noon today is the CLINIC's noon even when the host date differs from the clinic date", () => {
    for (const [now, want] of [
      ["2026-12-24T10:00:00Z", "24/12/2026, 12:00"],
      ["2026-12-24T22:30:00Z", "25/12/2026, 12:00"], // 00:30 Cairo, a UTC host still says the 24th
      ["2026-12-24T21:59:59Z", "24/12/2026, 12:00"],
      ["2026-06-30T21:30:00Z", "01/07/2026, 12:00"], // DST: Cairo is UTC+3, midnight is 21:00Z
      ["2027-04-30T22:30:00Z", "01/05/2027, 12:00"],
    ] as const) assert.equal(cairo(clinicLocalInstant(12, 0, 0, "Africa/Cairo", new Date(now))), want, now);
  });
  it("clinicLocalDate is the clinic's calendar date, not the UTC date", () => {
    assert.equal(clinicLocalDate(0, "Africa/Cairo", new Date("2026-12-24T22:30:00Z")), "2026-12-25");
    assert.equal(clinicLocalDate(1, "Africa/Cairo", new Date("2026-12-24T10:00:00Z")), "2026-12-25");
    assert.equal(clinicLocalDate(-1, "Africa/Cairo", new Date("2026-12-24T21:59:59Z")), "2026-12-23");
  });
  it("startTodayInClinic adds the minutes, never leaves today's clinic day, and is never in the past", () => {
    const at = (iso: string, mins: number) => cairo(startTodayInClinic(mins, 60, "Africa/Cairo", new Date(iso)));
    assert.equal(at("2026-12-24T10:00:00Z", 40), "24/12/2026, 12:40"); // 12:00 Cairo + 40 min
    assert.equal(at("2026-12-24T20:00:00Z", 20), "24/12/2026, 22:20"); // 22:00 + 20, well inside today
    assert.equal(at("2026-12-24T21:00:00Z", 90), "24/12/2026, 23:02"); // 23:00 + 90 would be tomorrow: the cap (23:00) is not after now, so now + 2 min
    assert.equal(at("2026-12-24T19:00:00Z", 200), "24/12/2026, 23:00"); // 21:00 + 200 would be tomorrow: capped 60 min before midnight
    assert.equal(at("2026-12-24T21:30:00Z", 40), "24/12/2026, 23:32"); // 23:30 + 40 would be 00:10 tomorrow; the cap is already past, so now + 2 min
    assert.equal(at("2026-12-24T21:55:00Z", 90), "24/12/2026, 23:57");
    assert.ok(startTodayInClinic(25, 60, "Africa/Cairo", new Date("2026-12-24T21:30:00Z")).getTime() > Date.parse("2026-12-24T21:30:00Z"));
  });
});
