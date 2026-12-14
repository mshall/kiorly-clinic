import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Patient360Service } from "../patients/patient-360.service";
import { MpiLineageService } from "../patients/mpi-lineage.service";
import { mpiReviewQueueSummary, type MpiReviewQueueItem } from "./mpi-review-queue.core";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { ENTERPRISE_MPI_FLAG } from "./enterprise-mpi.constants";
import type { JwtUser } from "../auth/jwt-user";

@Injectable()
export class EnterpriseMpiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly patient360: Patient360Service,
    private readonly lineage: MpiLineageService,
    private readonly flags: FeatureFlagsService,
  ) {}

  async status(user: JwtUser) {
    const tenantId = user.tenantId ?? "";
    const enabled = tenantId ? await this.flags.isEnabled(tenantId, ENTERPRISE_MPI_FLAG) : false;
    return { flag: ENTERPRISE_MPI_FLAG, enabled };
  }

  async reviewQueue(tenantId: string) {
    const items: MpiReviewQueueItem[] = [];
    const duplicates = await this.patient360.listDoubleLinkedPatients(tenantId);
    for (const c of duplicates.clusters) {
      items.push({ kind: "DUPLICATE_CLUSTER", reason: c.reason, matchKey: c.matchKey, patientIds: c.patients.map((p) => p.id), safeToAutoMerge: c.safeToAutoMerge, priority: c.safeToAutoMerge ? "MEDIUM" : "HIGH" });
    }
    const importPending = await this.prisma.importRowOutcome.groupBy({ by: ["jobId"], where: { tenantId, status: "PENDING_REVIEW" }, _count: { _all: true } });
    if (importPending.length) {
      items.push({ kind: "IMPORT_REVIEW", pendingRows: importPending.reduce((n, g) => n + g._count._all, 0), jobIds: importPending.map((g) => g.jobId), priority: "MEDIUM" });
    }
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const flagged = await this.prisma.auditLog.findMany({
      where: { tenantId, action: "PATIENT_DUPLICATE_REVIEW_FLAGGED", createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, resourceId: true, action: true, createdAt: true },
    });
    for (const row of flagged) {
      items.push({ kind: "INTAKE_FLAGGED", auditId: row.id, resourceId: row.resourceId ?? "", action: row.action, createdAt: row.createdAt.toISOString(), priority: "LOW" });
    }
    return { items, summary: mpiReviewQueueSummary(items) };
  }

  resolveHistoricalId(tenantId: string, patientId: string) {
    return this.lineage.resolvePatientId(tenantId, patientId);
  }

  listHistoricalIds(tenantId: string, survivorPatientId: string) {
    return this.lineage.listHistoricalIds(tenantId, survivorPatientId);
  }

  controlledUnmerge(tenantId: string, user: JwtUser, lineageId: string) {
    return this.lineage.controlledUnmerge(tenantId, user, lineageId);
  }
}
