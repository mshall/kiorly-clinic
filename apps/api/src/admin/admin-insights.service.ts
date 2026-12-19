import { Injectable } from "@nestjs/common";
import { Prisma, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { parseInsightsRange, resolveStaffPerformanceRange } from "../common/insights-range";
import { PrismaService } from "../prisma/prisma.service";
import { reportingZone } from "../common/reporting-range";

const MAX_STAFF_ROWS = 500;

@Injectable()
export class AdminInsightsService {
  constructor(private readonly prisma: PrismaService) {}

  private async auditActivitySeries(
    tenantId: string,
    from: Date,
    to: Date,
    scopeClinicIds?: string[],
  ): Promise<{ date: string; count: number }[]> {
    const rows =
      scopeClinicIds?.length ?
        await this.prisma.$queryRaw<Array<{ day: Date; count: bigint }>>`
          SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count
          FROM "AuditLog"
          WHERE "tenantId" = ${tenantId}
            AND "createdAt" >= ${from}
            AND "createdAt" <= ${to}
            AND "clinicId" IN (${Prisma.join(scopeClinicIds)})
          GROUP BY 1
          ORDER BY 1 ASC`
      : await this.prisma.$queryRaw<Array<{ day: Date; count: bigint }>>`
          SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count
          FROM "AuditLog"
          WHERE "tenantId" = ${tenantId}
            AND "createdAt" >= ${from}
            AND "createdAt" <= ${to}
          GROUP BY 1
          ORDER BY 1 ASC`;
    return rows.map((r) => ({
      date: (r.day instanceof Date ? r.day : new Date(r.day)).toISOString().slice(0, 10),
      count: Number(r.count),
    }));
  }

  async overview360(tenantId: string, user: JwtUser, fromStr?: string, toStr?: string) {
    const { from, to } = parseInsightsRange(fromStr, toStr);
    const scopeClinicIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
    // D-50: a clinic-scoped admin/manager with NO assigned clinics gets nothing — never the whole tenant.
    // (`null` means the role is not clinic-scoped, e.g. GROUP_ADMIN, and keeps tenant-wide access.)
    if (scopeClinicIds !== null && scopeClinicIds.length === 0) {
      return {
        period: { from: from.toISOString(), to: to.toISOString() },
        volumes: {
          auditEvents: 0,
          openSupportTickets: 0,
          patientsCreated: 0,
          encountersCreated: 0,
          appointmentsCreated: 0,
          expensesCreated: 0,
        },
        topActions: [],
        topResources: [],
        activitySeries: [],
      };
    }
    const clinicFilter = scopeClinicIds?.length ? { clinicId: { in: scopeClinicIds } } : {};

    const [
      auditTotal,
      openTickets,
      patientsCreated,
      encountersCreated,
      appointmentsCreated,
      expensesCreated,
      topActions,
      topResources,
      activitySeries,
    ] = await Promise.all([
      this.prisma.auditLog.count({
        where: { tenantId, createdAt: { gte: from, lte: to }, ...clinicFilter },
      }),
      this.prisma.supportTicket.count({
        where: { tenantId, status: { in: ["OPEN", "IN_PROGRESS", "WAITING_ON_USER"] } },
      }),
      this.prisma.patient.count({ where: { tenantId, createdAt: { gte: from, lte: to } } }),
      this.prisma.encounter.count({ where: { tenantId, createdAt: { gte: from, lte: to }, ...clinicFilter } }),
      this.prisma.appointment.count({ where: { tenantId, createdAt: { gte: from, lte: to }, ...clinicFilter } }),
      this.prisma.expense.count({ where: { tenantId, createdAt: { gte: from, lte: to }, ...clinicFilter } }),
      this.prisma.auditLog.groupBy({
        by: ["action"],
        where: { tenantId, createdAt: { gte: from, lte: to }, ...clinicFilter },
        _count: { _all: true },
      }),
      this.prisma.auditLog.groupBy({
        by: ["resource"],
        where: { tenantId, createdAt: { gte: from, lte: to }, ...clinicFilter },
        _count: { _all: true },
      }),
      this.auditActivitySeries(tenantId, from, to, scopeClinicIds?.length ? scopeClinicIds : undefined),
    ]);

    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      volumes: {
        auditEvents: auditTotal,
        openSupportTickets: openTickets,
        patientsCreated,
        encountersCreated,
        appointmentsCreated,
        expensesCreated,
      },
      topActions: topActions
        .map((a) => ({ action: a.action, count: a._count._all }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      topResources: topResources
        .map((r) => ({ resource: r.resource, count: r._count._all }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      activitySeries,
    };
  }

  async staffPerformance(tenantId: string, user: JwtUser, fromStr?: string, toStr?: string) {
    const { from, to } = resolveStaffPerformanceRange(fromStr, toStr, await reportingZone(this.prisma, tenantId));
    const scopeClinicIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
    // D-50: no assigned clinics → no staff rows (never the whole tenant). `null` = not clinic-scoped.
    if (scopeClinicIds !== null && scopeClinicIds.length === 0) {
      return { period: { from: from.toISOString(), to: to.toISOString() }, staff: [] };
    }

    const users = await this.prisma.user.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(scopeClinicIds?.length
          ? {
              OR: [
                { clinicAdminScopes: { some: { clinicId: { in: scopeClinicIds } } } },
                { role: { in: [UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR] } },
                { employee: { clinicId: { in: scopeClinicIds } } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        deactivatedAt: true,
      },
      orderBy: [{ displayName: "asc" }, { email: "asc" }],
      take: MAX_STAFF_ROWS,
    });

    const userIds = users.map((u) => u.id);
    if (!userIds.length) return { period: { from: from.toISOString(), to: to.toISOString() }, staff: [] };

    const clinicAuditFilter = scopeClinicIds?.length ? { clinicId: { in: scopeClinicIds } } : {};
    const clinicClinicalFilter = scopeClinicIds?.length ? { clinicId: { in: scopeClinicIds } } : {};

    const [
      auditCounts,
      auditEncCreated,
      auditApptCreated,
      auditOpCreated,
      encountersPerformed,
      appointmentsPerformed,
      operationsCreated,
      operationsPerformed,
      openTickets,
    ] = await Promise.all([
      this.prisma.auditLog.groupBy({
        by: ["actorId"],
        where: { tenantId, actorId: { in: userIds }, createdAt: { gte: from, lte: to }, ...clinicAuditFilter },
        _count: { _all: true },
      }),
      this.prisma.auditLog.groupBy({
        by: ["actorId"],
        where: {
          tenantId,
          actorId: { in: userIds },
          action: "CREATE_ENCOUNTER",
          createdAt: { gte: from, lte: to },
          ...clinicAuditFilter,
        },
        _count: { _all: true },
      }),
      this.prisma.auditLog.groupBy({
        by: ["actorId"],
        where: {
          tenantId,
          actorId: { in: userIds },
          action: "CREATE_APPOINTMENT",
          createdAt: { gte: from, lte: to },
          ...clinicAuditFilter,
        },
        _count: { _all: true },
      }),
      this.prisma.auditLog.groupBy({
        by: ["actorId"],
        where: {
          tenantId,
          actorId: { in: userIds },
          action: "CREATE_OPERATION",
          createdAt: { gte: from, lte: to },
          ...clinicAuditFilter,
        },
        _count: { _all: true },
      }),
      this.prisma.encounter.groupBy({
        by: ["clinicianId"],
        where: {
          tenantId,
          clinicianId: { in: userIds },
          createdAt: { gte: from, lte: to },
          ...clinicClinicalFilter,
        },
        _count: { _all: true },
      }),
      this.prisma.appointment.groupBy({
        by: ["clinicianId"],
        where: {
          tenantId,
          clinicianId: { in: userIds },
          createdAt: { gte: from, lte: to },
          ...clinicClinicalFilter,
        },
        _count: { _all: true },
      }),
      this.prisma.operation.groupBy({
        by: ["createdByUserId"],
        where: {
          tenantId,
          createdByUserId: { in: userIds },
          createdAt: { gte: from, lte: to },
          ...clinicClinicalFilter,
        },
        _count: { _all: true },
      }),
      this.prisma.operation.groupBy({
        by: ["clinicianId"],
        where: {
          tenantId,
          clinicianId: { in: userIds },
          operationDate: { gte: from, lte: to },
          ...clinicClinicalFilter,
        },
        _count: { _all: true },
      }),
      this.prisma.supportTicket.groupBy({
        by: ["assigneeUserId"],
        where: {
          tenantId,
          assigneeUserId: { in: userIds },
          status: { in: ["OPEN", "IN_PROGRESS", "WAITING_ON_USER"] },
        },
        _count: { _all: true },
      }),
    ]);

    const auditByUser = new Map(auditCounts.map((a) => [a.actorId ?? "", a._count._all]));
    const encCreatedByUser = new Map(auditEncCreated.map((a) => [a.actorId ?? "", a._count._all]));
    const apptCreatedByUser = new Map(auditApptCreated.map((a) => [a.actorId ?? "", a._count._all]));
    const opCreatedAuditByUser = new Map(auditOpCreated.map((a) => [a.actorId ?? "", a._count._all]));
    const encPerformedByUser = new Map(encountersPerformed.map((a) => [a.clinicianId, a._count._all]));
    const apptPerformedByUser = new Map(appointmentsPerformed.map((a) => [a.clinicianId, a._count._all]));
    const opCreatedByUser = new Map(operationsCreated.map((a) => [a.createdByUserId ?? "", a._count._all]));
    const opPerformedByUser = new Map(operationsPerformed.map((a) => [a.clinicianId, a._count._all]));
    const ticketsByUser = new Map(openTickets.map((a) => [a.assigneeUserId ?? "", a._count._all]));

    const staff = users.map((u) => {
      const auditActions = auditByUser.get(u.id) ?? 0;
      const encountersCreated = encCreatedByUser.get(u.id) ?? 0;
      const appointmentsCreated = apptCreatedByUser.get(u.id) ?? 0;
      const operationsCreatedAudit = opCreatedAuditByUser.get(u.id) ?? 0;
      const encountersPerformed = encPerformedByUser.get(u.id) ?? 0;
      const appointmentsPerformed = apptPerformedByUser.get(u.id) ?? 0;
      const operationsCreated = Math.max(opCreatedByUser.get(u.id) ?? 0, operationsCreatedAudit);
      const operationsPerformed = opPerformedByUser.get(u.id) ?? 0;
      const openSupportTickets = ticketsByUser.get(u.id) ?? 0;
      const activityScore =
        auditActions +
        encountersCreated +
        encountersPerformed * 2 +
        appointmentsCreated +
        appointmentsPerformed +
        operationsCreated +
        operationsPerformed * 2;
      return {
        userId: u.id,
        email: u.email,
        displayName: u.displayName,
        role: u.role,
        active: !u.deactivatedAt,
        metrics: {
          auditActions,
          encountersCreated,
          encountersPerformed,
          appointmentsCreated,
          appointmentsPerformed,
          operationsCreated,
          operationsPerformed,
          openSupportTickets,
          activityScore,
        },
      };
    });

    staff.sort((a, b) => b.metrics.activityScore - a.metrics.activityScore);

    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      staff,
    };
  }
}
