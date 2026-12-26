import { ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { hasShiftOverlap } from "./nursing-owner-reads.contract";

/**
 * A private-duty shift is a hard constraint on the clinician's time (V4.3 §66): booking a visit over one is refused, with no double-book override.
 * Shift booking and home-visit assignment already check the other direction under the same `appt-book` advisory lock; call this under that lock.
 */
export async function assertNoShiftOverlap(tx: Prisma.TransactionClient, tenantId: string, clinicianId: string, start: Date, end: Date): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`appt-book:${tenantId}:${clinicianId}`}))`;
  if (await hasShiftOverlap(tx, tenantId, clinicianId, start, end)) throw new ConflictException({ code: "CLINICIAN_BUSY", message: "The clinician has a private-duty shift at this time" });
}
