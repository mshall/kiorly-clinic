/**
 * G01 S15 gap 3 (W432): the cash movements behind the owner finance summary cash figures (collections side, net cash movement, opening and closing).
 * Read-only. Same viewers, tenant scope and branch scope as `GET /dashboards/owner-finance-summary`; same period and currency rules, so the totals
 * returned here equal the summary's net cash movement for the same query. Newest first, keyset pagination, no patient or staff identity in a row.
 */
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { isBaseCurrency } from "../common/base-currencies";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { reportingZone, resolveReportingRange } from "../common/reporting-range";
import { PrismaService } from "../prisma/prisma.service";
import { canViewMoneyPosition } from "./dashboard.service";
import { CASH_DIRECTIONS, clampLimit, decimalToMinor, decodeCursor, encodeCursor, toItem, type CashDirection, type CashMovementItem } from "./g01-w432-cash-movements.core";

export interface CashMovementsPage {
  currency: string;
  from: string;
  to: string;
  timeZone: string;
  clinicId: string | null;
  scope: "ORGANISATION" | "BRANCH" | "ASSIGNED_BRANCHES" | "NONE";
  /** Totals over the WHOLE filtered period (not just this page): they tie to the summary's net cash movement. */
  totals: { inMinor: number; outMinor: number; netMinor: number; rows: number };
  openingMinor: number;
  items: CashMovementItem[];
  page: { limit: number; nextCursor: string | null };
  notes: string[];
}

@Injectable()
export class CashMovementsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    tenantId: string,
    viewer: JwtUser,
    q: { from?: string; to?: string; clinicId?: string; currency?: string; direction?: string; sourceType?: string; limit?: string; cursor?: string } = {},
    now: Date = new Date(),
  ): Promise<CashMovementsPage> {
    if (!canViewMoneyPosition(viewer)) throw new ForbiddenException("You do not have permission to view cash movements");
    const zone = await reportingZone(this.prisma, tenantId);
    const { start, end, from, to } = resolveReportingRange(q.from, q.to, zone, now);
    const endExclusive = new Date(end.getTime() + 1);
    const clinicId = q.clinicId?.trim() || undefined;
    const requestedCurrency = q.currency?.trim() || undefined;
    if (requestedCurrency && !isBaseCurrency(requestedCurrency)) throw new BadRequestException("Invalid currency");
    const direction = q.direction?.trim().toUpperCase() as CashDirection | undefined;
    if (direction && !CASH_DIRECTIONS.includes(direction)) throw new BadRequestException("direction must be IN or OUT");
    const sourceType = q.sourceType?.trim() || undefined;
    if (sourceType && !/^[A-Z_]{2,32}$/.test(sourceType)) throw new BadRequestException("Invalid sourceType");
    const cursor = q.cursor ? decodeCursor(q.cursor) : null;
    if (q.cursor && !cursor) throw new BadRequestException("Invalid cursor");
    const limit = clampLimit(q.limit);

    const clinic = clinicId ? await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { id: true, defaultCurrency: true } }) : null;
    if (clinicId && !clinic) throw new NotFoundException("Clinic not found");
    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, viewer);
    if (clinicId && scopeIds !== null && !scopeIds.includes(clinicId)) throw new ForbiddenException("This clinic is outside your assigned scope");
    let currency = requestedCurrency;
    if (!currency) {
      currency = clinic?.defaultCurrency?.trim() || (await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { baseCurrency: true } }))?.baseCurrency?.trim() || "EGP";
    }
    const scope: CashMovementsPage["scope"] = clinicId ? "BRANCH" : scopeIds === null ? "ORGANISATION" : scopeIds.length ? "ASSIGNED_BRANCHES" : "NONE";
    const base = { from, to, timeZone: zone, clinicId: clinicId ?? null, currency, scope };
    const notes = ["Recorded cashier movements only (payments, deposits, package sales, refunds). Expenses and bank fees are not cash movements here.", "Totals cover the whole period, not just this page."];
    if (scope === "NONE") return { ...base, totals: { inMinor: 0, outMinor: 0, netMinor: 0, rows: 0 }, openingMinor: 0, items: [], page: { limit, nextCursor: null }, notes: [...notes, "NO_BRANCH_ASSIGNED: this viewer has no branch in scope."] };

    const clinicWhere: Prisma.CashMovementWhereInput = clinicId ? { clinicId } : scopeIds !== null ? { clinicId: { in: scopeIds } } : {};
    const period: Prisma.CashMovementWhereInput = { tenantId, ...clinicWhere, currency, createdAt: { gte: start, lt: endExclusive } };
    const filters: Prisma.CashMovementWhereInput = { ...(direction ? { direction } : {}), ...(sourceType ? { sourceType } : {}) };
    const pageWhere: Prisma.CashMovementWhereInput = {
      tenantId,
      AND: [period, filters, ...(cursor ? [{ OR: [{ createdAt: { lt: cursor.at } }, { createdAt: cursor.at, id: { lt: cursor.id } }] }] : [])],
    };

    const [rows, byDirection, before] = await Promise.all([
      this.prisma.cashMovement.findMany({ where: pageWhere, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: limit + 1 }),
      this.prisma.cashMovement.groupBy({ by: ["direction"], where: { tenantId, AND: [period, filters] }, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.cashMovement.groupBy({ by: ["direction"], where: { tenantId, ...clinicWhere, currency, createdAt: { lt: start } }, _sum: { amount: true } }),
    ]);
    const sum = (g: { direction: string; _sum: { amount: Prisma.Decimal | null } }[], d: string) => decimalToMinor(g.find((r) => r.direction === d)?._sum.amount);
    const inMinor = sum(byDirection, "IN");
    const outMinor = sum(byDirection, "OUT");
    const pageRows = rows.slice(0, limit);
    const last = pageRows[pageRows.length - 1];
    return {
      ...base,
      totals: { inMinor, outMinor, netMinor: inMinor - outMinor, rows: byDirection.reduce((s, r) => s + r._count._all, 0) },
      openingMinor: sum(before, "IN") - sum(before, "OUT"),
      items: pageRows.map(toItem),
      page: { limit, nextCursor: rows.length > limit && last ? encodeCursor({ at: last.createdAt, id: last.id }) : null },
      notes,
    };
  }
}
