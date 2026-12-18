import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  CLINIC_BILLING_SNAPSHOT_MAX_ROWS,
  assembleClinicBillingReadSnapshot,
  type ClinicBillingReadSnapshot,
  type ClinicSubscriptionFact,
} from "./billing-projection.core";

/**
 * FINAL-017 — load Clinic (+ Nurse) Subscription SoT and project FIN-01 billing rows.
 * Called only from the signed marketplace billing-subscriptions door.
 */
@Injectable()
export class BillingProjectionService {
  constructor(private readonly prisma: PrismaService) {}

  async snapshotForMarket(market: string, asOf: Date = new Date()): Promise<ClinicBillingReadSnapshot> {
    const marketCode = market.trim().toUpperCase() || "EG";
    const rows = await this.prisma.subscription.findMany({
      where: {
        tenant: {
          OR: [
            { market: { code: marketCode } },
            // Unscoped tenants are treated as EG only (pilot default) — never invent other markets.
            ...(marketCode === "EG" ? [{ marketId: null }] : []),
          ],
        },
      },
      take: CLINIC_BILLING_SNAPSHOT_MAX_ROWS + 1,
      orderBy: { id: "asc" },
      select: {
        id: true,
        tenantId: true,
        status: true,
        interval: true,
        activatedAt: true,
        currentPeriodStart: true,
        currentPeriodEnd: true,
        trialEndsAt: true,
        cancelAtPeriodEnd: true,
        plan: { select: { key: true } },
        planPrice: {
          select: {
            amount: true,
            currency: true,
            interval: true,
            priceVersion: true,
          },
        },
        tenant: {
          select: {
            edition: true,
            market: { select: { code: true } },
            kiorlyInvoices: {
              orderBy: { createdAt: "desc" },
              take: 5,
              select: { id: true, number: true },
            },
          },
        },
      },
    });

    const truncated = rows.length > CLINIC_BILLING_SNAPSHOT_MAX_ROWS;
    const bounded = truncated ? rows.slice(0, CLINIC_BILLING_SNAPSHOT_MAX_ROWS) : rows;
    const facts: ClinicSubscriptionFact[] = bounded
      .filter((r) => {
        const code = r.tenant.market?.code?.toUpperCase() ?? null;
        if (code) return code === marketCode;
        // Unscoped tenants: only include for EG so we do not invent cross-market zeros.
        return marketCode === "EG";
      })
      .map((r) => ({
        subscriptionId: r.id,
        tenantId: r.tenantId,
        edition: String(r.tenant.edition ?? "CLINIC"),
        status: String(r.status),
        interval: String(r.interval),
        planKey: r.plan?.key ? String(r.plan.key) : null,
        planPriceVersion: r.planPrice?.priceVersion ?? null,
        planPriceAmount: r.planPrice ? r.planPrice.amount.toFixed(2) : null,
        planPriceCurrency: r.planPrice?.currency ?? null,
        planPriceInterval: r.planPrice ? String(r.planPrice.interval) : null,
        marketCode: r.tenant.market?.code ?? (marketCode === "EG" ? "EG" : null),
        activatedAt: r.activatedAt?.toISOString() ?? null,
        currentPeriodStart: r.currentPeriodStart?.toISOString() ?? null,
        currentPeriodEnd: r.currentPeriodEnd?.toISOString() ?? null,
        trialEndsAt: r.trialEndsAt?.toISOString() ?? null,
        cancelAtPeriodEnd: Boolean(r.cancelAtPeriodEnd),
        invoiceRefs: (r.tenant.kiorlyInvoices ?? []).map((inv) => inv.number || inv.id),
      }));

    return assembleClinicBillingReadSnapshot({
      market: marketCode,
      facts,
      asOf,
      sourceComplete: !truncated,
      paginationComplete: !truncated,
      historyIncluded: !truncated,
    });
  }
}
