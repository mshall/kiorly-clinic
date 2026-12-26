import type { Prisma } from "@prisma/client";

/**
 * V21 owner reads (W640). The Nursing module owns `ShiftBooking`, `CarePlan` and `CarePlanVisit`. Business code that needs a fact about them calls one of these
 * typed functions instead of holding a Prisma delegate of an owned table, so that after the split each function becomes a port (HTTP adapter, typed 503) with the same signature.
 * Behaviour is identical to the inline queries they replace.
 */
type ShiftDb = Pick<Prisma.TransactionClient, "shiftBooking">;
type PlanVisitDb = Pick<Prisma.TransactionClient, "carePlanVisit">;
type PlanDb = Pick<Prisma.TransactionClient, "carePlan">;

/** True when the clinician has a private-duty shift (BOOKED or IN_PROGRESS) overlapping the half-open window [start, end). */
export async function hasShiftOverlap(db: ShiftDb, tenantId: string, clinicianId: string, start: Date, end: Date): Promise<boolean> {
  const shift = await db.shiftBooking.findFirst({ where: { tenantId, nurseId: clinicianId, status: { in: ["BOOKED", "IN_PROGRESS"] }, startsAt: { lt: end }, endsAt: { gt: start } }, select: { id: true } });
  return Boolean(shift);
}

/** The position of the visit in its care plan (1 = first), or null when the appointment is not a care-plan visit. BR55 uses it: only sequence 1 is commissionable. */
export async function carePlanSequenceOf(db: PlanVisitDb, appointmentId: string): Promise<number | null> {
  const row = await db.carePlanVisit.findUnique({ where: { appointmentId }, select: { sequence: true } });
  return row ? row.sequence : null;
}

/** The patient a care plan belongs to (for the Health Passport release adapter), or null when the plan is not in the tenant. */
export async function carePlanSubjectOf(db: PlanDb, tenantId: string, carePlanId: string): Promise<{ patientId: string } | null> {
  return db.carePlan.findFirst({ where: { id: carePlanId, tenantId }, select: { patientId: true } });
}
