/**
 * Slice C (06.2): patient-facing queue position and wait estimate. Pure, no I/O.
 *
 * Rules (founder prompt 06, item 2):
 *  - anonymous: the output carries a COUNT of people ahead and minutes, never a ticket, name, id or room of anybody else;
 *  - a RANGE, never a promise, with the time it was computed (shown in Cairo time, DST included: Egypt moves its clocks, so every label and every "today" window is computed with the IANA zone, never with +2);
 *  - honest uncertainty: stale queue data, too little history, no check-in, or an overdue clinician returns `uncertain` with a reason and `contactClinic: true` instead of a made-up number;
 *  - the estimate can be audited: `estimateError` compares what was shown with the actual start.
 */
export const CAIRO_TZ = "Africa/Cairo";

export type QueueRow = {
  /** Opaque to the caller; never copied into the output. */
  id: string;
  startsAt: Date;
  status: "SCHEDULED" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  queueStage: "WAITING" | "CALLED" | "IN_EXAM" | "SKIPPED" | null;
  queueTicketNumber: number | null;
  checkedInAt: Date | null;
  calledAt: Date | null;
};

export type EstimateInput = {
  now: Date;
  /** The patient's own row. */
  mine: QueueRow;
  /** The same clinician's rows for the same Cairo day (including mine). */
  day: QueueRow[];
  /** Minutes the clinician's recent visits actually took (call to call), newest last; empty when unknown. */
  recentVisitMinutes: number[];
  /** The booked length of the visit type, used only when there is no history (and then confidence is LOW). */
  scheduledVisitMinutes: number;
  /** Minutes the clinic marked the clinician on break / delayed right now (front desk input); 0 when none. */
  clinicianDelayMinutes?: number;
  /** Latest time anything in this clinician's queue changed (check-in, call, start, finish); null when nothing happened today. */
  lastQueueEventAt: Date | null;
};

export type UncertainReason = "NOT_CHECKED_IN" | "NO_QUEUE_DATA" | "STALE_QUEUE_DATA" | "TOO_FEW_VISITS" | "CLINICIAN_OVERDUE" | "NOT_WAITING" | "SKIPPED";

export type WaitEstimate = {
  aheadCount: number;
  /** Minutes, inclusive range; null when uncertain. */
  rangeMinutes: { low: number; high: number } | null;
  confidence: "ENOUGH" | "LOW" | "NONE";
  uncertain: boolean;
  reason: UncertainReason | null;
  /** Always true when uncertain: the patient is offered a way to ask the clinic. */
  contactClinic: boolean;
  computedAt: string;
  /** Cairo wall clock of `computedAt`, "HH:mm", DST-aware. */
  computedAtCairo: string;
};

export const STALE_AFTER_MINUTES = 20;
export const MIN_SAMPLES = 3;
const LIVE_STAGES = new Set(["WAITING", "CALLED", "IN_EXAM"]);

/** "HH:mm" wall clock in Cairo for an instant. */
export function cairoClock(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: CAIRO_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}

/** Offset of Cairo from UTC in minutes at an instant (120 in winter, 180 during DST). */
export function cairoOffsetMinutes(d: Date): number {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: CAIRO_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d);
  const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second"));
  return Math.round((asUtc - Math.floor(d.getTime() / 1000) * 1000) / 60_000);
}

/** The [start, end) UTC instants of the Cairo calendar day that contains `d`. The day is 23 or 25 hours long on the two DST changes. */
export function cairoDayBounds(d: Date): { start: Date; end: Date } {
  const off = cairoOffsetMinutes(d);
  const local = new Date(d.getTime() + off * 60_000);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), day = local.getUTCDate();
  const at = (dd: number) => { // local midnight of day dd -> UTC, using the offset in force at that midnight
    const guess = Date.UTC(y, m, dd) - off * 60_000;
    const real = cairoOffsetMinutes(new Date(guess));
    return new Date(Date.UTC(y, m, dd) - real * 60_000);
  };
  return { start: at(day), end: at(day + 1) };
}

const round5 = (n: number) => Math.max(0, Math.round(n / 5) * 5);

