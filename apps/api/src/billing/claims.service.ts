import {
  BadRequestException, ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  ClaimBatchStatus,
  ClaimLineStatus,
  Prisma,
  RemittanceLineMatchStatus,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaService } from "../prisma/prisma.service";
import { canApproveRefunds, canHandlePatientMoney, roundMoney } from "./patient-money";
import { insuranceRcm as rcm } from "@kiorly/engines";
import { PAYER_B2B_INVOICE_TOPIC } from "./claims";
import { parseRemittanceCsv,
  claimExportChecklist,
  exportClaimBatchCsv,
  previewRemittanceCsv,
  type ClaimExportLine,
} from "./claims-file-exchange";
import { resolveClinicCurrency } from "../common/clinic-currency";
import { getOperatingSettings } from "../org-settings/operating-settings.contract";

const num = (d: Prisma.Decimal | number | null | undefined) => (d == null ? 0 : Number(d));

/** Rows returned per work queue. */
const QUEUE_LIMIT = 500;

/** Money columns are Decimal(14,2): exact conversion to and from minor units. */
const toMinor = (d: Prisma.Decimal | null | undefined): bigint => BigInt(d ? d.mul(100).toFixed(0) : 0);
const fromMinor = (m: bigint): Prisma.Decimal => new Prisma.Decimal(m.toString()).div(100);

/** An open claim line older than this since submission is listed as overdue. Fixed until payer terms are recorded. */

@Injectable()
export class ClaimsService {
  constructor(private readonly prisma: PrismaService) {}

  private assertFinance(user: JwtUser) {
    if (!canHandlePatientMoney(user) && !canApproveRefunds(user)) {
      throw new ForbiddenException("Your role cannot manage claims");
    }
  }

  listPayers(tenantId: string) {
    return this.prisma.payerCompany.findMany({
      where: { tenantId, active: true },
      orderBy: { nameEn: "asc" },
      include: { _count: { select: { contractPrices: true, claimBatches: true } } },
    });
  }

  async upsertPayer(
    tenantId: string,
    user: JwtUser,
    body: { id?: string; nameEn: string; nameAr?: string; contractRef?: string; active?: boolean },
  ) {
    this.assertFinance(user);
    if (!body.nameEn?.trim()) throw new BadRequestException("nameEn is required");
    if (body.id) {
      const existing = await this.prisma.payerCompany.findFirst({ where: { id: body.id, tenantId } });
      if (!existing) throw new NotFoundException("Payer not found");
      return this.prisma.payerCompany.update({
        where: { id: body.id },
        data: {
          nameEn: body.nameEn.trim(),
          nameAr: body.nameAr?.trim() ?? existing.nameAr,
          contractRef: body.contractRef ?? existing.contractRef,
          active: body.active ?? existing.active,
        },
      });
    }
    return this.prisma.payerCompany.create({
      data: {
        tenantId,
        nameEn: body.nameEn.trim(),
        nameAr: body.nameAr?.trim() ?? "",
        contractRef: body.contractRef ?? null,
        active: body.active ?? true,
      },
    });
  }

