/**
 * G01 S15 owner finance summary: one read model that puts sales, collections, expenses, net cash movement, patient receivables, supplier liabilities,
 * practitioner dues, overdue items, mismatches, discounts, voids and expected receipts side by side, each with its definition, source, coverage,
 * last update and drill-down (see the core for the envelope rules). Read-only. Same viewers and the same branch scope as the money-position endpoint;
 * the ledger figures come from the very function that endpoint uses, so the two can never disagree.
 *
 * Unavailable stays unavailable: practitioner dues for a branch view (statements belong to a practitioner, not a branch), supplier liabilities when the
 * supplier payables source is not wired, and every figure for a viewer with no branch assigned are returned with a reason and no value. Supplier
 * liabilities (FG-04, W521) are the open balance of the supplier bills entered in this product: an internal management figure, never a statutory one.
 */
import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { ExpenseStatus, Prisma, RevenueStatus, TransferVerificationStatus } from "@prisma/client";
import { DateTime } from "luxon";
import type { JwtUser } from "../auth/jwt-user";
import { isBaseCurrency } from "../common/base-currencies";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { reportingZone, resolveReportingRange } from "../common/reporting-range";
import { PrismaService } from "../prisma/prisma.service";
import { PractitionerDuesAccruedService } from "../revenue-share/g01-w521-practitioner-dues-accrued.contract";
import { InvoiceLedgerReconcileService } from "../revenue-share/g01-s15a-reconcile.contract";
import { SupplierPayablesService } from "../supplier-payables/g01-w521-supplier-payables.contract";
import { parseDay } from "../supplier-payables/g01-w521-supplier-payables.core";
import { canViewMoneyPosition } from "./dashboard.service";
import {
  FIGURE_KIND_DEFINITIONS,
  available,
  cashBalances,
  groupByKind,
  lineDiscountMinor,
  newestUpdate,
  recordedResultMinor,
  toMinor,
  unavailable,
  type Figure,
  type FigureCoverage,
  type FigureSpec,
} from "./g01-s15a-owner-finance-summary.core";
import { moneyPosition as readMoneyPosition } from "./money-position";

const ROW_LIMIT = 20_000;
const HORIZON_DAYS = 30;

type ClinicWhere = { clinicId?: string | { in: string[] } };

export interface OwnerFinanceSummary {
  currency: string;
  from: string;
  to: string;
  timeZone: string;
  clinicId: string | null;
  scope: FigureCoverage["scope"];
  generatedAt: string;
  /** Newest change among every source row behind every figure. */
  lastUpdated: string | null;
  figures: Figure[];
  groups: Record<string, string[]>;
  kindDefinitions: typeof FIGURE_KIND_DEFINITIONS;
  notes: string[];
}

