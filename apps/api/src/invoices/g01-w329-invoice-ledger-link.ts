/**
 * G01 S05-R009: DB side of the invoice-line to revenue-ledger-entry reference. The planning is pure (g01-w329-invoice-ledger-allocation.core.ts);
 * this file reads the invoice(s) and ledger entries of ONE visit or operation inside the caller's tenant, appends the planned rows, and audits.
 *
 * Invariants: tenant-scoped reads (another tenant's invoice answers the same 404 as a missing one), one advisory lock per visit/operation so concurrent
 * syncs cannot interleave, idempotent (a second run appends nothing and writes no audit), append-only (the DB refuses UPDATE and direct DELETE),
 * no existing invoice or revenue row is touched, and no new revenue is ever posted from here.
 */
import { Logger, NotFoundException } from "@nestjs/common";
import { Prisma, TransferVerificationStatus } from "@prisma/client";
import { lockKey } from "../billing/patient-money.contract";
import type { PrismaService } from "../prisma/prisma.service";
import { expectedEntryMinor, plannedLinkRows, type AllocLine, type ExistingPair } from "./g01-w329-invoice-ledger-allocation.core";

const log = new Logger("InvoiceLedgerLink");
const minor = (d: Prisma.Decimal): number => Math.round(d.mul(100).toNumber());
const amount = (m: number): Prisma.Decimal => new Prisma.Decimal(m).div(100);

export type LinkScope = { encounterId?: string | null; operationId?: string | null };
export type LinkSyncResult = { scope: LinkScope; invoices: number; entries: number; rowsAppended: number; adjustments: number; unallocatableEntries: string[] };

/** Resolve the visit/operation an invoice belongs to (tenant-scoped; a foreign or missing id is the same NotFound). */
export async function scopeOfInvoice(prisma: PrismaService, tenantId: string, invoiceId: string): Promise<LinkScope & { clinicId: string }> {
  const inv = await prisma.invoice.findFirst({ where: { id: invoiceId, tenantId }, select: { clinicId: true, encounterId: true, operationId: true } });
  if (!inv) throw new NotFoundException("Invoice not found");
  return { clinicId: inv.clinicId, encounterId: inv.encounterId, operationId: inv.operationId };
}

