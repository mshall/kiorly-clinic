import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { OperationStatus, Prisma, RevenueStatus, UserRole } from "@prisma/client";
import { pickSortField, parseSortOrder } from "../common/list-sort";
import { paginate, parsePageParams } from "../common/pagination";
import { fetchClinicScopeIds, fetchPhysicianNetworkClinicIds } from "../common/clinic-scope";
import { resolveLedgerListingRange, reportingZone } from "../common/reporting-range";
import { isBaseCurrency } from "../common/base-currencies";
import { resolveClinicCurrency } from "../common/clinic-currency";
import type { JwtUser } from "../auth/jwt-user";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { postRevenue } from "../compliance/post-revenue";
import type { CreateRevenueDto } from "./dto/create-revenue.dto";
import type { RevenueEntryDto } from "./dto/revenue.dto";
import { revenuePaymentKind } from "./revenue-payment-kind";
import type { RevenueTotalsDto } from "./dto/revenue-totals.dto";
import { hasAnyRole, hasAnyRoleInSet, hasRole } from "../common/effective-roles";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { REVENUE_MUTATE_ROLES, REVENUE_VIEW_ROLES } from "../user-nav-tabs/nav-tab-module-roles";
import { singleCurrencyTotal } from "../common/single-currency";

const B2B_COUNTERPARTY_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.GROUP_ADMIN,
  UserRole.GROUP_SUPERVISOR,
  UserRole.FINANCE_OFFICER,
  UserRole.CLINIC_ADMIN,
]);