@Injectable()
export class OwnerFinanceSummaryService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly reconcile?: InvoiceLedgerReconcileService,
    @Optional() private readonly supplierPayables?: SupplierPayablesService,
    @Optional() private readonly duesAccrued?: PractitionerDuesAccruedService,
  ) {}

  async summary(
    tenantId: string,
    viewer: JwtUser,
    query: { from?: string; to?: string; clinicId?: string; currency?: string } = {},
    now: Date = new Date(),
  ): Promise<OwnerFinanceSummary> {
    if (!canViewMoneyPosition(viewer)) throw new ForbiddenException("You do not have permission to view the owner finance summary");

    const zone = await reportingZone(this.prisma, tenantId);
    const { start, end, from, to } = resolveReportingRange(query.from, query.to, zone, now);
    const endExclusive = new Date(end.getTime() + 1);
    const clinicId = query.clinicId?.trim() || undefined;
    const requestedCurrency = query.currency?.trim() || undefined;
    if (requestedCurrency && !isBaseCurrency(requestedCurrency)) throw new BadRequestException("Invalid currency");

    const clinic = clinicId ? await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { id: true, defaultCurrency: true } }) : null;
    if (clinicId && !clinic) throw new NotFoundException("Clinic not found");
    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, viewer);
    if (clinicId && scopeIds !== null && !scopeIds.includes(clinicId)) throw new ForbiddenException("This clinic is outside your assigned scope");

    let currency = requestedCurrency;
    if (!currency) {
      const fallback = clinic?.defaultCurrency?.trim();
      currency = fallback || (await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { baseCurrency: true } }))?.baseCurrency?.trim() || "EGP";
    }

    const scope: FigureCoverage["scope"] = clinicId ? "BRANCH" : scopeIds === null ? "ORGANISATION" : scopeIds.length ? "ASSIGNED_BRANCHES" : "NONE";
    const clinicWhere: ClinicWhere = clinicId ? { clinicId } : scopeIds !== null ? { clinicId: { in: scopeIds } } : {};
    const base = { from, to, scope, clinicId: clinicId ?? null };
    const cov = (c: Partial<FigureCoverage> & { rows: number }): FigureCoverage => ({ ...base, excluded: [], complete: true, note: null, ...c });
    const q = (extra: Record<string, string> = {}) => ({ from, to, ...(clinicId ? { clinicId } : {}), currency, ...extra });

    const figures: Figure[] = [];
    if (scope === "NONE") {
      for (const s of this.allSpecs(currency, cov({ rows: 0 }), q)) figures.push(unavailable(s, "NO_BRANCH_ASSIGNED: this viewer has no branch in scope, so there is nothing to total"));
      return this.wrap({ currency, from, to, zone, clinicId, scope, now, figures });
    }

    const [position, ledgerMeta, receivables, expenses, cash, dues, instalments, mismatches, discounts, voids, invoiceRec, ledgerDiff, supplier, accrued] = await Promise.all([
      readMoneyPosition(this.prisma, tenantId, { from: start, to: endExclusive }, { ...(clinicId ? { clinicId } : scopeIds !== null ? { clinicIds: scopeIds } : {}), currency }),
      this.ledgerMeta(tenantId, clinicWhere, currency, start, endExclusive),
      this.receivablesOpen(tenantId, clinicWhere, currency, endExclusive),
      this.expenses(tenantId, clinicWhere, currency, start, endExclusive),
      this.cash(tenantId, clinicWhere, currency, start, endExclusive),
      scope === "ORGANISATION" ? this.practitionerDues(tenantId, currency) : Promise.resolve(null),
      this.instalments(tenantId, clinicWhere, currency, zone, now),
      this.mismatches(tenantId, clinicWhere, currency, start, endExclusive),
      this.discounts(tenantId, clinicWhere, currency, start, endExclusive),
      this.voids(tenantId, clinicWhere, currency, start, endExclusive),
      this.invoiceReceivables(tenantId, viewer, clinicWhere, { currency, scope, clinicId, end, to }),
      this.invoiceLedgerDifferences(tenantId, viewer, { scope, from, to, currency }),
      this.supplierLiabilities(tenantId, scopeIds, clinicId, currency, to, zone),
      this.practitionerDuesAccrued(tenantId, scope, from, to, currency),
    ]);

    const billedMinor = toMinor(position.billed);
    const collectedMinor = toMinor(position.collected);
    const refundedMinor = toMinor(position.refunded);
    const ledgerSrc = { name: "RevenueEntry", filter: "POSTED and RECEIVABLE rows of the period and currency, rejected transfers excluded (same rule as money-position)" };

    figures.push(
      available(
        {
          key: "sales", label: "Sales (billed)", kind: "REVENUE", unit: "MONEY", currency,
          definition: "Charges raised in the period: collected + outstanding. Refunds are not negative charges. Not money received.",
          source: ledgerSrc, coverage: cov({ rows: ledgerMeta.rows, excluded: ledgerMeta.excluded }), lastUpdated: ledgerMeta.lastUpdated,
          drillDown: { route: "/dashboards/money-position", query: q() },
        },
        billedMinor,
      ),
      available(
        {
          key: "collections", label: "Collections", kind: "CASH", unit: "MONEY", currency,
          definition: "Money received in the period: POSTED rows with a non-negative net amount, excluding rejected transfers.",
          source: ledgerSrc, coverage: cov({ rows: ledgerMeta.rows, excluded: ledgerMeta.excluded }), lastUpdated: ledgerMeta.lastUpdated,
          drillDown: { route: "/dashboards/money-position", query: q() },
          breakdown: { refunded: position.refunded, netCollected: position.netCollected },
        },
        collectedMinor,
      ),
      available(
        {
          key: "expenses", label: "Expenses (approved)", kind: "EXPENSE", unit: "MONEY", currency,
          definition: "Approved expenses with an incurred date in the period. Pending and rejected expenses are not counted.",
          source: { name: "Expense", filter: "status APPROVED, incurredAt in the period, same currency" },
          coverage: cov({ rows: expenses.rows, excluded: expenses.excluded }), lastUpdated: expenses.lastUpdated,
          drillDown: { route: "/reports/profit-loss", query: q() },
        },
        expenses.minor,
      ),
    );

    const bal = cashBalances(cash.openingMinor, cash.inMinor, cash.outMinor);
    const cashSrc = { name: "CashMovement", filter: "every recorded money movement (payments, deposits, package sales, refunds) of the period and currency" };
    const cashCov = cov({ rows: cash.rows, excluded: cash.excluded, complete: true, note: "Recorded movements only: expenses and bank fees are not cash movements here." });
    figures.push(
      available(
        {
          key: "netCashMovement", label: "Net cash movement", kind: "CASH", unit: "MONEY", currency,
          definition: "Money in minus money out recorded at the cashier in the period (all payment methods). Expenses are not included.",
          source: cashSrc, coverage: cashCov, lastUpdated: cash.lastUpdated, drillDown: { route: "/dashboards/owner-finance-summary/cash-movements", query: q() },
          breakdown: { in: cash.inMinor / 100, out: cash.outMinor / 100 },
        },
        bal.netMinor,
      ),
      available(
        {
          key: "cashOpeningBalance", label: "Opening balance of recorded cash movements", kind: "CASH", unit: "MONEY", currency,
          definition: "Everything recorded before the period started (in minus out). A running total of movements since the first one, not a bank or till balance.",
          source: cashSrc, coverage: { ...cashCov, note: `First recorded movement: ${cash.firstAt ?? "none"}.` }, lastUpdated: cash.lastUpdated, drillDown: { route: "/dashboards/owner-finance-summary/cash-movements", query: q() },
        },
        bal.openingMinor,
      ),
      available(
        {
          key: "cashClosingBalance", label: "Closing balance of recorded cash movements", kind: "CASH", unit: "MONEY", currency,
          definition: "Opening balance plus the net cash movement of the period. A running total of movements, not a bank or till balance.",
          source: cashSrc, coverage: { ...cashCov, note: `First recorded movement: ${cash.firstAt ?? "none"}.` }, lastUpdated: cash.lastUpdated, drillDown: { route: "/dashboards/owner-finance-summary/cash-movements", query: q() },
        },
        bal.closingMinor,
      ),
      available(
        {
          key: "recordedResult", label: "Recorded result (cash basis)", kind: "PROFIT", unit: "MONEY", currency,
          definition: FIGURE_KIND_DEFINITIONS.PROFIT + " Computed as collected - refunded - approved expenses.",
          source: { name: "RevenueEntry + Expense", filter: "the collections, refunds and expenses figures of this summary" },
          coverage: cov({ rows: ledgerMeta.rows + expenses.rows, note: "Cost of goods, payroll accruals and depreciation are not part of it unless recorded as approved expenses." }),
          lastUpdated: newestUpdate(figures), drillDown: null,
          breakdown: { collected: position.collected, refunded: position.refunded, expenses: expenses.minor / 100 },
        },
        recordedResultMinor(collectedMinor, refundedMinor, expenses.minor),
      ),
      available(
        {
          key: "patientReceivables", label: "Patient receivables (open at period end)", kind: "RECEIVABLE", unit: "MONEY", currency,
          definition: "Still owed by patients at the end of the period: RECEIVABLE ledger rows with a positive amount posted up to the period end (not limited to the period).",
          source: { name: "RevenueEntry", filter: "status RECEIVABLE, net amount > 0, posted before the period end, rejected transfers excluded" },
          coverage: cov({ rows: receivables.rows, note: "Aging is by due date where an invoice has one, otherwise by issue date; each row in the drill-down names its basis." }), lastUpdated: receivables.lastUpdated,
          drillDown: { route: "/revenue-share/invoice-ledger/receivables", query: { ...(clinicId ? { clinicId } : {}), asOf: to } },
        },
        receivables.minor,
      ),
    );

    const invRecSpec: FigureSpec = {
      key: "invoiceReceivables", label: "Invoice receivables (expected minus collected)", kind: "RECEIVABLE", unit: "MONEY", currency,
      definition: "Open amount on invoices issued up to the period end: what the invoice lines expect minus what the revenue ledger shows collected through the invoice-line references. Aged by issue date.",
      source: { name: "Invoice + InvoiceLineLedgerLink", filter: "invoices issued up to the period end in this currency, one visit per invoice" },
      coverage: cov({ rows: invoiceRec.rows, excluded: invoiceRec.excluded, complete: invoiceRec.complete, note: "Aging is by due date where set, else issue date. Invoices whose references are missing are counted apart, not as unpaid." }),
      lastUpdated: invoiceRec.lastUpdated, drillDown: { route: "/revenue-share/invoice-ledger/receivables", query: { ...(clinicId ? { clinicId } : {}), asOf: to } },
      breakdown: invoiceRec.buckets,
    };
    figures.push(invoiceRec.reason ? unavailable(invRecSpec, invoiceRec.reason) : available(invRecSpec, invoiceRec.minor));
    const diffSpec: FigureSpec = {
      key: "invoiceLedgerDifferences", label: "Invoice, statement and ledger differences", kind: "CONTROL", unit: "COUNT", currency: null,
      definition: "Ledger entries of the calendar month whose amount is missing from, or differs between, the invoice references, the practitioner statements and the ledger. Every difference is listed in the drill-down.",
      source: { name: "RevenueEntry + InvoiceLineLedgerLink + DoctorStatement lines", filter: "the period view of the invoice-ledger reconciliation for this month" },
      coverage: cov({ rows: ledgerDiff.rows, complete: true, note: "Organisation-wide and one calendar month at a time." }), lastUpdated: ledgerDiff.lastUpdated,
      drillDown: { route: "/revenue-share/invoice-ledger/period", query: { period: from.slice(0, 7) } },
    };
    figures.push(ledgerDiff.reason ? unavailable(diffSpec, ledgerDiff.reason) : available(diffSpec, ledgerDiff.count));

    const supplierSpec: FigureSpec = {
      key: "supplierLiabilities", label: "Supplier liabilities (open bills)", kind: "LIABILITY", unit: "MONEY", currency,
      definition: "Money still owed to suppliers on the bills entered in this product, at the end of the period: bill totals minus the payments recorded up to that day. Void bills are not counted. Internal management figure, not a statutory liability.",
      source: { name: "SupplierBill + SupplierBillPayment", filter: "bills dated up to the period end in this currency that were not yet void, minus payments dated up to the period end" },
      coverage: cov({ rows: supplier?.rows ?? 0, excluded: supplier?.excluded ?? [], complete: false, note: supplier && supplier.anyBills ? "Only bills entered here are counted; a bill nobody entered is not a number. Aging is by due date where set, else bill date." : "No supplier bill has been entered yet, so this is zero by record, not by confirmation." }),
      lastUpdated: supplier?.lastUpdated ?? null, drillDown: { route: "/supplier-bills/aging", query: { ...(clinicId ? { clinicId } : {}), asOf: to, currency } },
    };
    figures.push(supplier ? available(supplierSpec, supplier.minor) : unavailable(supplierSpec, "SOURCE_NOT_AVAILABLE: the supplier payables source is not wired in this service"));

    const duesSpec: FigureSpec = {
      key: "practitionerDues", label: "Practitioner dues (approved, unpaid)", kind: "LIABILITY", unit: "MONEY", currency,
      definition: "Net payable on approved practitioner statements that are not yet paid (share + adjustments - payouts). Draft statements are not counted because they can still change.",
      source: { name: "DoctorStatement", filter: "status APPROVED, same currency, net payable > 0" },
      coverage: cov({ rows: dues?.rows ?? 0, excluded: dues?.excluded ?? [], complete: false, note: "Statements exist only for periods somebody opened; a period never opened has no statement yet." }),
      lastUpdated: dues?.lastUpdated ?? null, drillDown: { route: "/revenue-share/statements", query: {} },
    };
    figures.push(dues ? available(duesSpec, dues.minor) : unavailable(duesSpec, "NOT_BRANCH_SCOPED: statements belong to a practitioner across the organisation, not to a branch"));

    const ok = accrued && "minor" in accrued ? accrued : null;
    const accruedSpec: FigureSpec = {
      key: "practitionerDuesAccrued", label: "Practitioner share earned, not yet on an approved statement", kind: "ESTIMATE", unit: "MONEY", currency,
      definition: "Estimate of what practitioners earned from collected revenue in this calendar month and that is not yet on an approved or paid statement: the live share by the current share rules, minus what an approved or paid statement already holds. Draft statements do not count as approved. Never added to the approved-and-unpaid figure. Internal management estimate, not a statutory liability.",
      source: { name: "RevenueEntry + CommissionRule + DoctorStatement", filter: "POSTED collected rows of the month in the statement currency, the active share rules, approved and paid statements of the month; nothing is written" },
      coverage: cov({
        rows: ok ? ok.rows : 0,
        excluded: ok
          ? [
              { reason: "other currency (never added in)", rows: ok.otherCurrencyRows },
              { reason: "collected rows with no doctor (kept by the clinic)", rows: ok.unattributed.rows },
              { reason: "approved or paid statements above the live share (not netted against other doctors)", rows: ok.lockedAboveLive },
              { reason: "approved or paid statements that could not be read (counted as nothing)", rows: ok.lockedUnreadable },
            ]
          : [],
        complete: ok ? ok.lockedUnreadable === 0 : false,
        note: ok
          ? `Basis: collected revenue, as on the statements (billed basis needs an accountant decision). ${ok.rulesActive} share rule(s) in force now${ok.rulesNewest ? `, newest from ${ok.rulesNewest.toISOString().slice(0, 10)}` : ""}; a rule change changes the estimate. Collected revenue no rule matched (${(ok.unmatchedNetMinor / 100).toFixed(2)}) stays with the clinic and is not in this figure.`
          : null,
      }),
      lastUpdated: ok ? ok.lastUpdated : null, drillDown: { route: "/revenue-share/statements", query: { period: from.slice(0, 7) } },
      breakdown: ok ? { doctors: ok.doctors, unmatchedNetMinor: ok.unmatchedNetMinor, unattributedNetMinor: ok.unattributed.netMinor } : null,
    };
    figures.push(ok ? available(accruedSpec, ok.minor) : unavailable(accruedSpec, (accrued && !("minor" in accrued) ? accrued.reason : null) ?? "SOURCE_NOT_AVAILABLE: the accrued practitioner dues source is not wired in this service"));

    figures.push(
      available(
        {
          key: "overdueItems", label: "Overdue instalments", kind: "RECEIVABLE", unit: "MONEY", currency,
          definition: "Unpaid operation instalments whose due date is before today (business zone).",
          source: { name: "OperationInstallment", filter: "paidAt and paymentId empty, dueOn before today, operation fee currency = currency" },
          coverage: cov({ rows: instalments.overdueRows, complete: false, note: "Instalments only: invoice overdue-by-terms is read from the receivables drill-down, where open invoices are aged by due date when set, else by issue date." }),
          lastUpdated: instalments.lastUpdated, drillDown: { route: "/revenue-share/invoice-ledger/receivables", query: { ...(clinicId ? { clinicId } : {}), asOf: to } },
          breakdown: { count: instalments.overdueRows },
        },
        instalments.overdueMinor,
      ),
      available(
        {
          key: "mismatches", label: "Mismatches to review", kind: "CONTROL", unit: "COUNT", currency: null,
          definition: "Payments whose allocations do not add up to the amount that should be allocated, plus transfers whose verification was rejected, in the period.",
          source: { name: "BillingPayment + BillingPaymentAllocation + RevenueEntry", filter: "payments and ledger rows of the period and currency; payments with a recorded overpayment are compared with the applied amount" },
          coverage: cov({ rows: mismatches.checked, excluded: mismatches.excluded, note: "The invoice-to-ledger three-way difference list is in the drill-down." }), lastUpdated: mismatches.lastUpdated,
          drillDown: { route: "/revenue-share/invoice-ledger/period", query: { period: from.slice(0, 7) } },
          breakdown: { paymentAllocationDifferences: mismatches.allocation, rejectedTransfers: mismatches.rejected },
        },
        mismatches.allocation + mismatches.rejected,
      ),
      discounts.truncated
        ? unavailable(
            {
              key: "discounts", label: "Discounts given", kind: "CONTROL", unit: "MONEY", currency,
              definition: "Discount on invoice lines issued in the period (quantity x unit price less the line charge).",
              source: { name: "InvoiceLine", filter: "lines with a unit price and a discount percent above zero on invoices issued in the period" },
              coverage: cov({ rows: 0 }), lastUpdated: null, drillDown: null,
            },
            `TOO_MANY_ROWS: more than ${ROW_LIMIT} discounted lines, narrow the period`,
          )
        : available(
            {
              key: "discounts", label: "Discounts given", kind: "CONTROL", unit: "MONEY", currency,
              definition: "Discount on invoice lines issued in the period (quantity x unit price less the line charge).",
              source: { name: "InvoiceLine", filter: "lines with a unit price and a discount percent above zero on invoices issued in the period" },
              coverage: cov({ rows: discounts.rows, excluded: discounts.excluded, complete: false, note: "Who gave a discount and when it was changed is not recorded; lines without a unit price carry no discount information." }),
              lastUpdated: discounts.lastUpdated, drillDown: null, breakdown: { linesNeedingApproval: discounts.needingApproval },
            },
            discounts.minor,
          ),
      available(
        {
          key: "voids", label: "Voided ledger entries", kind: "CONTROL", unit: "COUNT", currency: null,
          definition: "(Amount in the summary currency.) Ledger entries voided that were posted in the period. A void zeroes the entry, so the amount removed comes from the void record written with the void (breakdown), never from the entry.",
          source: { name: "RevenueEntry + RevenueVoidRecord", filter: "entries with status VOID posted in the period; amount, actor and reason from the void records of those entries" },
          coverage: cov({
            rows: voids.rows,
            complete: voids.withoutRecord === 0,
            excluded: [{ reason: "voided before the void record existed (amount, actor and reason not recoverable)", rows: voids.withoutRecord }, { reason: "void records in another currency (never added in)", rows: voids.otherCurrencyRecords }],
            note: voids.withoutRecord === 0 ? null : "Entries voided before void records were written have no recoverable amount, so the voided amount covers only the entries that have a record.",
          }),
          lastUpdated: voids.lastUpdated, drillDown: null,
          breakdown: { voidedAmount: voids.amountMinor / 100, recordedVoids: voids.recordedRows, voidedByDistinctActors: voids.actors },
        },
        voids.rows,
      ),
      available(
        {
          key: "expectedReceipts", label: `Expected receipts (next ${HORIZON_DAYS} days)`, kind: "ESTIMATE", unit: "MONEY", currency,
          definition: `Unpaid operation instalments due from today to ${HORIZON_DAYS} days ahead. An estimate from a schedule: never revenue, never cash.`,
          source: { name: "OperationInstallment", filter: "paidAt and paymentId empty, dueOn from today through the horizon, operation fee currency = currency" },
          coverage: cov({ rows: instalments.expectedRows, complete: false, note: "Only scheduled instalments; nothing is guessed for patients without a schedule." }), lastUpdated: instalments.lastUpdated,
          drillDown: null, breakdown: { count: instalments.expectedRows },
        },
        instalments.expectedMinor,
      ),
    );

    return this.wrap({ currency, from, to, zone, clinicId, scope, now, figures });
  }

  private wrap(a: { currency: string; from: string; to: string; zone: string; clinicId: string | undefined; scope: FigureCoverage["scope"]; now: Date; figures: Figure[] }): OwnerFinanceSummary {
    return {
      currency: a.currency, from: a.from, to: a.to, timeZone: a.zone, clinicId: a.clinicId ?? null, scope: a.scope, generatedAt: a.now.toISOString(),
      lastUpdated: newestUpdate(a.figures), figures: a.figures, groups: groupByKind(a.figures), kindDefinitions: FIGURE_KIND_DEFINITIONS,
      notes: ["Revenue, cash, profit and estimates are different kinds and are never added together.", "A figure marked UNAVAILABLE has no value on purpose; it is not zero."],
    };
  }

  private allSpecs(currency: string, coverage: FigureCoverage, q: () => Record<string, string>): FigureSpec[] {
    const src = { name: "none", filter: "no branch in scope" };
    const mk = (key: string, label: string, kind: FigureSpec["kind"], unit: FigureSpec["unit"]): FigureSpec => ({ key, label, kind, unit, currency: unit === "MONEY" ? currency : null, definition: label, source: src, coverage, lastUpdated: null, drillDown: null });
    void q;
    return [
      mk("sales", "Sales (billed)", "REVENUE", "MONEY"), mk("collections", "Collections", "CASH", "MONEY"), mk("expenses", "Expenses (approved)", "EXPENSE", "MONEY"),
      mk("netCashMovement", "Net cash movement", "CASH", "MONEY"), mk("cashOpeningBalance", "Opening balance of recorded cash movements", "CASH", "MONEY"),
      mk("cashClosingBalance", "Closing balance of recorded cash movements", "CASH", "MONEY"), mk("recordedResult", "Recorded result (cash basis)", "PROFIT", "MONEY"),
      mk("patientReceivables", "Patient receivables (open at period end)", "RECEIVABLE", "MONEY"), mk("invoiceReceivables", "Invoice receivables (expected minus collected)", "RECEIVABLE", "MONEY"), mk("invoiceLedgerDifferences", "Invoice, statement and ledger differences", "CONTROL", "COUNT"), mk("supplierLiabilities", "Supplier liabilities (open bills)", "LIABILITY", "MONEY"),
      mk("practitionerDues", "Practitioner dues (approved, unpaid)", "LIABILITY", "MONEY"), mk("practitionerDuesAccrued", "Practitioner share earned, not yet on an approved statement", "ESTIMATE", "MONEY"), mk("overdueItems", "Overdue instalments", "RECEIVABLE", "MONEY"),
      mk("mismatches", "Mismatches to review", "CONTROL", "COUNT"), mk("discounts", "Discounts given", "CONTROL", "MONEY"), mk("voids", "Voided ledger entries", "CONTROL", "COUNT"),
      mk("expectedReceipts", "Expected receipts", "ESTIMATE", "MONEY"),
    ];
  }

  private async ledgerMeta(tenantId: string, clinicWhere: ClinicWhere, currency: string, start: Date, endExclusive: Date) {
    const where: Prisma.RevenueEntryWhereInput = { tenantId, ...clinicWhere, postedAt: { gte: start, lt: endExclusive }, status: { in: [RevenueStatus.POSTED, RevenueStatus.RECEIVABLE] }, currency };
    const [agg, otherCurrency, rejected] = await Promise.all([
      this.prisma.revenueEntry.aggregate({ where, _count: { _all: true }, _max: { updatedAt: true } }),
      this.prisma.revenueEntry.count({ where: { tenantId, ...where, currency: { not: currency } } }),
      this.prisma.revenueEntry.count({ where: { tenantId, ...where, transferVerificationStatus: TransferVerificationStatus.REJECTED } }),
    ]);
    return {
      rows: agg._count._all,
      lastUpdated: agg._max.updatedAt,
      excluded: [
        { reason: "rejected transfers (inside the row count, not in the amounts)", rows: rejected },
        { reason: "other currency (never added in)", rows: otherCurrency },
      ],
    };
  }

  private async receivablesOpen(tenantId: string, clinicWhere: ClinicWhere, currency: string, endExclusive: Date) {
    const agg = await this.prisma.revenueEntry.aggregate({
      where: { tenantId, ...clinicWhere, currency, status: RevenueStatus.RECEIVABLE, netAmount: { gt: 0 }, postedAt: { lt: endExclusive }, transferVerificationStatus: { not: TransferVerificationStatus.REJECTED } },
      _sum: { netAmount: true }, _count: { _all: true }, _max: { updatedAt: true },
    });
    return { minor: toMinor(agg._sum.netAmount), rows: agg._count._all, lastUpdated: agg._max.updatedAt };
  }

  private async expenses(tenantId: string, clinicWhere: ClinicWhere, currency: string, start: Date, endExclusive: Date) {
    const range = { gte: start, lt: endExclusive };
    const [agg, pending, rejected, otherCurrency] = await Promise.all([
      this.prisma.expense.aggregate({ where: { tenantId, ...clinicWhere, currency, status: ExpenseStatus.APPROVED, incurredAt: range }, _sum: { amount: true }, _count: { _all: true }, _max: { updatedAt: true } }),
      this.prisma.expense.count({ where: { tenantId, ...clinicWhere, currency, status: ExpenseStatus.PENDING, incurredAt: range } }),
      this.prisma.expense.count({ where: { tenantId, ...clinicWhere, currency, status: ExpenseStatus.REJECTED, incurredAt: range } }),
      this.prisma.expense.count({ where: { tenantId, ...clinicWhere, currency: { not: currency }, status: ExpenseStatus.APPROVED, incurredAt: range } }),
    ]);
    return {
      minor: toMinor(agg._sum.amount), rows: agg._count._all, lastUpdated: agg._max.updatedAt,
      excluded: [{ reason: "pending approval", rows: pending }, { reason: "rejected", rows: rejected }, { reason: "other currency (never added in)", rows: otherCurrency }],
    };
  }

  private async cash(tenantId: string, clinicWhere: ClinicWhere, currency: string, start: Date, endExclusive: Date) {
    const base = { ...clinicWhere, currency };
    const [inPeriod, before, meta, otherCurrency] = await Promise.all([
      this.prisma.cashMovement.groupBy({ by: ["direction"], where: { tenantId, ...base, createdAt: { gte: start, lt: endExclusive } }, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.cashMovement.groupBy({ by: ["direction"], where: { tenantId, ...base, createdAt: { lt: start } }, _sum: { amount: true } }),
      this.prisma.cashMovement.aggregate({ where: { tenantId, ...base, createdAt: { lt: endExclusive } }, _min: { createdAt: true }, _max: { createdAt: true } }),
      this.prisma.cashMovement.count({ where: { tenantId, ...clinicWhere, currency: { not: currency }, createdAt: { lt: endExclusive } } }),
    ]);
    const sum = (rows: { direction: string; _sum: { amount: Prisma.Decimal | null } }[], dir: string) => toMinor(rows.find((r) => r.direction === dir)?._sum.amount);
    return {
      inMinor: sum(inPeriod, "IN"), outMinor: sum(inPeriod, "OUT"),
      openingMinor: sum(before, "IN") - sum(before, "OUT"),
      rows: inPeriod.reduce((s, r) => s + r._count._all, 0),
      firstAt: meta._min.createdAt ? meta._min.createdAt.toISOString() : null,
      lastUpdated: meta._max.createdAt,
      excluded: [{ reason: "other currency (never added in)", rows: otherCurrency }],
    };
  }

  private async supplierLiabilities(tenantId: string, scopeIds: string[] | null, clinicId: string | undefined, currency: string, to: string, zone: string) {
    if (!this.supplierPayables) return null;
    const open = await this.supplierPayables.openAsOf(tenantId, scopeIds, clinicId, currency, parseDay(to, "to"), zone);
    const clinicWhere: ClinicWhere = clinicId ? { clinicId } : scopeIds !== null ? { clinicId: { in: scopeIds } } : {};
    const [otherCurrency, voided, any, meta] = await Promise.all([
      this.prisma.supplierBill.count({ where: { tenantId, ...clinicWhere, currency: { not: currency }, status: { not: "VOID" } } }),
      this.prisma.supplierBill.count({ where: { tenantId, ...clinicWhere, currency, status: "VOID" } }),
      this.prisma.supplierBill.count({ where: { tenantId, ...clinicWhere, currency } }),
      this.prisma.supplierBill.aggregate({ where: { tenantId, ...clinicWhere, currency }, _max: { updatedAt: true } }),
    ]);
    return {
      minor: open.totalMinor, rows: open.rows.length, anyBills: any > 0, lastUpdated: meta._max.updatedAt,
      excluded: [{ reason: "other currency (never added in)", rows: otherCurrency }, { reason: "bills now void (a bill voided after the period end is still counted in it)", rows: voided }, ...(open.truncated ? [{ reason: "bills beyond the row limit (figure incomplete)", rows: 1 }] : [])],
    };
  }

  private async practitionerDuesAccrued(tenantId: string, scope: FigureCoverage["scope"], from: string, to: string, currency: string) {
    if (!this.duesAccrued) return null;
    if (scope !== "ORGANISATION") return { reason: "NOT_BRANCH_SCOPED: a practitioner's share is computed across the organisation (a room rental is not attributable to one branch)" };
    const first = DateTime.fromISO(from);
    if (from.slice(8) !== "01" || DateTime.fromISO(to).toISODate() !== first.endOf("month").toISODate()) return { reason: "NOT_A_CALENDAR_MONTH: practitioner statements work on one whole calendar month" };
    return this.duesAccrued.forMonth(tenantId, from.slice(0, 7), currency);
  }

  private async practitionerDues(tenantId: string, currency: string) {
    const [approved, drafts] = await Promise.all([
      this.prisma.doctorStatement.findMany({ where: { tenantId, currency, status: "APPROVED" }, select: { totalsJson: true, updatedAt: true }, take: ROW_LIMIT }),
      this.prisma.doctorStatement.count({ where: { tenantId, currency, status: "DRAFT" } }),
    ]);
    let minor = 0;
    let rows = 0;
    let lastUpdated: Date | null = null;
    for (const s of approved) {
      const net = (s.totalsJson as { netPayable?: unknown } | null)?.netPayable;
      if (typeof net !== "number" || !Number.isFinite(net) || toMinor(net) <= 0) continue;
      minor += toMinor(net);
      rows += 1;
      if (!lastUpdated || s.updatedAt > lastUpdated) lastUpdated = s.updatedAt;
    }
    return { minor, rows, lastUpdated, excluded: [{ reason: "draft statements (can still change)", rows: drafts }] };
  }

  private async instalments(tenantId: string, clinicWhere: ClinicWhere, currency: string, zone: string, now: Date) {
    const today = DateTime.fromJSDate(now).setZone(zone).toISODate()!;
    const horizon = DateTime.fromISO(today, { zone }).plus({ days: HORIZON_DAYS }).toISODate()!;
    const rows = await this.prisma.operationInstallment.findMany({
      where: { tenantId, paidAt: null, paymentId: null, operation: { tenantId, ...clinicWhere, feeCurrency: currency } },
      select: { dueOn: true, amount: true, createdAt: true },
      take: ROW_LIMIT,
    });
    let overdueMinor = 0, overdueRows = 0, expectedMinor = 0, expectedRows = 0;
    let lastUpdated: Date | null = null;
    for (const r of rows) {
      const due = r.dueOn.toISOString().slice(0, 10);
      if (due < today) { overdueMinor += toMinor(r.amount); overdueRows++; }
      else if (due <= horizon) { expectedMinor += toMinor(r.amount); expectedRows++; }
      else continue;
      if (!lastUpdated || r.createdAt > lastUpdated) lastUpdated = r.createdAt;
    }
    return { overdueMinor, overdueRows, expectedMinor, expectedRows, lastUpdated };
  }

  private async mismatches(tenantId: string, clinicWhere: ClinicWhere, currency: string, start: Date, endExclusive: Date) {
    const range = { gte: start, lt: endExclusive };
    const [payments, rejected, otherCurrency] = await Promise.all([
      this.prisma.billingPayment.findMany({
        where: { tenantId, ...clinicWhere, currency, createdAt: range },
        select: { id: true, totalAmount: true, createdAt: true, allocations: { select: { amount: true } } },
        take: ROW_LIMIT,
      }),
      this.prisma.revenueEntry.aggregate({ where: { tenantId, ...clinicWhere, currency, postedAt: range, transferVerificationStatus: TransferVerificationStatus.REJECTED }, _count: { _all: true }, _max: { updatedAt: true } }),
      this.prisma.billingPayment.count({ where: { tenantId, ...clinicWhere, currency: { not: currency }, createdAt: range } }),
    ]);
    const over = payments.length ? await this.prisma.billingOverpayment.findMany({ where: { tenantId, paymentId: { in: payments.map((p) => p.id) } }, select: { paymentId: true, appliedAmount: true } }) : [];
    const applied = new Map(over.map((o) => [o.paymentId, toMinor(o.appliedAmount)]));
    let allocation = 0;
    let lastUpdated: Date | null = rejected._max.updatedAt;
    for (const p of payments) {
      const expected = applied.get(p.id) ?? toMinor(p.totalAmount);
      if (p.allocations.reduce((s, a) => s + toMinor(a.amount), 0) !== expected) {
        allocation++;
        if (!lastUpdated || p.createdAt > lastUpdated) lastUpdated = p.createdAt;
      }
    }
    return { allocation, rejected: rejected._count._all, checked: payments.length + rejected._count._all, lastUpdated, excluded: [{ reason: "payments in another currency (never added in)", rows: otherCurrency }] };
  }

  private async discounts(tenantId: string, clinicWhere: ClinicWhere, currency: string, start: Date, endExclusive: Date) {
    const lines = await this.prisma.invoiceLine.findMany({
      where: { discountPercent: { gt: 0 }, invoice: { tenantId, ...clinicWhere, currency, issueDate: { gte: start, lt: endExclusive } } },
      select: { quantity: true, unitPrice: true, discountPercent: true, amountPaid: true, discountNeedsApproval: true, invoice: { select: { updatedAt: true } } },
      take: ROW_LIMIT + 1,
    });
    const truncated = lines.length > ROW_LIMIT;
    let minor = 0, rows = 0, noPrice = 0, needingApproval = 0;
    let lastUpdated: Date | null = null;
    for (const l of lines.slice(0, ROW_LIMIT)) {
      const d = lineDiscountMinor({ quantity: Number(l.quantity), unitPrice: l.unitPrice === null ? null : Number(l.unitPrice), discountPercent: Number(l.discountPercent), amountPaid: Number(l.amountPaid) });
      if (d === null) { noPrice++; continue; }
      minor += d; rows++;
      if (l.discountNeedsApproval) needingApproval++;
      if (!lastUpdated || l.invoice.updatedAt > lastUpdated) lastUpdated = l.invoice.updatedAt;
    }
    return { minor, rows, truncated, needingApproval, lastUpdated, excluded: [{ reason: "discounted lines without a unit price (amount unknown)", rows: noPrice }] };
  }

  private async invoiceReceivables(
    tenantId: string,
    viewer: JwtUser,
    clinicWhere: ClinicWhere,
    a: { currency: string; scope: FigureCoverage["scope"]; clinicId: string | undefined; end: Date; to: string },
  ) {
    const none = { minor: 0, rows: 0, complete: false, lastUpdated: null as Date | null, excluded: [] as { reason: string; rows: number }[], buckets: null as Record<string, number> | null };
    if (!this.reconcile) return { ...none, reason: "SOURCE_NOT_AVAILABLE: the invoice-ledger reconciliation service is not wired in this build" };
    if (a.scope === "ASSIGNED_BRANCHES") return { ...none, reason: "NOT_BRANCH_SCOPED: the invoice receivables report is organisation-wide or one branch, not a set of assigned branches" };
    const byCurrency = await this.prisma.invoice.groupBy({ by: ["currency"], where: { tenantId, ...clinicWhere, issueDate: { lte: a.end } }, _count: { _all: true } });
    const mine = byCurrency.find((c) => c.currency === a.currency);
    const others = byCurrency.filter((c) => c.currency !== a.currency);
    if (!mine) return { ...none, complete: true, excluded: others.map((o) => ({ reason: `invoices in ${o.currency} (never added in)`, rows: o._count._all })) };
    try {
      const r = await this.reconcile.receivables(tenantId, viewer, { clinicId: a.clinicId, asOf: a.end, currency: a.currency });
      const agg = await this.prisma.invoice.aggregate({ where: { tenantId, ...clinicWhere, currency: a.currency, issueDate: { lte: a.end } }, _max: { updatedAt: true } });
      return {
        reason: null as string | null,
        minor: r.outstandingMinor ?? 0,
        rows: r.invoices.length,
        complete: !r.truncated,
        lastUpdated: agg._max.updatedAt,
        excluded: [{ reason: "references missing (a derived-data gap, not an unpaid invoice)", rows: r.needsSync.length }, ...others.map((o) => ({ reason: `invoices in ${o.currency} (never added in)`, rows: o._count._all })), ...(r.truncated ? [{ reason: "more invoices than the report returns", rows: 1 }] : [])],
        buckets: Object.fromEntries(r.buckets.map((b) => [b.bucket, b.outstandingMinor / 100])) as Record<string, number>,
      };
    } catch (e) {
      if (e instanceof ForbiddenException) return { ...none, reason: "NOT_PERMITTED: only owners, admins and finance see the invoice receivables report" };
      throw e;
    }
  }

  private async invoiceLedgerDifferences(tenantId: string, viewer: JwtUser, a: { scope: FigureCoverage["scope"]; from: string; to: string; currency: string }) {
    const none = { count: 0, rows: 0, lastUpdated: null as Date | null };
    if (!this.reconcile) return { ...none, reason: "SOURCE_NOT_AVAILABLE: the invoice-ledger reconciliation service is not wired in this build" };
    if (a.scope !== "ORGANISATION") return { ...none, reason: "NOT_ORGANISATION_SCOPE: the invoice-ledger period view covers the whole organisation, not a branch" };
    const first = DateTime.fromISO(a.from);
    if (a.from.slice(8) !== "01" || DateTime.fromISO(a.to).toISODate() !== first.endOf("month").toISODate()) return { ...none, reason: "NOT_A_CALENDAR_MONTH: the invoice-ledger period view works on one whole calendar month" };
    try {
      const r = await this.reconcile.reconcilePeriod(tenantId, viewer, a.from.slice(0, 7), a.currency);
      const agg = await this.prisma.revenueEntry.aggregate({ where: { tenantId, status: RevenueStatus.POSTED, postedAt: { gte: DateTime.fromISO(a.from, { zone: "utc" }).minus({ days: 1 }).toJSDate(), lt: DateTime.fromISO(a.to, { zone: "utc" }).plus({ days: 2 }).toJSDate() } }, _max: { updatedAt: true } });
      return { reason: null as string | null, count: r.differenceCount, rows: r.counts.ledger, lastUpdated: agg._max.updatedAt };
    } catch (e) {
      if (e instanceof ForbiddenException) return { ...none, reason: "NOT_PERMITTED: only owners, admins and finance see the invoice-ledger period view" };
      throw e;
    }
  }

  private async voids(tenantId: string, clinicWhere: ClinicWhere, currency: string, start: Date, endExclusive: Date) {
    const range = { gte: start, lt: endExclusive };
    const [agg, recorded, others, actors, recordedEntries] = await Promise.all([
      this.prisma.revenueEntry.aggregate({ where: { tenantId, ...clinicWhere, status: RevenueStatus.VOID, postedAt: range }, _count: { _all: true }, _max: { updatedAt: true } }),
      this.prisma.revenueVoidRecord.aggregate({ where: { tenantId, ...clinicWhere, currency, revenuePostedAt: range }, _sum: { voidedAmount: true }, _count: { _all: true }, _max: { voidedAt: true } }),
      this.prisma.revenueVoidRecord.count({ where: { tenantId, ...clinicWhere, currency: { not: currency }, revenuePostedAt: range } }),
      this.prisma.revenueVoidRecord.groupBy({ by: ["voidedByUserId"], where: { tenantId, ...clinicWhere, voidedByUserId: { not: null }, revenuePostedAt: range } }),
      this.prisma.revenueVoidRecord.findMany({ where: { tenantId, ...clinicWhere, revenuePostedAt: range }, select: { revenueEntryId: true }, distinct: ["revenueEntryId"], take: ROW_LIMIT }),
    ]);
    const withoutRecord = Math.max(agg._count._all - recordedEntries.length, 0);
    const lastUpdated = [agg._max.updatedAt, recorded._max.voidedAt].filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    return { rows: agg._count._all, lastUpdated, amountMinor: toMinor(recorded._sum.voidedAmount), recordedRows: recorded._count._all, otherCurrencyRecords: others, actors: actors.length, withoutRecord };
  }
}
