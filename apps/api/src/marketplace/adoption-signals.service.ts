import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { assembleClinicAdoptionSnapshot, type OrgWorkflowAgg } from "./adoption-signals.core";

@Injectable()
export class AdoptionSignalsService {
  constructor(private readonly prisma: PrismaService) {}

  async snapshotForMarket(market: string, windowDays: number, asOf = new Date()) {
    const marketCode = market.trim().toUpperCase() || "EG";
    const w = Math.min(90, Math.max(1, Math.trunc(windowDays)));
    const windowStart = new Date(asOf.getTime() - w * 86_400_000);

    const tenants = await this.prisma.tenant.findMany({
      where: {
        OR: [
          { market: { code: marketCode } },
          ...(marketCode === "EG" ? [{ marketId: null }] : []),
        ],
      },
      select: { id: true, edition: true },
    });
    const tenantIds = tenants.map((t) => t.id);
    if (!tenantIds.length) {
      return assembleClinicAdoptionSnapshot({ market: marketCode, windowDays: w, rows: [], asOf });
    }

    const editionOf = new Map(tenants.map((t) => [t.id, String(t.edition ?? "CLINIC")]));

    const [clinicAppts, nurseVisits] = await Promise.all([
      this.prisma.appointment.groupBy({
        by: ["tenantId"],
        where: {
          tenantId: { in: tenantIds },
          status: "COMPLETED",
          OR: [
            { examEndedAt: { gte: windowStart } },
            { examStartedAt: { gte: windowStart } },
            { AND: [{ examEndedAt: null }, { examStartedAt: null }, { startsAt: { gte: windowStart } }] },
          ],
        },
        _count: { _all: true },
        _min: { examEndedAt: true, examStartedAt: true, startsAt: true },
        _max: { examEndedAt: true, examStartedAt: true, startsAt: true },
      }),
      this.prisma.homeVisit.groupBy({
        by: ["tenantId"],
        where: {
          tenantId: { in: tenantIds },
          state: "FINISHED",
          OR: [{ finishedAt: { gte: windowStart } }, { endedAt: { gte: windowStart } }],
        },
        _count: { _all: true },
        _min: { finishedAt: true, endedAt: true },
        _max: { finishedAt: true, endedAt: true },
      }),
    ]);

    const pickMin = (...ds: (Date | null | undefined)[]) => {
      const xs = ds.filter((d): d is Date => !!d);
      return xs.length ? new Date(Math.min(...xs.map((d) => d.getTime()))) : null;
    };
    const pickMax = (...ds: (Date | null | undefined)[]) => {
      const xs = ds.filter((d): d is Date => !!d);
      return xs.length ? new Date(Math.max(...xs.map((d) => d.getTime()))) : null;
    };

    const rows: OrgWorkflowAgg[] = [];

    for (const g of clinicAppts) {
      if (editionOf.get(g.tenantId) === "NURSE") continue;
      const firstAt = pickMin(g._min.examEndedAt, g._min.examStartedAt, g._min.startsAt);
      const lastAt = pickMax(g._max.examEndedAt, g._max.examStartedAt, g._max.startsAt);
      rows.push({
        tenantId: g.tenantId,
        vertical: "CLINIC",
        workflowsInWindow: g._count._all,
        firstAt,
        lastAt,
      });
    }

    for (const g of nurseVisits) {
      if (editionOf.get(g.tenantId) !== "NURSE") continue;
      const firstAt = pickMin(g._min.finishedAt, g._min.endedAt);
      const lastAt = pickMax(g._max.finishedAt, g._max.endedAt);
      rows.push({
        tenantId: g.tenantId,
        vertical: "NURSING",
        workflowsInWindow: g._count._all,
        firstAt,
        lastAt,
      });
    }

    return assembleClinicAdoptionSnapshot({ market: marketCode, windowDays: w, rows, asOf });
  }
}