@Injectable()
export class RevenueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly navTabAccess: NavTabAccessService,
  ) {}

  private async assertLedgerAccess(user: JwtUser): Promise<void> {
    await this.navTabAccess.assertViewTab(
      user,
      "revenue",
      REVENUE_VIEW_ROLES,
      "You may not view the revenue ledger",
    );
  }

  private async assertPostRevenue(user: JwtUser): Promise<void> {
    await this.navTabAccess.assertMutateTab(
      user,
      "revenue",
      REVENUE_MUTATE_ROLES,
      "You may not post revenue entries",
    );
  }

  private map(r: {
    id: string;
    clinicId: string;
    clinic?: { nameEn: string; nameAr: string } | null;
    category: string;
    description: string | null;
    grossAmount: { toString(): string };
    taxAmount: { toString(): string };
    netAmount: { toString(): string };
    currency: string;
    postedAt: Date;
    status: RevenueStatus;
    counterpartyName?: string | null;
    counterpartyTaxNumber?: string | null;
  }): RevenueEntryDto {
    return {
      id: r.id,
      clinicId: r.clinicId,
      clinicNameEn: r.clinic?.nameEn ?? null,
      clinicNameAr: r.clinic?.nameAr ?? null,
      category: r.category,
      description: r.description,
      paymentKind: revenuePaymentKind(r.category, r.description),
      grossAmount: Number(r.grossAmount),
      taxAmount: Number(r.taxAmount),
      netAmount: Number(r.netAmount),
      currency: r.currency,
      postedAt: r.postedAt.toISOString(),
      status: r.status,
      counterpartyName: r.counterpartyName ?? null,
      counterpartyTaxNumber: r.counterpartyTaxNumber ?? null,
    };
  }

  async list(
    tenantId: string,
    fromStr: string | undefined,
    toStr: string | undefined,
    pageStr: string | undefined,
    pageSizeStr: string | undefined,
    clinicIdStr: string | undefined,
    sortByStr: string | undefined,
    sortOrderStr: string | undefined,
    clinicianUserId: string | undefined,
    user: JwtUser
  ) {
    await this.assertLedgerAccess(user);
    const zone = await reportingZone(this.prisma, tenantId);
    const { start, end, to: periodTo } = resolveLedgerListingRange(fromStr, toStr, zone);
    const { page, pageSize, skip } = parsePageParams(pageStr, pageSizeStr);
    const clinicId = clinicIdStr?.trim();

    let clinicScope: Prisma.RevenueEntryWhereInput = {};
    if (hasRole(user, UserRole.PHYSICIAN)) {
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, user.userId);
      if (!net.length) {
        return paginate([], 0, page, pageSize);
      }
      if (clinicId) {
        if (!net.includes(clinicId)) throw new ForbiddenException("Clinic is outside your assigned scope");
        clinicScope = { clinicId };
      } else {
        clinicScope = { clinicId: { in: net } };
      }
    } else {
      const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
      if (scopeIds !== null) {
        if (!scopeIds.length) {
          return paginate([], 0, page, pageSize);
        }
        if (clinicId) {
          if (!scopeIds.includes(clinicId)) throw new ForbiddenException("Clinic is outside your assigned scope");
          clinicScope = { clinicId };
        } else {
          clinicScope = { clinicId: { in: scopeIds } };
        }
      } else if (clinicId) {
        clinicScope = { clinicId };
      }
    }

    const where: Prisma.RevenueEntryWhereInput = {
      tenantId,
      status: RevenueStatus.POSTED,
      postedAt: { gte: start, lte: end },
      ...clinicScope,
      ...(clinicianUserId
        ? {
            encounterId: { not: null },
            encounter: { is: { clinicianId: clinicianUserId } },
          }
        : {}),
    };
    const sortField = pickSortField(sortByStr, ["postedAt", "netAmount", "category", "status", "grossAmount"] as const, "postedAt");
    const sortDir = parseSortOrder(sortOrderStr);
    const [total, rows] = await Promise.all([
      this.prisma.revenueEntry.count({ where }),
      this.prisma.revenueEntry.findMany({
        where,
        orderBy: { [sortField]: sortDir },
        skip,
        take: pageSize,
        include: { clinic: { select: { nameEn: true, nameAr: true } } },
      }),
    ]);
    return paginate(rows.map((row) => this.map(row)), total, page, pageSize);
  }

  async listReceivables(
    tenantId: string,
    pageStr: string | undefined,
    pageSizeStr: string | undefined,
    clinicIdStr: string | undefined,
    user: JwtUser,
  ) {
    await this.assertLedgerAccess(user);
    const { page, pageSize, skip } = parsePageParams(pageStr, pageSizeStr);
    const clinicId = clinicIdStr?.trim();

    let clinicScope: Prisma.RevenueEntryWhereInput = {};
    if (hasRole(user, UserRole.PHYSICIAN)) {
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, user.userId);
      if (!net.length) return paginate([], 0, page, pageSize);
      if (clinicId) {
        if (!net.includes(clinicId)) throw new ForbiddenException("Clinic is outside your assigned scope");
        clinicScope = { clinicId };
      } else {
        clinicScope = { clinicId: { in: net } };
      }
    } else {
      const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
      if (scopeIds !== null) {
        if (!scopeIds.length) return paginate([], 0, page, pageSize);
        if (clinicId) {
          if (!scopeIds.includes(clinicId)) throw new ForbiddenException("Clinic is outside your assigned scope");
          clinicScope = { clinicId };
        } else {
          clinicScope = { clinicId: { in: scopeIds } };
        }
      } else if (clinicId) {
        clinicScope = { clinicId };
      }
    }

    const where: Prisma.RevenueEntryWhereInput = {
      tenantId,
      status: RevenueStatus.RECEIVABLE,
      netAmount: { gt: 0 },
      ...clinicScope,
    };
    const [total, rows] = await Promise.all([
      this.prisma.revenueEntry.count({ where }),
      this.prisma.revenueEntry.findMany({
        where,
        orderBy: { postedAt: "desc" },
        skip,
        take: pageSize,
        include: { clinic: { select: { nameEn: true, nameAr: true } } },
      }),
    ]);
    return paginate(rows.map((row) => this.map(row)), total, page, pageSize);
  }

  async totals(
    tenantId: string,
    fromStr: string | undefined,
    toStr: string | undefined,
    clinicIdStr: string | undefined,
    clinicianUserId: string | undefined,
    user: JwtUser
  ): Promise<RevenueTotalsDto> {
    await this.assertLedgerAccess(user);
    const zone = await reportingZone(this.prisma, tenantId);
    const { start, end, to: periodTo } = resolveLedgerListingRange(fromStr, toStr, zone);
    const clinicId = clinicIdStr?.trim();

    let clinicScope: Prisma.RevenueEntryWhereInput = {};
    if (hasRole(user, UserRole.PHYSICIAN)) {
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, user.userId);
      if (!net.length) {
        return { grossTotal: 0, netTotal: 0, byCurrency: [] };
      }
      if (clinicId) {
        if (!net.includes(clinicId)) throw new ForbiddenException("Clinic is outside your assigned scope");
        clinicScope = { clinicId };
      } else {
        clinicScope = { clinicId: { in: net } };
      }
    } else {
      const scopeIdsTot = await fetchClinicScopeIds(this.prisma, tenantId, user);
      if (scopeIdsTot !== null) {
        if (!scopeIdsTot.length) {
          return { grossTotal: 0, netTotal: 0, byCurrency: [] };
        }
        if (clinicId) {
          if (!scopeIdsTot.includes(clinicId)) throw new ForbiddenException("Clinic is outside your assigned scope");
          clinicScope = { clinicId };
        } else {
          clinicScope = { clinicId: { in: scopeIdsTot } };
        }
      } else if (clinicId) {
        clinicScope = { clinicId };
      }
    }

    const where: Prisma.RevenueEntryWhereInput = {
      tenantId,
      status: RevenueStatus.POSTED,
      postedAt: { gte: start, lte: end },
      ...clinicScope,
      ...(clinicianUserId
        ? {
            encounterId: { not: null },
            encounter: { is: { clinicianId: clinicianUserId } },
          }
        : {}),
    };
    const grouped = await this.prisma.revenueEntry.groupBy({
      by: ["currency"],
      where,
      _sum: { grossAmount: true, netAmount: true },
    });
    const byCurrency = grouped
      .map((row) => ({
        currency: row.currency,
        grossTotal: Number(row._sum.grossAmount ?? 0),
        netTotal: Number(row._sum.netAmount ?? 0),
      }))
      .filter((row) => row.grossTotal !== 0 || row.netTotal !== 0)
      .sort((a, b) => a.currency.localeCompare(b.currency));
    return {
      grossTotal: singleCurrencyTotal(byCurrency, (row) => row.grossTotal),
      netTotal: singleCurrencyTotal(byCurrency, (row) => row.netTotal),
      byCurrency,
    };
  }

  private async resolveRevenueCurrency(
    tenantId: string,
    clinicId: string,
    currency?: string,
  ): Promise<string> {
    const code = currency?.trim();
    if (code) {
      if (!isBaseCurrency(code)) throw new BadRequestException("Invalid currency");
      return code;
    }
    return resolveClinicCurrency(this.prisma, tenantId, clinicId);
  }

  async create(tenantId: string, dto: CreateRevenueDto, user: JwtUser): Promise<RevenueEntryDto> {
    await this.assertPostRevenue(user);
    if (dto.operationId?.trim()) {
      return this.createOperationPayment(tenantId, dto, user);
    }
    const scopeIdsCreate = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIdsCreate !== null && !scopeIdsCreate.includes(dto.clinicId)) {
      throw new ForbiddenException("Clinic is outside your assigned scope");
    }
    const clinic = await this.prisma.clinic.findFirst({
      where: { id: dto.clinicId, tenantId },
      select: { taxRegistrationNumber: true, invoiceVatPercent: true },
    });
    if (!clinic) throw new BadRequestException("Invalid clinicId");
    if (dto.operationId?.trim() && dto.skipEtaEReceipt) {
      throw new BadRequestException("skipEtaEReceipt is only for non-operation manual revenue");
    }
    const skipEta = dto.skipEtaEReceipt === true;
    if (skipEta) {
      if (!hasAnyRoleInSet(user, B2B_COUNTERPARTY_ROLES)) {
        throw new ForbiddenException("Only finance or organization admins may post non-receipt B2B revenue");
      }
      if (!dto.skipEtaEReceiptReason?.trim()) {
        throw new BadRequestException("skipEtaEReceiptReason is required when skipEtaEReceipt is enabled");
      }
      if (!dto.counterpartyName?.trim() || !dto.counterpartyTaxNumber?.trim()) {
        throw new BadRequestException("counterpartyName and counterpartyTaxNumber are required for B2B revenue");
      }
    }
    const currency = await this.resolveRevenueCurrency(tenantId, dto.clinicId, dto.currency);
    const status = dto.status ?? RevenueStatus.POSTED;
    const row = await this.prisma.$transaction(async (tx) => {
      const { revenueEntryId } = await postRevenue(tx, {
        tenantId,
        clinicId: dto.clinicId,
        category: dto.category,
        description: dto.description ?? null,
        grossAmount: dto.grossAmount,
        taxAmount: dto.taxAmount,
        netAmount: dto.netAmount,
        currency,
        postedAt: new Date(dto.postedAt),
        status,
        counterpartyName: skipEta ? dto.counterpartyName?.trim() ?? null : null,
        counterpartyTaxNumber: skipEta ? dto.counterpartyTaxNumber?.trim() ?? null : null,
        clinicTaxRin: clinic?.taxRegistrationNumber,
        vatPercent: Number(clinic?.invoiceVatPercent ?? 0),
      });
      return tx.revenueEntry.findUniqueOrThrow({
        where: { id: revenueEntryId },
        include: { clinic: { select: { nameEn: true, nameAr: true } } },
      });
    });
    if (skipEta && status === RevenueStatus.POSTED && dto.netAmount > 0) {
      await this.audit.recordEvent({
        tenantId,
        actorId: user.userId,
        clinicId: dto.clinicId,
        action: "REVENUE_B2B_COUNTERPARTY",
        resource: "revenue_entry",
        resourceId: row.id,
        metadata: {
          category: dto.category,
          reason: dto.skipEtaEReceiptReason?.trim() ?? "",
          counterpartyName: dto.counterpartyName?.trim() ?? "",
          counterpartyTaxNumber: dto.counterpartyTaxNumber?.trim() ?? "",
          netAmount: dto.netAmount,
          currency,
        },
      });
    }
    return this.map(row);
  }

  private async createOperationPayment(
    tenantId: string,
    dto: CreateRevenueDto,
    user: JwtUser
  ): Promise<RevenueEntryDto> {
    const operationId = dto.operationId!.trim();
    const operation = await this.prisma.operation.findFirst({
      where: { id: operationId, tenantId },
      include: {
        patient: { select: { firstNameEn: true, lastNameEn: true, mrn: true } },
        clinic: { select: { nameEn: true, nameAr: true } },
        clinician: {
          select: {
            displayName: true,
            employee: { select: { firstNameEn: true, lastNameEn: true } },
          },
        },
      },
    });
    if (!operation) throw new NotFoundException("Operation not found");
    if (operation.status === OperationStatus.CANCELLED) {
      throw new BadRequestException("Cannot record payment for a cancelled operation");
    }
    if (
      operation.status === OperationStatus.COMPLETED ||
      operation.status === OperationStatus.DISCHARGED
    ) {
      throw new BadRequestException("This operation is already fully paid and completed");
    }

    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIds !== null && !scopeIds.includes(operation.clinicId)) {
      throw new ForbiddenException("Operation is outside your assigned clinics");
    }

    const balance = Number(operation.totalCost) - Number(operation.paidAmount);
    const netAmount = dto.netAmount;
    if (netAmount <= 0) {
      throw new BadRequestException("Payment amount must be greater than zero");
    }
    if (netAmount > balance + 0.001) {
      throw new BadRequestException(
        `Payment exceeds remaining balance (${balance.toFixed(2)} ${operation.feeCurrency})`,
      );
    }
    if (dto.clinicId !== operation.clinicId) {
      throw new BadRequestException("Clinic must match the operation clinic");
    }

    const patientName = operation.patient
      ? `${operation.patient.firstNameEn} ${operation.patient.lastNameEn}`.trim()
      : operation.patientId;
    const clinician = operation.clinician;
    let clinicianName = clinician?.displayName?.trim() ?? "";
    if (!clinicianName && clinician?.employee) {
      clinicianName = `${clinician.employee.firstNameEn ?? ""} ${clinician.employee.lastNameEn ?? ""}`.trim();
    }
    if (!clinicianName) clinicianName = operation.clinicianId;

    const paymentCurrency = await this.resolveRevenueCurrency(tenantId, operation.clinicId, dto.currency);
    if (paymentCurrency !== operation.feeCurrency) {
      throw new BadRequestException(`Payment currency must match the operation currency (${operation.feeCurrency})`);
    }

    const description =
      dto.description?.trim() ||
      `Operation payment · ${patientName} · ${clinicianName} · ${netAmount.toFixed(2)} ${operation.feeCurrency}`;

    const clinic = await this.prisma.clinic.findFirst({
      where: { id: operation.clinicId, tenantId },
      select: { taxRegistrationNumber: true, invoiceVatPercent: true },
    });

    const row = await this.prisma.$transaction(async (tx) => {
      await tx.operation.update({
        where: { id: operationId },
        data: { paidAmount: { increment: netAmount } },
      });
      const { revenueEntryId } = await postRevenue(tx, {
        tenantId,
        clinicId: operation.clinicId,
        patientId: operation.patientId,
        operationId,
        category: "OPERATION_PAYMENT",
        description,
        grossAmount: dto.grossAmount,
        taxAmount: dto.taxAmount,
        netAmount,
        currency: paymentCurrency,
        postedAt: new Date(dto.postedAt),
        clinicTaxRin: clinic?.taxRegistrationNumber,
        vatPercent: Number(clinic?.invoiceVatPercent ?? 0),
      });
      return tx.revenueEntry.findUniqueOrThrow({
        where: { id: revenueEntryId },
        include: { clinic: { select: { nameEn: true, nameAr: true } } },
      });
    });

    return this.map(row);
  }

  async clinicBreakdown(tenantId: string, fromStr: string | undefined, toStr: string | undefined, user: JwtUser) {
    const allowed: ReadonlySet<UserRole> = new Set([
      UserRole.GROUP_ADMIN,
      UserRole.GROUP_SUPERVISOR,
      UserRole.CLINIC_ADMIN,
      UserRole.BRANCH_MANAGER,
      UserRole.FINANCE_OFFICER,
    ]);
    if (!hasAnyRoleInSet(user, allowed)) {
      throw new ForbiddenException("Only administrators may view clinic revenue breakdown");
    }
    const zone = await reportingZone(this.prisma, tenantId);
    const { start, end, to: periodTo } = resolveLedgerListingRange(fromStr, toStr, zone);
    let scopeClinicIds: string[] | null = null;
    const bdScope = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (bdScope !== null) {
      scopeClinicIds = bdScope;
      if (!scopeClinicIds.length) {
        return { items: [] as { clinicId: string; nameEn: string; nameAr: string; currency: string; grossTotal: number; netTotal: number; taxTotal: number }[], grandGross: 0, grandNet: 0 };
      }
    }
    const where: Prisma.RevenueEntryWhereInput = {
      tenantId,
      status: RevenueStatus.POSTED,
      postedAt: { gte: start, lte: end },
      ...(scopeClinicIds ? { clinicId: { in: scopeClinicIds } } : {}),
    };
    const grouped = await this.prisma.revenueEntry.groupBy({
      by: ["clinicId", "currency"],
      where,
      _sum: { grossAmount: true, netAmount: true, taxAmount: true },
    });
    const ids = grouped.map((g) => g.clinicId);
    const clinics = await this.prisma.clinic.findMany({
      where: { tenantId, id: { in: ids } },
      select: { id: true, nameEn: true, nameAr: true },
    });
    const nameBy = new Map(clinics.map((c) => [c.id, c] as const));
    const items = grouped.map((g) => {
      const c = nameBy.get(g.clinicId);
      return {
        clinicId: g.clinicId,
        nameEn: c?.nameEn ?? g.clinicId,
        nameAr: c?.nameAr ?? "",
        currency: g.currency,
        grossTotal: Number(g._sum.grossAmount ?? 0),
        netTotal: Number(g._sum.netAmount ?? 0),
        taxTotal: Number(g._sum.taxAmount ?? 0),
      };
    });
    const grandGross = singleCurrencyTotal(items, (i) => i.grossTotal);
    const grandNet = singleCurrencyTotal(items, (i) => i.netTotal);
    return { items, grandGross, grandNet };
  }
}
