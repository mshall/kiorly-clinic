/**
 * W183 time-of-day guard. An integration fixture whose slot window starts at "now" (`from: new Date()`, `from: new Date(Date.now() + n)`) depends on the minute the suite runs:
 * the first slot can be seconds away and already past when the test uses it, a day's first slot can fall before `from`, the 15-minute phase shifts
 * (W172/W104 failed at 09:00 Cairo, W137 at 10:00 Cairo). Anchor the window to a clinic-local midnight (`clinicMidnight` / `clinicDayWindow` from test/helpers/clock-anchor, or luxon `startOf("day")`).
 */
const NOW_SOURCE = /\bnew Date\(\)|\bDate\.now\(\)|\bDateTime\.(now|local)\(\)/;
const ANCHOR = /clinicMidnight\(|clinicDayWindow\(|startOf\(\s*["'](day|week|month)["']\s*\)/;
const SLOT_FILE = /\b(getSlots|listSlots|SlotService|createHold|SlotHoldService)\b/;
/** A window start: `from:` / `from =` / `fromIso =` / `windowFrom =` on a line that builds the instant from the wall clock without an anchor. */
const WINDOW_START = /\b(from|fromIso|windowFrom|rangeFrom)\s*[:=]/;

export type TimeFixtureOffender = { line: number; text: string };

export function findUnanchoredSlotWindows(source: string): TimeFixtureOffender[] {
  if (!SLOT_FILE.test(source)) return [];
  const out: TimeFixtureOffender[] = [];
  source.split("\n").forEach((text, i) => {
    if (WINDOW_START.test(text) && NOW_SOURCE.test(text) && !ANCHOR.test(text)) out.push({ line: i + 1, text: text.trim().slice(0, 160) });
  });
  return out;
}

/**
 * W203 e2e guard. A Playwright fixture that reads the TEST HOST's calendar (`setHours`, `getDate`, `toISOString().slice(0, 10)` ...) disagrees with the API's clinic-local "today"
 * for the hours around clinic midnight (a UTC runner is 2 h behind Cairo in winter, 3 h in summer): "a booking today" is then yesterday or tomorrow for the API and the spec fails
 * for a couple of hours every day with no code change. Use `clinicLocalInstant` / `clinicLocalDate` from `apps/web/e2e/support/clinic-clock`.
 * Lines that feed a browser date field (the browser and the spec share the host zone there) are listed in `time-fixture-e2e-allowlist.json`; the list may only shrink.
 */
const HOST_CALENDAR = /\.(setHours|getHours|setDate|getDate|getDay|getMonth|getFullYear)\(|\.toLocaleDateString\(|\.toISOString\(\)\.slice\(\s*0\s*,\s*10\s*\)/;
const CLINIC_ANCHOR = /clinicLocalInstant\(|clinicLocalDate\(/;

export function findHostCalendarFixtures(source: string): TimeFixtureOffender[] {
  const out: TimeFixtureOffender[] = [];
  source.split("\n").forEach((text, i) => {
    if (HOST_CALENDAR.test(text) && !CLINIC_ANCHOR.test(text)) out.push({ line: i + 1, text: text.trim().slice(0, 160) });
  });
  return out;
}
