import { ForbiddenException, HttpException, Injectable, OnModuleInit } from "@nestjs/common";
import { PlanKey, Prisma, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import type { EntitlementOverlay, EntitlementOverlayResult } from "../entitlements/entitlement-overlay.port";
import { entitlementTruthy, type EntitlementValue } from "../entitlements";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { PrismaService } from "../prisma/prisma.service";
import { lockTenantQuota } from "../common/tenant-quota-lock";
import { clinicDayZone, clinicMonth } from "../scheduling";
import { buildUpgradeIntent, canCreate, planDowngrade, recommendUpgrade, usageStatus, type FreeForeverUsage } from "./free-forever.core";
import {
  FREE_FOREVER_FLAG,
  FREE_FOREVER_PAYMENT_GATE_FLAG,
  FREE_FOREVER_PLAN,
  freeForeverEntitlements,
  type FreeForeverResource,
} from "./free-forever.plan";

export const FREE_FOREVER_LIMIT_REACHED = "FREE_FOREVER_LIMIT_REACHED";
const MANAGERS: UserRole[] = [UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN];

export class FreeForeverLimitException extends HttpException {
  constructor(body: { resource: FreeForeverResource; used: number; limit: number }) {
    super({ code: FREE_FOREVER_LIMIT_REACHED, ...body, upgradeIntentPath: "/free-forever/upgrade-intent" }, 402);
  }
}

@Injectable()
export class FreeForeverService implements EntitlementOverlay, OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly entitlements: EntitlementsService,
  ) {}

  onModuleInit(): void {
    this.entitlements.setOverlay(this);
  }

  /** Flag ON for this organisation AND an ACTIVE enrolment. Anything else: Free Forever does nothing. */
  async isActive(tenantId: string): Promise<boolean> {
    const row = await this.prisma.freeForeverEnrolment.findUnique({ where: { tenantId }, select: { status: true } });
    if (!row || row.status !== "ACTIVE") return false;
    return this.flags.isEnabled(tenantId, FREE_FOREVER_FLAG);
  }

  /** EntitlementOverlay: replaces the base plan map with the Free Forever map (extra non-module keys of the base are kept). */
  async apply(tenantId: string, base: Record<string, EntitlementValue>): Promise<EntitlementOverlayResult | null> {
    if (!(await this.isActive(tenantId))) return null;
    const enrolment = await this.prisma.freeForeverEnrolment.findUnique({ where: { tenantId }, select: { downgradedFromPlan: true } });
    const free = freeForeverEntitlements();
    const readOnlyKeys = enrolment?.downgradedFromPlan
      ? Object.keys(base).filter((k) => k.startsWith("mod_") && entitlementTruthy(base[k]) && !free[k]).sort()
      : [];
    return { entitlements: { ...base, ...free }, readOnlyKeys, tag: FREE_FOREVER_PLAN.id };
  }

  async measureUsage(
    tenantId: string,
    at: Date = new Date(),
    db: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<FreeForeverUsage> {
    const zone = await clinicDayZone(this.prisma, tenantId);
    const { from, to } = clinicMonth(zone, at);
    const [patients, appointments, clinicians, branches, seats, storage] = await Promise.all([
      db.patient.count({ where: { tenantId, deletedAt: null } }),
      db.appointment.count({ where: { tenantId, startsAt: { gte: from, lt: to }, status: { not: "CANCELLED" } } }),
      this.entitlements.countTenantClinicians(tenantId),
      db.clinic.count({ where: { tenantId } }),
      db.user.count({ where: { tenantId, role: UserRole.CLINIC_ASSISTANT, deletedAt: null } }),
      // S02: the same per-tenant byte gauge that patient-document uploads/deletes maintain (adjustTenantStorageBytes).
      db.tenant.findFirst({ where: { id: tenantId }, select: { storageBytesUsed: true } }),
    ]);
    const storageBytes = Number(storage?.storageBytesUsed ?? 0);
    // MB is rounded up, so any bytes above the limit still report as over it (never under-report by truncation).
    const storage_mb = Math.ceil(storageBytes / (1024 * 1024));
    return { patients, monthly_appointments: appointments, clinicians, branches, assistant_seats: seats, storage_mb };
  }

  /**
   * Called before creating a patient or booking an appointment. No-op unless the flag is ON and the org is enrolled.
   * Callers pass the transaction that inserts the row (`tx`) so the count and the insert are one unit: a tenant-scoped
   * advisory lock serialises concurrent quota checks and the count reads the same transaction's view (S01).
   */
  async assertCanCreate(
    tenantId: string,
    resource: FreeForeverResource,
    opts: { at?: Date; adding?: number; tx?: Prisma.TransactionClient } = {},
  ): Promise<void> {
    if (!(await this.isActive(tenantId))) return;
    if (opts.tx) await lockTenantQuota(opts.tx, tenantId);
    const usage = await this.measureUsage(tenantId, opts.at ?? new Date(), opts.tx ?? this.prisma);
    const decision = canCreate(resource, usage[resource] ?? 0, opts.adding ?? 1);
    if (!decision.allowed) throw new FreeForeverLimitException({ resource, used: decision.used, limit: decision.limit });
  }

  /**
   * S02: byte-exact Free Forever storage cap. Call inside the transaction that consumes the bytes so the
   * count and the write are one unit (same tenant quota lock as patients and appointments).
   */
  async assertCanStoreBytes(
    tenantId: string,
    bytes: number,
    opts: { tx?: Prisma.TransactionClient } = {},
  ): Promise<void> {
    if (!Number.isFinite(bytes) || bytes <= 0) return;
    if (!(await this.isActive(tenantId))) return;
    if (opts.tx) await lockTenantQuota(opts.tx, tenantId);
    const limitMb = await this.entitlements.getLimit(tenantId, "storage_mb");
    if (limitMb == null) return;
    const db = opts.tx ?? this.prisma;
    const row = await db.tenant.findFirst({ where: { id: tenantId }, select: { storageBytesUsed: true } });
    const used = Number(row?.storageBytesUsed ?? 0);
    const limitBytes = limitMb * 1024 * 1024;
    if (used + bytes > limitBytes) {
      throw new FreeForeverLimitException({
        resource: "storage_mb",
        used: Math.ceil(used / (1024 * 1024)),
        limit: limitMb,
      });
    }
  }

  private requireManager(user: JwtUser): string {
    if (!user.tenantId) throw new ForbiddenException("Organisation context required");
    if (!user.isTenantOwner && !hasAnyRole(user, MANAGERS)) throw new ForbiddenException("Only an organisation owner or admin can change the plan");
    return user.tenantId;
  }

  plan() {
    return { ...FREE_FOREVER_PLAN, entitlements: freeForeverEntitlements(), payment: { collectsMoney: false, gateFlag: FREE_FOREVER_PAYMENT_GATE_FLAG } };
  }

  async status(user: JwtUser) {
    if (!user.tenantId) throw new ForbiddenException("Organisation context required");
    const tenantId = user.tenantId;
    const [enrolment, usage, openIntent] = await Promise.all([
      this.prisma.freeForeverEnrolment.findUnique({ where: { tenantId } }),
      this.measureUsage(tenantId),
      this.prisma.freeForeverUpgradeIntent.findFirst({ where: { tenantId, status: "OPEN" }, orderBy: { createdAt: "desc" } }),
    ]);
    const resources = usageStatus(usage);
    return {
      enrolled: enrolment?.status === "ACTIVE",
      enrolment,
      resources,
      unmeasured: [],
      recommendation: recommendUpgrade(usage),
      openUpgradeIntent: openIntent,
    };
  }

  async downgradePreview(user: JwtUser) {
    const tenantId = this.requireManager(user);
    const [usage, resolved] = await Promise.all([this.measureUsage(tenantId), this.entitlements.resolve(tenantId)]);
    return { previousPlan: resolved.plan.key, ...planDowngrade(usage, resolved.entitlements) };
  }

  /** Enrol (or downgrade into) Free Forever. Never deletes anything: over-limit resources only refuse NEW rows. */
  async enrol(user: JwtUser) {
    const tenantId = this.requireManager(user);
    const existing = await this.prisma.freeForeverEnrolment.findUnique({ where: { tenantId } });
    if (existing?.status === "ACTIVE") return { alreadyEnrolled: true, enrolment: existing };
    const [usage, resolved] = await Promise.all([this.measureUsage(tenantId), this.entitlements.resolve(tenantId)]);
    const fromPlan: PlanKey | null = resolved.overlay ? null : resolved.plan.key;
    const downgrade = planDowngrade(usage, resolved.entitlements);
    const data = {
      status: "ACTIVE",
      endedAt: null,
      downgradedFromPlan: fromPlan,
      downgradeSnapshotJson: { usage, creationBlocked: downgrade.creationBlocked, readOnlyModules: downgrade.readOnlyModules, deleteCount: 0 },
      createdByUserId: user.userId,
    };
    const enrolment = existing
      ? await this.prisma.freeForeverEnrolment.update({ where: { tenantId }, data })
      : await this.prisma.freeForeverEnrolment.create({ data: { tenantId, ...data } });
    return { alreadyEnrolled: false, enrolment, downgrade };
  }

  /** Records an upgrade INTENT only. No price, no card, no charge; payment stays behind the blocked gate. */
  async createUpgradeIntent(user: JwtUser, targetPlan?: PlanKey) {
    const tenantId = this.requireManager(user);
    const enrolment = await this.prisma.freeForeverEnrolment.findUnique({ where: { tenantId }, select: { status: true } });
    if (enrolment?.status !== "ACTIVE") throw new ForbiddenException("The organisation is not on Free Forever");
    const usage = await this.measureUsage(tenantId);
    const rec = recommendUpgrade(usage);
    const target = targetPlan ?? rec.targetPlan;
    if (!FREE_FOREVER_PLAN.upgradeLadder.includes(target)) throw new ForbiddenException("Target plan is not on the Free Forever upgrade ladder");
    const gate = await this.flags.evaluate(tenantId, FREE_FOREVER_PAYMENT_GATE_FLAG);
    const shape = buildUpgradeIntent(target, gate.effective);
    const open = await this.prisma.freeForeverUpgradeIntent.findFirst({ where: { tenantId, status: "OPEN" } });
    const data = { targetPlan: shape.targetPlan, status: shape.status, paymentStep: shape.paymentStep, reasonsJson: rec.reasons, createdByUserId: user.userId };
    const intent = open
      ? await this.prisma.freeForeverUpgradeIntent.update({ where: { id: open.id }, data })
      : await this.prisma.freeForeverUpgradeIntent.create({ data: { tenantId, ...data } });
    return { intent, collectsMoney: false as const, paymentGate: { flag: FREE_FOREVER_PAYMENT_GATE_FLAG, open: gate.effective, note: "Payment is not collected by this unit." } };
  }

  /** For the (separate) paid-activation unit: ends the enrolment; data and history stay. Not wired to any payment path here. */
  async graduate(tenantId: string) {
    return this.prisma.freeForeverEnrolment.updateMany({ where: { tenantId, status: "ACTIVE" }, data: { status: "ENDED", endedAt: new Date() } });
  }
}
