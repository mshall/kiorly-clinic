/**
 * Patient CRM lifecycle (V6 scaffolding): operational visit cadence only — never diagnosis, results, or prescriptions.
 * Used for privacy-safe segmentation with acquisition channel; marketing outreach still requires MessagingConsent.
 */

const DAY = 86_400_000;

export type PatientLifecycleStage = "NEW" | "ACTIVE" | "LAPSED" | "REACTIVATION_CANDIDATE";

export type LifecycleInput = {
  registeredAt: Date;
  lastCompletedVisitAt: Date | null;
  completedVisitCount: number;
  now: Date;
  /** Days without a completed visit before LAPSED (default 180). */
  lapsedAfterDays?: number;
  /** Days since registration while below visit threshold for NEW (default 90). */
  newWithinDays?: number;
  newMaxVisits?: number;
};

export function classifyLifecycle(i: LifecycleInput): PatientLifecycleStage {
  const lapsedMs = (i.lapsedAfterDays ?? 180) * DAY;
  const newMs = (i.newWithinDays ?? 90) * DAY;
  const newMax = i.newMaxVisits ?? 1;
  const last = i.lastCompletedVisitAt?.getTime() ?? null;
  const reg = i.registeredAt.getTime();
  const now = i.now.getTime();
  if (i.completedVisitCount <= newMax && now - reg <= newMs) return "NEW";
  if (last !== null && now - last <= lapsedMs) return "ACTIVE";
  if (i.completedVisitCount >= 2) return "REACTIVATION_CANDIDATE";
  return "LAPSED";
}

export function daysSinceLastVisit(last: Date | null, now: Date): number | null {
  if (!last) return null;
  return Math.floor((now.getTime() - last.getTime()) / DAY);
}