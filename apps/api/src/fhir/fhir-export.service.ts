import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { fetchPatientListClinicScopeIds } from "../common/clinic-scope";
import { hasAnyRoleInSet } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { FhirExportThrottle } from "./fhir-export-throttle";
import { toBundle, type EncounterRow } from "./fhir-r4.mapper";

/**
 * E12: read-only FHIR R4 export of one patient. ON by default since 26 Dec 2026 (founder order; FHIR_EXPORT_ENABLED=false is the kill switch, the endpoint then answers 404).
 * It enables the capability only: nothing is pushed anywhere. Reads only; every export is audited; role-gated, tenant-scoped and rate limited per user and organisation.
 * Same patient visibility as the patient registry (`fetchPatientListClinicScopeIds`, as in PatientsService.getById), clinical and administrative roles only.
 */
export const fhirExportEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => env.FHIR_EXPORT_ENABLED?.trim().toLowerCase() !== "false";
const ROLES: ReadonlySet<UserRole> = new Set([UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.PHYSICIAN]);
/** Encounters are read in bounded pages (createdAt asc, id asc; cursor on the unique id) and the export must cover ALL of them, not the first N. */
export const FHIR_ENCOUNTER_PAGE_SIZE = 500;
/** `encounterId: { in: [...] }` is chunked so a patient with very many encounters never builds an unbounded IN list. */
export const FHIR_ENCOUNTER_ID_CHUNK_SIZE = 500;
const chunk = <T>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

@Injectable()
export class FhirExportService {
  private readonly throttle: FhirExportThrottle;
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {
    this.throttle = new FhirExportThrottle(prisma);
  }

  async patientBundle(user: JwtUser, patientId: string) {
    const tenantId = user.tenantId;
    if (!tenantId) throw new ForbiddenException("Organisation context required");
    if (!hasAnyRoleInSet(user, ROLES)) throw new ForbiddenException("Not allowed to export clinical records");
    await this.throttle.admit(tenantId, user.userId);
    const patient = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId, deletedAt: null } });
    if (!patient) throw new NotFoundException("Patient not found");
    const scopeIds = await fetchPatientListClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIds !== null) {
      const homeOk = !!patient.homeBranchId && scopeIds.includes(patient.homeBranchId);
      const visitOk = homeOk || (scopeIds.length > 0 && !!(await this.prisma.encounter.findFirst({ where: { tenantId, patientId, clinicId: { in: scopeIds } }, select: { id: true } })));
      if (!visitOk) throw new NotFoundException("Patient not found");
    }
    // The export must be complete: page through every FINALIZED/AMENDED encounter instead of silently truncating at 1000.
    const encounters: EncounterRow[] = [];
    let cursorId: string | undefined;
    for (;;) {
      const page = await this.prisma.encounter.findMany({
        where: { tenantId, patientId, status: { in: ["FINALIZED", "AMENDED"] } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: FHIR_ENCOUNTER_PAGE_SIZE,
        ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
      });
      encounters.push(...page);
      if (page.length < FHIR_ENCOUNTER_PAGE_SIZE) break;
      cursorId = page[page.length - 1]!.id;
    }
    const ids = encounters.map((e) => e.id);
    const idChunks = chunk(ids, FHIR_ENCOUNTER_ID_CHUNK_SIZE);
    const [allergies, diagnosisPages, medicationPages] = await Promise.all([
      this.prisma.patientAllergy.findMany({ where: { tenantId, patientId } }),
      Promise.all(idChunks.map((chunkIds) => this.prisma.diagnosis.findMany({ where: { tenantId, encounterId: { in: chunkIds } } }))),
      Promise.all(idChunks.map((chunkIds) => this.prisma.encounterMedication.findMany({ where: { tenantId, encounterId: { in: chunkIds } } }))),
    ]);
    const diagnoses = diagnosisPages.flat();
    const medications = medicationPages.flat();
    const bundle = toBundle({ patient, allergies, encounters, diagnoses, medications });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "FHIR_EXPORT", resource: "Patient", resourceId: patientId, metadata: { resources: bundle.total } });
    return bundle;
  }
}
