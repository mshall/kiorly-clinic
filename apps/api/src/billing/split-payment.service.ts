import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { canonical } from "../audit/audit-integrity";
import type { JwtUser } from "../auth/jwt-user";
import { normalizeIdempotencyKey } from "../patients/patient-create-idempotency.service";
import { applyVisitBalancePayment } from "../common/visit-fee-ledger";
import { postRevenue } from "../compliance/post-revenue";
import { syncInvoiceLedgerLinksAfterCommit } from "../invoices/g01-w329-invoice-ledger-link.contract";
import { resolveMarketForTenant } from "../markets/market-resolver";
import { assertPostingAllowed, type PeriodGuardDb } from "../platform/adapters/accounting-period/accounting-period-guard";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { PrismaService } from "../prisma/prisma.service";
import { canApproveRefunds, canHandlePatientMoney, lockKey, roundMoney } from "./patient-money";
import {
  decideResolution,
  effectiveOverpaymentPolicy,
  OVERPAYMENT_FLAG,
  OVERPAYMENT_STATUS,
  parseOverpaymentPolicy,
  revenuePerAllocation,
  splitOverpayment,
  summarizeOverpayments,
  type ClinicOverpaymentPolicy,
  type OverpaymentResolutionAction,
} from "./overpayment-policy";
import {
  collectionForAllocation,
  installmentReminderDaysBefore,
  installmentStatus,
  installmentsSettled,
  localDate,
  normalizeAllocations,
  type SplitAllocationInput,
  SplitPaymentError,
} from "./split-payment";

export type SplitTarget =
  | { kind: "VISIT"; encounterId: string }
  | { kind: "OPERATION"; operationId: string }
  | { kind: "SERVICE"; description: string };

export type SplitPaymentBody = {
  clinicId: string;
  patientId: string;
  allocations: SplitAllocationInput[];
  target: SplitTarget;
};

type Tx = Prisma.TransactionClient;

const LEDGER_ERRORS: Record<string, [string, string]> = {
  NO_VISIT_BALANCE: ["NO_VISIT_BALANCE", "No visit balance is due for this encounter"],
  VISIT_BALANCE_EXCEEDED: ["VISIT_BALANCE_EXCEEDED", "The parts add up to more than the visit balance"],
  ENCOUNTER_NOT_FOUND: ["ENCOUNTER_NOT_FOUND", "Encounter not found"],
};

