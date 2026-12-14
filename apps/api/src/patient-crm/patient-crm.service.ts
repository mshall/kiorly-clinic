import { ForbiddenException, Injectable } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { aggregateSegments, type SegmentPatientFacts } from "./segment.core";

const CRM_READERS: UserRole[] = [
  UserRole.GROUP_ADMIN,
  UserRole.GROUP_SUPERVISOR,
  UserRole.CLINIC_ADMIN,
  UserRole.BRANCH_MANAGER,
];

/** Tenant-scoped lifecycle segments for CRM planning (counts only; no patient names). */
@Injectable()
export class PatientCrmService {
  constructor(private readonly prisma: PrismaService) {}

  async segmentSummary(tenantId: string, user?: JwtUser, now = new Date()) {
    if (user && !hasAnyRole(user, CRM_READERS) && !user.isTenantOwner) {
      throw new ForbiddenException("Not allowed to view patient CRM segments");
    }
    const patients = await this.prisma.patient.findMany({
      where: { tenantId, deletedAt: null, isSample: false },
      select: { id: true, createdAt: true, acquisitionChannel: true },
    });
    if (patients.length === 0) return { segments: [], total: 0, asOf: now.toISOString() };

    const visitAgg = await this.prisma.appointment.groupBy({
      by: ["patientId"],
      where: { tenantId, status: "COMPLETED", patientId: { in: patients.map((p) => p.id) } },
      _max: { startsAt: true },
      _count: { _all: true },
    });
    const byPatient = new Map(visitAgg.map((r) => [r.patientId, { last: r._max.startsAt, count: r._count._all }]));

    const facts: SegmentPatientFacts[] = patients.map((p) => {
      const v = byPatient.get(p.id);
      return {
        patientId: p.id,
        registeredAt: p.createdAt,
        acquisitionChannel: p.acquisitionChannel,
        lastCompletedVisitAt: v?.last ?? null,
        completedVisitCount: v?.count ?? 0,
        now,
      };
    });
    const { segments, total } = aggregateSegments(facts, now);
    return {
      segments,
      total,
      asOf: now.toISOString(),
      note: "Operational lifecycle and acquisition channel only; excludes clinical content. Outreach requires per-patient messaging consent.",
    };
  }
}