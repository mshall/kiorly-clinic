/**
 * Clinic-local time for Playwright fixtures (W203). A fixture such as `const noon = new Date(); noon.setHours(12, 0, 0, 0)` uses the TEST HOST's calendar,
 * while the API decides "today" in the CLINIC's time zone. The two disagree for the hours around midnight (a UTC runner is 2 h behind Cairo in winter, 3 h in summer),
 * so a "booking today" fixture is silently yesterday or tomorrow for the API. Build the instant from the clinic's own calendar instead.
 * No dependency: Intl only.
 */
export const CLINIC_ZONE = "Africa/Cairo";

const parts = (at: Date, zone: string) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return Object.fromEntries(f.formatToParts(at).filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)])) as Record<"year" | "month" | "day" | "hour" | "minute" | "second", number>;
};

/** Offset of `zone` from UTC at `at`, in ms (positive east of UTC). */
const offsetMs = (at: Date, zone: string): number => {
  const p = parts(at, zone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at.getTime() / 1000) * 1000;
};

/** The instant at `hour:minute` clinic-local, `daysAhead` clinic-local calendar days after today (0 = today). */
export function clinicLocalInstant(hour: number, minute = 0, daysAhead = 0, zone: string = CLINIC_ZONE, now: Date = new Date()): Date {
  const t = parts(now, zone);
  const wall = Date.UTC(t.year, t.month - 1, t.day + daysAhead, hour, minute, 0);
  let guess = wall - offsetMs(new Date(wall), zone);
  guess = wall - offsetMs(new Date(guess), zone); // second pass settles the offset across a DST change
  return new Date(guess);
}

/** The clinic-local calendar date (`YYYY-MM-DD`) `daysAhead` days after today (negative = past). `new Date().toISOString().slice(0, 10)` is the UTC date and is wrong for the hours around clinic midnight. */
export function clinicLocalDate(daysAhead = 0, zone: string = CLINIC_ZONE, now: Date = new Date()): string {
  const t = parts(now, zone);
  return new Date(Date.UTC(t.year, t.month - 1, t.day + daysAhead)).toISOString().slice(0, 10);
}

/**
 * `now + minutesFromNow`, kept on TODAY's clinic-local calendar day: when that would fall on the next clinic day (the last `minutesFromNow + marginMinutes` minutes before clinic midnight)
 * the start moves back to `marginMinutes` before midnight, but never earlier than `minLeadMinutes` from now (the booking API refuses a start in the past, so it can never move before "now").
 * Screens that list "today's" work (the nurse Today route) use the clinic's day, so a visit booked 20 to 90 minutes ahead silently lands on tomorrow's list when the suite runs shortly before clinic midnight.
 */
export function startTodayInClinic(minutesFromNow: number, marginMinutes = 60, zone: string = CLINIC_ZONE, now: Date = new Date(), minLeadMinutes = 2): Date {
  const wanted = now.getTime() + minutesFromNow * 60_000;
  const latest = clinicLocalInstant(0, 0, 1, zone, now).getTime() - marginMinutes * 60_000;
  return new Date(Math.max(Math.min(wanted, latest), now.getTime() + minLeadMinutes * 60_000));
}
