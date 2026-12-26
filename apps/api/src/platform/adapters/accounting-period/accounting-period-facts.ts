/**
 * D-FIN-PERIOD-CLOSE-1 U2: compute the readiness facts the engine needs from Clinic product data.
 * The engine never reads storage. A check this adapter does not report is NOT_EVALUATED and blocks (evaluated in the engine);
 * we therefore report only checks backed by a real Clinic query. Checks that belong to U4 adapters (full revenue/expense/settlement
 * reconciliation, exceptions, missing invoices/cost records, document gaps, amend-without-history, backdated postings) are left
 * unreported on purpose so the close stays blocked until U4 adds them. Clinic has no stock ledger, so INVENTORY_MISMATCH is the one
 * explicit notApplicable check. Money is integer minor units; per-currency values are never added together.
 */
import { BookingSource, Prisma, RevenueStatus } from "@prisma/client";
import { DateTime } from "luxon";
import { accountingPeriod } from "@kiorly/engines";
import { buildDailyClose } from "../../../ops-depth/daily-close.core";
import { revenueRowsToLedger, visitRowsToFacts, type RevenueLedgerRow } from "../../../ops-depth/revenue-ledger.adapter";

export type ReadinessFact = { check: accountingPeriod.ReadinessCheckId; currency: string; count: number; valueMinor: number };

export type FactPeriod = {
  id: string;
  kind: string;
  localStart: string;
  localEnd: string;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  parentPeriodId: string | null;
};

export type FactsDb = Pick<Prisma.TransactionClient, "accountingPeriod" | "billingRefund" | "cashierShift" | "cashierShiftClose" | "expense" | "revenueEntry" | "clinic" | "billingPaymentAllocation" | "appointment" | "periodClosedFigures">;

const toMinor = (v: unknown): number => Math.round(Number(v) * 100);
const addFact = (out: Map<string, ReadinessFact>, check: accountingPeriod.ReadinessCheckId, currency: string, count: number, valueMinor: number) => {
  if (count <= 0) return;
  const key = `${check}|${currency}`;
  const f = out.get(key);
  if (f) {
    f.count += count;
    f.valueMinor += valueMinor;
  } else out.set(key, { check, currency, count, valueMinor });
};
const ensureZero = (out: Map<string, ReadinessFact>, check: accountingPeriod.ReadinessCheckId, currency: string) => {
  const key = `${check}|${currency}`;
  if (!out.has(key)) out.set(key, { check, currency, count: 0, valueMinor: 0 });
};

export const CLINIC_NOT_APPLICABLE_CHECKS = ["INVENTORY_MISMATCH"] as const satisfies readonly accountingPeriod.ReadinessCheckId[];

/** U4 owns the full readiness catalogue; these are the checks U2 computes from product rows today. */
export const U2_REPORTED_CHECKS: readonly accountingPeriod.ReadinessCheckId[] = [
  "CHILD_PERIODS_NOT_CLOSED",
  "PRIOR_PERIOD_NOT_LOCKED",
  "UNRESOLVED_REFUNDS",
  "CASH_DIFFERENCE",
  "EXPENSE_RECONCILIATION",
  "MIXED_CURRENCY",
  "REVENUE_RECONCILIATION",
];

