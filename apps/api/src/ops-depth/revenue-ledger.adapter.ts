/**
 * Maps RevenueEntry rows (and optional split-payment metadata) into the ops-depth daily-close ledger vocabulary. Read-model only.
 */
import { PaymentMethod, RevenueStatus, type VisitCollectionMode } from "@prisma/client";
import type { LedgerEntry, VisitFact } from "./daily-close.core";

const toMinor = (amount: number) => Math.round(amount * 100);

const payMethod = (m: PaymentMethod | null | undefined, collectionMode: VisitCollectionMode | null): LedgerEntry["method"] => {
  if (m === PaymentMethod.CARD) return "CARD";
  if (m === PaymentMethod.CASH) return "CASH";
  if (m === PaymentMethod.TRANSFER || collectionMode === "MONEY_TRANSFER") return "TRANSFER";
  if (m === PaymentMethod.WALLET) return "WALLET";
  if (m === PaymentMethod.KIORLY_PAY) return "CARD";
  return "CASH";
};

export type RevenueLedgerRow = {
  id: string;
  postedAt: Date;
  clinicId: string;
  status: RevenueStatus;
  netAmount: number;
  currency: string;
  encounterId: string | null;
  appointmentId: string | null;
  collectionMode: VisitCollectionMode | null;
  paymentGroupId?: string | null;
  allocationMethod?: PaymentMethod | null;
  marketplaceSource?: boolean;
  paymentTotalMinor?: number;
};

export function revenueRowsToLedger(rows: readonly RevenueLedgerRow[]): { entries: LedgerEntry[]; splitTotals: Record<string, number> } {
  const entries: LedgerEntry[] = [];
  const splitTotals: Record<string, number> = {};
  for (const r of rows) {
    if (r.status === RevenueStatus.VOID) continue;
    const visitId = r.encounterId ?? r.appointmentId ?? undefined;
    const branchId = r.clinicId;
    const amountMinor = toMinor(Math.abs(r.netAmount));
    if (r.status === RevenueStatus.RECEIVABLE && r.netAmount > 0) {
      entries.push({ id: r.id, at: r.postedAt, branchId, type: "CHARGE", amountMinor, currency: r.currency, visitId });
    } else if (r.status === RevenueStatus.POSTED && r.netAmount > 0) {
      const paymentGroupId = r.paymentGroupId ?? undefined;
      entries.push({
        id: r.id,
        at: r.postedAt,
        branchId,
        type: "PAYMENT",
        amountMinor,
        currency: r.currency,
        visitId,
        method: payMethod(r.allocationMethod, r.collectionMode),
        paymentGroupId,
        source: r.marketplaceSource ? "MARKETPLACE" : "DIRECT",
      });
      if (paymentGroupId && r.paymentTotalMinor !== undefined) splitTotals[paymentGroupId] = r.paymentTotalMinor;
    } else if (r.status === RevenueStatus.POSTED && r.netAmount < 0) {
      entries.push({
        id: r.id,
        at: r.postedAt,
        branchId,
        type: "REFUND",
        amountMinor,
        currency: r.currency,
        visitId,
        method: payMethod(r.allocationMethod, r.collectionMode),
      });
    }
  }

  return { entries, splitTotals };
}

export type VisitDayRow = {
  encounterId: string | null;
  appointmentId: string;
  clinicId: string;
  feeAmount: number;
  attended: boolean;
  recovered: boolean;
  day: string;
};

export function visitRowsToFacts(rows: readonly VisitDayRow[]): VisitFact[] {
  return rows
    .filter((r) => r.encounterId)
    .map((r) => ({
      visitId: r.encounterId!,
      appointmentId: r.appointmentId,
      branchId: r.clinicId,
      scheduledValueMinor: toMinor(r.feeAmount),
      attended: r.attended,
      recovered: r.recovered,
      day: r.day,
    }));
}