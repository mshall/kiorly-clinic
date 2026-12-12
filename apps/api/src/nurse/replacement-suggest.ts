import { workforcePlan, credentialExpiry } from "@kiorly/engines";

/**
 * V5 Part 9 §90 and §92. Thin adapter from Clinic facts to the shared `workforcePlan.replacement` engine (V5.1, @kiorly/engines 0.24.0).
 * The ranking itself lives in the engine; this file only translates Clinic data and applies the two constraints the engine has no input for
 * (an existing booking that overlaps, and a patient gender restriction) by excluding those people before the engine runs. It proposes only;
 * a coordinator accepts, and the existing assignment path still applies its own checks.
 *
 * A missing credential record never makes someone eligible: with no VERIFIED, in-date credential the engine excludes them.
 */

export type ClinicStaff = {
  id: string;
  orgRef: string;
  /** e.g. "nurse", "wound_care". */
  qualifications: readonly string[];
  /** From ProfessionalRegistration: one entry per registration. `expiresOn` is a calendar date (YYYY-MM-DD) or absent for no expiry. */
  credentials: ReadonlyArray<{ id: string; kind: credentialExpiry.CredentialKind; status: credentialExpiry.CredentialStatus; number: string; expiresOn?: string }>;
  maxWeeklyMinutes: number;
  assignedMinutesThisWeek?: number;
  /** Working windows for the visit day, minutes from midnight in the clinic's timezone. */
  availability: ReadonlyArray<{ day: string; fromMin: number; toMin: number }>;
  leaveDays?: readonly string[];
  region?: string;
  gender?: "M" | "F" | null;
  /** Other bookings that day as half-open [startMin, endMin) minute intervals. */
  busy?: ReadonlyArray<{ day: string; startMin: number; endMin: number }>;
};

export type ClinicVisitNeed = {
  visitId: string;
  orgRef: string;
  day: string;
  startMin: number;
  endMin: number;
  requiredQualification: string;
  requiredCredentialKinds: readonly string[];
  absentStaffId: string;
  region?: string;
  usualStaffId?: string;
  requiredGender?: "M" | "F" | null;
};

export type ReplacementSuggestion = {
  status: workforcePlan.AssignmentResult["status"];
  candidates: workforcePlan.Candidate[];
  excluded: Array<{ staffId: string; reason: string }>;
  /** True when nobody safe is available: keep the visit visibly uncovered and escalate to a person. */
  escalate: boolean;
  autoAssign: false;
};

export function suggestReplacement(need: ClinicVisitNeed, staff: readonly ClinicStaff[]): ReplacementSuggestion {
  const pre: Array<{ staffId: string; reason: string }> = [];
  const pass: workforcePlan.StaffMember[] = [];
  for (const s of staff) {
    if (need.requiredGender && s.gender !== need.requiredGender) { pre.push({ staffId: s.id, reason: "gender restriction on this visit" }); continue; }
    if (s.busy?.some((b) => b.day === need.day && b.startMin < need.endMin && need.startMin < b.endMin)) { pre.push({ staffId: s.id, reason: "has another booking at that time" }); continue; }
    pass.push({
      id: s.id,
      orgRef: s.orgRef,
      qualifications: s.qualifications,
      credentials: s.credentials.map((c) => ({ credentialId: c.id, orgRef: s.orgRef, staffRef: s.id, kind: c.kind, issuer: "register", number: c.number, status: c.status, ...(c.expiresOn ? { expiresOn: c.expiresOn } : {}) })),
      maxWeeklyMinutes: s.maxWeeklyMinutes,
      availability: s.availability,
      ...(s.leaveDays ? { leaveDays: s.leaveDays } : {}),
      ...(s.assignedMinutesThisWeek !== undefined ? { assignedMinutesThisWeek: s.assignedMinutesThisWeek } : {}),
      ...(s.region ? { region: s.region } : {}),
    });
  }
  const task: workforcePlan.Task = {
    id: need.visitId,
    orgRef: need.orgRef,
    day: need.day,
    startMin: need.startMin,
    endMin: need.endMin,
    requiredQualification: need.requiredQualification,
    requiredCredentialKinds: need.requiredCredentialKinds,
    ...(need.region ? { region: need.region } : {}),
    ...(need.usualStaffId ? { continuityStaffId: need.usualStaffId } : {}),
  };
  const r = workforcePlan.replacement(task, need.absentStaffId, pass);
  return { status: r.status, candidates: r.candidates, excluded: [...pre, ...r.excluded], escalate: r.escalate, autoAssign: false };
}
