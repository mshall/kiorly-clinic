import { Injectable } from "@nestjs/common";
import { RevenueStatus, TransferVerificationStatus } from "@prisma/client";
import { resolveMarketForTenant } from "../markets/market-resolver.contract";
import { PrismaService } from "../prisma/prisma.service";
import { accruedForMonth } from "./g01-w521-practitioner-dues-accrued.core";
import { periodRange } from "./revenue-share-engine";
import { RevenueShareService } from "./revenue-share.service";

export type AccruedDuesResult =
  | { reason: string }
  | {
      reason?: undefined;
      minor: number;
      /** Collected revenue rows attributed to a doctor that went into the figure. */
      rows: number;
      doctors: number;
      unmatchedNetMinor: number;
      unattributed: { rows: number; netMinor: number };
      otherCurrencyRows: number;
      lockedAboveLive: number;
      lockedUnreadable: number;
      rulesActive: number;
      rulesNewest: Date | null;
      lastUpdated: Date | null;
    };

/**
 * G01 S15 FG-05 (W521): the practitioner share earned in one calendar month and not yet on an approved or paid statement. Read only: it reads the
 * collected ledger rows, the active share rules and the statements, runs the statement engine in memory and writes nothing (no draft statement is
 * created, unlike opening the statements list).
 */
@Injectable()
export class PractitionerDuesAccruedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly share: RevenueShareService,
  ) {}

  async forMonth(tenantId: string, periodKey: string, currency: string): Promise<AccruedDuesResult> {
    const market = await resolveMarketForTenant(this.prisma, tenantId);
    if (market.currency !== currency) {
      return { reason: `CURRENCY_NOT_STATEMENT_CURRENCY: practitioner shares are computed in the market currency (${market.currency}), so no figure exists for ${currency}` };
    }
    let range: { start: Date; end: Date };
    try {
      range = periodRange(periodKey, market.timezone);
    } catch {
      return { reason: "PERIOD_INVALID: the period is not a calendar month" };
    }
    const [{ lines, unattributed }, rules, statements, otherCurrencyRows, meta] = await Promise.all([
      this.share.collectedLines(tenantId, range, { currency }),
      this.share.activeRules(tenantId),
      this.prisma.doctorStatement.findMany({ where: { tenantId, periodKey }, select: { clinicianId: true, status: true, totalsJson: true } }),
      this.prisma.revenueEntry.count({
        where: { tenantId, status: RevenueStatus.POSTED, postedAt: { gte: range.start, lt: range.end }, currency: { not: currency }, NOT: { transferVerificationStatus: TransferVerificationStatus.REJECTED } },
      }),
      this.prisma.revenueEntry.aggregate({ where: { tenantId, status: RevenueStatus.POSTED, postedAt: { gte: range.start, lt: range.end }, currency }, _max: { updatedAt: true } }),
    ]);
    const month = accruedForMonth(lines, rules, statements);
    return {
      minor: month.totalMinor,
      rows: lines.length,
      doctors: month.doctors.length,
      unmatchedNetMinor: month.unmatchedNetMinor,
      unattributed: { rows: unattributed.length, netMinor: Math.round(unattributed.reduce((s, u) => s + u.net, 0) * 100) },
      otherCurrencyRows,
      lockedAboveLive: month.lockedAboveLive,
      lockedUnreadable: month.lockedUnreadable,
      rulesActive: rules.length,
      rulesNewest: rules.reduce<Date | null>((m, r) => (!m || r.createdAt > m ? r.createdAt : m), null),
      lastUpdated: meta._max.updatedAt,
    };
  }
}
