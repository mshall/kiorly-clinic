/**
 * G01 S05-R056/R057 + S15 hand-total reconcile on REAL sources: invoice lines, the revenue ledger and practitioner-statement lines are matched by the
 * pure three-way core (PR 569) through the invoice-line to ledger-entry reference. Read-only except `refreshInvoice` (appends missing references).
 *
 *  period view  : keyed by ledger entry. statement = the period's attributed collected lines (same source as the doctor statements),
 *                 ledger = every collected entry of the period, invoice = the sum of the references that point at the entry.
 *  invoice view : keyed by invoice line. invoice = the line amount, ledger = the sum of its references, statement = the part of that sum whose
 *                 entry would appear on a statement (collected, not a rejected transfer, a practitioner attributable).
 * Every difference is returned explicitly with a reason class; nothing is netted off. Owners, admins and finance only; tenant-scoped throughout.
 */
import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { RevenueStatus, TransferVerificationStatus } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { canApproveRefunds } from "../billing/patient-money.contract";
import { syncInvoiceLedgerLinks, scopeOfInvoice } from "../invoices/g01-w329-invoice-ledger-link.contract";
import { resolveMarketForTenant } from "../markets/market-resolver.contract";
import { PrismaService } from "../prisma/prisma.service";
import { AGING_BUCKETS, ageDaysOf, agingBasisOf, agingBucket, classifyUnlinked, collectionState, type AgingBucket } from "./g01-w329-invoice-ledger-reconcile.core";
import { currentPeriodKey, periodRange } from "./revenue-share-engine";
import { RevenueShareService } from "./revenue-share.service";
import { reconcileThreeWay, toMinor, type ReconLine } from "./three-way-reconcile.core";

const DRILL_LIMIT = 200;
const RECEIVABLES_LIMIT = 500;
const minorOf = (d: { mul(n: number): { toNumber(): number } }) => Math.round(d.mul(100).toNumber());