/** Recompute the daily-close fingerprint of a child day from current product rows (late arrival, changed or deleted row => drift). */
async function currentDailyFingerprint(db: FactsDb, tenantId: string, clinicId: string, day: string, timezone: string, defaultCurrency: string): Promise<string | null> {
  const start = DateTime.fromISO(day, { zone: timezone }).startOf("day");
  if (!start.isValid) return null;
  const from = start.toJSDate();
  const to = start.plus({ days: 1 }).toJSDate();
  const rows = await db.revenueEntry.findMany({
    where: { tenantId, clinicId, postedAt: { gte: from, lt: to }, status: { in: [RevenueStatus.POSTED, RevenueStatus.RECEIVABLE] } },
    select: {
      id: true, postedAt: true, clinicId: true, status: true, netAmount: true, currency: true, encounterId: true, appointmentId: true, collectionMode: true,
      appointment: { select: { bookingSource: true } },
    },
  });
  const allocations = await db.billingPaymentAllocation.findMany({
    where: { revenueEntryId: { in: rows.map((r) => r.id) } },
    select: { revenueEntryId: true, method: true, paymentId: true, payment: { select: { id: true, totalAmount: true } } },
  });
  const meta = new Map(allocations.map((p) => [p.revenueEntryId!, { method: p.method, groupId: p.paymentId, total: Number(p.payment.totalAmount) }]));
  const ledgerRows: RevenueLedgerRow[] = rows.map((r) => {
    const m = meta.get(r.id);
    return {
      id: r.id, postedAt: r.postedAt, clinicId: r.clinicId, status: r.status, netAmount: Number(r.netAmount), currency: r.currency,
      encounterId: r.encounterId, appointmentId: r.appointmentId, collectionMode: r.collectionMode,
      paymentGroupId: m?.groupId, allocationMethod: m?.method, paymentTotalMinor: m ? Math.round(m.total * 100) : undefined,
      marketplaceSource: r.appointment?.bookingSource === BookingSource.KIORLY_MARKETPLACE,
    };
  });
  const { entries, splitTotals } = revenueRowsToLedger(ledgerRows);
  const appts = await db.appointment.findMany({
    where: { tenantId, clinicId, startsAt: { gte: from, lt: to }, status: { not: "CANCELLED" } },
    select: { id: true, clinicId: true, feeAmount: true, status: true, encounters: { select: { id: true, status: true, signedAt: true }, take: 1 } },
  });
  const visitRows = appts.map((a) => {
    const enc = a.encounters[0];
    const attended = a.status === "COMPLETED" || enc?.status === "FINALIZED" || enc?.status === "AMENDED";
    return {
      encounterId: enc?.id ?? null, appointmentId: a.id, clinicId: a.clinicId, feeAmount: Number(a.feeAmount ?? 0),
      attended, recovered: a.status === "CONFIRMED" && !attended, day,
    };
  });
  return buildDailyClose(day, rows[0]?.currency ?? defaultCurrency, entries, visitRowsToFacts(visitRows), splitTotals).fingerprint;
}

