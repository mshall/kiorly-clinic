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
