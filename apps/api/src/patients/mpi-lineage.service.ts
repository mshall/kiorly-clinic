import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaService } from "../prisma/prisma.service";
import type { Prisma } from "@prisma/client";
import { mpiClinicalMoveCountsFromJson, type MpiClinicalMoveCounts } from "./mpi-clinical-move-counts";
import { mpiUnmergeEligibility } from "./mpi-unmerge.core";

type Tx = Prisma.TransactionClient;

@Injectable()
export class MpiLineageService {
  constructor(private readonly prisma: PrismaService) {}

  async countClinicalRows(tx: Tx, tenantId: string, patientId: string): Promise<MpiClinicalMoveCounts> {
    const [encounters, appointments, operations, documents, invoices] = await Promise.all([
      tx.encounter.count({ where: { tenantId, patientId } }),
      tx.appointment.count({ where: { tenantId, patientId } }),
      tx.operation.count({ where: { tenantId, patientId } }),
      tx.patientDocument.count({ where: { tenantId, patientId } }),
      tx.invoice.count({ where: { tenantId, patientId } }),
    ]);
    return { encounters, appointments, operations, documents, invoices };
  }

  async recordMerge(tx: Tx, input: { tenantId: string; survivorPatientId: string; mergedPatientId: string; mergedMrn: string; mergeAuditId: string; clinicalMoveCounts: MpiClinicalMoveCounts }) {
    await tx.patientMergeLineage.create({
      data: { ...input, clinicalMoveCounts: input.clinicalMoveCounts as Prisma.InputJsonValue },
    });
  }

  async resolvePatientId(tenantId: string, patientId: string) {
    const active = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId }, select: { id: true, deletedAt: true } });
    if (!active) throw new NotFoundException("Patient not found");
    if (!active.deletedAt) return { patientId: active.id, historical: false };
    const lineage = await this.prisma.patientMergeLineage.findFirst({
      where: { tenantId, mergedPatientId: patientId, unmergedAt: null },
      select: { survivorPatientId: true, mergedMrn: true },
    });
    if (!lineage) return { patientId: active.id, historical: true };
    return { patientId: lineage.survivorPatientId, historical: true, mergedMrn: lineage.mergedMrn };
  }

  async listHistoricalIds(tenantId: string, survivorPatientId: string) {
    const rows = await this.prisma.patientMergeLineage.findMany({
      where: { tenantId, survivorPatientId, unmergedAt: null },
      orderBy: { mergedAt: "desc" },
      select: { id: true, mergedPatientId: true, mergedMrn: true, mergeAuditId: true, mergedAt: true, clinicalMoveCounts: true },
    });
    return rows.map((r) => ({
      lineageId: r.id,
      mergedPatientId: r.mergedPatientId,
      mergedMrn: r.mergedMrn,
      mergeAuditId: r.mergeAuditId,
      mergedAt: r.mergedAt.toISOString(),
      clinicalMoveCounts: mpiClinicalMoveCountsFromJson(r.clinicalMoveCounts),
    }));
  }

  async controlledUnmerge(tenantId: string, user: JwtUser, lineageId: string) {
    const lineage = await this.prisma.patientMergeLineage.findFirst({ where: { id: lineageId, tenantId } });
    if (!lineage) throw new NotFoundException("Merge lineage not found");
    const gate = mpiUnmergeEligibility(mpiClinicalMoveCountsFromJson(lineage.clinicalMoveCounts), lineage.unmergedAt);
    if (!gate.eligible) throw new ConflictException({ message: "This merge cannot be undone automatically", code: gate.code ?? "UNMERGE_BLOCKED" });
    const merged = await this.prisma.patient.findFirst({ where: { id: lineage.mergedPatientId, tenantId } });
    if (!merged?.deletedAt) throw new ConflictException({ message: "Merged chart is not in retired state", code: "MERGED_CHART_ACTIVE" });
    const restoredPhone = merged.phone.startsWith("merged-") ? merged.phone.replace(/^merged-[^-]+-/, "") : merged.phone.replace(/^merged-pending-[^-]+-/, "");
    const unmergeAuditId = await this.prisma.$transaction(async (tx) => {
      await tx.patient.update({ where: { id: lineage.mergedPatientId }, data: { deletedAt: null, phone: restoredPhone } });
      const audit = await tx.auditLog.create({
        data: { tenantId, actorId: user.userId, action: "patient.unmerge", resource: "Patient", resourceId: lineage.survivorPatientId, patientId: lineage.survivorPatientId, metadata: { lineageId: lineage.id, restoredPatientId: lineage.mergedPatientId, mergeAuditId: lineage.mergeAuditId } },
      });
      await tx.patientMergeLineage.update({ where: { id: lineage.id }, data: { unmergedAt: new Date(), unmergeAuditId: audit.id } });
      return audit.id;
    });
    return { ok: true, survivorPatientId: lineage.survivorPatientId, restoredPatientId: lineage.mergedPatientId, unmergeAuditId };
  }
}
