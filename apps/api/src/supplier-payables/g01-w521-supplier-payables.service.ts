import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import type { JwtUser } from "../auth/jwt-user";
import { isBaseCurrency } from "../common/base-currencies";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { reportingZone } from "../common/reporting-range";
import { PrismaService } from "../prisma/prisma.service";
import type { CreateSupplierBillDto, PaySupplierBillDto, ReverseSupplierPaymentDto, VoidSupplierBillDto } from "./g01-w521-supplier-payables.dto";
import {
  AGING_BUCKETS,
  SupplierPayableError,
  ageBucketOf,
  agingBasisOf,
  canMutateSupplierBills,
  canViewSupplierBills,
  decimalMinor,
  minorToText,
  openMinorOf,
  parseDay,
  parseMoneyMinor,
  planPayment,
  planPaymentReversal,
  planVoid,
  REVERSAL_REASON_CODES,
  supplierKeyOf,
  type AgingBucket,
  type SupplierBillStatus,
} from "./g01-w521-supplier-payables.core";

const PAGE_DEFAULT = 50;
const PAGE_MAX = 200;
const AGING_ROW_LIMIT = 20_000;
const STATUSES: readonly SupplierBillStatus[] = ["OPEN", "PARTLY_PAID", "PAID", "VOID"];

type BillRow = Prisma.SupplierBillGetPayload<Record<string, never>>;
type PaymentRow = Prisma.SupplierBillPaymentGetPayload<Record<string, never>>;
type ReversalRow = Prisma.SupplierPaymentReversalGetPayload<Record<string, never>>;

export interface SupplierBillView {
  id: string;
  clinicId: string;
  supplierName: string;
  billNumber: string;
  billDate: string;
  dueDate: string | null;
  currency: string;
  totalMinor: number;
  total: string;
  paidMinor: number;
  paid: string;
  openMinor: number;
  open: string;
  status: SupplierBillStatus;
  expenseId: string | null;
  createdAt: string;
  voidedAt: string | null;
  voidReasonCode: string | null;
}

export interface SupplierPaymentView {
  id: string;
  billId: string;
  amountMinor: number;
  amount: string;
  currency: string;
  paidAt: string;
  method: string;
  reference: string | null;
}

const day = (d: Date): string => d.toISOString().slice(0, 10);

export function toBillView(b: BillRow): SupplierBillView {
  const totalMinor = decimalMinor(b.totalAmount);
  const paidMinor = decimalMinor(b.paidAmount);
  const status = b.status as SupplierBillStatus;
  const openMinor = openMinorOf({ status, totalMinor, paidMinor });
  return {
    id: b.id, clinicId: b.clinicId, supplierName: b.supplierName, billNumber: b.billNumber, billDate: day(b.billDate), dueDate: b.dueDate ? day(b.dueDate) : null,
    currency: b.currency, totalMinor, total: minorToText(totalMinor), paidMinor, paid: minorToText(paidMinor), openMinor, open: minorToText(openMinor), status,
    expenseId: b.expenseId, createdAt: b.createdAt.toISOString(), voidedAt: b.voidedAt ? b.voidedAt.toISOString() : null, voidReasonCode: b.voidReasonCode,
  };
}

export function toPaymentView(p: PaymentRow): SupplierPaymentView {
  const amountMinor = decimalMinor(p.amount);
  return { id: p.id, billId: p.billId, amountMinor, amount: minorToText(amountMinor), currency: p.currency, paidAt: p.paidAt.toISOString(), method: p.method, reference: p.reference };
}

export interface SupplierPaymentReversalView {
  id: string;
  billId: string;
  paymentId: string;
  amountMinor: number;
  amount: string;
  currency: string;
  reasonCode: string;
  reversedByUserId: string;
  createdAt: string;
}

export function toReversalView(r: ReversalRow): SupplierPaymentReversalView {
  const amountMinor = decimalMinor(r.amount);
  return {
    id: r.id, billId: r.billId, paymentId: r.paymentId, amountMinor, amount: minorToText(amountMinor), currency: r.currency,
    reasonCode: r.reasonCode, reversedByUserId: r.reversedByUserId, createdAt: r.createdAt.toISOString(),
  };
}

