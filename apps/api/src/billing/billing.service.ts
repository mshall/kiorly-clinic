import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { DateTime } from "luxon";
import { PaymentMethod, Prisma, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaService } from "../prisma/prisma.service";
import { resolveMarketForTenant } from "../markets/market-resolver";
import { flattenBillingPaymentAllocations, sumExpectedCashAndCard } from "./billing-cash-close";
import { signedMovement } from "./patient-money";
import { syncInvoiceLedgerLinksForInvoiceAfterCommit } from "../invoices/g01-w329-invoice-ledger-link.contract";
import { resolveClinicCurrency } from "../common/clinic-currency";
import { isBaseCurrency } from "../common/base-currencies";
import { assertPostingAllowed, type PeriodGuardDb } from "../platform/adapters/accounting-period/accounting-period-guard";

const DISCOUNT_APPROVAL_THRESHOLD = 15;

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  private assertAdmin(role: UserRole | undefined) {
    const ok: UserRole[] = [UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.FINANCE_OFFICER, UserRole.BRANCH_MANAGER];
    if (!role || !ok.includes(role)) throw new BadRequestException("Insufficient permissions for billing setup");
  }

  async listCatalog(tenantId: string, q?: string) {
    const where: Prisma.ServiceCatalogItemWhereInput = { tenantId, active: true };
    if (q?.trim()) {
      where.OR = [
        { code: { contains: q.trim(), mode: "insensitive" } },
        { nameEn: { contains: q.trim(), mode: "insensitive" } },
        { nameAr: { contains: q.trim(), mode: "insensitive" } },
      ];
    }
    const items = await this.prisma.serviceCatalogItem.findMany({
      where,
      orderBy: { code: "asc" },
      include: {
        prices: { orderBy: { effectiveFrom: "desc" }, take: 3 },
      },
    });
    return { items };
  }

  async createCatalogItem(
    tenantId: string,
    user: JwtUser,
    body: { code: string; nameEn: string; nameAr?: string; category?: string; amount: number; currency?: string },
  ) {
    this.assertAdmin(user.role);
    const code = body.code.trim().toUpperCase();
    if (!code) throw new BadRequestException("Service code is required");
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const currency = await this.resolveTenantCurrency(tenantId, body.currency);
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.serviceCatalogItem.create({
        data: {
          tenantId,
          code,
          nameEn: body.nameEn.trim(),
          nameAr: body.nameAr?.trim() ?? "",
          category: body.category?.trim() || "GENERAL",
        },
      });
      await tx.servicePrice.create({
        data: {
          tenantId,
          catalogItemId: item.id,
          effectiveFrom: today,
          amount: new Prisma.Decimal(String(body.amount)),
          currency,
        },
      });
      return item;
    });
  }

  resolvePrice(
    tenantId: string,
    catalogItemId: string,
    asOf: Date,
    payerCompanyId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const asOfDate = new Date(asOf);
      asOfDate.setHours(0, 0, 0, 0);
      if (payerCompanyId) {
        const contract = await tx.contractServicePrice.findFirst({
          where: {
            tenantId,
            payerCompanyId,
            catalogItemId,
            effectiveFrom: { lte: asOfDate },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: asOfDate } }],
          },
          orderBy: { effectiveFrom: "desc" },
        });
        if (contract) return { amount: Number(contract.amount), currency: contract.currency, source: "CONTRACT" as const };
      }
      const list = await tx.servicePrice.findFirst({
        where: {
          tenantId,
          catalogItemId,
          effectiveFrom: { lte: asOfDate },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: asOfDate } }],
        },
        orderBy: { effectiveFrom: "desc" },
      });
      if (!list) throw new NotFoundException("No price effective for this date");
      return { amount: Number(list.amount), currency: list.currency, source: "LIST" as const };
    });
  }

  private async resolveTenantCurrency(tenantId: string, override?: string): Promise<string> {
    const o = override?.trim();
    if (o) return o;
    const ctx = await resolveMarketForTenant(this.prisma, tenantId);
    return ctx.currency;
  }

  async recordPayment(
    tenantId: string,
    user: JwtUser,
    body: {
      clinicId: string;
      patientId: string;
      invoiceId?: string;
      currency?: string;
      allocations: { method: PaymentMethod; amount: number }[];
      submitEta?: boolean;
    },
  ) {
    if (!body.allocations.length) throw new BadRequestException("At least one payment allocation is required");
    const total = body.allocations.reduce((s, a) => s + a.amount, 0);
    if (total <= 0) throw new BadRequestException("Payment total must be positive");

    // AH-C6: a missing id and another organisation's id answer the SAME 404, through a tenant-scoped lookup, before anything is written.
    const clinic = typeof body.clinicId === "string" && body.clinicId
      ? await this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId }, select: { id: true } })
      : null;
    if (!clinic) throw new NotFoundException("Clinic not found");
    const patient = typeof body.patientId === "string" && body.patientId
      ? await this.prisma.patient.findFirst({ where: { id: body.patientId, tenantId }, select: { id: true } })
      : null;
    if (!patient) throw new NotFoundException("Patient not found");
    const asked = body.currency?.trim().toUpperCase();
    if (asked && !isBaseCurrency(asked)) throw new BadRequestException("Invalid currency");
    const invoice = body.invoiceId ? await this.prisma.invoice.findFirst({ where: { id: body.invoiceId, tenantId }, select: { currency: true } }) : null;
    if (body.invoiceId && !invoice) throw new NotFoundException("Invoice not found");
    if (invoice && asked && asked !== invoice.currency) {
      throw new BadRequestException(`Payment currency must match the invoice currency (${invoice.currency})`);
    }
    const currency = invoice?.currency ?? asked ?? (await resolveClinicCurrency(this.prisma, tenantId, body.clinicId));

    const recorded = await this.prisma.$transaction(async (tx) => {
      // D-FIN-PERIOD-CLOSE-1 U2: closed-period guard before the posted payment row is created.
      await assertPostingAllowed(tx as unknown as PeriodGuardDb, {
        tenantId, ledgerId: body.clinicId, occurredAt: new Date(), intent: "POST", writeSite: "payment.create",
        actorUserId: user.userId, actorRole: user.role, systemJob: "billing-payment", amountMinor: Math.round(total * 100),
      });
      const payment = await tx.billingPayment.create({
        data: {
          tenantId,
          clinicId: body.clinicId,
          patientId: body.patientId,
          invoiceId: body.invoiceId,
          totalAmount: new Prisma.Decimal(String(total)),
          currency,
          cashierUserId: user.userId,
          allocations: {
            create: body.allocations.map((a) => ({
              method: a.method,
              amount: new Prisma.Decimal(String(a.amount)),
            })),
          },
        },
        include: { allocations: true },
      });
      return payment;
    });
    // G01 S05-R009: the payment itself posts no revenue here; link whatever the visit's ledger already holds to this invoice's lines (after commit, derived).
    if (body.invoiceId) await syncInvoiceLedgerLinksForInvoiceAfterCommit(this.prisma, tenantId, body.invoiceId, user.userId);
    return recorded;
  }

  async closeCashierShift(
    tenantId: string,
    user: JwtUser,
    body: {
      clinicId: string;
      shiftDate: string;
      countedCash: number;
      countedCard: number;
      notes?: string;
    },
  ) {
    // The shift day is a calendar date in the CLINIC's timezone (not the server's: a +04 host or a UTC container both
    // used to shift the window and miss movements near local midnight).
    const clinic = await this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId }, select: { timezone: true } });
    const zone = clinic?.timezone?.trim() || "Africa/Cairo";
    const dayStart = DateTime.fromISO(body.shiftDate.slice(0, 10), { zone }).startOf("day");
    if (!dayStart.isValid) throw new BadRequestException("Invalid shiftDate");
    const day = dayStart.toJSDate();
    const dayEnd = dayStart.plus({ days: 1 }).toJSDate();

    const dayPayments = await this.prisma.billingPayment.findMany({
      where: { tenantId, clinicId: body.clinicId, createdAt: { gte: day, lt: dayEnd } },
      include: { allocations: true },
    });
    // a deposit turned into a payment at check-in already entered the drawer when it was taken
    const fromDeposits = new Set(
      (
        await this.prisma.patientDeposit.findMany({
          where: { tenantId, paymentId: { in: dayPayments.map((p) => p.id) } },
          select: { paymentId: true },
        })
      ).map((d) => d.paymentId),
    );
    const payments = dayPayments.filter((p) => !fromDeposits.has(p.id));
    const flat = flattenBillingPaymentAllocations(
      payments.map((p) => ({
        allocations: p.allocations.map((a) => ({ method: a.method, amount: Number(a.amount) })),
      })),
    );
    const movements = await this.prisma.cashMovement.findMany({
      where: { tenantId, clinicId: body.clinicId, createdAt: { gte: day, lt: dayEnd }, sourceType: { not: "PAYMENT" } },
      select: { direction: true, method: true, amount: true },
    });
    const { expectedCash, expectedCard } = sumExpectedCashAndCard([
      ...flat,
      ...movements.map((m) => ({ method: m.method, amount: signedMovement(m.direction, Number(m.amount)) })),
    ]);

    return this.prisma.cashierShiftClose.create({
      data: {
        tenantId,
        clinicId: body.clinicId,
        cashierUserId: user.userId,
        shiftDate: day,
        expectedCash: new Prisma.Decimal(String(expectedCash)),
        countedCash: new Prisma.Decimal(String(body.countedCash)),
        expectedCard: new Prisma.Decimal(String(expectedCard)),
        countedCard: new Prisma.Decimal(String(body.countedCard)),
        notes: body.notes?.trim() || null,
      },
    });
  }

  discountNeedsManagerApproval(discountPercent: number): boolean {
    return discountPercent > DISCOUNT_APPROVAL_THRESHOLD;
  }
}