export async function collectClinicReadinessFacts(
  db: FactsDb,
  i: { tenantId: string; ledgerId: string; period: FactPeriod; clinicDefaultCurrency?: string },
): Promise<{ facts: ReadinessFact[]; notApplicable: accountingPeriod.ReadinessCheckId[] }> {
  const { tenantId, ledgerId, period } = i;
  const clinic = await db.clinic.findFirst({ where: { id: ledgerId, tenantId }, select: { defaultCurrency: true } });
  const currency = (i.clinicDefaultCurrency ?? clinic?.defaultCurrency ?? "EGP").toUpperCase();
  const out = new Map<string, ReadinessFact>();

  const isDaily = period.kind === "DAILY_OPERATIONAL";
  const notApplicable: accountingPeriod.ReadinessCheckId[] = [...CLINIC_NOT_APPLICABLE_CHECKS];
  if (isDaily) {
    // A daily operational period has no child periods and is not subject to the formal prior-period-lock ordering rule.
    notApplicable.push("CHILD_PERIODS_NOT_CLOSED", "PRIOR_PERIOD_NOT_LOCKED", "REVENUE_RECONCILIATION");
  } else {
    // CHILD_PERIODS_NOT_CLOSED: every existing child period in this span that is still OPEN.
    const childKind = period.kind === "MONTH" ? "DAILY_OPERATIONAL" : period.kind === "QUARTER" ? "MONTH" : "QUARTER";
    const openChildren = await db.accountingPeriod.count({
      where: {
        tenantId,
        ledgerId,
        kind: childKind,
        branchKey: "",
        localStart: { gte: period.localStart, lt: period.localEnd },
        state: "OPEN",
      },
    });
    ensureZero(out, "CHILD_PERIODS_NOT_CLOSED", currency);
    addFact(out, "CHILD_PERIODS_NOT_CLOSED", currency, openChildren, 0);

    // PRIOR_PERIOD_NOT_LOCKED: the previous period of the same kind is not in the locked class.
    const prior = await db.accountingPeriod.findFirst({
      where: { tenantId, ledgerId, kind: period.kind, branchKey: "", localStart: { lt: period.localStart } },
      orderBy: { localStart: "desc" },
      select: { state: true },
    });
    ensureZero(out, "PRIOR_PERIOD_NOT_LOCKED", currency);
    if (prior && prior.state !== "HARD_CLOSED" && prior.state !== "RECLOSED") addFact(out, "PRIOR_PERIOD_NOT_LOCKED", currency, 1, 0);
    // REVENUE_RECONCILIATION: for every closed child day with frozen figures, recompute today's fingerprint from current rows.
    // A late-arriving entry, a row changed through a bypass, or a deleted row changes the fingerprint and blocks the close.
    ensureZero(out, "REVENUE_RECONCILIATION", currency);
    const children = await db.accountingPeriod.findMany({
      where: { tenantId, ledgerId, kind: "DAILY_OPERATIONAL", branchKey: "", localStart: { gte: period.localStart, lt: period.localEnd } },
      select: { id: true, localStart: true },
    });
    for (const child of children) {
      const fig = await db.periodClosedFigures.findFirst({ where: { tenantId, ledgerId, periodId: child.id }, orderBy: { closeVersion: "desc" }, select: { fingerprint: true } });
      if (!fig) continue;
      const nowFp = await currentDailyFingerprint(db, tenantId, ledgerId, child.localStart, period.timeZone, currency);
      if (nowFp !== fig.fingerprint) addFact(out, "REVENUE_RECONCILIATION", currency, 1, 0);
    }
  }

  // UNRESOLVED_REFUNDS: refund requests still awaiting approval inside the period.
  const refunds = await db.billingRefund.findMany({
    where: { tenantId, clinicId: ledgerId, status: "PENDING_APPROVAL", createdAt: { gte: period.startsAt, lt: period.endsAt } },
    select: { currency: true, amount: true },
  });
  ensureZero(out, "UNRESOLVED_REFUNDS", currency);
  for (const r of refunds) addFact(out, "UNRESOLVED_REFUNDS", r.currency || currency, 1, Math.abs(toMinor(r.amount)));

  // CASH_DIFFERENCE: open Z-report shifts or unreviewed cash variances, plus shift-close mismatches in the span.
  ensureZero(out, "CASH_DIFFERENCE", currency);
  const shifts = await db.cashierShift.findMany({
    where: { tenantId, clinicId: ledgerId, openedAt: { gte: period.startsAt, lt: period.endsAt } },
    select: { status: true, currency: true, cashVariance: true, needsReview: true, reviewedAt: true },
  });
  for (const s of shifts) {
    const unreviewedVariance = s.needsReview && !s.reviewedAt;
    if (s.status === "OPEN" || unreviewedVariance) {
      addFact(out, "CASH_DIFFERENCE", s.currency || currency, 1, Math.abs(toMinor(s.cashVariance ?? 0)));
    }
  }
  const shiftCloses = await db.cashierShiftClose.findMany({
    where: { tenantId, clinicId: ledgerId, closedAt: { gte: period.startsAt, lt: period.endsAt } },
    select: { expectedCash: true, countedCash: true, expectedCard: true, countedCard: true },
  });
  for (const c of shiftCloses) {
    const diff = Math.abs(toMinor(c.expectedCash) - toMinor(c.countedCash)) + Math.abs(toMinor(c.expectedCard) - toMinor(c.countedCard));
    if (diff > 0) addFact(out, "CASH_DIFFERENCE", currency, 1, diff);
  }

  // EXPENSE_RECONCILIATION: expenses still PENDING (unapproved / without cost record) inside the period.
  ensureZero(out, "EXPENSE_RECONCILIATION", currency);
  const expenses = await db.expense.findMany({
    where: { tenantId, clinicId: ledgerId, status: "PENDING", incurredAt: { gte: period.startsAt, lt: period.endsAt } },
    select: { currency: true, amount: true },
  });
  for (const e of expenses) addFact(out, "EXPENSE_RECONCILIATION", e.currency || currency, 1, Math.abs(toMinor(e.amount)));

  // MIXED_CURRENCY: revenue rows of the period whose currency conflicts with the ledger currency.
  ensureZero(out, "MIXED_CURRENCY", currency);
  const mixed = await db.revenueEntry.count({
    where: { tenantId, clinicId: ledgerId, postedAt: { gte: period.startsAt, lt: period.endsAt }, currency: { not: currency } },
  });
  addFact(out, "MIXED_CURRENCY", currency, mixed, 0);

  return { facts: [...out.values()].sort((a, b) => (a.check === b.check ? a.currency.localeCompare(b.currency) : a.check.localeCompare(b.check))), notApplicable };
}
