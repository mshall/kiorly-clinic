import { EncounterStatus, type Prisma } from "@prisma/client";

/**
 * S05-R018: when the front desk hands a booked or checked-in visit to another clinician, the open (DRAFT) note moves with it, in the same transaction
 * as the appointment change, so one visit never names two clinicians (the new clinician can sign it, the ledger attributes it to them).
 * Signed (FINALIZED) and reopened (AMENDED) notes stay with the clinician who signed them. One audit row records who handed over from whom to whom.
 * Returns the number of notes moved.
 */
export async function handOverDraftEncounters(
  tx: Prisma.TransactionClient,
  args: { tenantId: string; appointmentId: string; fromClinicianId: string; toClinicianId: string; actorId: string | null },
): Promise<number> {
  if (args.fromClinicianId === args.toClinicianId) return 0;
  const drafts = await tx.encounter.findMany({
    where: { tenantId: args.tenantId, appointmentId: args.appointmentId, status: EncounterStatus.DRAFT },
    select: { id: true },
  });
  if (!drafts.length) return 0;
  await tx.encounter.updateMany({
    where: { tenantId: args.tenantId, id: { in: drafts.map((d) => d.id) }, status: EncounterStatus.DRAFT },
    data: { clinicianId: args.toClinicianId },
  });
  for (const d of drafts) {
    await tx.auditLog.create({
      data: {
        tenantId: args.tenantId,
        actorId: args.actorId,
        action: "ENCOUNTER_CLINICIAN_HANDOVER",
        resource: "Encounter",
        resourceId: d.id,
        metadata: { appointmentId: args.appointmentId, fromClinicianId: args.fromClinicianId, toClinicianId: args.toClinicianId },
      },
    });
  }
  return drafts.length;
}
