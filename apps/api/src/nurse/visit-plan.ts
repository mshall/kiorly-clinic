import { DateTime } from "luxon";

/**
 * Visit plans (4 Dec 2026): how a patient books a nurse (independent or agency) or a physiotherapist for more than a single visit.
 *   ONE_TIME  one visit.
 *   WEEKS     1, 2 or 3 weeks, N visits per week.
 *   MONTHLY   a subscription: 4-week periods, N visits per week, renewed period by period until cancelled.
 *   SESSIONS  a set number of sessions on dates the patient picks (physiotherapy courses), at most N per week when given.
 * The visits themselves are always chosen from the clinician's real availability (the slot engine): this module only decides the window, how many visits,
 * the weekly cap, a suggestion from the free slots, and whether a selection is valid. Pure: no I/O.
 */
export const PLAN_KINDS = ["ONE_TIME", "WEEKS", "MONTHLY", "SESSIONS"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export const PERIOD_DAYS = 28; // one monthly-subscription period: 4 whole weeks, so "N visits per week" is exact every period
export const MAX_SESSIONS = 60;
const ONE_TIME_SEARCH_DAYS = 14; // how far ahead a one-time visit looks for a free slot
const SESSIONS_SEARCH_DAYS = 90;

export type VisitPlanSpec = {
  kind: PlanKind;
  /** YYYY-MM-DD, clinic-local: first day the plan may use. */
  startDate: string;
  /** WEEKS: 1 | 2 | 3. */
  weeks?: number;
  /** WEEKS and MONTHLY (required), SESSIONS (optional cap): 1..7. */
  visitsPerWeek?: number;
  /** SESSIONS: 1..60. */
  sessions?: number;
  /** Preferred ISO weekdays (1 = Monday .. 7 = Sunday) for suggestions; never a hard rule. */
  weekdays?: number[];
  /** Preferred clinic-local time "HH:mm" for suggestions. */
  timeOfDay?: string;
  /** The patient's choice for who serves the plan after a pause: the primary nurse or the nurse most recently assigned. Absent = primary if available, else the last assigned. */
  nursePin?: "PRIMARY" | "LAST";
  /** The nurse most recently assigned to the plan's future visits, remembered when the plan is paused. */
  lastNurseId?: string;
};

export class VisitPlanError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
const bad = (code: string, message: string) => new VisitPlanError(code, message);

export type PlanShape = {
  kind: PlanKind;
  /** Window [from, to) as clinic-local dates. */
  from: string;
  to: string;
  /** Visits the plan needs in this window (SESSIONS: the session count). */
  visitsWanted: number;
  /** At most this many visits in each 7-day block counted from `from` (null: no weekly cap). */
  perWeek: number | null;
  /** Period length for a subscription (null: the plan does not renew). */
  periodDays: number | null;
};

/** Validates a plan request and returns its shape. Throws VisitPlanError with a stable code. */
export function planShape(spec: VisitPlanSpec, zone: string): PlanShape {
  if (!spec || !(PLAN_KINDS as readonly string[]).includes(spec.kind)) throw bad("PLAN_KIND_INVALID", "Choose one visit, 1 to 3 weeks, a monthly subscription or a number of sessions");
  const start = DateTime.fromISO(spec.startDate ?? "", { zone }).startOf("day");
  if (!start.isValid) throw bad("PLAN_START_INVALID", "startDate must be YYYY-MM-DD");
  if (spec.timeOfDay !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(spec.timeOfDay)) throw bad("PLAN_TIME_INVALID", "timeOfDay must be HH:mm");
  if (spec.weekdays !== undefined && (!Array.isArray(spec.weekdays) || spec.weekdays.some((d) => !Number.isInteger(d) || d < 1 || d > 7))) throw bad("PLAN_WEEKDAYS_INVALID", "weekdays must be 1 (Monday) to 7 (Sunday)");
  const perWeek = (required: boolean) => {
    if (spec.visitsPerWeek === undefined || spec.visitsPerWeek === null) { if (required) throw bad("PLAN_PER_WEEK_REQUIRED", "Choose how many visits per week"); return null; }
    if (!Number.isInteger(spec.visitsPerWeek) || spec.visitsPerWeek < 1 || spec.visitsPerWeek > 7) throw bad("PLAN_PER_WEEK_INVALID", "Visits per week must be 1 to 7");
    return spec.visitsPerWeek;
  };
  const day = (n: number) => start.plus({ days: n }).toISODate()!;
  switch (spec.kind) {
    case "ONE_TIME":
      return { kind: "ONE_TIME", from: day(0), to: day(ONE_TIME_SEARCH_DAYS), visitsWanted: 1, perWeek: null, periodDays: null };
    case "WEEKS": {
      if (![1, 2, 3].includes(spec.weeks as number)) throw bad("PLAN_WEEKS_INVALID", "Choose 1, 2 or 3 weeks (longer care is a monthly subscription)");
      const pw = perWeek(true)!;
      return { kind: "WEEKS", from: day(0), to: day(spec.weeks! * 7), visitsWanted: spec.weeks! * pw, perWeek: pw, periodDays: null };
    }
    case "MONTHLY": {
      const pw = perWeek(true)!;
      return { kind: "MONTHLY", from: day(0), to: day(PERIOD_DAYS), visitsWanted: (PERIOD_DAYS / 7) * pw, perWeek: pw, periodDays: PERIOD_DAYS };
    }
    case "SESSIONS": {
      if (!Number.isInteger(spec.sessions) || spec.sessions! < 1 || spec.sessions! > MAX_SESSIONS) throw bad("PLAN_SESSIONS_INVALID", `Choose 1 to ${MAX_SESSIONS} sessions`);
      return { kind: "SESSIONS", from: day(0), to: day(SESSIONS_SEARCH_DAYS), visitsWanted: spec.sessions!, perWeek: perWeek(false), periodDays: null };
    }
  }
}

export type FreeSlot = { startsAt: string; endsAt: string };
export type DayAvailability = { date: string; slots: FreeSlot[] };

/** Groups free slots by clinic-local day inside the window (days without a free slot are listed with none, so a calendar can show them as full). */
export function availabilityByDay(shape: PlanShape, slots: FreeSlot[], zone: string, now: Date = new Date()): DayAvailability[] {
  const from = DateTime.fromISO(shape.from, { zone }), to = DateTime.fromISO(shape.to, { zone });
  const days = new Map<string, FreeSlot[]>();
  for (let d = from; d < to; d = d.plus({ days: 1 })) days.set(d.toISODate()!, []);
  for (const s of [...slots].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    if (Date.parse(s.startsAt) <= now.getTime()) continue;
    const key = DateTime.fromISO(s.startsAt, { zone }).toISODate()!;
    days.get(key)?.push({ startsAt: s.startsAt, endsAt: s.endsAt });
  }
  return [...days].map(([date, s]) => ({ date, slots: s }));
}

const block = (shape: PlanShape, iso: string, zone: string) => Math.floor(DateTime.fromISO(iso, { zone }).startOf("day").diff(DateTime.fromISO(shape.from, { zone }), "days").days / 7);

/**
 * A suggested selection from the free slots: per 7-day block up to the weekly cap, spread over different days (preferred weekdays first, then days furthest
 * from the visits already picked), each at the free time closest to the preferred time. Returns the picks and how many visits could not be placed.
 */
export function suggestVisits(shape: PlanShape, spec: Pick<VisitPlanSpec, "weekdays" | "timeOfDay">, days: DayAvailability[], zone: string): { picks: FreeSlot[]; shortfall: number } {
  const minutes = (iso: string) => { const t = DateTime.fromISO(iso, { zone }); return t.hour * 60 + t.minute; };
  const want = spec.timeOfDay ? Number(spec.timeOfDay.slice(0, 2)) * 60 + Number(spec.timeOfDay.slice(3)) : null;
  const bestOfDay = (d: DayAvailability) => (want === null ? d.slots[0]! : [...d.slots].sort((a, b) => Math.abs(minutes(a.startsAt) - want) - Math.abs(minutes(b.startsAt) - want))[0]!);
  const open = days.filter((d) => d.slots.length);
  const picks: FreeSlot[] = [];
  if (shape.perWeek === null) {
    // ONE_TIME / SESSIONS without a cap: earliest days first, one visit per day
    const pref = open.filter((d) => !spec.weekdays?.length || spec.weekdays.includes(DateTime.fromISO(d.date, { zone }).weekday));
    for (const d of [...pref, ...open.filter((x) => !pref.includes(x))]) { if (picks.length >= shape.visitsWanted) break; picks.push(bestOfDay(d)); }
    picks.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { picks, shortfall: shape.visitsWanted - picks.length };
  }
  const blocks = new Map<number, DayAvailability[]>();
  for (const d of open) { const b = block(shape, d.date, zone); blocks.set(b, [...(blocks.get(b) ?? []), d]); }
  const nBlocks = Math.ceil(DateTime.fromISO(shape.to, { zone }).diff(DateTime.fromISO(shape.from, { zone }), "days").days / 7);
  for (let b = 0; b < nBlocks && picks.length < shape.visitsWanted; b++) {
    const avail = [...(blocks.get(b) ?? [])];
    const chosen: DayAvailability[] = [];
    const quota = Math.min(shape.perWeek, shape.visitsWanted - picks.length);
    while (chosen.length < quota && avail.length) {
      const dayNo = (d: DayAvailability) => DateTime.fromISO(d.date, { zone }).ordinal + DateTime.fromISO(d.date, { zone }).year * 400;
      const score = (d: DayAvailability) => {
        const preferred = spec.weekdays?.length ? (spec.weekdays.includes(DateTime.fromISO(d.date, { zone }).weekday) ? 1000 : 0) : 0;
        // spread: the day furthest from the visits already chosen this week; ties (and the first pick) go to the earlier day
        const gap = chosen.length ? Math.min(...chosen.map((c) => Math.abs(dayNo(c) - dayNo(d)))) : 0;
        return preferred + gap * 10 - dayNo(d) / 1000;
      };
      avail.sort((a, c) => score(c) - score(a));
      chosen.push(avail.shift()!);
    }
    picks.push(...chosen.map(bestOfDay));
  }
  picks.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return { picks, shortfall: shape.visitsWanted - picks.length };
}

/** Checks a selection (what the patient or the front desk picked) against the plan: count, window, weekly cap, one visit per day. Throws VisitPlanError. */
export function checkSelection(shape: PlanShape, starts: string[], zone: string): void {
  if (!Array.isArray(starts) || starts.some((s) => typeof s !== "string" || Number.isNaN(Date.parse(s)))) throw bad("PLAN_SELECTION_INVALID", "Each selected visit needs a start time");
  if (starts.length !== shape.visitsWanted) throw bad("PLAN_SELECTION_COUNT", `Choose exactly ${shape.visitsWanted} visit${shape.visitsWanted === 1 ? "" : "s"} (chose ${starts.length})`);
  const from = DateTime.fromISO(shape.from, { zone }), to = DateTime.fromISO(shape.to, { zone });
  const days = new Set<string>(); const perBlock = new Map<number, number>();
  for (const s of starts) {
    const t = DateTime.fromISO(s, { zone });
    if (t < from || t >= to) throw bad("PLAN_SELECTION_OUTSIDE", "A selected visit is outside the plan dates");
    const key = t.toISODate()!; if (days.has(key)) throw bad("PLAN_SELECTION_SAME_DAY", "Only one visit per day can be booked in a plan"); days.add(key);
    const b = block(shape, s, zone); perBlock.set(b, (perBlock.get(b) ?? 0) + 1);
    if (shape.perWeek !== null && perBlock.get(b)! > shape.perWeek) throw bad("PLAN_SELECTION_PER_WEEK", `At most ${shape.perWeek} visit${shape.perWeek === 1 ? "" : "s"} per week`);
  }
}

/** The next subscription period: same weekly pattern, starting the day the current period ends. */
export function nextPeriod(spec: VisitPlanSpec, currentPeriodStart: string, zone: string): VisitPlanSpec {
  if (spec.kind !== "MONTHLY") throw bad("PLAN_NOT_SUBSCRIPTION", "Only a monthly subscription renews");
  return { ...spec, startDate: DateTime.fromISO(currentPeriodStart, { zone }).plus({ days: PERIOD_DAYS }).toISODate()! };
}

/** The weekdays and time a renewal keeps: those of the visits the patient had in the period that is ending. */
export function patternOf(starts: string[], zone: string): { weekdays: number[]; timeOfDay?: string } {
  if (!starts.length) return { weekdays: [] };
  const ts = starts.map((s) => DateTime.fromISO(s, { zone }));
  const counts = new Map<string, number>(); for (const t of ts) { const k = t.toFormat("HH:mm"); counts.set(k, (counts.get(k) ?? 0) + 1); }
  return { weekdays: [...new Set(ts.map((t) => t.weekday))].sort(), timeOfDay: [...counts].sort((a, b) => b[1] - a[1])[0]![0] };
}