/** Maps a pure-rule refusal to the right HTTP error; anything else is a real bug and propagates. */
function refuse(e: unknown): never {
  if (e instanceof SupplierPayableError) {
    const conflict = e.code === "OVERPAYMENT" || e.code === "BILL_ALREADY_PAID" || e.code === "BILL_VOID" || e.code === "BILL_HAS_PAYMENTS" || e.code === "PAYMENT_ALREADY_REVERSED";
    const body = { code: e.code, message: e.message };
    throw conflict ? new ConflictException(body) : new BadRequestException(body);
  }
  throw e;
}

/**
 * G01 S15 FG-04 (W521): supplier bills and their payments. Internal management records: nothing here creates revenue, posts to the ledger or moves money.
 * Tenant scoped on every query; branch scoped for clinic admins and branch managers (a bill outside the viewer's branches answers 404, like a missing one).
 */
@Injectable()
export class SupplierPayablesService {
  constructor(private readonly prisma: PrismaService) {}

  private assertView(user: JwtUser): void {
    if (!canViewSupplierBills(user)) throw new ForbiddenException("You do not have permission to view supplier bills");
  }

  private assertMutate(user: JwtUser): void {
    if (!canMutateSupplierBills(user)) throw new ForbiddenException("You do not have permission to change supplier bills");
  }

  /** `null` = every branch of the organisation. A viewer scoped to no branch sees nothing. */
  private async scopeOf(tenantId: string, user: JwtUser): Promise<string[] | null> {
    return fetchClinicScopeIds(this.prisma, tenantId, user);
  }

  private clinicFilter(scope: string[] | null, clinicId?: string): Prisma.SupplierBillWhereInput {
    if (clinicId) return scope !== null && !scope.includes(clinicId) ? { clinicId: { in: [] } } : { clinicId };
    return scope === null ? {} : { clinicId: { in: scope } };
  }

  private async loadVisible(tenantId: string, user: JwtUser, id: string): Promise<BillRow> {
    const scope = await this.scopeOf(tenantId, user);
    const bill = await this.prisma.supplierBill.findFirst({ where: { id, tenantId, ...this.clinicFilter(scope) } });
    if (!bill) throw new NotFoundException("Supplier bill not found");
    return bill;
  }

