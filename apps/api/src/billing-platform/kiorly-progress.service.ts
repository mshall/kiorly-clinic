import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { PrismaService } from "../prisma/prisma.service";
import { parseBillingPeriod } from "./settlement-period";
import {
  MARKETPLACE_PROGRESS_NUDGE_THRESHOLDS,
  marketplaceFreeProgressFromSettlement,
  type MarketplaceFreeProgress,
} from "./kiorly-progress";
import { SettlementService } from "./settlement.service";

function currentPeriodKey(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

@Injectable()
export class MarketplaceProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settlement: SettlementService,
  ) {}

  async getProgress(user: JwtUser, periodKey?: string): Promise<MarketplaceFreeProgress & { nudgesRecorded: number[] }> {
    const tenantId = requireTenantId(user);
    const key = (periodKey?.trim() || currentPeriodKey()).trim();
    parseBillingPeriod(key);

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { baseCurrency: true, subscription: { select: { planPrice: { select: { currency: true } } } } },
    });
    const currency = tenant?.subscription?.planPrice?.currency ?? tenant?.baseCurrency ?? "EGP";

    const preview = await this.settlement.previewForTenant(user, tenantId, key);
    const fixed = marketplaceFreeProgressFromSettlement(key, currency, preview.calculation);
    const nudgesRecorded = await this.recordThresholdNudges(tenantId, key, fixed.progressPercent);

    return { ...fixed, nudgesRecorded };
  }

  /** Idempotent: one audit row per tenant/period/threshold. */
  async recordThresholdNudges(tenantId: string, periodKey: string, progressPercent: number): Promise<number[]> {
    const recorded: number[] = [];
    for (const threshold of MARKETPLACE_PROGRESS_NUDGE_THRESHOLDS) {
      if (progressPercent < threshold) continue;
      try {
        await this.prisma.kiorlyProgressNudge.create({
          data: { tenantId, periodKey, threshold },
        });
        await this.prisma.auditLog.create({
          data: {
            tenantId,
            action: `kiorly.progress.nudge_${threshold}`,
            resource: "KiorlyProgress",
            resourceId: periodKey,
            metadata: { periodKey, threshold, progressPercent } as Prisma.InputJsonValue,
          },
        });
        recorded.push(threshold);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
          continue;
        }
        throw e;
      }
    }
    return recorded;
  }
}