/** Append the missing references for every invoice line of this visit/operation. Safe to repeat, safe to run concurrently. */
export async function syncInvoiceLedgerLinks(prisma: PrismaService, tenantId: string, scope: LinkScope, actorId?: string | null): Promise<LinkSyncResult> {
  const encounterId = scope.encounterId?.trim() || null;
  const operationId = scope.operationId?.trim() || null;
  const empty: LinkSyncResult = { scope: { encounterId, operationId }, invoices: 0, entries: 0, rowsAppended: 0, adjustments: 0, unallocatableEntries: [] };
  if (!encounterId && !operationId) return empty;
  const where = encounterId ? { encounterId } : { operationId: operationId! };
  return prisma.$transaction(async (tx) => {
    await lockKey(tx, `invoice-ledger:${tenantId}:${encounterId ?? operationId}`);
    const invoices = await tx.invoice.findMany({
      where: { tenantId, ...where },
      select: { id: true, clinicId: true, createdAt: true, lines: { select: { id: true, amountPaid: true, sortOrder: true } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    if (!invoices.length) return empty;
    const clinicId = invoices[0]!.clinicId;
    const lineOwner = new Map<string, { invoiceId: string }>();
    const lines: AllocLine[] = [];
    let order = 0;
    for (const inv of invoices) {
      for (const l of [...inv.lines].sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1))) {
        lineOwner.set(l.id, { invoiceId: inv.id });
        lines.push({ id: l.id, weightMinor: minor(l.amountPaid), order: order++ });
      }
    }
    const entries = await tx.revenueEntry.findMany({
      where: { tenantId, clinicId, ...where },
      select: { id: true, status: true, netAmount: true, transferVerificationStatus: true },
      orderBy: [{ postedAt: "asc" }, { id: "asc" }],
    });
    const existingRows = await tx.invoiceLineLedgerLink.findMany({
      where: { tenantId, revenueEntryId: { in: entries.map((e) => e.id) }, invoiceLineId: { in: lines.map((l) => l.id) } },
      select: { invoiceLineId: true, revenueEntryId: true, allocatedAmount: true },
    });
    const existingByEntry = new Map<string, Map<string, ExistingPair>>();
    for (const r of existingRows) {
      const m = existingByEntry.get(r.revenueEntryId) ?? new Map<string, ExistingPair>();
      const cur = m.get(r.invoiceLineId) ?? { sumMinor: 0, count: 0 };
      m.set(r.invoiceLineId, { sumMinor: cur.sumMinor + minor(r.allocatedAmount), count: cur.count + 1 });
      existingByEntry.set(r.revenueEntryId, m);
    }
    const data: Prisma.InvoiceLineLedgerLinkCreateManyInput[] = [];
    const touchedEntries = new Set<string>();
    const unallocatable: string[] = [];
    let adjustments = 0;
    for (const e of entries) {
      const expectedMinor = expectedEntryMinor({ status: e.status, netMinor: minor(e.netAmount), transferRejected: e.transferVerificationStatus === TransferVerificationStatus.REJECTED });
      const existing = existingByEntry.get(e.id) ?? new Map<string, ExistingPair>();
      const rows = plannedLinkRows({ entryId: e.id, expectedMinor, lines, existing });
      if (!rows.length && expectedMinor !== 0 && !lines.some((l) => l.weightMinor > 0)) unallocatable.push(e.id);
      for (const r of rows) {
        touchedEntries.add(e.id);
        if (r.source === "ADJUSTMENT") adjustments++;
        data.push({ tenantId, clinicId, invoiceId: lineOwner.get(r.invoiceLineId)!.invoiceId, invoiceLineId: r.invoiceLineId, revenueEntryId: r.revenueEntryId, allocatedAmount: amount(r.allocatedMinor), source: r.source, linkKey: r.linkKey, actorId: actorId ?? null });
      }
    }
    // The advisory lock serialises writers of this visit; skipDuplicates keeps a lost race (same key) an idempotent no-op instead of an error.
    const written = data.length ? (await tx.invoiceLineLedgerLink.createMany({ data, skipDuplicates: true })).count : 0;
    if (written > 0) {
      await tx.auditLog.create({
        data: {
          tenantId,
          clinicId,
          actorId: actorId ?? null,
          action: "INVOICE_LEDGER_LINKED",
          resource: "Invoice",
          resourceId: invoices[0]!.id,
          metadata: { encounterId, operationId, rowsAppended: written, adjustments, entryIds: [...touchedEntries], invoiceIds: invoices.map((i) => i.id) } as Prisma.InputJsonValue,
        },
      });
    }
    return { scope: { encounterId, operationId }, invoices: invoices.length, entries: entries.length, rowsAppended: written, adjustments, unallocatableEntries: unallocatable };
  });
}

/**
 * Called AFTER the money transaction commits. The reference is derived data (a later sync repairs a miss and the reconcile reports an unlinked
 * entry), so a failure here must never undo or block a payment or an invoice: it is logged and swallowed.
 */
export async function syncInvoiceLedgerLinksAfterCommit(prisma: PrismaService, tenantId: string, scope: LinkScope, actorId?: string | null): Promise<void> {
  try {
    await syncInvoiceLedgerLinks(prisma, tenantId, scope, actorId);
  } catch (e) {
    log.warn(`invoice ledger link sync failed (will be repaired by the next sync): ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Same, for a caller that only knows the invoice (tenant-scoped lookup inside the guarded block). */
export async function syncInvoiceLedgerLinksForInvoiceAfterCommit(prisma: PrismaService, tenantId: string, invoiceId: string, actorId?: string | null): Promise<void> {
  try {
    const scope = await scopeOfInvoice(prisma, tenantId, invoiceId);
    await syncInvoiceLedgerLinks(prisma, tenantId, scope, actorId);
  } catch (e) {
    log.warn(`invoice ledger link sync failed (will be repaired by the next sync): ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Batch backfill for existing invoices (idempotent, tenant-scoped, keyset-paged). Not scheduled anywhere: a LIVE run is a data backfill and stays founder-gated. */
export async function backfillInvoiceLedgerLinks(prisma: PrismaService, tenantId: string, opts: { afterInvoiceId?: string; limit?: number; actorId?: string | null } = {}): Promise<{ processed: number; rowsAppended: number; nextCursor: string | null }> {
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 500);
  const invs = await prisma.invoice.findMany({
    where: { tenantId, ...(opts.afterInvoiceId ? { id: { gt: opts.afterInvoiceId } } : {}) },
    select: { id: true, encounterId: true, operationId: true },
    orderBy: { id: "asc" },
    take: limit,
  });
  const seen = new Set<string>();
  let rowsAppended = 0;
  for (const inv of invs) {
    const key = inv.encounterId ? `e:${inv.encounterId}` : inv.operationId ? `o:${inv.operationId}` : null;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    rowsAppended += (await syncInvoiceLedgerLinks(prisma, tenantId, { encounterId: inv.encounterId, operationId: inv.operationId }, opts.actorId)).rowsAppended;
  }
  return { processed: invs.length, rowsAppended, nextCursor: invs.length === limit ? invs[invs.length - 1]!.id : null };
}
