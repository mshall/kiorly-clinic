import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  BillingInterval,
  PlanKey,
  PriceUnit,
  Prisma,
  type PlanEntitlement,
  type PlanPrice,
} from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { isPlatformSuperAdmin } from "../common/platform-super-admin";
import { ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ACTIVE_PRICE_WHERE, isPlanPriceActive } from "./plans-active-prices";
import { PriceIndexationService, type PriceImpactPreview } from "./price-indexation.service";

/** Who published a price: a Clinic user, or a Kiorly admin console user that the Kiorly platform authenticated. */
export type PlanPriceActor = { userId: string | null; source: "CLINIC_PLATFORM" | "KIORLY_ADMIN"; ref: string; /** Kiorly admin maker-checker record (proposal and proposer), written to the audit row. */ approval?: { proposalId: string; proposedBy: string } | null };

export type PublicPlanDto = {
  key: PlanKey;
  nameEn: string;
  nameAr: string;
  sortOrder: number;
  highlight: boolean;
  quoteOnly: boolean;
  descriptionEn: string;
  descriptionAr: string;
  includedBranches: number;
  entitlements: Array<{ key: string; value: unknown }>;
  prices: Array<{
    id: string;
    currency: string;
    interval: BillingInterval;
    unit: PriceUnit;
    amount: string;
    includedClinicians: number;
    extraClinicianAmount: string | null;
    priceVersion: number;
    cohortKey: string | null;
  }>;
};

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly indexation: PriceIndexationService,
  ) {}

  private assertPlatform(user: JwtUser): void {
    if (!isPlatformSuperAdmin(user)) {
      throw new ForbiddenException("Only platform super administrators can use this API");
    }
  }

  private mapPrice(price: PlanPrice) {
    return {
      id: price.id,
      planId: price.planId,
      marketId: price.marketId,
      currency: price.currency,
      interval: price.interval,
      unit: price.unit,
      amount: price.amount.toString(),
      includedClinicians: price.includedClinicians,
      extraClinicianAmount: price.extraClinicianAmount?.toString() ?? null,
      cohortKey: price.cohortKey,
      priceVersion: price.priceVersion,
      validFrom: price.validFrom.toISOString(),
      validTo: price.validTo?.toISOString() ?? null,
    };
  }

  private mapEntitlements(rows: PlanEntitlement[]) {
    return rows.map((e) => ({ key: e.key, value: e.valueJson }));
  }

  async listPublicPlans(marketCode: string, at: Date = new Date()): Promise<{
    market: { code: string; currency: string };
    plans: PublicPlanDto[];
  }> {
    const code = marketCode.trim().toUpperCase();
    if (!code) throw new BadRequestException("market query is required");
    const market = await this.prisma.market.findFirst({ where: { code } });
    if (!market) throw new NotFoundException(`Market ${code} not found`);

    const plans = await this.prisma.plan.findMany({
      where: { isPublic: true, visibility: "PUBLIC" },
      orderBy: { sortOrder: "asc" },
      include: {
        entitlements: { orderBy: { key: "asc" } },
        prices: {
          where: {
            marketId: market.id,
            cohortKey: null,
            ...ACTIVE_PRICE_WHERE(at),
          },
          orderBy: [{ interval: "asc" }, { unit: "asc" }, { priceVersion: "desc" }],
        },
      },
    });

    return {
      market: { code: market.code, currency: market.defaultCurrency },
      plans: plans.map((plan) => ({
        key: plan.key,
        nameEn: plan.nameEn,
        nameAr: plan.nameAr,
        sortOrder: plan.sortOrder,
        highlight: plan.highlight,
        quoteOnly: plan.quoteOnly,
        descriptionEn: plan.descriptionEn,
        descriptionAr: plan.descriptionAr,
        includedBranches: plan.includedBranches,
        entitlements: this.mapEntitlements(plan.entitlements),
        // Quote-only: no self-serve amounts. Otherwise one list price per interval+unit (latest version).
        prices: plan.quoteOnly
          ? []
          : (() => {
              const best = new Map<string, (typeof plan.prices)[number]>();
              for (const p of plan.prices) {
                const k = `${p.interval}:${p.unit}`;
                const cur = best.get(k);
                if (!cur || p.priceVersion > cur.priceVersion) best.set(k, p);
              }
              return [...best.values()].map((p) => ({
                id: p.id,
                currency: p.currency,
                interval: p.interval,
                unit: p.unit,
                amount: p.amount.toString(),
                includedClinicians: p.includedClinicians,
                extraClinicianAmount: p.extraClinicianAmount?.toString() ?? null,
                priceVersion: p.priceVersion,
                cohortKey: p.cohortKey,
              }));
            })(),
      })),
    };
  }

  async listAllPlans(user: JwtUser) {
    this.assertPlatform(user);
    return this.listAllPlansUnchecked();
  }

  /** Same list, for the signed Kiorly admin route (the caller authenticated as the Kiorly platform client; the platform enforces the role). */
  async listAllPlansUnchecked() {
    const plans = await this.prisma.plan.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        entitlements: { orderBy: { key: "asc" } },
        prices: { orderBy: [{ marketId: "asc" }, { interval: "asc" }, { priceVersion: "desc" }] },
      },
    });
    return plans.map((p) => ({
      id: p.id,
      key: p.key,
      nameEn: p.nameEn,
      nameAr: p.nameAr,
      isPublic: p.isPublic,
      visibility: p.visibility,
      highlight: p.highlight,
      quoteOnly: p.quoteOnly,
      descriptionEn: p.descriptionEn,
      descriptionAr: p.descriptionAr,
      includedBranches: p.includedBranches,
      sortOrder: p.sortOrder,
      entitlements: this.mapEntitlements(p.entitlements),
      prices: p.prices.map((price) => this.mapPrice(price)),
    }));
  }

  async createPlan(
    user: JwtUser,
    body: {
      key: PlanKey;
      nameEn: string;
      nameAr?: string;
      isPublic?: boolean;
      sortOrder?: number;
    },
  ) {
    this.assertPlatform(user);
    const nameEn = body.nameEn?.trim();
    if (!nameEn) throw new BadRequestException("nameEn required");
    return this.prisma.plan.create({
      data: {
        key: body.key,
        nameEn,
        nameAr: body.nameAr?.trim() ?? "",
        isPublic: body.isPublic !== false,
        sortOrder: Number(body.sortOrder ?? 0),
      },
    });
  }

  async patchPlan(
    user: JwtUser,
    planId: string,
    body: Partial<{ nameEn: string; nameAr: string; isPublic: boolean; sortOrder: number }>,
  ) {
    this.assertPlatform(user);
    return this.patchPlanUnchecked(planId, body);
  }

  async patchPlanUnchecked(
    planId: string,
    body: Partial<{
      nameEn: string;
      nameAr: string;
      isPublic: boolean;
      sortOrder: number;
      highlight: boolean;
      quoteOnly: boolean;
      visibility: string;
      descriptionEn: string;
      descriptionAr: string;
      includedBranches: number;
    }>,
  ) {
    const existing = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!existing) throw new NotFoundException("Plan not found");
    const vis = body.visibility?.trim().toUpperCase();
    if (vis && !["PUBLIC", "PILOT", "DRAFT"].includes(vis)) {
      throw new BadRequestException("visibility must be PUBLIC, PILOT, or DRAFT");
    }
    return this.prisma.plan.update({
      where: { id: planId },
      data: {
        ...(body.nameEn !== undefined ? { nameEn: body.nameEn.trim() } : {}),
        ...(body.nameAr !== undefined ? { nameAr: body.nameAr.trim() } : {}),
        ...(body.isPublic !== undefined ? { isPublic: Boolean(body.isPublic) } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: Number(body.sortOrder) } : {}),
        ...(body.highlight !== undefined ? { highlight: Boolean(body.highlight) } : {}),
        ...(body.quoteOnly !== undefined ? { quoteOnly: Boolean(body.quoteOnly) } : {}),
        ...(vis ? { visibility: vis } : {}),
        ...(body.descriptionEn !== undefined ? { descriptionEn: body.descriptionEn.trim() } : {}),
        ...(body.descriptionAr !== undefined ? { descriptionAr: body.descriptionAr.trim() } : {}),
        ...(body.includedBranches !== undefined ? { includedBranches: Number(body.includedBranches) } : {}),
      },
    });
  }

  async listPlanPrices(user: JwtUser, planId: string, marketId?: string) {
    this.assertPlatform(user);
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) throw new NotFoundException("Plan not found");
    const rows = await this.prisma.planPrice.findMany({
      where: {
        planId,
        ...(marketId ? { marketId } : {}),
      },
      orderBy: [{ marketId: "asc" }, { interval: "asc" }, { priceVersion: "desc" }],
    });
    return rows.map((p) => this.mapPrice(p));
  }

  async createPlanPrice(
    user: JwtUser,
    planId: string,
    body: {
      marketId: string;
      currency: string;
      interval: BillingInterval;
      unit: PriceUnit;
      amount: number | string;
      includedClinicians?: number;
      extraClinicianAmount?: number | string | null;
      cohortKey?: string | null;
      validFrom?: string;
      newVersion?: boolean;
      /** SB-06: return the impact on existing subscriptions without publishing. */
      preview?: boolean;
    },
  ) {
    this.assertPlatform(user);
    // Egypt launch governance: list-price publishes go through Kiorly maker-checker unless explicitly allowed.
    if (!body.preview && process.env.ALLOW_DIRECT_PLAN_PRICE_PUBLISH !== "1") {
      throw new ForbiddenException({
        code: "PROPOSAL_REQUIRED",
        message: "Publish plan prices via Kiorly Ops /kiorly-plans (propose → second approver). Set ALLOW_DIRECT_PLAN_PRICE_PUBLISH=1 only for emergency.",
      });
    }
    return this.createPlanPriceAs({ userId: user.userId, source: "CLINIC_PLATFORM", ref: user.userId }, planId, body);
  }

  /**
   * `actor` is recorded on the audit row. The Clinic web passes the platform super admin's user (a real `User`, so `actorId` is set); the signed Kiorly admin route has no
   * Clinic user, so `actorId` stays null (it is a foreign key) and the console user is recorded in the metadata as `actorRef` with `actorSource: KIORLY_ADMIN`.
   */
  async createPlanPriceAs(
    actor: PlanPriceActor,
    planId: string,
    body: {
      marketId: string;
      currency: string;
      interval: BillingInterval;
      unit: PriceUnit;
      amount: number | string;
      includedClinicians?: number;
      extraClinicianAmount?: number | string | null;
      cohortKey?: string | null;
      validFrom?: string;
      newVersion?: boolean;
      preview?: boolean;
    },
  ) {
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) throw new NotFoundException("Plan not found");

    const market = await this.prisma.market.findUnique({ where: { id: body.marketId } });
    if (!market) throw new BadRequestException("Unknown marketId");

    const validFrom = body.validFrom ? new Date(body.validFrom) : new Date();
    if (Number.isNaN(validFrom.getTime())) throw new BadRequestException("validFrom invalid");

    const cohortKey = body.cohortKey?.trim() || null;
    const segmentWhere = {
      planId,
      marketId: body.marketId,
      interval: body.interval,
      unit: body.unit,
      cohortKey,
    };

    const activeRowsBefore = await this.prisma.planPrice.findMany({
      where: { ...segmentWhere, ...ACTIVE_PRICE_WHERE(validFrom) },
    });

    const nextVersion =
      (await this.prisma.planPrice.aggregate({
        where: segmentWhere,
        _max: { priceVersion: true },
      }))._max.priceVersion ?? 0;

    const priceVersionBefore = body.newVersion !== false && activeRowsBefore.length > 0 ? nextVersion + 1 : nextVersion || 1;
    const supersedesBefore = body.newVersion !== false && activeRowsBefore.length > 0;

    if (!/^\d{1,12}(\.\d{1,2})?$/.test(String(body.amount).trim())) throw new BadRequestException("amount invalid");
    const amount = new Prisma.Decimal(String(body.amount).trim());
    if (amount.isNaN() || amount.lt(0)) throw new BadRequestException("amount invalid");
    if (!/^[A-Za-z]{3}$/.test(String(body.currency ?? "").trim())) throw new BadRequestException("currency invalid");
    const includedClinicians = Number(body.includedClinicians ?? 1);
    const extraRaw = body.extraClinicianAmount != null && body.extraClinicianAmount !== "" ? String(body.extraClinicianAmount).trim() : null;
    if (extraRaw !== null && !/^\d{1,12}(\.\d{1,2})?$/.test(extraRaw)) throw new BadRequestException("extraClinicianAmount invalid");
    const extraClinicianAmount = extraRaw !== null ? new Prisma.Decimal(extraRaw) : null;

    if (body.preview) {
      const impact = await this.indexation.previewImpact(
        segmentWhere,
        {
          interval: body.interval,
          unit: body.unit,
          amount: Number(amount),
          includedClinicians,
          extraClinicianAmount: extraClinicianAmount != null ? Number(extraClinicianAmount) : null,
          currency: body.currency.trim(),
        },
        { notBefore: validFrom },
      );
      return { preview: true as const, priceVersion: priceVersionBefore, supersedes: supersedesBefore, impact };
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // E24-G1: the active row and the next version were read before this transaction, so parallel publications for one segment all saw the same state and
      // produced duplicate versions with several active rows. Serialise per segment and read again under the lock.
      let activeRows = activeRowsBefore;
      let priceVersion = priceVersionBefore;
      let supersedes = supersedesBefore;
      if ((process.env.PRICE_PUBLISH_LOCK ?? "").trim().toLowerCase() !== "off") {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`plan-price:${planId}:${body.marketId}:${body.interval}:${body.unit}:${cohortKey ?? ""}`}))`;
        activeRows = await tx.planPrice.findMany({ where: { ...segmentWhere, ...ACTIVE_PRICE_WHERE(validFrom) } });
        const maxV = (await tx.planPrice.aggregate({ where: segmentWhere, _max: { priceVersion: true } }))._max.priceVersion ?? 0;
        priceVersion = body.newVersion !== false && activeRows.length > 0 ? maxV + 1 : maxV || 1;
        supersedes = body.newVersion !== false && activeRows.length > 0;
      }
      if (body.newVersion !== false && activeRows.length > 0) {
        for (const row of activeRows) {
          if (!row.validTo || row.validTo > validFrom) {
            await tx.planPrice.update({
              where: { id: row.id },
              data: { validTo: validFrom },
            });
          }
        }
      }

      const created = await tx.planPrice.create({
        data: {
          planId,
          marketId: body.marketId,
          currency: body.currency.trim(),
          interval: body.interval,
          unit: body.unit,
          amount,
          includedClinicians,
          extraClinicianAmount,
          cohortKey,
          priceVersion,
          validFrom,
        },
      });

      const impact: PriceImpactPreview | null = supersedes
        ? await this.indexation.scheduleForNewPrice(tx, segmentWhere, created)
        : null;

      const auditTenant = await tx.tenant.findFirst({
        where: { marketId: body.marketId },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (auditTenant) {
        await tx.auditLog.create({
          data: {
            tenantId: auditTenant.id,
            actorId: actor.userId,
            action: "plan.price.published",
            resource: "PlanPrice",
            resourceId: created.id,
            metadata: {
              planId,
              marketId: body.marketId,
              amount: created.amount.toFixed(2),
              currency: created.currency,
              priceVersion,
              actorSource: actor.source,
              actorRef: actor.ref,
              ...(actor.approval ? { approvalProposalId: actor.approval.proposalId, proposedBy: actor.approval.proposedBy } : {}),
              tenantsAffected: impact?.tenantsAffected ?? 0,
              mrrDelta: impact?.mrrDelta ?? "0.00",
            } as Prisma.InputJsonValue,
          },
        });
      }

      return { ...this.mapPrice(created), impact };
    });
    if (result.impact && result.impact.tenantsAffected > 0) {
      await this.indexation.sendDueNotices();
    }
    return result;
  }

  /** Subscriptions keep their planPrice row until an SB-06 PlanPriceMigration applies at renewal. */
  async subscriptionPriceAmount(tenantId: string): Promise<string | null> {
    const sub = await this.prisma.subscription.findUnique({
      where: { tenantId },
      include: { planPrice: true },
    });
    return sub?.planPrice?.amount.toString() ?? null;
  }

  assertPriceStillActive(price: PlanPrice, at: Date = new Date()): void {
    if (!isPlanPriceActive(price, at)) {
      throw new BadRequestException("Plan price is no longer active");
    }
  }
}