  listBatches(tenantId: string, opts: { payerCompanyId?: string; status?: ClaimBatchStatus } = {}) {
    return this.prisma.claimBatch.findMany({
      where: {
        tenantId,
        ...(opts.payerCompanyId ? { payerCompanyId: opts.payerCompanyId } : {}),
        ...(opts.status ? { status: opts.status } : {}),
      },
      include: {
        payerCompany: { select: { id: true, nameEn: true, nameAr: true } },
        _count: { select: { lines: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async getBatch(tenantId: string, batchId: string) {
    const batch = await this.prisma.claimBatch.findFirst({
      where: { id: batchId, tenantId },
      include: {
        payerCompany: true,
        lines: { orderBy: { createdAt: "asc" } },
        remittances: { include: { lines: true }, orderBy: { receivedAt: "desc" } },
      },
    });
    if (!batch) throw new NotFoundException("Claim batch not found");
    return batch;
  }

  async createBatch(
    tenantId: string,
    user: JwtUser,
    body: {
      payerCompanyId: string;
      periodFrom: string;
      periodTo: string;
      currency?: string;
      invoiceIds?: string[];
    },
  ) {
    this.assertFinance(user);
    const payer = await this.prisma.payerCompany.findFirst({
      where: { id: body.payerCompanyId, tenantId, active: true },
    });
    if (!payer) throw new NotFoundException("Payer company not found");
    const periodFrom = new Date(body.periodFrom);
    const periodTo = new Date(body.periodTo);
    if (Number.isNaN(periodFrom.getTime()) || Number.isNaN(periodTo.getTime()) || periodTo < periodFrom) {
      throw new BadRequestException("Invalid period");
    }

    const invoices = await this.prisma.invoice.findMany({
      where: {
        tenantId,
        payerCompanyId: body.payerCompanyId,
        issueDate: { gte: periodFrom, lte: new Date(periodTo.getTime() + 24 * 60 * 60 * 1000 - 1) },
        ...(body.invoiceIds?.length ? { id: { in: body.invoiceIds } } : {}),
      },
      include: { lines: true },
    });
    // The batch takes its currency from the invoices on it: a request can narrow to it, never relabel it.
    const currencies = [...new Set(invoices.map((i) => i.currency))];
    const asked = body.currency?.trim().toUpperCase();
    if (currencies.length > 1) {
      throw new BadRequestException({ code: "CLAIM_BATCH_MIXED_CURRENCY", message: `The selected invoices are in ${currencies.join(", ")}: create one batch per currency` });
    }
    if (asked && currencies[0] && asked !== currencies[0]) {
      throw new BadRequestException({ code: "CLAIM_BATCH_CURRENCY_MISMATCH", message: `The invoices are in ${currencies[0]}, not ${asked}` });
    }
    const currency = currencies[0] ?? asked ?? (await this.defaultCurrency(tenantId));

    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.claimBatch.create({
        data: {
          tenantId,
          payerCompanyId: body.payerCompanyId,
          periodFrom,
          periodTo,
          currency,
          status: ClaimBatchStatus.DRAFT,
          createdByUserId: user.userId,
        },
      });

      for (const inv of invoices) {
        const lineTotal = inv.lines.reduce((s, l) => s + num(l.amountPaid), 0);
        if (lineTotal <= 0) continue;
        const already = await tx.claimLine.findFirst({
          where: { tenantId, invoiceId: inv.id, status: { not: ClaimLineStatus.REJECTED } },
        });
        if (already) continue;
        const copayPct = await this.copayPercent(tx, tenantId, body.payerCompanyId, inv.lines[0]?.serviceCatalogItemId);
        const copay = roundMoney((lineTotal * copayPct) / 100);
        const claimed = roundMoney(lineTotal - copay);
        await tx.claimLine.create({
          data: {
            tenantId,
            batchId: batch.id,
            invoiceId: inv.id,
            invoiceLineId: null,
            patientId: inv.patientId,
            externalRef: inv.invoiceNumber,
            amountClaimed: new Prisma.Decimal(claimed),
            amountCopay: new Prisma.Decimal(copay),
            status: ClaimLineStatus.PENDING,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: user.userId,
          action: "CLAIM_BATCH_CREATED",
          resource: "ClaimBatch",
          resourceId: batch.id,
          metadata: { payerCompanyId: body.payerCompanyId, invoiceCount: invoices.length },
        },
      });

      return tx.claimBatch.findUniqueOrThrow({
        where: { id: batch.id },
        include: { lines: true, payerCompany: true },
      });
    });
  }

  private async copayPercent(
    tx: Prisma.TransactionClient,
    tenantId: string,
    payerCompanyId: string,
    catalogItemId: string | null | undefined,
  ): Promise<number> {
    if (!catalogItemId) return 0;
    const price = await tx.contractServicePrice.findFirst({
      where: {
        tenantId,
        payerCompanyId,
        catalogItemId,
        effectiveFrom: { lte: new Date() },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }],
      },
      orderBy: { effectiveFrom: "desc" },
    });
    return price ? num(price.patientCopayPercent) : 0;
  }

  async submitBatch(tenantId: string, user: JwtUser, batchId: string) {
    this.assertFinance(user);
    const batch = await this.prisma.claimBatch.findFirst({
      where: { id: batchId, tenantId },
      include: { lines: true, payerCompany: true },
    });
    if (!batch) throw new NotFoundException("Claim batch not found");
    if (batch.status !== ClaimBatchStatus.DRAFT && batch.status !== ClaimBatchStatus.REJECTED) {
      throw new BadRequestException({ message: "Only draft or rejected batches can be submitted", code: "CLAIM_BATCH_NOT_SUBMITTABLE" });
    }
    if (!batch.lines.length) throw new BadRequestException("Batch has no claim lines");

    const total = batch.lines.reduce((s, l) => s + num(l.amountClaimed), 0);
    const b2bInvoiceNumber = `B2B-${batch.payerCompany.contractRef ?? batch.payerCompanyId.slice(-6)}-${Date.now()}`;
    const b2bInvoicePayload = {
      kind: "payer_claim_invoice",
      batchId: batch.id,
      payerCompanyId: batch.payerCompanyId,
      payerNameEn: batch.payerCompany.nameEn,
      invoiceNumber: b2bInvoiceNumber,
      currency: batch.currency,
      totalAmount: total,
      lineCount: batch.lines.length,
      periodFrom: batch.periodFrom.toISOString().slice(0, 10),
      periodTo: batch.periodTo.toISOString().slice(0, 10),
      lines: batch.lines.map((l) => ({
        externalRef: l.externalRef,
        amountClaimed: num(l.amountClaimed),
        amountCopay: num(l.amountCopay),
      })),
    };

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.claimBatch.update({
        where: { id: batchId },
        data: {
          status: ClaimBatchStatus.SUBMITTED,
          submittedAt: new Date(),
          b2bInvoiceNumber,
          b2bInvoicePayload,
        },
        include: { lines: true, payerCompany: true },
      });
      await tx.claimLine.updateMany({
        where: { batchId, status: { in: [ClaimLineStatus.PENDING, ClaimLineStatus.REJECTED, ClaimLineStatus.RESUBMITTED] } },
        data: { status: ClaimLineStatus.SUBMITTED, rejectionReason: null },
      });
      await tx.outboxEvent.create({
        data: {
          tenantId,
          type: PAYER_B2B_INVOICE_TOPIC,
          aggregateType: "ClaimBatch",
          aggregateId: batchId,
          target: "INTERNAL",
          status: "PENDING",
          payload: b2bInvoicePayload,
          nextAttemptAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: user.userId,
          action: "CLAIM_BATCH_SUBMITTED",
          resource: "ClaimBatch",
          resourceId: batchId,
          metadata: { b2bInvoiceNumber, totalAmount: total },
        },
      });
      return updated;
    });
  }

  async rejectLine(tenantId: string, user: JwtUser, lineId: string, reason: string) {
    this.assertFinance(user);
    if (!reason?.trim()) throw new BadRequestException("rejection reason is required");
    const line = await this.prisma.claimLine.findFirst({ where: { id: lineId, tenantId } });
    if (!line) throw new NotFoundException("Claim line not found");
    // Money already received stays visible: a settled or part-settled line is reversed first, then rejected.
    const guarded = await this.prisma.claimLine.updateMany({
      where: { id: lineId, tenantId, status: { not: ClaimLineStatus.PAID }, OR: [{ amountPaid: null }, { amountPaid: 0 }] },
      data: { status: ClaimLineStatus.REJECTED, rejectionReason: reason.trim() },
    });
    if (guarded.count !== 1) throw new ConflictException("Claim line has a payment: reverse the receipt before rejecting");
    const updated = await this.prisma.claimLine.findUniqueOrThrow({ where: { id: lineId } });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorId: user.userId,
        action: "CLAIM_LINE_REJECTED",
        resource: "ClaimLine",
        resourceId: lineId,
        metadata: { reason: reason.trim(), batchId: line.batchId },
      },
    });
    return updated;
  }

  async resubmitLine(tenantId: string, user: JwtUser, lineId: string) {
    this.assertFinance(user);
    const line = await this.prisma.claimLine.findFirst({
      where: { id: lineId, tenantId },
      include: { batch: true },
    });
    if (!line) throw new NotFoundException("Claim line not found");
    if (line.status !== ClaimLineStatus.REJECTED) {
      throw new BadRequestException({ message: "Only rejected lines can be resubmitted", code: "CLAIM_LINE_NOT_REJECTED" });
    }

    return this.prisma.$transaction(async (tx) => {
      let batchId = line.batchId;
      if (line.batch.status === ClaimBatchStatus.CLOSED || line.batch.status === ClaimBatchStatus.PAID) {
        const fresh = await tx.claimBatch.create({
          data: {
            tenantId,
            payerCompanyId: line.batch.payerCompanyId,
            periodFrom: line.batch.periodFrom,
            periodTo: line.batch.periodTo,
            currency: line.batch.currency,
            status: ClaimBatchStatus.DRAFT,
            createdByUserId: user.userId,
          },
        });
        batchId = fresh.id;
      } else if (line.batch.status === ClaimBatchStatus.SUBMITTED) {
        await tx.claimBatch.update({
          where: { id: line.batchId },
          data: { status: ClaimBatchStatus.DRAFT, submittedAt: null },
        });
      }

      const created = await tx.claimLine.create({
        data: {
          tenantId,
          batchId,
          invoiceId: line.invoiceId,
          invoiceLineId: line.invoiceLineId,
          patientId: line.patientId,
          preAuthId: line.preAuthId,
          externalRef: `${line.externalRef}-R`,
          amountClaimed: line.amountClaimed,
          amountCopay: line.amountCopay,
          status: ClaimLineStatus.RESUBMITTED,
          resubmissionOfId: line.id,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: user.userId,
          action: "CLAIM_LINE_RESUBMITTED",
          resource: "ClaimLine",
          resourceId: created.id,
          metadata: { previousLineId: line.id, batchId },
        },
      });
      return created;
    });
  }

  /** Semi-automated CSV export of a claim batch (manual / file-based partner submission). */
  async exportBatchCsv(tenantId: string, user: JwtUser, batchId: string) {
    this.assertFinance(user);
    const batch = await this.prisma.claimBatch.findFirst({
      where: { id: batchId, tenantId },
      include: { lines: { orderBy: { createdAt: "asc" } } },
    });
    if (!batch) throw new NotFoundException("Claim batch not found");
    const periodFrom = batch.periodFrom.toISOString().slice(0, 10);
    const lines: ClaimExportLine[] = batch.lines.map((l) => ({
      batchId: batch.id,
      batchExternalRef: batch.b2bInvoiceNumber ?? batch.id,
      lineId: l.id,
      externalRef: l.externalRef,
      patientRef: l.patientId,
      serviceDate: periodFrom,
      code: l.externalRef,
      amountClaimed: num(l.amountClaimed),
      currency: batch.currency,
      status: l.status,
      payerCompanyId: batch.payerCompanyId,
    }));
    const checklist = claimExportChecklist(lines);
    const csv = exportClaimBatchCsv(lines, { bom: true });
    return { checklist, csv, lineCount: lines.length, batchId: batch.id };
  }

  /** Dry-run remittance CSV against open lines — no writes. */
  async previewRemittanceCsvFile(
    tenantId: string,
    user: JwtUser,
    body: { payerCompanyId: string; batchId?: string; csvText: string },
  ) {
    this.assertFinance(user);
    if (!body.csvText?.trim()) throw new BadRequestException("csvText is required");
    const payer = await this.prisma.payerCompany.findFirst({ where: { id: body.payerCompanyId, tenantId } });
    if (!payer) throw new NotFoundException("Payer company not found");
    const claimLines = await this.prisma.claimLine.findMany({
      where: {
        tenantId,
        ...(body.batchId ? { batchId: body.batchId } : { batch: { payerCompanyId: body.payerCompanyId } }),
        status: { in: [ClaimLineStatus.SUBMITTED, ClaimLineStatus.ACCEPTED, ClaimLineStatus.PENDING, ClaimLineStatus.RESUBMITTED] },
      },
    });
    return previewRemittanceCsv(
      body.csvText,
      claimLines.map((l) => ({
        id: l.id,
        externalRef: l.externalRef,
        amountClaimed: num(l.amountClaimed),
        status: l.status,
      })),
    );
  }

  /**
   * V4.1 E2 — durable, atomic remittance import.
   * Each line is its own database transaction: INSERT receipt (unique tenantId+sourceKey, ON CONFLICT DO NOTHING) →
   * classify → lock + settle the claim line → mark the receipt APPLIED → audit. A crash at any boundary rolls the whole
   * line back, so a retry can never double-settle or lose a payment. Replays are DUPLICATE; the same identity with
   * another payload hash is quarantined (conflictCount) and never settles. Amount-only is SUGGESTED, never settled.
   */
  async importRemittance(
    tenantId: string,
    user: JwtUser,
    body: {
      payerCompanyId: string;
      batchId?: string;
      reference: string;
      currency?: string;
      lines: { externalRef: string; amount: number; lineRef?: string }[];
    },
  ) {
    this.assertFinance(user);
    const reference = body.reference?.trim();
    if (!reference) throw new BadRequestException("reference is required");
    if (!body.lines?.length) throw new BadRequestException("remittance lines required");
    const payer = await this.prisma.payerCompany.findFirst({ where: { id: body.payerCompanyId, tenantId } });
    if (!payer) throw new NotFoundException("Payer company not found");
    const currency = body.currency?.trim() || (await this.remittanceCurrency(tenantId, payer.id, body.batchId));
    if (!/^[A-Z]{3}$/.test(currency)) throw new BadRequestException("currency must be an ISO 4217 code");

    // Money: whole minor units only — never silently rounded.
    const occurrences = new Map<string, number>();
    const prepared = body.lines.map((r) => {
      const amount = Number(r.amount);
      const minor = Math.round(amount * 100);
      if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(minor) || Math.abs(amount * 100 - minor) > 1e-6) {
        throw new BadRequestException(`amount must be a non-negative amount with at most 2 decimals (got ${String(r.amount)})`);
      }
      const ref = String(r.externalRef ?? "").trim();
      if (!ref) throw new BadRequestException("externalRef is required on every line");
      const k = ref.toUpperCase();
      const n = (occurrences.get(k) ?? 0) + 1;
      occurrences.set(k, n);
      const lineRef = r.lineRef?.trim() || `${k}#${n}`;
      const line: ReturnType<typeof Object> & { tenantRef: string; payerRef: string; remittanceRef: string; lineRef: string; currency: string; externalClaimRef: string; amountMinor: number } = {
        tenantRef: tenantId, payerRef: payer.id, remittanceRef: reference, lineRef, currency, externalClaimRef: ref, amountMinor: minor,
      };
      return { line, amount: minor / 100 };
    });

    type LineResult = { lineRef: string; externalRef: string; amount: number; state: "APPLIED" | "SUGGESTED" | "NEEDS_REVIEW" | "DUPLICATE" | "REJECTED"; reason?: string; claimLineId?: string; receiptId?: string };
    const results: LineResult[] = [];
    let headerId: string | null = null;

    for (const { line, amount } of prepared) {
      const sourceKey = rcm.remittanceSourceKey(line);
      const payloadHash = rcm.remittancePayloadHash(line);
      const res = await this.prisma.$transaction(async (tx): Promise<LineResult> => {
        // serialize header find-or-create per (tenant, payer, reference, currency)
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}|${payer.id}|${reference}|${currency}`}))`;
        const inserted = await tx.$queryRaw<Array<{ id: string }>>`
          INSERT INTO "ClaimRemittanceReceipt"
            ("id","tenantId","payerCompanyId","sourceKey","payloadHash","remittanceRef","lineRef","externalRef","amountMinor","currency","state","version","createdAt","updatedAt")
          VALUES (${`rr_${randomUUID()}`},${tenantId},${payer.id},${sourceKey},${payloadHash},${reference},${line.lineRef},${line.externalClaimRef},${BigInt(line.amountMinor)},${currency},'RECEIVED',1,now(),now())
          ON CONFLICT ("tenantId","sourceKey") DO NOTHING
          RETURNING "id"`;
        const base = { lineRef: line.lineRef, externalRef: line.externalClaimRef, amount };
        if (inserted.length === 0) {
          const prev = await tx.claimRemittanceReceipt.findUniqueOrThrow({ where: { tenantId_sourceKey: { tenantId, sourceKey } } });
          if (prev.payloadHash !== payloadHash) {
            await tx.claimRemittanceReceipt.update({ where: { id: prev.id }, data: { conflictCount: { increment: 1 }, lastConflictHash: payloadHash } });
            await tx.auditLog.create({ data: { tenantId, actorId: user.userId, action: "CLAIM_REMITTANCE_CONFLICT", resource: "ClaimRemittanceReceipt", resourceId: prev.id, metadata: { reference, lineRef: line.lineRef } } });
            return { ...base, state: "NEEDS_REVIEW", reason: "PAYLOAD_CONFLICT", receiptId: prev.id };
          }
          return { ...base, state: "DUPLICATE", receiptId: prev.id, ...(prev.claimLineId ? { claimLineId: prev.claimLineId } : {}) };
        }
        const receiptId = inserted[0]!.id;

        // header (one per reference)
        let header = await tx.claimRemittance.findFirst({ where: { tenantId, payerCompanyId: payer.id, reference, currency }, orderBy: { createdAt: "asc" } });
        if (!header) {
          header = await tx.claimRemittance.create({ data: { tenantId, payerCompanyId: payer.id, batchId: body.batchId ?? null, reference, totalAmount: new Prisma.Decimal(0), currency } });
        }
        headerId = header.id;

        // Lock candidate claim lines (same tenant, payer, currency) so racing remittances serialize on the claim.
        const open = await tx.$queryRaw<Array<{ id: string; externalRef: string; outstandingMinor: bigint }>>`
          SELECT l."id", l."externalRef",
                 ((COALESCE(l."amountApproved", l."amountClaimed") - COALESCE(l."amountPaid", 0)) * 100)::bigint AS "outstandingMinor"
          FROM "ClaimLine" l JOIN "ClaimBatch" b ON b."id" = l."batchId"
          WHERE l."tenantId" = ${tenantId} AND b."payerCompanyId" = ${payer.id} AND b."currency" = ${currency}
            AND l."status" IN ('SUBMITTED','ACCEPTED','PENDING','RESUBMITTED')
            ${body.batchId ? Prisma.sql`AND l."batchId" = ${body.batchId}` : Prisma.empty}
          FOR UPDATE OF l`;
        // An exact match is against what is still outstanding, never the original claimed amount.
        const c = rcm.classifyRemittanceLine(
          open.map((o) => ({ claimId: o.id, externalClaimRef: o.externalRef, expectedMinor: Number(o.outstandingMinor), currency })),
          new Set<string>(),
          line,
        );
        let state: LineResult["state"];
        let claimLineId: string | undefined;
        if (c.state === "MATCHED") {
          await this.postSettlement(tx, { tenantId, receiptId, claimLineId: c.claimId!, payerCompanyId: payer.id, currency, amountMinor: BigInt(line.amountMinor), actorUserId: user.userId });
          state = "APPLIED";
          claimLineId = c.claimId;
        } else {
          state = c.state;
          claimLineId = c.claimId; // suggestion only; the claim is NOT touched
        }
        await tx.claimRemittanceReceipt.update({
          where: { id: receiptId },
          data: { state, remittanceId: header.id, reason: c.reason, ...(claimLineId ? { claimLineId } : {}), version: { increment: 1 } },
        });
        await tx.claimRemittanceLine.create({
          data: { remittanceId: header.id, claimLineId: state === "APPLIED" ? claimLineId! : null, externalRef: line.externalClaimRef, amount: new Prisma.Decimal(amount), status: state === "APPLIED" ? RemittanceLineMatchStatus.MATCHED : RemittanceLineMatchStatus.UNMATCHED },
        });
        await tx.auditLog.create({
          data: { tenantId, actorId: user.userId, action: "CLAIM_REMITTANCE_LINE", resource: "ClaimRemittanceReceipt", resourceId: receiptId, metadata: { reference, lineRef: line.lineRef, state, reason: c.reason } },
        });
        return { ...base, state, reason: c.reason, receiptId, ...(claimLineId ? { claimLineId } : {}) };
      });
      results.push(res);
    }

    // Header totals and batch status are derived from the durable receipts (idempotent, replay-safe).
    const header = headerId
      ? await this.prisma.$transaction(async (tx) => {
          const rs = await tx.claimRemittanceReceipt.findMany({ where: { tenantId, payerCompanyId: payer.id, remittanceRef: reference, currency } });
          const total = rs.reduce((a, r) => a + r.amountMinor, BigInt(0));
          const matched = rs.filter((r) => r.state === "APPLIED").length;
          const h = await tx.claimRemittance.update({
            where: { id: headerId! },
            data: { totalAmount: new Prisma.Decimal(Number(total) / 100), matchedCount: matched, unmatchedCount: rs.length - matched },
            include: { lines: true },
          });
          if (body.batchId) await this.refreshBatchStatus(tx, body.batchId);
          return h;
        })
      : await this.prisma.claimRemittance.findFirst({ where: { tenantId, payerCompanyId: payer.id, reference, currency }, include: { lines: true } });
    const applied = results.filter((r) => r.state === "APPLIED").length;
    const fresh = results.filter((r) => r.state !== "DUPLICATE").length;
    return {
      ...(header ?? {}),
      matchedCount: header?.matchedCount ?? applied,
      unmatchedCount: header?.unmatchedCount ?? 0,
      matchedRatio: fresh === 0 ? 1 : applied / fresh,
      results,
    } as NonNullable<typeof header> & { matchedRatio: number; results: LineResult[] };
  }

  /** The organisation's own currency, for records that have no money behind them yet. */
  private async defaultCurrency(tenantId: string): Promise<string> {
    const clinic = await this.prisma.clinic.findFirst({ where: { tenantId }, orderBy: { createdAt: "asc" }, select: { id: true } });
    return resolveClinicCurrency(this.prisma, tenantId, clinic?.id ?? "");
  }

  /** A statement without a currency takes it from the batch (or the payer's claims); several currencies must be named. */
  private async remittanceCurrency(tenantId: string, payerCompanyId: string, batchId?: string): Promise<string> {
    const batches = await this.prisma.claimBatch.findMany({ where: { tenantId, payerCompanyId, ...(batchId ? { id: batchId } : {}) }, select: { currency: true }, distinct: ["currency"] });
    if (batches.length > 1) {
      throw new BadRequestException({ code: "REMITTANCE_CURRENCY_REQUIRED", message: "This payer has claims in more than one currency: state the currency of the statement" });
    }
    return batches[0]?.currency ?? this.defaultCurrency(tenantId);
  }

  private async refreshBatchStatus(tx: Prisma.TransactionClient, batchId: string) {
    const open = [ClaimLineStatus.SUBMITTED, ClaimLineStatus.ACCEPTED, ClaimLineStatus.PENDING, ClaimLineStatus.RESUBMITTED];
    const remaining = await tx.claimLine.count({ where: { batchId, status: { in: open } } });
    const paid = await tx.claimLine.count({ where: { batchId, OR: [{ status: ClaimLineStatus.PAID }, { amountPaid: { gt: 0 } }] } });
    await tx.claimBatch.update({
      where: { id: batchId },
      data: { status: remaining === 0 && paid > 0 ? ClaimBatchStatus.PAID : paid > 0 ? ClaimBatchStatus.PARTIALLY_PAID : ClaimBatchStatus.SUBMITTED },
    });
  }

  /** Receipts that need a human: suggested, unmatched, conflicting. Never consumed by import. */
  async listReviewReceipts(tenantId: string, user: JwtUser, q: { payerCompanyId?: string }) {
    this.assertFinance(user);
    const rows = await this.prisma.claimRemittanceReceipt.findMany({
      where: { tenantId, state: { in: ["SUGGESTED", "NEEDS_REVIEW"] }, ...(q.payerCompanyId ? { payerCompanyId: q.payerCompanyId } : {}) },
      orderBy: { createdAt: "asc" },
      take: 500,
    });
    return rows.map((r) => ({ ...r, amountMinor: Number(r.amountMinor) }));
  }

  /**
   * The only writer of claim money: ledger entry + claim line balance + outbox event, inside the caller's transaction.
   * The caller holds the claim line row lock. A line is PAID only when nothing is outstanding.
   */
  private async postSettlement(
    tx: Prisma.TransactionClient,
    p: { tenantId: string; receiptId: string; claimLineId: string; payerCompanyId: string; currency: string; amountMinor: bigint; actorUserId: string },
  ) {
    const line = await tx.claimLine.findUniqueOrThrow({ where: { id: p.claimLineId } });
    const cap = toMinor(line.amountApproved ?? line.amountClaimed);
    const paid = toMinor(line.amountPaid) + p.amountMinor;
    if (paid > cap) throw new ConflictException("Amount exceeds the outstanding balance of the claim line");
    const complete = paid === cap;
    const entry = await tx.claimSettlementEntry.create({ data: { ...p, kind: "APPLY", previousLineStatus: line.status } });
    await tx.claimLine.update({
      where: { id: line.id },
      data: { amountPaid: fromMinor(paid), ...(complete ? { status: ClaimLineStatus.PAID, amountApproved: fromMinor(cap) } : {}) },
    });
    await this.emitSettlement(tx, p.tenantId, entry.id, { claimLineId: line.id, receiptId: p.receiptId, kind: "APPLY" });
    return { entry, batchId: line.batchId };
  }

  private async emitSettlement(tx: Prisma.TransactionClient, tenantId: string, entryId: string, payload: { claimLineId: string; receiptId: string; kind: string }) {
    // Opaque ids only; INTERNAL target, never sent to Kiorex.
    await tx.outboxEvent.create({ data: { tenantId, aggregateType: "ClaimSettlementEntry", aggregateId: entryId, type: "claims.settlement.posted", target: "INTERNAL", payload } });
  }

  private lineSnapshot(l: { status: string; amountClaimed: Prisma.Decimal; amountApproved: Prisma.Decimal | null; amountPaid: Prisma.Decimal | null; batchId: string; externalRef: string }) {
    return JSON.stringify([l.status, l.amountClaimed.toFixed(2), l.amountApproved?.toFixed(2) ?? null, (l.amountPaid ?? new Prisma.Decimal(0)).toFixed(2), l.batchId, l.externalRef]);
  }

  /** Row lock on the receipt: every proposal, approval and revocation of one receipt is serialized. */
  private async lockReceipt(tx: Prisma.TransactionClient, tenantId: string, receiptId: string) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "ClaimRemittanceReceipt" WHERE "id" = ${receiptId} AND "tenantId" = ${tenantId} FOR UPDATE`;
    if (rows.length === 0) throw new NotFoundException("Receipt not found");
    return tx.claimRemittanceReceipt.findUniqueOrThrow({ where: { id: receiptId } });
  }

  private async lockLine(tx: Prisma.TransactionClient, tenantId: string, claimLineId: string) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "ClaimLine" WHERE "id" = ${claimLineId} AND "tenantId" = ${tenantId} FOR UPDATE`;
    if (rows.length === 0) throw new NotFoundException("Claim line not found");
    return tx.claimLine.findUniqueOrThrow({ where: { id: claimLineId }, include: { batch: true } });
  }

  /** Tenant is enforced by lockReceipt / lockLine; this enforces payer, currency, claim, open status and balance. */
  private async assertSettleable(
    tx: Prisma.TransactionClient,
    r: { remittanceId: string | null; payerCompanyId: string; currency: string; amountMinor: bigint },
    line: Awaited<ReturnType<ClaimsService["lockLine"]>>,
  ) {
    if (line.batch.payerCompanyId !== r.payerCompanyId) throw new ConflictException("Claim line belongs to another payer than the receipt");
    if (line.batch.currency !== r.currency) throw new ConflictException(`Claim currency ${line.batch.currency} differs from receipt currency ${r.currency}`);
    if (r.remittanceId) {
      const header = await tx.claimRemittance.findUnique({ where: { id: r.remittanceId }, select: { batchId: true } });
      if (header?.batchId && header.batchId !== line.batchId) throw new ConflictException("Remittance was imported for another claim batch");
    }
    const open: ClaimLineStatus[] = [ClaimLineStatus.SUBMITTED, ClaimLineStatus.ACCEPTED, ClaimLineStatus.PENDING, ClaimLineStatus.RESUBMITTED];
    if (!open.includes(line.status)) throw new ConflictException(`Claim line is ${line.status}, not open for settlement`);
    const outstanding = toMinor(line.amountApproved ?? line.amountClaimed) - toMinor(line.amountPaid);
    if (r.amountMinor <= 0 || r.amountMinor > outstanding) throw new ConflictException("Amount exceeds the outstanding balance of the claim line (or is zero)");
  }

  private async newProposal(
    tx: Prisma.TransactionClient,
    r: { id: string; tenantId: string; amountMinor: bigint; currency: string },
    p: { kind: "SETTLE" | "REVERSE"; line: Parameters<ClaimsService["lineSnapshot"]>[0] & { id: string }; makerUserId: string; note: string | null },
  ) {
    const last = await tx.claimRemittanceProposal.aggregate({ where: { receiptId: r.id }, _max: { version: true } });
    await tx.claimRemittanceProposal.updateMany({ where: { receiptId: r.id, status: "PROPOSED" }, data: { status: "SUPERSEDED", decidedAt: new Date() } });
    const proposal = await tx.claimRemittanceProposal.create({
      data: { tenantId: r.tenantId, receiptId: r.id, version: (last._max.version ?? 0) + 1, kind: p.kind, claimLineId: p.line.id, amountMinor: r.amountMinor, currency: r.currency, lineSnapshot: this.lineSnapshot(p.line), note: p.note, makerUserId: p.makerUserId },
    });
    await tx.claimRemittanceReceipt.update({ where: { id: r.id }, data: { proposedClaimLineId: p.line.id, proposedByUserId: p.makerUserId, proposedNote: p.note, version: { increment: 1 } } });
    await tx.auditLog.create({ data: { tenantId: r.tenantId, actorId: p.makerUserId, action: "CLAIM_REMITTANCE_PROPOSED", resource: "ClaimRemittanceReceipt", resourceId: r.id, metadata: { proposalId: proposal.id, kind: p.kind, version: proposal.version, claimLineId: p.line.id } } });
    return { ...proposal, amountMinor: Number(proposal.amountMinor) };
  }

  /** Maker step: propose which claim line a reviewable receipt settles. Nothing is settled yet. */
  async proposeReceiptResolution(tenantId: string, user: JwtUser, receiptId: string, body: { claimLineId: string; note?: string; overrideRefMismatch?: boolean }) {
    this.assertFinance(user);
    return this.prisma.$transaction(async (tx) => {
      const r = await this.lockReceipt(tx, tenantId, receiptId);
      if (r.state !== "SUGGESTED" && r.state !== "NEEDS_REVIEW") throw new BadRequestException(`Receipt is ${r.state}, not reviewable`);
      const line = await this.lockLine(tx, tenantId, body.claimLineId);
      await this.assertSettleable(tx, r, line);
      const note = body.note?.trim() || null;
      if (line.externalRef.trim().toUpperCase() !== r.externalRef.trim().toUpperCase() && !(body.overrideRefMismatch && note)) {
        throw new ConflictException("Claim reference differs from the receipt reference: set overrideRefMismatch and give a note");
      }
      return this.newProposal(tx, r, { kind: "SETTLE", line, makerUserId: user.userId, note });
    });
  }

  /** Maker step of a reversal: the original ledger entry stays; approval writes the compensating entry. */
  async proposeReceiptReversal(tenantId: string, user: JwtUser, receiptId: string, body: { reason: string }) {
    this.assertFinance(user);
    const reason = body.reason?.trim();
    if (!reason) throw new BadRequestException("reason is required");
    return this.prisma.$transaction(async (tx) => {
      const r = await this.lockReceipt(tx, tenantId, receiptId);
      if (r.state !== "APPLIED" || !r.claimLineId) throw new BadRequestException(`Receipt is ${r.state}, only an APPLIED receipt can be reversed`);
      const line = await this.lockLine(tx, tenantId, r.claimLineId);
      return this.newProposal(tx, r, { kind: "REVERSE", line, makerUserId: user.userId, note: reason });
    });
  }

  /** Withdraws a not-yet-applied receipt (payer cancelled the advice). Open proposals are superseded. */
  async revokeReceipt(tenantId: string, user: JwtUser, receiptId: string, body: { reason: string }) {
    this.assertFinance(user);
    const reason = body.reason?.trim();
    if (!reason) throw new BadRequestException("reason is required");
    return this.prisma.$transaction(async (tx) => {
      const r = await this.lockReceipt(tx, tenantId, receiptId);
      if (r.state !== "SUGGESTED" && r.state !== "NEEDS_REVIEW") throw new BadRequestException(`Receipt is ${r.state}, cannot be revoked (reverse an applied receipt)`);
      await tx.claimRemittanceProposal.updateMany({ where: { receiptId: r.id, status: "PROPOSED" }, data: { status: "SUPERSEDED", decidedByUserId: user.userId, decidedAt: new Date() } });
      const done = await tx.claimRemittanceReceipt.update({ where: { id: r.id }, data: { state: "REJECTED", reason: "REVOKED", version: { increment: 1 } } });
      await tx.auditLog.create({ data: { tenantId, actorId: user.userId, action: "CLAIM_REMITTANCE_REVOKED", resource: "ClaimRemittanceReceipt", resourceId: r.id, metadata: { reason } } });
      return { ...done, amountMinor: Number(done.amountMinor) };
    });
  }

  /** Checker step (must differ from the maker): applies one exact proposal version once, in a single transaction. */
  async approveReceiptResolution(tenantId: string, user: JwtUser, receiptId: string, body: { proposalId: string }) {
    this.assertFinance(user);
    return this.prisma.$transaction(async (tx) => {
      const r = await this.lockReceipt(tx, tenantId, receiptId);
      const p = await tx.claimRemittanceProposal.findFirst({ where: { id: body?.proposalId ?? "", tenantId, receiptId } });
      if (!p) throw new NotFoundException("Proposal not found for this receipt (the maker step is missing)");
      if (p.status !== "PROPOSED") throw new ConflictException(`Proposal is ${p.status === "APPROVED" ? "already APPLIED" : "superseded"} (receipt is ${r.state})`);
      if (p.makerUserId === user.userId) throw new ForbiddenException("The maker cannot approve their own resolution — a different user must check it");
      const expected = p.kind === "SETTLE" ? ["SUGGESTED", "NEEDS_REVIEW"] : ["APPLIED"];
      if (!expected.includes(r.state)) throw new ConflictException(`Receipt is ${r.state}: this proposal can no longer be applied`);
      if (p.amountMinor !== r.amountMinor || p.currency !== r.currency) throw new ConflictException("Receipt changed since the proposal");
      const line = await this.lockLine(tx, tenantId, p.claimLineId);
      if (this.lineSnapshot(line) !== p.lineSnapshot) throw new ConflictException("Claim line changed since the proposal: propose again");
      // compare-and-set on the proposal version
      const cas = await tx.claimRemittanceProposal.updateMany({ where: { id: p.id, status: "PROPOSED" }, data: { status: "APPROVED", decidedByUserId: user.userId, decidedAt: new Date() } });
      if (cas.count !== 1) throw new ConflictException("Proposal was decided by someone else");

      if (p.kind === "SETTLE") {
        await this.assertSettleable(tx, r, line);
        await this.postSettlement(tx, { tenantId, receiptId: r.id, claimLineId: line.id, payerCompanyId: r.payerCompanyId, currency: r.currency, amountMinor: r.amountMinor, actorUserId: user.userId });
      } else {
        const applied = await tx.claimSettlementEntry.findFirst({ where: { tenantId, receiptId: r.id, kind: "APPLY" } });
        if (!applied) throw new ConflictException("No ledger entry to reverse");
        const entry = await tx.claimSettlementEntry.create({
          data: { tenantId, receiptId: r.id, claimLineId: line.id, payerCompanyId: r.payerCompanyId, currency: r.currency, amountMinor: -applied.amountMinor, kind: "REVERSAL", reversesEntryId: applied.id, previousLineStatus: line.status, actorUserId: user.userId },
        });
        const paid = toMinor(line.amountPaid) - applied.amountMinor;
        if (paid < 0) throw new ConflictException("Reversal would make the paid amount negative");
        await tx.claimLine.update({
          where: { id: line.id },
          data: { amountPaid: fromMinor(paid), ...(line.status === ClaimLineStatus.PAID ? { status: applied.previousLineStatus as ClaimLineStatus } : {}) },
        });
        await this.emitSettlement(tx, tenantId, entry.id, { claimLineId: line.id, receiptId: r.id, kind: "REVERSAL" });
      }

      const done = await tx.claimRemittanceReceipt.update({
        where: { id: r.id },
        data: { state: p.kind === "SETTLE" ? "APPLIED" : "REVERSED", claimLineId: line.id, approvedByUserId: user.userId, reason: p.kind === "SETTLE" ? "REVIEWED_MAKER_CHECKER" : "REVERSED_MAKER_CHECKER", version: { increment: 1 } },
      });
      if (r.remittanceId) {
        await tx.claimRemittanceLine.updateMany({
          where: { remittanceId: r.remittanceId, externalRef: r.externalRef, claimLineId: p.kind === "SETTLE" ? null : line.id },
          data: p.kind === "SETTLE" ? { claimLineId: line.id, status: RemittanceLineMatchStatus.MATCHED } : { status: RemittanceLineMatchStatus.UNMATCHED },
        });
      }
      await this.refreshBatchStatus(tx, line.batchId);
      await tx.auditLog.create({ data: { tenantId, actorId: user.userId, action: p.kind === "SETTLE" ? "CLAIM_REMITTANCE_REVIEW_APPROVED" : "CLAIM_REMITTANCE_REVERSED", resource: "ClaimRemittanceReceipt", resourceId: r.id, metadata: { makerId: p.makerUserId, proposalId: p.id, claimLineId: line.id } } });
      return { ...done, amountMinor: Number(done.amountMinor) };
    });
  }

  /** Manual payer statement (CSV: externalRef,amount). Any bad row rejects the whole file before anything is written. */
  async importStatementCsv(tenantId: string, user: JwtUser, body: { payerCompanyId: string; reference: string; csvText: string; batchId?: string; currency?: string }) {
    this.assertFinance(user);
    const parsed = parseRemittanceCsv(body.csvText ?? "");
    if (parsed.problems.length) {
      throw new BadRequestException(`Statement rejected: ${parsed.problems.map((p) => `row ${p.row}: ${p.detail}`).join("; ")}`);
    }
    return this.importRemittance(tenantId, user, { payerCompanyId: body.payerCompanyId, reference: body.reference, batchId: body.batchId, currency: body.currency, lines: parsed.rows.map((x) => ({ externalRef: x.externalRef, amount: x.amount })) });
  }

  /** Lines whose paid amount disagrees with the ledger. Report only: a correction is a reversal, never an edit. */
  async reconcileSettlements(tenantId: string, user: JwtUser) {
    this.assertFinance(user);
    const drift = await this.prisma.$queryRaw<Array<{ claimLineId: string; paidMinor: bigint; ledgerMinor: bigint }>>`
      SELECT l."id" AS "claimLineId", (COALESCE(l."amountPaid", 0) * 100)::bigint AS "paidMinor", COALESCE(SUM(e."amountMinor"), 0)::bigint AS "ledgerMinor"
      FROM "ClaimLine" l LEFT JOIN "ClaimSettlementEntry" e ON e."claimLineId" = l."id" AND e."tenantId" = l."tenantId"
      WHERE l."tenantId" = ${tenantId}
      GROUP BY l."id"
      HAVING (COALESCE(l."amountPaid", 0) * 100)::bigint <> COALESCE(SUM(e."amountMinor"), 0)::bigint
      LIMIT ${QUEUE_LIMIT + 1}`;
    return { truncated: drift.length > QUEUE_LIMIT, drift: drift.slice(0, QUEUE_LIMIT).map((d) => ({ claimLineId: d.claimLineId, paid: Number(d.paidMinor) / 100, ledger: Number(d.ledgerMinor) / 100 })) };
  }

  /** Insurance Control Center work queues. Ageing runs from the immutable batch submission date, never updatedAt. */
  async insuranceQueues(tenantId: string, user: JwtUser, now: Date = new Date()) {
    this.assertFinance(user);
    const { claimOverdueDays } = await getOperatingSettings(this.prisma, tenantId);
    const receipts = await this.prisma.claimRemittanceReceipt.findMany({ where: { tenantId, state: { in: ["SUGGESTED", "NEEDS_REVIEW"] } }, orderBy: { createdAt: "asc" }, take: QUEUE_LIMIT + 1 });
    const conflicts = await this.prisma.claimRemittanceReceipt.findMany({ where: { tenantId, conflictCount: { gt: 0 } }, orderBy: { createdAt: "asc" }, take: QUEUE_LIMIT + 1 });
    const awaiting = await this.prisma.claimRemittanceProposal.findMany({ where: { tenantId, status: "PROPOSED" }, orderBy: { createdAt: "asc" }, take: QUEUE_LIMIT + 1 });
    const partial = await this.prisma.claimLine.findMany({
      where: { tenantId, amountPaid: { gt: 0 }, status: { notIn: [ClaimLineStatus.PAID, ClaimLineStatus.REJECTED] } },
      include: { batch: { select: { submittedAt: true, currency: true, payerCompanyId: true } } },
      orderBy: { createdAt: "asc" },
      take: QUEUE_LIMIT + 1,
    });
    const money = <T extends { amountMinor: bigint }>(x: T) => ({ ...x, amountMinor: Number(x.amountMinor) });
    const denialWhere = { tenantId, status: { in: ["OPEN", "IN_PROGRESS", "APPEALED"] } };
    const preauthWhere = { tenantId, status: { in: ["SUBMITTED", "IN_REVIEW"] } };
    const overdueWhere = {
      tenantId,
      status: { in: [ClaimLineStatus.SUBMITTED, ClaimLineStatus.ACCEPTED, ClaimLineStatus.RESUBMITTED] },
      batch: { submittedAt: { lt: new Date(now.getTime() - claimOverdueDays * 86_400_000) } },
    };
    const [denials, denialTotal, preauths, preauthTotal, overdue, overdueTotal] = await Promise.all([
      this.prisma.claimDenialWork.findMany({ where: denialWhere, orderBy: { createdAt: "asc" }, take: 500, select: { id: true, claimLineId: true, reasonCode: true, status: true, createdAt: true } }),
      this.prisma.claimDenialWork.count({ where: denialWhere }),
      this.prisma.insurancePreauthorisation.findMany({ where: preauthWhere, orderBy: { createdAt: "asc" }, take: 500, select: { id: true, payerCompanyId: true, status: true, currency: true, totalMinor: true, createdAt: true } }),
      this.prisma.insurancePreauthorisation.count({ where: preauthWhere }),
      this.prisma.claimLine.findMany({ where: overdueWhere, include: { batch: { select: { submittedAt: true, currency: true, payerCompanyId: true } } }, orderBy: [{ batch: { submittedAt: "asc" } }, { id: "asc" }], take: 500 }),
      this.prisma.claimLine.count({ where: overdueWhere }),
    ]);
    const ledger = await this.reconcileSettlements(tenantId, user);
    const truncated = {
      receipts: receipts.length > QUEUE_LIMIT,
      conflicts: conflicts.length > QUEUE_LIMIT,
      awaitingApproval: awaiting.length > QUEUE_LIMIT,
      partiallyPaid: partial.length > QUEUE_LIMIT,
      ledgerDrift: ledger.truncated,
    };
    for (const rows of [receipts, conflicts, awaiting, partial]) rows.splice(QUEUE_LIMIT);
    return {
      /** false: a queue holds more rows than were returned, so its length is not the total. */
      complete: !Object.values(truncated).some(Boolean),
      truncated,
      denials,
      preauthorisations: preauths,
      overdue: overdue.map((l) => ({
        claimLineId: l.id,
        externalRef: l.externalRef,
        payerCompanyId: l.batch.payerCompanyId,
        currency: l.batch.currency,
        outstanding: Number(toMinor(l.amountApproved ?? l.amountClaimed) - toMinor(l.amountPaid)) / 100,
        ageDays: Math.floor((now.getTime() - l.batch.submittedAt!.getTime()) / 86_400_000),
      })),
      /** Full counts: the lists above stop at 500. */
      totals: { denials: denialTotal, preauthorisations: preauthTotal, overdue: overdueTotal },
      overdueAfterDays: claimOverdueDays,
      suggested: receipts.filter((r) => r.state === "SUGGESTED").map(money),
      needsReview: receipts.filter((r) => r.state === "NEEDS_REVIEW").map(money),
      conflicts: conflicts.map(money),
      awaitingApproval: awaiting.map(money),
      partiallyPaid: partial.map((l) => {
        const ageDays = l.batch.submittedAt ? Math.max(0, Math.floor((now.getTime() - l.batch.submittedAt.getTime()) / 86_400_000)) : null;
        return {
          claimLineId: l.id,
          externalRef: l.externalRef,
          payerCompanyId: l.batch.payerCompanyId,
          currency: l.batch.currency,
          outstanding: Number(toMinor(l.amountApproved ?? l.amountClaimed) - toMinor(l.amountPaid)) / 100,
          ageDays,
          bucket: ageDays === null ? "NEEDS_REVIEW" : ageDays <= 30 ? "0-30" : ageDays <= 60 ? "31-60" : ageDays <= 90 ? "61-90" : "90+",
        };
      }),
      ledgerDrift: ledger.drift,
    };
  }
}