export function estimateWait(i: EstimateInput): WaitEstimate {
  const base = { computedAt: i.now.toISOString(), computedAtCairo: cairoClock(i.now) };
  const out = (aheadCount: number, reason: UncertainReason, confidence: "ENOUGH" | "LOW" | "NONE" = "NONE"): WaitEstimate =>
    ({ ...base, aheadCount, rangeMinutes: null, confidence, uncertain: true, reason, contactClinic: true });

  const mine = i.mine;
  if (mine.status === "CANCELLED" || mine.status === "COMPLETED" || mine.status === "NO_SHOW" || mine.queueStage === "IN_EXAM") return out(0, "NOT_WAITING");
  if (mine.queueStage === "SKIPPED") return out(0, "SKIPPED");
  if (!mine.checkedInAt || (mine.queueStage !== "WAITING" && mine.queueStage !== "CALLED")) return out(0, "NOT_CHECKED_IN");

  // Ahead = people in the live queue who will be seen before me: already being seen, called, or waiting with an earlier ticket (ticket order; checked-in time breaks a tie; scheduled time for the rest).
  const mineKey = [mine.queueTicketNumber ?? Number.MAX_SAFE_INTEGER, mine.checkedInAt.getTime()] as const;
  const ahead = i.day.filter((r) => {
    if (r.id === mine.id) return false;
    if (r.status === "CANCELLED" || r.status === "COMPLETED" || r.status === "NO_SHOW") return false;
    if (!r.queueStage || !LIVE_STAGES.has(r.queueStage)) return false;
    if (r.queueStage === "IN_EXAM" || r.queueStage === "CALLED") return true;
    const k = [r.queueTicketNumber ?? Number.MAX_SAFE_INTEGER, r.checkedInAt?.getTime() ?? Number.MAX_SAFE_INTEGER] as const;
    return k[0] < mineKey[0] || (k[0] === mineKey[0] && k[1] < mineKey[1]);
  }).length;

  if (!i.lastQueueEventAt) return out(ahead, "NO_QUEUE_DATA");
  const staleMin = (i.now.getTime() - i.lastQueueEventAt.getTime()) / 60_000;
  if (staleMin > STALE_AFTER_MINUTES && ahead > 0) return out(ahead, "STALE_QUEUE_DATA");
  if (mine.queueStage === "CALLED" || ahead === 0) return { ...base, aheadCount: ahead, rangeMinutes: { low: 0, high: 10 }, confidence: "ENOUGH", uncertain: false, reason: null, contactClinic: false };

  const samples = i.recentVisitMinutes.filter((m) => Number.isFinite(m) && m > 0 && m < 240);
  const delay = Math.max(0, i.clinicianDelayMinutes ?? 0);
  let mean: number, spread: number, confidence: "ENOUGH" | "LOW";
  if (samples.length >= MIN_SAMPLES) {
    mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    const sd = Math.sqrt(samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length);
    spread = Math.max(sd, mean * 0.25);
    confidence = "ENOUGH";
  } else {
    // History is too thin to promise anything: say so (LOW), widen the range, and let the patient ask the clinic.
    mean = i.scheduledVisitMinutes;
    spread = mean * 0.6;
    confidence = "LOW";
  }
  if (samples.length === 0 && ahead >= 4) return out(ahead, "TOO_FEW_VISITS", "LOW");
  // The person in the room has already used part of their time; the others ahead are still to come. Half a visit for the one in the room is the neutral assumption.
  const inRoom = i.day.some((r) => r.id !== mine.id && r.queueStage === "IN_EXAM" && r.status !== "COMPLETED");
  const visitsAhead = Math.max(0, ahead - (inRoom ? 0.5 : 0));
  const centre = visitsAhead * mean + delay;
  const half = Math.sqrt(ahead) * spread; // independent visits: the spread grows with sqrt(n), not n
  const low = round5(centre - half), high = round5(centre + half);
  const overdue = i.day.some((r) => r.queueStage === "IN_EXAM" && r.calledAt && (i.now.getTime() - r.calledAt.getTime()) / 60_000 > mean * 2.5 + 15);
  if (overdue) return out(ahead, "CLINICIAN_OVERDUE", confidence);
  return { ...base, aheadCount: ahead, rangeMinutes: { low, high: Math.max(high, low + 5) }, confidence, uncertain: confidence === "LOW", reason: confidence === "LOW" ? "TOO_FEW_VISITS" : null, contactClinic: confidence === "LOW" };
}

/** Audit: how far was the range that was shown from the real start? Negative error = the patient was seen sooner than the low end. */
export function estimateError(shown: { madeAt: Date; low: number; high: number }, actualStart: Date): { actualMinutes: number; errorMinutes: number; withinRange: boolean } {
  const actual = Math.round((actualStart.getTime() - shown.madeAt.getTime()) / 60_000);
  const errorMinutes = actual < shown.low ? actual - shown.low : actual > shown.high ? actual - shown.high : 0;
  return { actualMinutes: actual, errorMinutes, withinRange: errorMinutes === 0 };
}
