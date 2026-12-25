/**
 * 90-day validation programme clock rules (G01 field-programme lane). Pure functions, no I/O, no clock reads: the caller passes the observation instant.
 *  - A calendar window is a planning window. Time passing never approves anything: the strongest state time alone can reach is ELAPSED_AWAITING_REVIEW.
 *    APPROVED needs a complete, recorded decision (who, when, evidence reference) made inside the window's life. Nothing here records a decision.
 *  - Elapsed time is never invented: it is computed only from a recorded start timestamp and an explicit as-of instant. No recorded start means NOT_OBSERVED.
 *  - A cohort member observed for N days cannot supply a longer-horizon observation (a day-31 starter has 60 days on day 90, not 90).
 * Synthetic data only: nothing here reads a tenant, a customer or a message.
 */
export type ValidationWindow = { id: string; startsAtUtc: string; plannedDays: number };
export type WindowDecision = { outcome: "APPROVED" | "REJECTED"; decidedBy: string; decidedAtUtc: string; evidenceRef: string };
export type WindowState = "NOT_STARTED" | "OPEN" | "ELAPSED_AWAITING_REVIEW" | "APPROVED" | "REJECTED";

const DAY_MS = 86_400_000;
/** A recorded instant is ISO-8601 with an explicit zone (Z or an offset), or a plain calendar date (midnight UTC). Anything else is NOT a recorded timestamp:
 *  the platform date parser would turn "5", "Jan 5" or a zone-less time into an invented, machine-dependent instant. A calendar date that does not exist is refused. */
const ISO_INSTANT = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2}))?$/;
export const recordedInstantMs = (iso: unknown): number | null => {
  if (typeof iso !== "string") return null;
  const m = ISO_INSTANT.exec(iso);
  if (!m) return null;
  const [y, mo, d, h = 0, mi = 0, se = 0] = m.slice(1).map((x) => (x === undefined ? 0 : Number(x)));
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || se > 59) return null;
  if (d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
};
const nonEmpty = (s: unknown): s is string => typeof s === "string" && s.trim() !== "";

export function windowState(win: ValidationWindow, decision: WindowDecision | null | undefined, asOf: Date): WindowState {
  const start = recordedInstantMs(win.startsAtUtc);
  if (start === null || !Number.isInteger(win.plannedDays) || win.plannedDays <= 0) throw new Error(`window ${win.id}: start or plannedDays is not a recorded value`);
  const now = asOf.getTime();
  if (now < start) return "NOT_STARTED";
  const decided = recordedInstantMs(decision?.decidedAtUtc);
  if (decision && nonEmpty(decision.decidedBy) && nonEmpty(decision.evidenceRef) && decided !== null && decided >= start && decided <= now) {
    if (decision.outcome === "APPROVED" || decision.outcome === "REJECTED") return decision.outcome;
  }
  return now >= start + win.plannedDays * DAY_MS ? "ELAPSED_AWAITING_REVIEW" : "OPEN";
}

/** Whole days observed, or null when no start was recorded or the start is after the as-of instant (never a guess, never negative). */
export function observedDays(startedAtUtc: string | null | undefined, asOf: Date): number | null {
  const start = recordedInstantMs(startedAtUtc);
  if (start === null || start > asOf.getTime()) return null;
  return Math.floor((asOf.getTime() - start) / DAY_MS);
}

export type CohortMaturity = { observedDays: number | null; horizonDays: number; horizonReached: boolean; remainingDays: number | null };
/** Can this member supply an observation at `horizonDays` (for example retention at 90)? Only when that many days were actually observed. */
export function cohortMaturity(startedAtUtc: string | null | undefined, horizonDays: number, asOf: Date): CohortMaturity {
  const d = observedDays(startedAtUtc, asOf);
  return { observedDays: d, horizonDays, horizonReached: d !== null && d >= horizonDays, remainingDays: d === null ? null : Math.max(0, horizonDays - d) };
}

export type ObservationRecord = { startedAtUtc?: string | null; asOfUtc?: string | null; elapsedDays?: number | null; observedDays?: number | null };
/** A stored evidence record may state elapsed time only if its own start and as-of timestamps reproduce it exactly. Returns the problems found. */
export function validateObservationRecord(rec: ObservationRecord): string[] {
  const claimed = rec.elapsedDays ?? rec.observedDays;
  if (claimed === undefined || claimed === null) return [];
  const calc = observedDays(rec.startedAtUtc, new Date(recordedInstantMs(rec.asOfUtc) ?? Number.NaN));
  if (calc === null) return ["elapsed time stated without a recorded start and as-of timestamp"];
  return calc === claimed ? [] : [`stated ${claimed} days but the timestamps give ${calc}`];
}
