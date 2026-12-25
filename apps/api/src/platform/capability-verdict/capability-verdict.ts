/**
 * Capability verdicts (G01 lane L18, S32). A capability has four SEPARATE verdicts, in this order: engineering ready, AWS TEST verified, controlled pilot eligible,
 * commercial launch proven. Each is true only from its own complete evidence record (who, when as an ISO-8601 instant with a zone, evidence reference), and only when
 * every earlier verdict is also true. A green engineering result therefore never implies pilot eligibility or a proven launch. Pure and read-only: it records nothing,
 * reads no clock (the caller passes `asOf`), and is not a launch gate (gate G01-G20 handling stays in launch-gates and with the founder).
 */
import { recordedInstantMs } from "../field-programme/programme-clock";

export const VERDICT_ORDER = ["ENGINEERING_READY", "AWS_TEST_VERIFIED", "CONTROLLED_PILOT_ELIGIBLE", "COMMERCIAL_LAUNCH_PROVEN"] as const;
export type Verdict = (typeof VERDICT_ORDER)[number];
export type Evidence = { recordedBy: string; recordedAtUtc: string; evidenceRef: string };
export type VerdictEvidence = Partial<Record<Verdict, Evidence>>;

const nonEmpty = (s: unknown): s is string => typeof s === "string" && s.trim() !== "";
function complete(e: Evidence | undefined, asOf?: Date): boolean {
  if (!e || !nonEmpty(e.recordedBy) || !nonEmpty(e.evidenceRef)) return false;
  const at = recordedInstantMs(e.recordedAtUtc);
  return at !== null && (asOf === undefined || at <= asOf.getTime());
}

/** Derived verdicts: a level is true only if its own record is complete and every earlier level is true. */
export function deriveVerdicts(evidence: VerdictEvidence, asOf?: Date): Record<Verdict, boolean> {
  const out = {} as Record<Verdict, boolean>;
  let lower = true;
  for (const v of VERDICT_ORDER) { lower = lower && complete(evidence[v], asOf); out[v] = lower; }
  return out;
}

/** One violation per claimed verdict that the evidence does not support (or that is not a verdict name). Empty = every claim is honest. */
export function auditVerdictClaims(claims: readonly string[], evidence: VerdictEvidence, asOf?: Date): string[] {
  const derived = deriveVerdicts(evidence, asOf);
  return claims.flatMap((c) => !(VERDICT_ORDER as readonly string[]).includes(c) ? [`${c}: not a capability verdict`] : derived[c as Verdict] ? [] : [`${c}: claimed without its own complete evidence record (and every earlier verdict)`]);
}

export type CountClaim = { target: number; claimedAchieved: boolean; measured?: number; evidence?: Evidence };
/** A target count (for example 100 paying customers, 300 active institutions) is presented as achieved only with a measured count at or above it and an evidence record. */
export function auditCountClaim(c: CountClaim, asOf?: Date): string[] {
  if (!Number.isInteger(c.target) || c.target <= 0) return ["target must be a positive integer"];
  if (!c.claimedAchieved) return [];
  if (typeof c.measured !== "number" || !Number.isInteger(c.measured) || c.measured < 0) return [`target ${c.target}: claimed achieved without a measured whole-number count`];
  if (c.measured < c.target) return [`target ${c.target}: measured ${c.measured} is below the target`];
  if (!complete(c.evidence, asOf)) return [`target ${c.target}: claimed achieved without a complete evidence record`];
  return [];
}