/** MN-06 — split payments (one revenue row per method via postRevenue) and operation installment schedules. */
@Injectable()
export class SplitPaymentService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly flags?: FeatureFlagsService) {}

  private async overpaymentFlagOn(tenantId: string): Promise<boolean> {
    return this.flags ? this.flags.isEnabled(tenantId, OVERPAYMENT_FLAG).catch(() => false) : false;
  }

  private assertDesk(user: JwtUser) {
    if (!canHandlePatientMoney(user)) throw new ForbiddenException("Your role cannot record patient money");
  }

  /**
   * E31-G1: with an `Idempotency-Key` (same header as POST /patients) a retry returns the FIRST result and posts nothing; the same key with a different request is a 409.
   * Without the header nothing changes. Only a hash of tenant, user and key is stored, on the payment row, and the unique index makes two parallel retries post once.
   */
  async record(tenantId: string, user: JwtUser, body: SplitPaymentBody, idempotencyKey?: string | null) {
    const key = normalizeIdempotencyKey(idempotencyKey);
    if (!key) return this.recordCore(tenantId, user, body);
    this.assertDesk(user);
    const idem = {
      keyHash: createHash("sha256").update(`${tenantId}|${user.userId}|${key}`).digest("hex"),
      bodyHash: createHash("sha256").update(canonical({ c: body?.clinicId, p: body?.patientId, a: body?.allocations, t: body?.target })).digest("hex"),
    };
    const replay = await this.findReplay(tenantId, idem);
    if (replay) return replay;
    try {
      return await this.recordCore(tenantId, user, body, idem);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const raced = await this.findReplay(tenantId, idem); // the first of two parallel retries committed: answer with ITS result
        if (raced) return raced;
      }
      throw e;
    }
  }

  private async findReplay(tenantId: string, idem: { keyHash: string; bodyHash: string }) {
    const prior = await this.prisma.billingPayment.findUnique({ where: { tenantId_idempotencyKeyHash: { tenantId, idempotencyKeyHash: idem.keyHash } }, select: { idempotencyBodyHash: true, idempotencyResult: true } });
    if (!prior) return null;
    if (prior.idempotencyBodyHash !== idem.bodyHash || !prior.idempotencyResult) {
      throw new ConflictException({ message: "This Idempotency-Key was already used for a different payment", code: "IDEMPOTENCY_KEY_REUSED" });
    }
    return { ...(prior.idempotencyResult as Record<string, unknown>), idempotentReplay: true } as Awaited<ReturnType<SplitPaymentService["recordCore"]>> & { idempotentReplay: true };
  }

  private async recordCore(tenantId: string, user: JwtUser, body: SplitPaymentBody, idem?: { keyHash: string; bodyHash: string }) {
    this.assertDesk(user);
    let parsed: ReturnType<typeof normalizeAllocations>;
    try {
      parsed = normalizeAllocations(body.allocations);
    } catch (e) {
      if (e instanceof SplitPaymentError) throw new BadRequestException({ message: e.message, code: e.code });
      throw e;
    }
    const { allocations, total } = parsed;
    const target = body.target;
    if (!target || !["VISIT", "OPERATION", "SERVICE"].includes(target.kind)) {
      throw new BadRequestException({ message: "Say what the payment is for", code: "TARGET_REQUIRED" });
    }
    const [patient, clinic] = await Promise.all([
      this.prisma.patient.findFirst({ where: { id: body.patientId, tenantId }, select: { id: true } }),
      this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId }, select: { id: true, taxRegistrationNumber: true, invoiceVatPercent: true, overpaymentPolicy: true } }),
    ]);
    if (!patient) throw new NotFoundException("Patient not found");
    if (!clinic) throw new NotFoundException("Clinic not found");
    const market = await resolveMarketForTenant(this.prisma, tenantId);
    const flagOn = await this.overpaymentFlagOn(tenantId);
    const policy = effectiveOverpaymentPolicy(flagOn, clinic.overpaymentPolicy);

    let linkScope: { encounterId?: string | null; operationId?: string | null } = {};
    const recorded = await this.prisma.$transaction(async (tx) => {
      // Flag OFF: unchanged legacy refusal (VISIT_/OPERATION_BALANCE_EXCEEDED). Flag ON: the ledger applies the balance and reports the excess; the clinic policy decides below (a refusal rolls the whole transaction back).
      const ctx = await this.applyTarget(tx, tenantId, body, total, market.currency, flagOn);
      linkScope = { encounterId: ctx.encounterId, operationId: ctx.operationId };
      const split = splitOverpayment({
        currency: ctx.currency,
        outstanding: ctx.balanceBefore ?? total,
        received: total,
        paymentId: "pending",
        policy,
        nowMs: Date.now(),
        owner: user.userId,
      });
      if (!split.ok) {
        throw new BadRequestException({
          message: split.code === "OVERPAYMENT_PREVENTED" ? `The payment is ${split.excessAmount} more than the balance and this clinic does not accept overpayments` : "The overpayment cannot be recorded for this currency",
          code: split.code,
          excessAmount: split.excessAmount,
          balance: ctx.balanceBefore,
          currency: ctx.currency,
        });
      }
      // D-FIN-PERIOD-CLOSE-1 U2: closed-period guard before the split payment header is created.
      await assertPostingAllowed(tx as unknown as PeriodGuardDb, {
        tenantId, ledgerId: body.clinicId, occurredAt: new Date(), intent: "POST", writeSite: "payment.split.create",
        actorUserId: user.userId, actorRole: user.role, systemJob: "split-payment", amountMinor: Math.round(total * 100),
      });
      const payment = await tx.billingPayment.create({
        data: {
          tenantId,
          clinicId: body.clinicId,
          patientId: body.patientId,
          totalAmount: new Prisma.Decimal(String(total)),
          currency: ctx.currency,
          cashierUserId: user.userId,
          ...(idem ? { idempotencyKeyHash: idem.keyHash, idempotencyBodyHash: idem.bodyHash } : {}),
        },
      });
      const parts: { id: string; method: string; amount: number; revenueEntryId: string | null }[] = [];
      const revenueAmounts = revenuePerAllocation(allocations.map((x) => x.amount), split.appliedAmount);
      for (const [idx, a] of allocations.entries()) {
        const collection = collectionForAllocation(a);
        const revAmount = revenueAmounts[idx]!;
        if (revAmount <= 0) {
          // Entire allocation is excess: cash was received (drawer counts it) but it is not revenue.
          const alloc = await tx.billingPaymentAllocation.create({ data: { paymentId: payment.id, method: a.method, amount: new Prisma.Decimal(String(a.amount)), revenueEntryId: null } });
          parts.push({ id: alloc.id, method: a.method, amount: a.amount, revenueEntryId: null });
          continue;
        }
        const { revenueEntryId } = await postRevenue(tx, {
          tenantId,
          clinicId: body.clinicId,
          patientId: body.patientId,
          category: ctx.category,
          description: `${ctx.description} · ${a.method}`.slice(0, 500),
          grossAmount: revAmount,
          taxAmount: 0,
          netAmount: revAmount,
          currency: ctx.currency,
          encounterId: ctx.encounterId,
          appointmentId: ctx.appointmentId,
          operationId: ctx.operationId,
          collectionMode: collection.collectionMode,
          transferChannel: collection.transferChannel,
          transferReference: collection.transferReference,
          clinicTaxRin: clinic.taxRegistrationNumber,
          vatPercent: Number(clinic.invoiceVatPercent ?? 0),
        });
        const alloc = await tx.billingPaymentAllocation.create({
          data: { paymentId: payment.id, method: a.method, amount: new Prisma.Decimal(String(a.amount)), revenueEntryId },
        });
        parts.push({ id: alloc.id, method: a.method, amount: a.amount, revenueEntryId });
      }
      let overpayment: { id: string; policy: string; status: string; currency: string; excessAmount: number } | null = null;
      if (split.excess) {
        const row = await tx.billingOverpayment.create({
          data: {
            tenantId,
            clinicId: body.clinicId,
            patientId: body.patientId,
            paymentId: payment.id,
            currency: ctx.currency,
            policy: split.policy,
            receivedAmount: new Prisma.Decimal(String(total)),
            appliedAmount: new Prisma.Decimal(String(split.appliedAmount)),
            excessAmount: new Prisma.Decimal(String(split.excessAmount)),
            status: OVERPAYMENT_STATUS.OPEN,
            owner: user.userId,
          },
        });
        overpayment = { id: row.id, policy: row.policy, status: row.status, currency: row.currency, excessAmount: split.excessAmount };
      }
      if (ctx.installmentIds.length) {
        await tx.operationInstallment.updateMany({
          where: { id: { in: ctx.installmentIds }, paidAt: null },
          data: { paidAt: new Date(), paymentId: payment.id },
        });
      }
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: user.userId,
          clinicId: body.clinicId,
          action: "SPLIT_PAYMENT_RECORDED",
          resource: "BillingPayment",
          resourceId: payment.id,
          metadata: {
            target: target.kind,
            total,
            parts: parts.map((p) => ({ method: p.method, amount: p.amount, revenueEntryId: p.revenueEntryId })),
            installmentsPaid: ctx.installmentIds,
            ...(overpayment ? { overpayment: { policy: overpayment.policy, appliedAmount: split.appliedAmount, excessAmount: overpayment.excessAmount, currency: ctx.currency } } : {}),
          } as Prisma.InputJsonValue,
        },
      });
      const result = {
        paymentId: payment.id,
        total,
        currency: ctx.currency,
        target: target.kind,
        allocations: parts,
        remainingBalance: ctx.remaining,
        installmentsPaid: ctx.installmentIds,
        ...(overpayment ? { appliedAmount: split.appliedAmount, excessAmount: overpayment.excessAmount, overpayment } : {}),
      };
      if (idem) {
        await assertPostingAllowed(tx as unknown as PeriodGuardDb, {
          tenantId, ledgerId: body.clinicId, occurredAt: payment.createdAt, intent: "AMEND", writeSite: "payment.split.idempotency",
          actorUserId: user.userId, actorRole: user.role, systemJob: "split-payment", entryRef: payment.id,
        });
        await tx.billingPayment.update({ where: { id: payment.id }, data: { idempotencyResult: result as unknown as Prisma.InputJsonValue } });
      }
      return result;
    });
    // G01 S05-R009/R024: the entries this payment just posted are pointed at the invoice lines of the same visit/operation (after commit, derived, never blocks the payment).
    await syncInvoiceLedgerLinksAfterCommit(this.prisma, tenantId, linkScope, user.userId);
    return recorded;
  }

  private async applyTarget(tx: Tx, tenantId: string, body: SplitPaymentBody, total: number, marketCurrency: string, allowExcess = false) {
    const t = body.target;
    if (t.kind === "VISIT") {
      const enc = await tx.encounter.findFirst({ where: { id: t.encounterId, tenantId }, select: { patientId: true } });
      if (!enc || enc.patientId !== body.patientId) throw new NotFoundException("Encounter not found for this patient");
      await lockKey(tx, `visit-balance:${t.encounterId}`);
      try {
        const r = await applyVisitBalancePayment(tx, { tenantId, encounterId: t.encounterId, amount: total, allowExcess });
        return {
          category: "VISIT_FEE",
          description: `Visit fee · encounter ${t.encounterId.slice(0, 8)}…`,
          currency: r.currency,
          encounterId: t.encounterId,
          appointmentId: r.appointmentId,
          operationId: null as string | null,
          remaining: r.remaining,
          installmentIds: [] as string[],
          balanceBefore: r.balanceBefore as number | undefined,
        };
      } catch (e) {
        const mapped = e instanceof Error ? LEDGER_ERRORS[e.message] : undefined;
        if (mapped) throw new BadRequestException({ message: mapped[1], code: mapped[0] });
        throw e;
      }
    }
    if (t.kind === "OPERATION") {
      await lockKey(tx, `operation-pay:${t.operationId}`);
      const op = await tx.operation.findFirst({
        where: { id: t.operationId, tenantId },
        select: { id: true, patientId: true, totalCost: true, paidAmount: true, feeCurrency: true, installments: true },
      });
      if (!op || op.patientId !== body.patientId) throw new NotFoundException("Operation not found for this patient");
      const balance = roundMoney(Number(op.totalCost) - Number(op.paidAmount));
      if (total > balance + 0.001 && (!allowExcess || balance <= 0.001)) {
        throw new BadRequestException({ message: `The parts add up to more than the balance (${balance})`, code: "OPERATION_BALANCE_EXCEEDED", balance });
      }
      const applied = Math.min(total, balance);
      const newPaid = roundMoney(Number(op.paidAmount) + applied);
      await tx.operation.update({ where: { id: op.id }, data: { paidAmount: new Prisma.Decimal(String(newPaid)) } });
      const installmentIds = installmentsSettled(
        op.installments.map((i) => ({ id: i.id, dueOn: i.dueOn, amount: Number(i.amount), paidAt: i.paidAt })),
        roundMoney(Number(op.totalCost) - newPaid),
      );
      return {
        category: "OPERATION_PAYMENT",
        description: `Operation payment · ${op.id.slice(0, 8)}…`,
        currency: op.feeCurrency,
        encounterId: null as string | null,
        appointmentId: null as string | null,
        operationId: op.id,
        remaining: roundMoney(balance - applied),
        installmentIds,
        balanceBefore: balance as number | undefined,
      };
    }
    const description = t.description?.trim();
    if (!description) throw new BadRequestException({ message: "Describe the service being paid for", code: "DESCRIPTION_REQUIRED" });
    return {
      category: "SERVICE",
      description: description.slice(0, 200),
      currency: marketCurrency,
      encounterId: null as string | null,
      appointmentId: null as string | null,
      operationId: null as string | null,
      remaining: 0,
      installmentIds: [] as string[],
      /** A service payment has no balance to exceed, so it can never be an overpayment. */
      balanceBefore: undefined as number | undefined,
    };
  }

  // ─── FIN-05 overpayment policy, receipt, resolution ─────────────────────────

  async getOverpaymentPolicy(tenantId: string, user: JwtUser, clinicId: string) {
    this.assertDesk(user);
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { overpaymentPolicy: true } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const flagOn = await this.overpaymentFlagOn(tenantId);
    return { clinicId, stored: clinic.overpaymentPolicy, effective: effectiveOverpaymentPolicy(flagOn, clinic.overpaymentPolicy), flagEnabled: flagOn, flag: OVERPAYMENT_FLAG };
  }

  async setOverpaymentPolicy(tenantId: string, user: JwtUser, body: { clinicId: string; policy: string }) {
    if (!canApproveRefunds(user)) throw new ForbiddenException({ message: "Only a finance approver can change the overpayment policy", code: "APPROVER_NOT_AUTHORISED" });
    if (!(await this.overpaymentFlagOn(tenantId))) throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: OVERPAYMENT_FLAG });
    const policy = parseOverpaymentPolicy(body?.policy);
    if (!policy) throw new BadRequestException({ message: "Policy must be REJECT, CREDIT_ON_ACCOUNT or REFUND_PENDING", code: "POLICY_INVALID" });
    const clinic = await this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId }, select: { overpaymentPolicy: true } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    await this.prisma.$transaction(async (tx) => {
      await tx.clinic.update({ where: { id: body.clinicId }, data: { overpaymentPolicy: policy } });
      await tx.auditLog.create({
        data: { tenantId, actorId: user.userId, clinicId: body.clinicId, action: "OVERPAYMENT_POLICY_SET", resource: "Clinic", resourceId: body.clinicId, metadata: { from: clinic.overpaymentPolicy, to: policy } as Prisma.InputJsonValue },
      });
    });
    return { clinicId: body.clinicId, policy };
  }

  /** Receipt for one recorded payment: what was received, what was applied, and what happened to any excess. Read-only. */
  async receipt(tenantId: string, user: JwtUser, paymentId: string) {
    this.assertDesk(user);
    const payment = await this.prisma.billingPayment.findFirst({ where: { id: paymentId, tenantId }, include: { allocations: true } });
    if (!payment) throw new NotFoundException("Payment not found");
    const over = await this.prisma.billingOverpayment.findUnique({ where: { paymentId } });
    const total = Number(payment.totalAmount);
    return {
      paymentId: payment.id,
      clinicId: payment.clinicId,
      patientId: payment.patientId,
      currency: payment.currency,
      receivedAmount: total,
      appliedAmount: over ? Number(over.appliedAmount) : total,
      excessAmount: over ? Number(over.excessAmount) : 0,
      excessTreatment: over ? (over.policy as Exclude<ClinicOverpaymentPolicy, "REJECT">) : null,
      overpaymentStatus: over?.status ?? null,
      overpaymentId: over?.id ?? null,
      allocations: payment.allocations.map((a) => ({ method: a.method, amount: Number(a.amount) })),
      issuedAt: payment.createdAt.toISOString(),
    };
  }

  /** Open credit on account and refunds waiting for approval, per currency (never added across currencies). */
  async overpaymentBalances(tenantId: string, user: JwtUser, filter: { clinicId?: string; patientId?: string }) {
    this.assertDesk(user);
    const rows = await this.prisma.billingOverpayment.findMany({
      where: { tenantId, status: OVERPAYMENT_STATUS.OPEN, ...(filter.clinicId ? { clinicId: filter.clinicId } : {}), ...(filter.patientId ? { patientId: filter.patientId } : {}) },
      orderBy: { createdAt: "asc" },
      take: 500,
    });
    return {
      byCurrency: summarizeOverpayments(rows.map((r) => ({ currency: r.currency, policy: r.policy, status: r.status, excessAmount: Number(r.excessAmount) }))),
      items: rows.map((r) => ({ id: r.id, paymentId: r.paymentId, clinicId: r.clinicId, patientId: r.patientId, currency: r.currency, policy: r.policy, excessAmount: Number(r.excessAmount), owner: r.owner, createdAt: r.createdAt.toISOString() })),
    };
  }

  /** Resolve an open overpayment (APPLY to the patient's next charge, or REFUND). Needs a distinct approver; a replay returns the original and never posts twice. */
  async resolveOverpayment(tenantId: string, user: JwtUser, overpaymentId: string, body: { action: OverpaymentResolutionAction }) {
    this.assertDesk(user);
    return this.prisma.$transaction(async (tx) => {
      await lockKey(tx, `overpayment:${overpaymentId}`);
      const row = await tx.billingOverpayment.findFirst({ where: { id: overpaymentId, tenantId } });
      if (!row) throw new NotFoundException({ message: "Overpayment not found", code: "OVERPAYMENT_NOT_FOUND" });
      const d = decideResolution({ row, action: body?.action, approvedBy: user.userId, approverCanApprove: canApproveRefunds(user) });
      if (!d.ok) throw new (d.code === "ALREADY_RESOLVED_DIFFERENTLY" ? ConflictException : d.code === "ACTION_INVALID" ? BadRequestException : ForbiddenException)({ message: d.code, code: d.code });
      if (d.replay) return { id: row.id, status: row.status, resolution: row.resolution, resolvedBy: row.resolvedBy, replay: true };
      const upd = await tx.billingOverpayment.update({ where: { id: row.id }, data: { status: OVERPAYMENT_STATUS.RESOLVED, resolution: body.action, resolvedBy: user.userId, resolvedAt: new Date() } });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: user.userId,
          clinicId: row.clinicId,
          action: "OVERPAYMENT_RESOLVED",
          resource: "BillingOverpayment",
          resourceId: row.id,
          metadata: { action: body.action, paymentId: row.paymentId, currency: row.currency, excessAmount: Number(row.excessAmount), policy: row.policy } as Prisma.InputJsonValue,
        },
      });
      return { id: upd.id, status: upd.status, resolution: upd.resolution, resolvedBy: upd.resolvedBy, replay: false };
    });
  }

  // ─── Installments ──────────────────────────────────────────────────────────

  async listInstallments(tenantId: string, user: JwtUser, filter: { clinicId?: string; operationId?: string; status?: string }) {
    this.assertDesk(user);
    const market = await resolveMarketForTenant(this.prisma, tenantId);
    const days = installmentReminderDaysBefore(market.providerConfig);
    const today = localDate(new Date(), market.timezone);
    const rows = await this.prisma.operationInstallment.findMany({
      where: {
        tenantId,
        ...(filter.operationId ? { operationId: filter.operationId } : {}),
        ...(filter.clinicId ? { operation: { clinicId: filter.clinicId } } : {}),
        ...(filter.status === "OPEN" || filter.status === "OVERDUE" || filter.status === "DUE_SOON" ? { paidAt: null } : {}),
      },
      include: {
        operation: {
          select: {
            id: true,
            clinicId: true,
            feeCurrency: true,
            totalCost: true,
            paidAmount: true,
            patient: { select: { id: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true, phone: true } },
          },
        },
      },
      orderBy: [{ dueOn: "asc" }],
      take: 500,
    });
    const out = rows.map((r) => {
      const dueOn = r.dueOn.toISOString().slice(0, 10);
      return {
        id: r.id,
        operationId: r.operationId,
        clinicId: r.operation.clinicId,
        patientId: r.operation.patient.id,
        patientName: `${r.operation.patient.firstNameEn} ${r.operation.patient.lastNameEn}`.trim(),
        patientNameAr: [r.operation.patient.firstNameAr, r.operation.patient.lastNameAr].filter(Boolean).join(" ") || null,
        hasPhone: Boolean(r.operation.patient.phone?.trim()),
        dueOn,
        amount: Number(r.amount),
        currency: r.operation.feeCurrency,
        operationBalance: roundMoney(Number(r.operation.totalCost) - Number(r.operation.paidAmount)),
        paidAt: r.paidAt?.toISOString() ?? null,
        paymentId: r.paymentId,
        reminderSentAt: r.reminderSentAt?.toISOString() ?? null,
        status: installmentStatus(dueOn, r.paidAt, today, days),
      };
    });
    if (filter.status === "OVERDUE" || filter.status === "DUE_SOON") return out.filter((r) => r.status === filter.status);
    return out;
  }

  /** Replaces the unpaid part of an operation's installment schedule; paid installments are kept. */
  async setSchedule(tenantId: string, user: JwtUser, operationId: string, rows: { dueOn: string; amount: number }[]) {
    this.assertDesk(user);
    if (!Array.isArray(rows)) throw new BadRequestException("rows must be an array");
    const clean = rows.map((r) => {
      const amount = roundMoney(Number(r.amount));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.dueOn ?? "")) || !Number.isFinite(amount) || amount <= 0) {
        throw new BadRequestException({ message: "Each installment needs a date and a positive amount", code: "INSTALLMENT_INVALID" });
      }
      return { dueOn: r.dueOn, amount };
    });
    return this.prisma.$transaction(async (tx) => {
      await lockKey(tx, `operation-pay:${operationId}`);
      const op = await tx.operation.findFirst({
        where: { id: operationId, tenantId },
        select: { id: true, clinicId: true, totalCost: true, paidAmount: true, installments: true },
      });
      if (!op) throw new NotFoundException("Operation not found");
      const paid = op.installments.filter((i) => i.paidAt);
      const balance = roundMoney(Number(op.totalCost) - Number(op.paidAmount));
      const sum = roundMoney(clean.reduce((s, r) => s + r.amount, 0));
      if (sum > balance + 0.01) {
        throw new BadRequestException({ message: `Installments add up to more than the balance (${balance})`, code: "INSTALLMENTS_EXCEED_BALANCE", balance });
      }
      const lastPaid = paid.reduce<string | null>((m, i) => {
        const d = i.dueOn.toISOString().slice(0, 10);
        return !m || d > m ? d : m;
      }, null);
      if (lastPaid && clean.some((r) => r.dueOn < lastPaid)) {
        throw new ConflictException({ message: "New installments must fall after the last paid one", code: "INSTALLMENT_BEFORE_PAID" });
      }
      await tx.operationInstallment.deleteMany({ where: { operationId, tenantId, paidAt: null } });
      for (const r of clean) {
        await tx.operationInstallment.create({
          data: { tenantId, operationId, dueOn: new Date(`${r.dueOn}T00:00:00Z`), amount: new Prisma.Decimal(String(r.amount)) },
        });
      }
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: user.userId,
          clinicId: op.clinicId,
          action: "INSTALLMENT_SCHEDULE_SET",
          resource: "Operation",
          resourceId: operationId,
          metadata: { rows: clean, balance } as Prisma.InputJsonValue,
        },
      });
      return { operationId, balance, scheduled: sum, unscheduled: roundMoney(balance - sum) };
    });
  }
}
