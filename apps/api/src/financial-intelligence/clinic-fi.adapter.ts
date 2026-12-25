import type { fiActionStore, fiCommandCenter, fiDetectors, fiMetrics } from "@kiorly/engines";
import { ClaimLineStatus, ExpenseStatus } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";
import { getOperatingSettings } from "../org-settings/operating-settings.contract";
import { receiptDiscountMinor } from "../common/line-discount.contract";

const minor = (n: unknown): number => Math.round(Number(String(n)) * 100);
/** The period's calendar dates as UTC instants, on the organisation's calendar. */
export const fiRange = (s: fiMetrics.FiScope, zone: string) => ({ gte: clinicDay(zone, s.from).start, lt: clinicDay(zone, s.to).end });
const OPEN_CLAIM = [ClaimLineStatus.SUBMITTED, ClaimLineStatus.ACCEPTED, ClaimLineStatus.PENDING, ClaimLineStatus.RESUBMITTED];

/**
 * Clinic / Nurse source adapter for the shared Financial Intelligence engine. Read-only and organisation-scoped.
 * Coverage is stated honestly: a source the Clinic does not record is omitted (shown as "not available", never zero).
 */
export function clinicFiAdapter(prisma: PrismaService, store: fiActionStore.ActionStore, product: "clinic" | "nurse", now: Date = new Date()): fiCommandCenter.FiAdapter {
  const invoiceLines = (scope: fiMetrics.FiScope, zone: string) =>
    prisma.invoiceLine.findMany({
      where: { invoice: { tenantId: scope.orgRef, currency: scope.currency, issueDate: fiRange(scope, zone), patient: { isSample: false } } },
      select: {
        id: true, amountPaid: true, quantity: true, unitPrice: true, discountPercent: true, discountNeedsApproval: true, serviceCatalogItemId: true,
        invoice: { select: { id: true, clinicId: true, issueDate: true, payerCompanyId: true } },
      },
    });

  return {
    product,

    async facts(scope) {
      const zone = await clinicDayZone(prisma, scope.orgRef);
      const range = fiRange(scope, zone);
      const day = (d: Date): string => clinicDay(zone, d).date;
      const today = day(now);
      const [lines, payments, refunds, expenses, claims] = await Promise.all([
        invoiceLines(scope, zone),
        prisma.billingPayment.findMany({ where: { tenantId: scope.orgRef, currency: scope.currency, createdAt: range, patient: { isSample: false } }, select: { id: true, clinicId: true, totalAmount: true, createdAt: true } }),
        prisma.billingRefund.findMany({ where: { tenantId: scope.orgRef, currency: scope.currency, status: "COMPLETED", createdAt: range }, select: { id: true, clinicId: true, amount: true, createdAt: true } }),
        prisma.expense.findMany({ where: { tenantId: scope.orgRef, currency: scope.currency, status: { not: ExpenseStatus.REJECTED }, incurredAt: range }, select: { id: true, clinicId: true, amount: true, incurredAt: true } }),
        // A balance can only be stated as of today: no snapshot history exists, so earlier periods leave it out.
        scope.to < today
          ? Promise.resolve([])
          : prisma.claimLine.findMany({ where: { tenantId: scope.orgRef, status: { in: OPEN_CLAIM }, batch: { currency: scope.currency } }, select: { id: true, amountClaimed: true, amountPaid: true, invoice: { select: { clinicId: true } } } }),
      ]);
      const facts: fiMetrics.FiFact[] = [];
      const add = (kind: fiMetrics.FactKind, amountMinor: number, branchRef: string, occurredOn: string, sourceType: string, sourceId: string) => {
        if (amountMinor > 0) facts.push({ kind, amountMinor, currency: scope.currency, orgRef: scope.orgRef, branchRef, occurredOn, sourceType, sourceId });
      };
      for (const l of lines) {
        // amountPaid is the charge after discount; booked revenue is shown before discount, so net equals what was charged.
        const pct = Number(l.discountPercent);
        const discount = l.unitPrice && pct > 0 ? Math.round((minor(l.unitPrice) * Number(l.quantity) * pct) / 100) : (pct > 0 ? (receiptDiscountMinor(Number(l.amountPaid), pct) ?? 0) : 0);
        add("REVENUE_BOOKED", minor(l.amountPaid) + discount, l.invoice.clinicId, day(l.invoice.issueDate), "invoice_line", l.id);
        add("DISCOUNT", discount, l.invoice.clinicId, day(l.invoice.issueDate), "invoice_line", l.id);
      }
      for (const p of payments) add("PAYMENT_COLLECTED", minor(p.totalAmount), p.clinicId, day(p.createdAt), "billing_payment", p.id);
      for (const r of refunds) add("REFUND", minor(r.amount), r.clinicId, day(r.createdAt), "billing_refund", r.id);
      for (const e of expenses) add("OPERATING_EXPENSE", minor(e.amount), e.clinicId, day(e.incurredAt), "expense", e.id);
      for (const c of claims) add("RECEIVABLE_OPEN", minor(c.amountClaimed) - minor(c.amountPaid ?? 0), c.invoice.clinicId, scope.to, "claim_line", c.id);

      const complete = { status: "complete" as const, asOf: scope.to };
      const partial = { status: "partial" as const, asOf: scope.to, knownBps: 5_000 };
      const coverage: fiMetrics.Coverage = {
        REVENUE_BOOKED: complete,
        DISCOUNT: complete,
        REFUND: complete,
        // Some collections are recorded only as visit revenue entries, and only insurer balances are open items.
        PAYMENT_COLLECTED: partial,
        OPERATING_EXPENSE: partial,
        ...(scope.to < today ? {} : { RECEIVABLE_OPEN: partial }),
      };
      return { facts, coverage };
    },

    async detectorInput(scope) {
      const zone = await clinicDayZone(prisma, scope.orgRef);
      const range = fiRange(scope, zone);
      const day = (d: Date): string => clinicDay(zone, d).date;
      const [lines, refunds, encounters] = await Promise.all([
        invoiceLines(scope, zone),
        prisma.billingRefund.findMany({ where: { tenantId: scope.orgRef, currency: scope.currency, status: "COMPLETED", paymentId: { not: null }, createdAt: range }, select: { id: true, clinicId: true, paymentId: true, amount: true } }),
        prisma.encounter.findMany({
          where: { tenantId: scope.orgRef, status: { in: ["FINALIZED", "AMENDED"] }, createdAt: range, patient: { isSample: false } },
          select: { id: true, clinicId: true, createdAt: true, appointmentId: true },
        }),
      ]);
      const settings = await getOperatingSettings(prisma, scope.orgRef);
      const submitted = await prisma.claimLine.findMany({
        where: { tenantId: scope.orgRef, status: { in: OPEN_CLAIM }, batch: { currency: scope.currency, submittedAt: { not: null } } },
        select: { id: true, amountClaimed: true, amountPaid: true, batch: { select: { submittedAt: true } }, invoice: { select: { clinicId: true } } },
      });
      const ids = encounters.map((e) => e.id);
      const appointmentIds = encounters.flatMap((e) => (e.appointmentId ? [e.appointmentId] : []));
      const [invoices, revenue, paid, prices] = await Promise.all([
        prisma.invoice.findMany({ where: { tenantId: scope.orgRef, encounterId: { in: ids } }, select: { id: true, encounterId: true } }),
        prisma.revenueEntry.findMany({ where: { tenantId: scope.orgRef, OR: [{ encounterId: { in: ids } }, { appointmentId: { in: appointmentIds } }] }, select: { id: true, encounterId: true, appointmentId: true } }),
        prisma.billingPayment.findMany({ where: { tenantId: scope.orgRef, id: { in: refunds.flatMap((r) => (r.paymentId ? [r.paymentId] : [])) } }, select: { id: true, totalAmount: true } }),
        prisma.servicePrice.findMany({ where: { tenantId: scope.orgRef, currency: scope.currency, catalogItemId: { in: lines.flatMap((l) => (l.serviceCatalogItemId ? [l.serviceCatalogItemId] : [])) } } }),
      ]);
      const billed = new Map<string, string>();
      for (const r of revenue) for (const key of [r.encounterId, r.appointmentId]) if (key) billed.set(key, r.id);
      for (const i of invoices) if (i.encounterId) billed.set(i.encounterId, i.id);
      const total = new Map(paid.map((p) => [p.id, minor(p.totalAmount)]));
      const listPrice = (itemId: string, on: Date) =>
        prices.filter((p) => p.catalogItemId === itemId && p.effectiveFrom <= on && (!p.effectiveTo || p.effectiveTo >= on)).sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())[0];

      const input: fiDetectors.DetectorInput = {
        performedServices: encounters.map((e) => {
          const invoiceRef = billed.get(e.id) ?? (e.appointmentId ? billed.get(e.appointmentId) : undefined);
          return { ref: { sourceType: "encounter", sourceId: e.id }, branchRef: e.clinicId, serviceCode: "VISIT", performedOn: day(e.createdAt), ...(invoiceRef ? { invoiceRef } : {}) };
        }),
        // Payer invoices use contract prices, so only self-pay lines are compared with the price list.
        billedLines: lines.flatMap((l) => {
          if (!l.serviceCatalogItemId || !l.unitPrice || l.invoice.payerCompanyId) return [];
          const price = listPrice(l.serviceCatalogItemId, l.invoice.issueDate);
          return [{ ref: { sourceType: "invoice_line", sourceId: l.id }, branchRef: l.invoice.clinicId, serviceCode: l.serviceCatalogItemId, billedMinor: minor(l.unitPrice), listPriceMinor: price ? minor(price.amount) : null }];
        }),
        // FG-10: receipt lines with unitPrice null use receipt net amount to derive discount amountMinor instead of being skipped. (Discount limit still gates the check.)
        ...(settings.discountLimitPercent === null
          ? {}
          : {
              discounts: lines.flatMap((l) => {
                const percent = Number(l.discountPercent);
                if (percent <= 0) return [];
                const amountMinor = l.unitPrice ? Math.round((minor(l.unitPrice) * Number(l.quantity) * percent) / 100) : receiptDiscountMinor(Number(l.amountPaid), percent);
                if (amountMinor === null) return [];
                return [{ ref: { sourceType: "invoice_line", sourceId: l.id }, branchRef: l.invoice.clinicId, discountBps: Math.round(percent * 100), limitBps: settings.discountLimitPercent! * 100, amountMinor, approved: false }];
              }),
            }),
        claims: submitted.map((c) => ({
          ref: { sourceType: "claim_line", sourceId: c.id },
          branchRef: c.invoice.clinicId,
          amountMinor: minor(c.amountClaimed) - minor(c.amountPaid ?? 0),
          state: "SUBMITTED" as const,
          expectedPaymentBy: day(new Date(c.batch.submittedAt!.getTime() + settings.claimOverdueDays * 86_400_000)),
        })),
        refunds: refunds.flatMap((r) => {
          const paymentAmountMinor = r.paymentId ? total.get(r.paymentId) : undefined;
          return r.paymentId && paymentAmountMinor !== undefined ? [{ ref: { sourceType: "billing_refund", sourceId: r.id }, branchRef: r.clinicId, paymentId: r.paymentId, amountMinor: minor(r.amount), paymentAmountMinor }] : [];
        }),
      };
      return input;
    },

    actions: (scope) => store.list(scope.orgRef),
  };
}
