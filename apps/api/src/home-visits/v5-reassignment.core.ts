/**
 * V5 P1 nursing reassignment (flags OFF, synthetic). Mirrors HomeVisitService.assign rules without I/O:
 * only REQUESTED/CONFIRMED visits move; ON_MY_WAY is sticky; a busy nurse is refused; a stale device
 * cannot overwrite a newer assignment; family sees only authorized fields.
 */

export const REASSIGNABLE_STATES = ["REQUESTED", "CONFIRMED"] as const;
export type VisitState = (typeof REASSIGNABLE_STATES)[number] | "ON_MY_WAY" | "ARRIVED" | "FINISHED" | "CANCELLED";

export interface SyntheticHomeVisit {
  id: string;
  state: VisitState;
  clinicianId: string | null;
  assignedById: string | null;
  assignmentVersion: number;
  plannedStartsAt: Date;
  plannedEndsAt: Date;
  patientRef: string;
}

export interface BusyWindow {
  clinicianId: string;
  startsAt: Date;
  endsAt: Date;
}

export function canReassign(visit: SyntheticHomeVisit): { ok: true } | { ok: false; code: "HOME_VISIT_NOT_REASSIGNABLE" } {
  if (!(REASSIGNABLE_STATES as readonly string[]).includes(visit.state)) {
    return { ok: false, code: "HOME_VISIT_NOT_REASSIGNABLE" };
  }
  return { ok: true };
}

export function overlaps(a: { startsAt: Date; endsAt: Date }, b: { startsAt: Date; endsAt: Date }): boolean {
  return a.startsAt.getTime() < b.endsAt.getTime() && a.endsAt.getTime() > b.startsAt.getTime();
}

export function reassignVisit(
  visit: SyntheticHomeVisit,
  toClinicianId: string,
  dispatcherId: string,
  busy: readonly BusyWindow[],
): { ok: true; visit: SyntheticHomeVisit } | { ok: false; code: "HOME_VISIT_NOT_REASSIGNABLE" | "CLINICIAN_BUSY" } {
  const gate = canReassign(visit);
  if (!gate.ok) return gate;
  const clash = busy.some(
    (w) => w.clinicianId === toClinicianId && overlaps(w, { startsAt: visit.plannedStartsAt, endsAt: visit.plannedEndsAt }),
  );
  if (clash) return { ok: false, code: "CLINICIAN_BUSY" };
  return {
    ok: true,
    visit: {
      ...visit,
      clinicianId: toClinicianId,
      assignedById: dispatcherId,
      assignmentVersion: visit.assignmentVersion + 1,
    },
  };
}

/** Offline queue replay: a stale "on my way" for the previous nurse is dropped after reassignment. */
export function applyDeviceSync(
  visit: SyntheticHomeVisit,
  event: { kind: "ON_MY_WAY"; clinicianId: string; knownAssignmentVersion: number },
): { applied: boolean; visit: SyntheticHomeVisit; code?: "STALE_ASSIGNMENT" } {
  if (event.knownAssignmentVersion !== visit.assignmentVersion || event.clinicianId !== visit.clinicianId) {
    return { applied: false, visit, code: "STALE_ASSIGNMENT" };
  }
  if (visit.state !== "CONFIRMED" && visit.state !== "REQUESTED") {
    return { applied: false, visit };
  }
  return { applied: true, visit: { ...visit, state: "ON_MY_WAY" } };
}

export function familyUpdate(visit: SyntheticHomeVisit, authorized: boolean): { nurseFirstName?: string; status: string } | { withheld: true } {
  if (!authorized) return { withheld: true };
  return { status: visit.state, nurseFirstName: "Nour" };
}