  async create(tenantId: string, user: JwtUser, dto: CreateSupplierBillDto): Promise<SupplierBillView> {
    this.assertMutate(user);
    let totalMinor: number;
    let supplierKey: string;
    let billDate: Date;
    let dueDate: Date | null = null;
    try {
      totalMinor = parseMoneyMinor(dto.totalAmount);
      supplierKey = supplierKeyOf(dto.supplierName);
      billDate = parseDay(dto.billDate, "billDate");
      if (dto.dueDate !== undefined && dto.dueDate !== null && dto.dueDate.trim() !== "") {
        dueDate = parseDay(dto.dueDate, "dueDate");
        if (dueDate.getTime() < billDate.getTime()) throw new SupplierPayableError("DUE_BEFORE_BILL", "dueDate cannot be before the bill date");
      }
    } catch (e) {
      return refuse(e);
    }
    const currency = dto.currency.trim().toUpperCase();
    if (!isBaseCurrency(currency)) throw new BadRequestException({ code: "CURRENCY_INVALID", message: "Invalid currency" });
    const billNumber = dto.billNumber.trim();
    if (!billNumber) throw new BadRequestException({ code: "BILL_NUMBER_INVALID", message: "billNumber is required" });

    const scope = await this.scopeOf(tenantId, user);
    if (scope !== null && !scope.includes(dto.clinicId)) throw new ForbiddenException("This clinic is outside your assigned scope");
    const clinic = await this.prisma.clinic.findFirst({ where: { id: dto.clinicId, tenantId }, select: { id: true } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    if (dto.expenseId) {
      const expense = await this.prisma.expense.findFirst({ where: { id: dto.expenseId, tenantId }, select: { id: true, currency: true } });
      if (!expense) throw new BadRequestException({ code: "EXPENSE_NOT_FOUND", message: "The linked expense does not exist" });
      if (expense.currency !== currency) throw new BadRequestException({ code: "EXPENSE_CURRENCY_MISMATCH", message: "The linked expense is in another currency" });
    }

    try {
      const bill = await this.prisma.$transaction(async (tx) => {
        const created = await tx.supplierBill.create({
          data: {
            tenantId, clinicId: dto.clinicId, supplierName: dto.supplierName.replace(/\s+/g, " ").trim(), supplierKey, billNumber, billDate, dueDate, currency,
            totalAmount: minorToText(totalMinor), status: "OPEN", expenseId: dto.expenseId ?? null, createdByUserId: user.userId,
          },
        });
        await tx.auditLog.create({
          data: { tenantId, actorId: user.userId, clinicId: dto.clinicId, action: "SUPPLIER_BILL_CREATE", resource: "SupplierBill", resourceId: created.id, metadata: { currency, totalMinor, billNumber } },
        });
        return created;
      });
      return toBillView(bill);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException({ code: "DUPLICATE_BILL", message: "This supplier already has a bill with this number" });
      }
      throw e;
    }
  }

  async list(
    tenantId: string,
    user: JwtUser,
    q: { clinicId?: string; status?: string; currency?: string; supplier?: string; limit?: string; cursor?: string },
  ): Promise<{ items: SupplierBillView[]; nextCursor: string | null }> {
    this.assertView(user);
    if (q.status && !STATUSES.includes(q.status as SupplierBillStatus)) throw new BadRequestException({ code: "STATUS_INVALID", message: "Unknown status" });
    if (q.currency && !isBaseCurrency(q.currency)) throw new BadRequestException({ code: "CURRENCY_INVALID", message: "Invalid currency" });
    const parsed = q.limit === undefined || q.limit === "" ? PAGE_DEFAULT : Number(q.limit);
    if (!Number.isInteger(parsed) || parsed < 1) throw new BadRequestException({ code: "LIMIT_INVALID", message: "limit must be a positive whole number" });
    const limit = Math.min(parsed, PAGE_MAX);
    const scope = await this.scopeOf(tenantId, user);
    const where: Prisma.SupplierBillWhereInput = {
      tenantId, ...this.clinicFilter(scope, q.clinicId?.trim() || undefined),
      ...(q.status ? { status: q.status } : {}), ...(q.currency ? { currency: q.currency } : {}),
      ...(q.supplier?.trim() ? { supplierKey: { contains: supplierKeyOf(q.supplier) } } : {}),
    };
    const rows = await this.prisma.supplierBill.findMany({
      where, orderBy: [{ billDate: "desc" }, { id: "desc" }], take: limit + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });
    const page = rows.slice(0, limit);
    return { items: page.map(toBillView), nextCursor: rows.length > limit ? page[page.length - 1].id : null };
  }

  async getOne(tenantId: string, user: JwtUser, id: string): Promise<SupplierBillView & { payments: SupplierPaymentView[]; reversals: SupplierPaymentReversalView[] }> {
    this.assertView(user);
    const bill = await this.loadVisible(tenantId, user, id);
    const [payments, reversals] = await Promise.all([
      this.prisma.supplierBillPayment.findMany({ where: { tenantId, billId: id }, orderBy: [{ paidAt: "asc" }, { id: "asc" }] }),
      this.prisma.supplierPaymentReversal.findMany({ where: { tenantId, billId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
    ]);
    return { ...toBillView(bill), payments: payments.map(toPaymentView), reversals: reversals.map(toReversalView) };
  }

  async pay(tenantId: string, user: JwtUser, id: string, dto: PaySupplierBillDto, now: Date = new Date()): Promise<SupplierBillView & { payment: SupplierPaymentView; replayed: boolean }> {
    this.assertMutate(user);
    let amountMinor: number;
    let paidAt = now;
    try {
      amountMinor = parseMoneyMinor(dto.amount);
      if (dto.paidAt !== undefined && dto.paidAt !== null && dto.paidAt.trim() !== "") {
        const t = DateTime.fromISO(dto.paidAt.trim(), { zone: "utc" });
        if (!t.isValid) throw new SupplierPayableError("DATE_INVALID", "paidAt must be an ISO date or timestamp");
        paidAt = t.toJSDate();
      }
    } catch (e) {
      return refuse(e);
    }
    if (paidAt.getTime() > now.getTime() + 86_400_000) throw new BadRequestException({ code: "DATE_INVALID", message: "paidAt cannot be in the future" });
    const idempotencyKey = dto.idempotencyKey?.trim() || null;
    await this.loadVisible(tenantId, user, id); // 404 for a bill the viewer may not see, before anything is locked or written

    try {
      return await this.prisma.$transaction(async (tx) => {
        // One writer at a time per bill: the row lock makes "total minus paid" safe under concurrent payments.
        const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "SupplierBill" WHERE "id" = ${id} AND "tenantId" = ${tenantId} FOR UPDATE`;
        if (locked.length !== 1) throw new NotFoundException("Supplier bill not found");
        const bill = await tx.supplierBill.findFirstOrThrow({ where: { id, tenantId } });
        if (idempotencyKey) {
          const prior = await tx.supplierBillPayment.findFirst({ where: { tenantId, idempotencyKey } });
          if (prior) {
            if (prior.billId !== id || decimalMinor(prior.amount) !== amountMinor) {
              throw new ConflictException({ code: "IDEMPOTENCY_KEY_REUSED", message: "This idempotencyKey was already used for a different payment" });
            }
            return { ...toBillView(bill), payment: toPaymentView(prior), replayed: true };
          }
        }
        if (paidAt.getTime() < bill.billDate.getTime()) throw new SupplierPayableError("DATE_INVALID", "paidAt cannot be before the bill date");
        const totalMinor = decimalMinor(bill.totalAmount);
        const plan = planPayment({ status: bill.status as SupplierBillStatus, totalMinor, paidMinor: decimalMinor(bill.paidAmount) }, amountMinor);
        const payment = await tx.supplierBillPayment.create({
          data: { tenantId, clinicId: bill.clinicId, billId: id, amount: minorToText(amountMinor), currency: bill.currency, paidAt, method: dto.method, reference: dto.reference?.trim() || null, idempotencyKey, recordedByUserId: user.userId },
        });
        const updated = await tx.supplierBill.update({ where: { id }, data: { paidAmount: minorToText(plan.paidMinor), status: plan.status } });
        await tx.auditLog.create({
          data: { tenantId, actorId: user.userId, clinicId: bill.clinicId, action: "SUPPLIER_BILL_PAYMENT", resource: "SupplierBill", resourceId: id, metadata: { paymentId: payment.id, amountMinor, currency: bill.currency, paidMinorAfter: plan.paidMinor, statusAfter: plan.status } },
        });
        return { ...toBillView(updated), payment: toPaymentView(payment), replayed: false };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && idempotencyKey) {
        const prior = await this.prisma.supplierBillPayment.findFirst({ where: { tenantId, idempotencyKey } });
        const bill = await this.prisma.supplierBill.findFirst({ where: { id, tenantId } });
        if (prior && bill && prior.billId === id && decimalMinor(prior.amount) === amountMinor) return { ...toBillView(bill), payment: toPaymentView(prior), replayed: true };
        throw new ConflictException({ code: "IDEMPOTENCY_KEY_REUSED", message: "This idempotencyKey was already used for a different payment" });
      }
      return refuse(e);
    }
  }

  /**
   * Reverse one wrong payment (FG-12). Appends a negative reversal row and reduces the bill paid total in ONE transaction under the bill row lock.
   * The original payment row is never updated or deleted. At most one reversal per payment; idempotencyKey retries replay safely.
   */
  async reversePayment(
    tenantId: string,
    user: JwtUser,
    id: string,
    paymentId: string,
    dto: ReverseSupplierPaymentDto,
    now: Date = new Date(),
  ): Promise<SupplierBillView & { reversal: SupplierPaymentReversalView; replayed: boolean }> {
    this.assertMutate(user);
    if (!REVERSAL_REASON_CODES.includes(dto?.reasonCode as (typeof REVERSAL_REASON_CODES)[number])) {
      throw new BadRequestException({ code: "REVERSAL_REASON_INVALID", message: "reasonCode is not an allowed reversal reason" });
    }
    const idempotencyKey = dto.idempotencyKey?.trim() || null;
    await this.loadVisible(tenantId, user, id);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "SupplierBill" WHERE "id" = ${id} AND "tenantId" = ${tenantId} FOR UPDATE`;
        if (locked.length !== 1) throw new NotFoundException("Supplier bill not found");
        const bill = await tx.supplierBill.findFirstOrThrow({ where: { id, tenantId } });
        if (idempotencyKey) {
          const prior = await tx.supplierPaymentReversal.findFirst({ where: { tenantId, idempotencyKey } });
          if (prior) {
            if (prior.billId !== id || prior.paymentId !== paymentId) {
              throw new ConflictException({ code: "IDEMPOTENCY_KEY_REUSED", message: "This idempotencyKey was already used for a different reversal" });
            }
            return { ...toBillView(bill), reversal: toReversalView(prior), replayed: true };
          }
        }
        const payment = await tx.supplierBillPayment.findFirst({ where: { id: paymentId, tenantId, billId: id } });
        if (!payment) throw new NotFoundException({ code: "PAYMENT_NOT_FOUND", message: "Payment not found on this bill" });
        const existing = await tx.supplierPaymentReversal.findFirst({ where: { tenantId, paymentId } });
        let plan: ReturnType<typeof planPaymentReversal>;
        try {
          plan = planPaymentReversal(
            { status: bill.status as SupplierBillStatus, totalMinor: decimalMinor(bill.totalAmount), paidMinor: decimalMinor(bill.paidAmount) },
            decimalMinor(payment.amount),
            Boolean(existing),
          );
        } catch (e) {
          return refuse(e);
        }
        const reversal = await tx.supplierPaymentReversal.create({
          data: {
            tenantId, clinicId: bill.clinicId, billId: id, paymentId, amount: minorToText(plan.reversalAmountMinor), currency: payment.currency,
            reasonCode: dto.reasonCode, reversedByUserId: user.userId, idempotencyKey, createdAt: now,
          },
        });
        const updated = await tx.supplierBill.update({ where: { id }, data: { paidAmount: minorToText(plan.paidMinor), status: plan.status } });
        await tx.auditLog.create({
          data: {
            tenantId, actorId: user.userId, clinicId: bill.clinicId, action: "SUPPLIER_PAYMENT_REVERSAL", resource: "SupplierPaymentReversal", resourceId: reversal.id,
            metadata: { paymentId, billId: id, reasonCode: dto.reasonCode, paymentMinor: decimalMinor(payment.amount), reversalAmountMinor: plan.reversalAmountMinor, paidMinorAfter: plan.paidMinor, currency: payment.currency },
          },
        });
        return { ...toBillView(updated), reversal: toReversalView(reversal), replayed: false };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const target = Array.isArray(e.meta?.target) ? (e.meta?.target as string[]).join(",") : String(e.meta?.target ?? "");
        if (target.includes("idempotencyKey") && idempotencyKey) {
          const prior = await this.prisma.supplierPaymentReversal.findFirst({ where: { tenantId, idempotencyKey } });
          const bill = await this.prisma.supplierBill.findFirst({ where: { id, tenantId } });
          if (prior && bill && prior.billId === id && prior.paymentId === paymentId) return { ...toBillView(bill), reversal: toReversalView(prior), replayed: true };
          throw new ConflictException({ code: "IDEMPOTENCY_KEY_REUSED", message: "This idempotencyKey was already used for a different reversal" });
        }
        if (target.includes("paymentId")) throw new ConflictException({ code: "PAYMENT_ALREADY_REVERSED", message: "This payment has already been reversed" });
      }
      return refuse(e);
    }
  }

  async voidBill(tenantId: string, user: JwtUser, id: string, dto: VoidSupplierBillDto, now: Date = new Date()): Promise<SupplierBillView> {
    this.assertMutate(user);
    await this.loadVisible(tenantId, user, id);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "SupplierBill" WHERE "id" = ${id} AND "tenantId" = ${tenantId} FOR UPDATE`;
        if (locked.length !== 1) throw new NotFoundException("Supplier bill not found");
        const bill = await tx.supplierBill.findFirstOrThrow({ where: { id, tenantId } });
        planVoid({ status: bill.status as SupplierBillStatus, paidMinor: decimalMinor(bill.paidAmount) });
        const updated = await tx.supplierBill.update({ where: { id }, data: { status: "VOID", voidedAt: now, voidedByUserId: user.userId, voidReasonCode: dto.reasonCode } });
        await tx.auditLog.create({
          data: { tenantId, actorId: user.userId, clinicId: bill.clinicId, action: "SUPPLIER_BILL_VOID", resource: "SupplierBill", resourceId: id, metadata: { reasonCode: dto.reasonCode, totalMinor: decimalMinor(bill.totalAmount), currency: bill.currency } },
        });
        return toBillView(updated);
      });
    } catch (e) {
      return refuse(e);
    }
  }

  /**
   * Open supplier bills as of a day, one currency, aged by due date (else bill date). A bill counts when it existed on that day and was not yet void; its
   * payments count when they were made on or before that day. Whole days are the business time zone's.
   */
  async aging(tenantId: string, user: JwtUser, q: { asOf?: string; currency?: string; clinicId?: string }, now: Date = new Date()) {
    this.assertView(user);
    const zone = await reportingZone(this.prisma, tenantId);
    let asOfDay: Date;
    try {
      asOfDay = q.asOf ? parseDay(q.asOf, "asOf") : parseDay(DateTime.fromJSDate(now).setZone(zone).toISODate()!, "asOf");
    } catch (e) {
      return refuse(e);
    }
    const currency = (q.currency?.trim() || (await this.defaultCurrency(tenantId))).toUpperCase();
    if (!isBaseCurrency(currency)) throw new BadRequestException({ code: "CURRENCY_INVALID", message: "Invalid currency" });
    const scope = await this.scopeOf(tenantId, user);
    const open = await this.openAsOf(tenantId, scope, q.clinicId?.trim() || undefined, currency, asOfDay, zone);
    const buckets = Object.fromEntries(AGING_BUCKETS.map((b) => [b, { count: 0, openMinor: 0 }])) as Record<AgingBucket, { count: number; openMinor: number }>;
    let notYetDue = { count: 0, openMinor: 0 };
    const rows = open.rows.map((r) => {
      const basis = agingBasisOf({ billDate: r.bill.billDate, dueDate: r.bill.dueDate });
      const age = ageBucketOf(basis.date, asOfDay);
      buckets[age.bucket].count += 1;
      buckets[age.bucket].openMinor += r.openMinor;
      if (age.notYetDue) notYetDue = { count: notYetDue.count + 1, openMinor: notYetDue.openMinor + r.openMinor };
      return { ...toBillView(r.bill), openMinor: r.openMinor, open: minorToText(r.openMinor), paidMinor: r.paidMinor, paid: minorToText(r.paidMinor), agingBasis: basis.basis, ageDays: age.ageDays, bucket: age.bucket, notYetDue: age.notYetDue };
    });
    return {
      currency, asOf: day(asOfDay), clinicId: q.clinicId?.trim() || null, totalOpenMinor: open.totalMinor, totalOpen: minorToText(open.totalMinor), rows: rows.length,
      complete: !open.truncated, buckets, notYetDue, items: rows,
      note: "Internal management report from bills entered in this product. Bills not entered are not counted. No currency conversion.",
    };
  }

  /** Shared with the owner finance summary figure so the two can never disagree. */
  async openAsOf(tenantId: string, scope: string[] | null, clinicId: string | undefined, currency: string, asOfDay: Date, zone: string) {
    const dayEnd = new Date(asOfDay.getTime() + 86_400_000); // bill dates are whole days: the as-of day is included
    const end = DateTime.fromISO(day(asOfDay), { zone }).plus({ days: 1 }).startOf("day").toJSDate(); // payments and voids are instants in the business zone
    const bills = await this.prisma.supplierBill.findMany({
      where: {
        tenantId, currency, ...this.clinicFilter(scope, clinicId), billDate: { lt: dayEnd },
        OR: [{ status: { not: "VOID" } }, { voidedAt: { gte: end } }],
      },
      take: AGING_ROW_LIMIT + 1,
      orderBy: [{ billDate: "asc" }, { id: "asc" }],
    });
    const truncated = bills.length > AGING_ROW_LIMIT;
    const use = truncated ? bills.slice(0, AGING_ROW_LIMIT) : bills;
    const ids = use.map((b) => b.id);
    const paid = use.length
      ? await this.prisma.supplierBillPayment.groupBy({ by: ["billId"], where: { tenantId, billId: { in: ids }, paidAt: { lt: end } }, _sum: { amount: true } })
      : [];
    const reversed = use.length
      ? await this.prisma.supplierPaymentReversal.groupBy({ by: ["billId"], where: { tenantId, billId: { in: ids }, createdAt: { lt: end } }, _sum: { amount: true } })
      : [];
    const netBy = new Map<string, number>();
    for (const p of paid) netBy.set(p.billId, (netBy.get(p.billId) ?? 0) + decimalMinor(p._sum.amount));
    for (const r of reversed) netBy.set(r.billId, (netBy.get(r.billId) ?? 0) + decimalMinor(r._sum.amount));
    const rows: { bill: BillRow; openMinor: number; paidMinor: number }[] = [];
    let totalMinor = 0;
    for (const bill of use) {
      const paidMinor = netBy.get(bill.id) ?? 0;
      const openMinor = Math.max(decimalMinor(bill.totalAmount) - paidMinor, 0);
      if (openMinor <= 0) continue;
      rows.push({ bill, openMinor, paidMinor });
      totalMinor += openMinor;
    }
    return { rows, totalMinor, truncated, scanned: use.length };
  }

  private async defaultCurrency(tenantId: string): Promise<string> {
    return (await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { baseCurrency: true } }))?.baseCurrency?.trim() || "EGP";
  }
}

