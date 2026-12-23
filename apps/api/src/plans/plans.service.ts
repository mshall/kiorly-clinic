import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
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
import { MODULE_ENTITLEMENT_KEYS, PLAN_MATRIX } from "../entitlements";
import { ACTIVE_PRICE_WHERE, isPlanPriceActive } from "./plans-active-prices";
import { PriceIndexationService, type PriceImpactPreview } from "./price-indexation.service";

const PLAN_KEYS = new Set<string>(Object.values(PlanKey));
const ENTITLEMENT_KEYS = new Set<string>(MODULE_ENTITLEMENT_KEYS);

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
    return this.createPlanUnchecked(body, { draft: false });
  }

  /**
   * Signed Kiorly admin create. PlanKey is unique, so this only materializes a missing catalogue key.
   * New rows start DRAFT and non-public, with matrix entitlements and no prices.
   */
  async createPlanUnchecked(
    body: {
      key: PlanKey;
      nameEn: string;
      nameAr?: string;
      isPublic?: boolean;
      sortOrder?: number;
    },
    opts: { draft: boolean; actor?: PlanPriceActor } = { draft: true },
  ) {
    const nameEn = body.nameEn?.trim();
    if (!nameEn) throw new BadRequestException("nameEn required");
    if (!PLAN_KEYS.has(String(body.key))) throw new BadRequestException("Unknown plan key");
    const existing = await this.prisma.plan.findUnique({ where: { key: body.key } });
    if (existing) {
      throw new ConflictException({
        code: "PLAN_KEY_EXISTS",
        message: "Clinic PlanKey is unique. Create cannot mint a second package for an existing key.",
      });
    }
    const draft = opts.draft;
    const created = await this.prisma.plan.create({
      data: {
        key: body.key,
        nameEn,
        nameAr: body.nameAr?.trim() ?? "",
        isPublic: draft ? false : body.isPublic !== false,
        visibility: draft ? "DRAFT" : "PUBLIC",
        sortOrder: Number(body.sortOrder ?? 0),
        entitlements: {
          create: Object.entries(PLAN_MATRIX[body.key] ?? {}).map(([key, value]) => ({
            key,
            valueJson: value as Prisma.InputJsonValue,
          })),
        },
      },
    });
    if (opts.actor) {
      await this.auditPlanChange(opts.actor, "plan.created", created.id, {
        key: created.key,
        visibility: created.visibility,
        isPublic: created.isPublic,
        pricesCopied: false,
      });
    }
    return created;
  }

  /** Clone metadata and entitlements onto an unused PlanKey. Prices are never copied. */
  async clonePlanUnchecked(
    sourcePlanId: string,
    body: { targetKey: PlanKey; nameEn?: string; nameAr?: string },
    actor: PlanPriceActor,
  ) {
    if (!PLAN_KEYS.has(String(body.targetKey))) throw new BadRequestException("Unknown plan key");
    const source = await this.prisma.plan.findUnique({
      where: { id: sourcePlanId },
      include: { entitlements: true },
    });
    if (!source) throw new NotFoundException("Plan not found");
    if (source.key === body.targetKey) {
      throw new BadRequestException({ code: "PLAN_KEY_UNCHANGED", message: "Clone needs a different unused PlanKey" });
    }
    const taken = await this.prisma.plan.findUnique({ where: { key: body.targetKey } });
    if (taken) {
      throw new ConflictException({
        code: "PLAN_KEY_EXISTS",
        message: "Target PlanKey already exists. Clone does not overwrite a live package.",
      });
    }
    const created = await this.prisma.plan.create({
      data: {
        key: body.targetKey,
        nameEn: body.nameEn?.trim() || `${source.nameEn} copy`,
        nameAr: body.nameAr?.trim() ?? source.nameAr,
        isPublic: false,
        visibility: "DRAFT",
        highlight: source.highlight,
        quoteOnly: source.quoteOnly,
        descriptionEn: source.descriptionEn,
        descriptionAr: source.descriptionAr,
        includedBranches: source.includedBranches,
        sortOrder: source.sortOrder,
        entitlements: {
          create: source.entitlements.map((row) => ({ key: row.key, valueJson: row.valueJson as Prisma.InputJsonValue })),
        },
      },
    });
    await this.auditPlanChange(actor, "plan.cloned", created.id, {
      sourcePlanId: source.id,
      sourceKey: source.key,
      targetKey: created.key,
      pricesCopied: false,
    });
    return { ...created, pricesCopied: false, visibility: created.visibility };
  }

  /**
   * Replace listed entitlement keys on the plan. Existing subscribers read plan entitlements
   * immediately; this does not rewrite subscription or price rows.
   */
  async replacePlanEntitlementsUnchecked(
    planId: string,
    entitlements: Array<{ key: string; value: unknown }>,
    actor: PlanPriceActor,
  ) {
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) throw new NotFoundException("Plan not found");
    if (!Array.isArray(entitlements) || entitlements.length === 0) {
      throw new BadRequestException("entitlements required");
    }
    const normalized: Array<{ key: string; value: boolean | number }> = [];
    for (const row of entitlements) {
      const key = String(row?.key ?? "").trim();
      if (!ENTITLEMENT_KEYS.has(key)) {
        throw new BadRequestException({ code: "UNKNOWN_ENTITLEMENT", message: `Unknown entitlement ${key}` });
      }
      const value = row.value;
      if (typeof value !== "boolean" && !(typeof value === "number" && Number.isFinite(value))) {
        throw new BadRequestException({ code: "INVALID_ENTITLEMENT_VALUE", message: `${key} must be a boolean or a finite number` });
      }
      normalized.push({ key, value });
    }
    const subscriberCount = await this.prisma.subscription.count({ where: { planId } });
    await this.prisma.$transaction(
      normalized.map((row) =>
        this.prisma.planEntitlement.upsert({
          where: { planId_key: { planId, key: row.key } },
          create: { planId, key: row.key, valueJson: row.value },
          update: { valueJson: row.value },
        }),
      ),
    );
    await this.auditPlanChange(actor, "plan.entitlements.updated", planId, {
      keys: normalized.map((row) => row.key),
      subscriberCount,
      appliesToExistingSubscribers: true,
    });
    const saved = await this.prisma.planEntitlement.findMany({ where: { planId }, orderBy: { key: "asc" } });
    return {
      planId,
      entitlements: this.mapEntitlements(saved),
      subscriberCount,
      appliesToExistingSubscribers: true,
      pricesUnchanged: true,
    };
  }

  private async auditPlanChange(actor: PlanPriceActor, action: string, planId: string, metadata: Record<string, unknown>) {
    const auditTenant = await this.prisma.tenant.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
    if (!auditTenant) return;
    await this.prisma.auditLog.create({
      data: {
        tenantId: auditTenant.id,
        actorId: actor.userId,
        action,
        resource: "Plan",
        resourceId: planId,
        metadata: {
          ...metadata,
          actorSource: actor.source,
          actorRef: actor.ref,
        } as Prisma.InputJsonValue,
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
      let effectiveFrom = validFrom;
      if ((process.env.PRICE_PUBLISH_LOCK ?? "").trim().toLowerCase() !== "off") {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`plan-price:${planId}:${body.marketId}:${body.interval}:${body.unit}:${cohortKey ?? ""}`}))`;
        // An implicit "now" must be taken under the lock: a call that read the clock first but got the lock second would otherwise carry a validFrom EARLIER than
        // the row it has to supersede, which then looks not yet active to it and is never closed (two active rows). An explicit validFrom is kept as given.
        if (!body.validFrom) effectiveFrom = new Date();
        activeRows = await tx.planPrice.findMany({ where: { ...segmentWhere, ...ACTIVE_PRICE_WHERE(effectiveFrom) } });
        const maxV = (await tx.planPrice.aggregate({ where: segmentWhere, _max: { priceVersion: true } }))._max.priceVersion ?? 0;
        priceVersion = body.newVersion !== false && activeRows.length > 0 ? maxV + 1 : maxV || 1;
        supersedes = body.newVersion !== false && activeRows.length > 0;
      }
      if (body.newVersion !== false && activeRows.length > 0) {
        for (const row of activeRows) {
          if (!row.validTo || row.validTo > effectiveFrom) {
            await tx.planPrice.update({
              where: { id: row.id },
              data: { validTo: effectiveFrom },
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
          validFrom: effectiveFrom,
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