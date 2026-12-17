import { NotFoundException } from "@nestjs/common";
import type { JwtUser } from "../auth/jwt-user";
import { fetchPatientListClinicScopeIds } from "../common/clinic-scope";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * Clinic visibility for a patient row that has already been loaded: the same rule as
 * `PatientsService.getById` — a clinic-scoped caller (clinic admin, branch manager, or a
 * physician's clinic network) sees the patient only when the home branch or one of the
 * patient's encounters is in their scope. Out-of-scope patients are reported as not found
 * so their existence is not disclosed. Returns without a scope restriction when the caller
 * has full-tenant visibility (`fetchPatientListClinicScopeIds` returns null).
 */
export async function assertPatientInClinicScope(
  prisma: PrismaService,
  tenantId: string,
  patient: { id: string; homeBranchId: string | null },
  user: JwtUser,
): Promise<void> {
  const scopeIds = await fetchPatientListClinicScopeIds(prisma, tenantId, user);
  if (scopeIds === null) return;
  if (!scopeIds.length) throw new NotFoundException("Patient not found");
  const homeOk = patient.homeBranchId && scopeIds.includes(patient.homeBranchId);
  if (homeOk) return;
  const visitOk = await prisma.encounter.findFirst({
    where: { tenantId, patientId: patient.id, clinicId: { in: scopeIds } },
    select: { id: true },
  });
  if (!visitOk) throw new NotFoundException("Patient not found");
}

/**
 * Load a non-deleted patient in the tenant and enforce the same clinic visibility as
 * `PatientsService.getById`. Throws NotFound for unknown, deleted, or out-of-scope patients.
 */
export async function assertPatientVisibleToUser(
  prisma: PrismaService,
  tenantId: string,
  patientId: string,
  user: JwtUser,
): Promise<void> {
  const row = await prisma.patient.findFirst({
    where: { id: patientId, tenantId, deletedAt: null },
    select: { id: true, homeBranchId: true },
  });
  if (!row) throw new NotFoundException("Patient not found");
  await assertPatientInClinicScope(prisma, tenantId, row, user);
}
