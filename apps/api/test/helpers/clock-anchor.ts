import { DateTime } from "luxon";

/**
 * Time-of-day independent fixtures (W183). A slot fixture built from "now" (`new Date()`, `Date.now() + n`) changes with the minute the suite starts:
 * the first slot can be a few seconds away and already past when the test uses it, a day's first slot can fall before `from`, the 15-minute phase shifts.
 * Anchor every slot window to a clinic-local midnight instead. `daysAhead` >= 1 keeps the whole window in the future at any instant.
 */
export const FIXTURE_ZONE = "Africa/Cairo";

/** The instant of clinic-local midnight `daysAhead` days after today (clinic-local date). */
export function clinicMidnight(daysAhead = 1, zone: string = FIXTURE_ZONE): Date {
  return DateTime.now().setZone(zone).plus({ days: daysAhead }).startOf("day").toUTC().toJSDate();
}

/** `[from, to)` covering `days` whole clinic-local days starting `startDaysAhead` days after today. */
export function clinicDayWindow(startDaysAhead = 1, days = 5, zone: string = FIXTURE_ZONE): { from: Date; to: Date } {
  const from = clinicMidnight(startDaysAhead, zone);
  return { from, to: DateTime.fromJSDate(from, { zone }).plus({ days }).toUTC().toJSDate() };
}

/**
 * A calendar date (`YYYY-MM-DD`, clinic-local) `daysAhead` days from today, for fixtures that must stay "not yet expired" whenever the suite runs (W203).
 * A literal such as `expiresAt: "2028-01-01"` is valid only until that day, then the test fails with no code change; found by running the unit suite at pinned instants in 2028 and 2029.
 */
export function futureDate(daysAhead = 365, zone: string = FIXTURE_ZONE): string {
  return DateTime.now().setZone(zone).plus({ days: daysAhead }).toISODate()!;
}
