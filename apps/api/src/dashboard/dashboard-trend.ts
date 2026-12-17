import { DateTime } from "luxon";

/** Calendar dates (YYYY-MM-DD in the clinic's zone) for the last `days` days and the same number before, oldest first. */
export function trendDates(zone: string, days: number, now: Date = new Date()): string[] {
  let today = DateTime.fromJSDate(now).setZone(zone);
  if (!today.isValid) today = DateTime.fromJSDate(now).setZone("UTC");
  const start = today.startOf("day");
  return Array.from({ length: 2 * days }, (_, i) => start.minus({ days: 2 * days - 1 - i }).toISODate()!);
}

/** Counts (or sums) instants per clinic-zone calendar day. UTC timestamps are converted into the zone BEFORE the day is taken. A quiet day is a real 0. */
export function bucketByDay(dates: string[], zone: string, rows: { at: Date; value: number }[]): number[] {
  const out = new Map(dates.map((d) => [d, 0]));
  for (const r of rows) {
    let k = DateTime.fromJSDate(r.at).setZone(zone);
    if (!k.isValid) k = DateTime.fromJSDate(r.at).setZone("UTC");
    const key = k.toISODate()!;
    if (out.has(key)) out.set(key, out.get(key)! + r.value);
  }
  return dates.map((d) => Math.round(out.get(d)! * 100) / 100);
}

export const clampDays = (raw?: string): number => Math.min(30, Math.max(7, Math.round(Number(raw) || 14)));