@Injectable()
export class InvoiceLedgerReconcileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly share: RevenueShareService,
  ) {}

  private assertManager(user: JwtUser) {
    if (!canApproveRefunds(user)) throw new ForbiddenException("Only owners, admins and finance can reconcile invoices to the ledger");
  }

  /**
   * Statement vs invoice vs ledger for one month, per ledger entry. FG-07 (W489): answers in ONE currency (the `currency` argument, default the market
   * currency); ledger entries in any other currency are counted under `otherCurrencies` and never mixed in. No conversion, no rates.
   */
  async reconcilePeriod(tenantId: string, user: JwtUser, period?: string, currency?: string) {
    this.assertManager(user);
    const market = await resolveMarketForTenant(this.prisma, tenantId);
    const periodKey = period?.trim() || currentPeriodKey(new Date(), market.timezone);
    const range = periodRange(periodKey, market.timezone);
    const wanted = currency?.trim().toUpperCase() || market.currency;
    const collected = await this.share.collectedLines(tenantId, range);
    const entryIds = [...collected.lines.map((l) => l.id), ...collected.unattributed.map((u) => u.id)];
    const currencies = entryIds.length ? await this.prisma.revenueEntry.findMany({ where: { tenantId, id: { in: entryIds } }, select: { id: true, currency: true } }) : [];
    const currencyOf = new Map(currencies.map((c) => [c.id, c.currency]));
    const inCurrency = (id: string) => currencyOf.get(id) === wanted;
    const others = new Map<string, number>();
    for (const [id, cur] of currencyOf) if (cur !== wanted) others.set(cur, (others.get(cur) ?? 0) + 1);
    const lines = collected.lines.filter((l) => inCurrency(l.id));
    const unattributed = collected.unattributed.filter((u) => inCurrency(u.id));
    const ledger: ReconLine[] = [...lines.map((l) => ({ ref: l.id, minor: toMinor(l.net) })), ...unattributed.map((u) => ({ ref: u.id, minor: toMinor(u.net) }))];
    const statement: ReconLine[] = lines.map((l) => ({ ref: l.id, minor: toMinor(l.net) }));
    const ids = ledger.map((l) => l.ref);
    const refs = ids.length ? await this.prisma.invoiceLineLedgerLink.findMany({ where: { tenantId, revenueEntryId: { in: ids } }, select: { revenueEntryId: true, allocatedAmount: true } }) : [];
    const byEntry = new Map<string, number>();
    for (const r of refs) byEntry.set(r.revenueEntryId, (byEntry.get(r.revenueEntryId) ?? 0) + minorOf(r.allocatedAmount));
    const invoice: ReconLine[] = [...byEntry.entries()].map(([ref, minor]) => ({ ref, minor }));
    const result = reconcileThreeWay({ statement, invoice, ledger });
    const shown = result.differences.slice(0, DRILL_LIMIT);
    const meta = shown.length ? await this.prisma.revenueEntry.findMany({ where: { tenantId, id: { in: shown.map((d) => d.ref) } }, select: { id: true, category: true, encounterId: true, operationId: true, postedAt: true } }) : [];
    const metaById = new Map(meta.map((m) => [m.id, m]));
    const encIds = [...new Set(meta.map((m) => m.encounterId).filter((x): x is string => !!x))];
    const opIds = [...new Set(meta.map((m) => m.operationId).filter((x): x is string => !!x))];
    const invs = encIds.length || opIds.length ? await this.prisma.invoice.findMany({ where: { tenantId, OR: [{ encounterId: { in: encIds } }, { operationId: { in: opIds } }] }, select: { id: true, invoiceNumber: true, encounterId: true, operationId: true } }) : [];
    const invoicesFor = (e: { encounterId: string | null; operationId: string | null }) => invs.filter((i) => (e.encounterId && i.encounterId === e.encounterId) || (e.operationId && i.operationId === e.operationId));
    const differences = shown.map((d) => {
      const m = metaById.get(d.ref);
      const linked = invoicesFor({ encounterId: m?.encounterId ?? null, operationId: m?.operationId ?? null });
      return {
        ...d,
        entry: m ? { category: m.category, encounterId: m.encounterId, operationId: m.operationId, postedAt: m.postedAt.toISOString() } : null,
        invoiceMissingReason: d.invoiceMinor === null ? classifyUnlinked({ hasVisitReference: !!(m?.encounterId || m?.operationId), invoiceCountForVisit: linked.length }) : null,
        invoices: linked.map((i) => ({ id: i.id, invoiceNumber: i.invoiceNumber })),
      };
    });
    return { periodKey, currency: wanted, otherCurrencies: [...others.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([c, n]) => ({ currency: c, ledgerEntries: n })), ...result, differences, differenceCount: result.differences.length, differencesTruncated: result.differences.length > DRILL_LIMIT };
  }

  /** Expected (invoice) vs collected (ledger references) per line, with drill-down to the ledger entries, plus the three-way match. */
  async reconcileInvoice(tenantId: string, user: JwtUser, invoiceId: string) {
    this.assertManager(user);
    const inv = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, tenantId },
      select: { id: true, invoiceNumber: true, currency: true, encounterId: true, operationId: true, lines: { select: { id: true, purpose: true, amountPaid: true, sortOrder: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
    });
    if (!inv) throw new NotFoundException("Invoice not found");
    const links = await this.prisma.invoiceLineLedgerLink.findMany({
      where: { tenantId, invoiceId },
      select: {
        invoiceLineId: true,
        allocatedAmount: true,
        source: true,
        revenueEntry: { select: { id: true, category: true, status: true, transferVerificationStatus: true, postedAt: true, encounter: { select: { clinicianId: true } }, appointment: { select: { clinicianId: true } }, operation: { select: { clinicianId: true } } } },
      },
      orderBy: { createdAt: "asc" },
    });
    const ledgerByLine = new Map<string, number>();
    const statementByLine = new Map<string, number>();
    const byEntry = new Map<string, { entryId: string; category: string; status: string; postedAt: string; statementEligible: boolean; allocatedMinor: number; perLine: Record<string, number> }>();
    for (const l of links) {
      const m = minorOf(l.allocatedAmount);
      const e = l.revenueEntry;
      const eligible = e.status === RevenueStatus.POSTED && e.transferVerificationStatus !== TransferVerificationStatus.REJECTED && !!(e.encounter?.clinicianId ?? e.appointment?.clinicianId ?? e.operation?.clinicianId);
      ledgerByLine.set(l.invoiceLineId, (ledgerByLine.get(l.invoiceLineId) ?? 0) + m);
      if (eligible) statementByLine.set(l.invoiceLineId, (statementByLine.get(l.invoiceLineId) ?? 0) + m);
      const row = byEntry.get(e.id) ?? { entryId: e.id, category: e.category, status: e.status, postedAt: e.postedAt.toISOString(), statementEligible: eligible, allocatedMinor: 0, perLine: {} };
      row.allocatedMinor += m;
      row.perLine[l.invoiceLineId] = (row.perLine[l.invoiceLineId] ?? 0) + m;
      byEntry.set(e.id, row);
    }
    const invoiceLines: ReconLine[] = inv.lines.map((l) => ({ ref: l.id, minor: minorOf(l.amountPaid) }));
    const threeWay = reconcileThreeWay({
      invoice: invoiceLines,
      ledger: [...ledgerByLine.entries()].map(([ref, minor]) => ({ ref, minor })),
      statement: [...statementByLine.entries()].map(([ref, minor]) => ({ ref, minor })),
    });
    const perLine = inv.lines.map((l) => ({ lineId: l.id, purpose: l.purpose, ...collectionState(minorOf(l.amountPaid), ledgerByLine.get(l.id) ?? 0) }));
    const total = collectionState(invoiceLines.reduce((s, l) => s + l.minor, 0), [...ledgerByLine.values()].reduce((s, v) => s + v, 0));
    return {
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      currency: inv.currency,
      collection: { ...total, lines: perLine },
      entries: [...byEntry.values()].sort((a, b) => (a.postedAt < b.postedAt ? -1 : 1)),
      threeWay,
    };
  }

  /** Appends the missing references for this invoice's visit (idempotent), then answers the invoice view. */
  async refreshInvoice(tenantId: string, user: JwtUser, invoiceId: string) {
    this.assertManager(user);
    const scope = await scopeOfInvoice(this.prisma, tenantId, invoiceId);
    const sync = await syncInvoiceLedgerLinks(this.prisma, tenantId, scope, user.userId);
    return { sync: { rowsAppended: sync.rowsAppended, adjustments: sync.adjustments, unallocatableEntries: sync.unallocatableEntries }, ...(await this.reconcileInvoice(tenantId, user, invoiceId)) };
  }

  /**
   * Patient receivables from invoices: expected (invoice lines) minus collected (ledger references), aged by the invoice DUE date when it has one, otherwise by its
   * ISSUE date (W432: due dates are optional, so each row names its basis; an invoice not yet due sits in the first bucket and is flagged `notYetDue`). Invoices that show no collection although their visit holds collected ledger rows are listed apart
   * (`needsSync`): their references are missing, which is a derived-data gap, not an unpaid invoice.
   */
  async receivables(tenantId: string, user: JwtUser, opts: { asOf?: Date; clinicId?: string; currency?: string } = {}) {
    this.assertManager(user);
    const asOf = opts.asOf ?? new Date();
    const wanted = opts.currency?.trim().toUpperCase() || null;
    const clinicWhere = opts.clinicId ? { clinicId: opts.clinicId } : {};
    const invs = await this.prisma.invoice.findMany({
      where: { tenantId, issueDate: { lte: asOf }, ...clinicWhere, ...(wanted ? { currency: wanted } : {}) },
      select: { id: true, invoiceNumber: true, issueDate: true, dueDate: true, currency: true, encounterId: true, operationId: true, lines: { select: { amountPaid: true } } },
      orderBy: [{ issueDate: "asc" }, { id: "asc" }],
      take: RECEIVABLES_LIMIT + 1,
    });
    const truncated = invs.length > RECEIVABLES_LIMIT;
    const page = invs.slice(0, RECEIVABLES_LIMIT);
    const refs = page.length ? await this.prisma.invoiceLineLedgerLink.findMany({ where: { tenantId, invoiceId: { in: page.map((i) => i.id) } }, select: { invoiceId: true, allocatedAmount: true } }) : [];
    const collected = new Map<string, number>();
    for (const r of refs) collected.set(r.invoiceId, (collected.get(r.invoiceId) ?? 0) + minorOf(r.allocatedAmount));
    const unpaid = page.filter((i) => (collected.get(i.id) ?? 0) <= 0);
    const encIds = unpaid.map((i) => i.encounterId).filter((x): x is string => !!x);
    const opIds = unpaid.map((i) => i.operationId).filter((x): x is string => !!x);
    const posted = encIds.length || opIds.length
      ? await this.prisma.revenueEntry.findMany({ where: { tenantId, status: RevenueStatus.POSTED, netAmount: { gt: 0 }, OR: [{ encounterId: { in: encIds } }, { operationId: { in: opIds } }] }, select: { encounterId: true, operationId: true } })
      : [];
    const hasMoney = (i: { encounterId: string | null; operationId: string | null }) => posted.some((p) => (i.encounterId && p.encounterId === i.encounterId) || (i.operationId && p.operationId === i.operationId));
    type Row = { invoiceId: string; invoiceNumber: string; issueDate: string; dueDate: string | null; agingBasis: "DUE_DATE" | "ISSUE_DATE"; notYetDue: boolean; ageDays: number; bucket: AgingBucket; totalMinor: number; collectedMinor: number; outstandingMinor: number; state: string };
    const perCurrency = new Map<string, { rows: Row[]; needsSync: { invoiceId: string; invoiceNumber: string }[]; buckets: Record<AgingBucket, number> }>();
    const sectionOf = (c: string) => {
      const have = perCurrency.get(c);
      if (have) return have;
      const fresh = { rows: [] as Row[], needsSync: [] as { invoiceId: string; invoiceNumber: string }[], buckets: { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 } as Record<AgingBucket, number> };
      perCurrency.set(c, fresh);
      return fresh;
    };
    for (const i of page) {
      const sec = sectionOf(i.currency);
      const c = collectionState(i.lines.reduce((s, l) => s + minorOf(l.amountPaid), 0), collected.get(i.id) ?? 0);
      if (c.outstandingMinor <= 0) continue;
      if ((collected.get(i.id) ?? 0) <= 0 && hasMoney(i)) {
        sec.needsSync.push({ invoiceId: i.id, invoiceNumber: i.invoiceNumber });
        continue;
      }
      const basis = agingBasisOf(i);
      const ageDays = ageDaysOf(basis.date, asOf);
      const bucket = agingBucket(ageDays);
      sec.buckets[bucket] += c.outstandingMinor;
      sec.rows.push({ invoiceId: i.id, invoiceNumber: i.invoiceNumber, issueDate: i.issueDate.toISOString(), dueDate: i.dueDate ? i.dueDate.toISOString() : null, agingBasis: basis.basis, notYetDue: basis.basis === "DUE_DATE" && basis.date.getTime() > asOf.getTime(), ageDays, bucket, totalMinor: c.totalMinor, collectedMinor: c.collectedMinor, outstandingMinor: c.outstandingMinor, state: c.state });
    }
    const basisOf = (rows: Row[]) => (rows.length === 0 || rows.every((r) => r.agingBasis === "ISSUE_DATE") ? "ISSUE_DATE" : rows.every((r) => r.agingBasis === "DUE_DATE") ? "DUE_DATE" : "MIXED") as "ISSUE_DATE" | "DUE_DATE" | "MIXED";
    const bucketList = (sec: { rows: Row[]; buckets: Record<AgingBucket, number> }) => AGING_BUCKETS.map((b) => ({ bucket: b, outstandingMinor: sec.buckets[b], count: sec.rows.filter((r) => r.bucket === b).length }));
    // Only currencies that still hold something to collect (or references to repair) get a section; a currency with only settled invoices is not a receivable.
    const byCurrency = [...perCurrency.entries()]
      .filter(([, sec]) => sec.rows.length > 0 || sec.needsSync.length > 0)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([currency, sec]) => ({ currency, agingBasis: basisOf(sec.rows), outstandingMinor: sec.rows.reduce((s, r) => s + r.outstandingMinor, 0), buckets: bucketList(sec), invoices: sec.rows, needsSync: sec.needsSync }));
    // A filter names its currency: every other currency is listed (invoice count only), never added in. No conversion and no rates exist here.
    const excluded = wanted
      ? (await this.prisma.invoice.groupBy({ by: ["currency"], where: { tenantId, issueDate: { lte: asOf }, ...clinicWhere, currency: { not: wanted } }, _count: { _all: true } }))
          .map((g) => ({ currency: g.currency, invoices: g._count._all }))
          .sort((a, b) => (a.currency < b.currency ? -1 : 1))
      : [];
    const mixed = !wanted && byCurrency.length > 1;
    const one = wanted ? (byCurrency.find((s) => s.currency === wanted) ?? { currency: wanted, agingBasis: "ISSUE_DATE" as const, outstandingMinor: 0, buckets: bucketList({ rows: [], buckets: { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 } }), invoices: [] as Row[], needsSync: [] as { invoiceId: string; invoiceNumber: string }[] }) : byCurrency[0];
    return {
      asOf: asOf.toISOString(),
      /** The currency the top-level fields describe: the filter, or the only currency; null when empty or mixed. */
      currency: (wanted ?? (mixed ? null : (one?.currency ?? null))) as string | null,
      /** MIXED_CURRENCIES when several currencies exist and no filter was given: the top-level totals are withheld (never summed across currencies). */
      reason: mixed ? "MIXED_CURRENCIES: invoices exist in several currencies, pass a currency or read byCurrency (no conversion is done)" : (null as string | null),
      agingBasis: mixed ? ("MIXED" as const) : (one?.agingBasis ?? ("ISSUE_DATE" as const)),
      outstandingMinor: mixed ? null : (one?.outstandingMinor ?? 0),
      buckets: mixed ? [] : (one?.buckets ?? bucketList({ rows: [], buckets: { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 } })),
      invoices: mixed ? [] : (one?.invoices ?? []),
      needsSync: mixed ? [] : (one?.needsSync ?? []),
      truncated,
      byCurrency,
      excluded,
    };
  }
}
