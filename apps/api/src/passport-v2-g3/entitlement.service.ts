import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { Prisma, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { canUse, foldLedger, holdExpired, planRefund, position, resumeExpiry, type Counters, type EntryKind, type EntitlementStatus } from "./entitlement.core";

const STAFF: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
const id = (p: string): string => `${p}_${randomBytes(9).toString("base64url")}`;
type Tx = Prisma.TransactionClient;
type Ent = NonNullable<Awaited<ReturnType<Tx["passportV2Entitlement"]["findFirst"]>>>;
const counters = (e: Ent): Counters => ({ totalUnits: e.totalUnits, redeemedUnits: e.redeemedUnits, heldUnits: e.heldUnits, voidedUnits: e.voidedUnits });
const view = (e: Ent) => ({ id: e.id, status: e.status, ownerPatientId: e.ownerPatientId, clinicId: e.clinicId, expiresAt: e.expiresAt, ...position(counters(e)), priceMinor: e.priceMinor, paidMinor: e.paidMinor, refundedMinor: e.refundedMinor, currency: e.currency, definitionVersion: e.definitionVersion, rev: e.rev });

/**
 * P15: units ledger separate from cash. Every mutation takes a row lock on the entitlement, so two branches racing for the last unit are serialised and exactly one wins.
 * Every write carries an idempotency key; a repeat returns the first answer.
 */
@Injectable()
export class EntitlementService {
  constructor(private readonly prisma: PrismaService) {}
  private assertStaff(u: JwtUser): void { if (!u.isTenantOwner && !hasAnyRole(u, STAFF)) throw new ForbiddenException("Not allowed"); }

  async createDefinition(tenantId: string, u: JwtUser, d: { key: string; names: Record<string, string>; totalUnits: number; priceMinor: number; currency: string; services?: string[]; branches?: string[]; validityDays?: number; transferable?: boolean; familyAllowed?: boolean; publicationConsent?: boolean }) {
    this.assertStaff(u);
    const last = await this.prisma.passportV2PackageDefinition.findFirst({ where: { tenantId, key: d.key }, orderBy: { version: "desc" } });
    const row = await this.prisma.passportV2PackageDefinition.create({ data: { id: id("pkd"), tenantId, key: d.key, version: (last?.version ?? 0) + 1, status: "ACTIVE", names: d.names, totalUnits: d.totalUnits, priceMinor: d.priceMinor, currency: d.currency, services: d.services ?? [], branches: d.branches ?? [], validityDays: d.validityDays ?? null, transferable: d.transferable ?? false, familyAllowed: d.familyAllowed ?? false, publicationConsent: d.publicationConsent ?? false, createdBy: u.userId } });
    if (last) await this.prisma.passportV2PackageDefinition.update({ where: { id: last.id }, data: { status: "SUPERSEDED" } });
    return { id: row.id, key: row.key, version: row.version };
  }

  /** Sale is local: it needs no Marketplace. The terms are copied into the entitlement so a later definition version never changes a sold package. */
  async sell(tenantId: string, u: JwtUser, b: { definitionId: string; ownerPatientId: string; clinicId: string; familyPatientIds?: string[]; payRef?: string; paidMinor: number; idempotencyKey: string }, now = new Date()) {
    this.assertStaff(u);
    const def = await this.prisma.passportV2PackageDefinition.findFirst({ where: { id: b.definitionId, tenantId } });
    if (!def || def.status !== "ACTIVE") throw new NotFoundException("Package not found");
    if (b.paidMinor > def.priceMinor) throw new BadRequestException({ code: "PAID_EXCEEDS_PRICE" });
    if ((b.familyPatientIds?.length ?? 0) > 0 && !def.familyAllowed) throw new BadRequestException({ code: "FAMILY_NOT_ALLOWED" });
    const [clinic, patient] = await Promise.all([this.prisma.clinic.findFirst({ where: { id: b.clinicId, tenantId }, select: { id: true } }), this.prisma.patient.findFirst({ where: { id: b.ownerPatientId, tenantId }, select: { id: true } })]);
    if (!clinic || !patient) throw new NotFoundException("Branch or patient not found");
    const existing = await this.prisma.passportV2EntitlementEntry.findFirst({ where: { tenantId, idempotencyKey: `sell:${b.idempotencyKey}` } });
    if (existing) return view((await this.prisma.passportV2Entitlement.findFirstOrThrow({ where: { id: existing.entitlementId, tenantId } })));
    const entId = id("ent");
    const active = b.paidMinor >= def.priceMinor;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.passportV2Entitlement.create({ data: { id: entId, tenantId, clinicId: b.clinicId, definitionId: def.id, definitionVersion: def.version, ownerPatientId: b.ownerPatientId, familyPatientIds: b.familyPatientIds ?? [], status: active ? "ACTIVE" : "FROZEN", totalUnits: def.totalUnits, priceMinor: def.priceMinor, paidMinor: b.paidMinor, currency: def.currency, services: def.services, branches: def.branches, payRef: b.payRef ?? null, activatedAt: active ? now : null, expiresAt: active && def.validityDays ? new Date(now.getTime() + def.validityDays * 86_400_000) : null, createdBy: u.userId } });
        await tx.passportV2EntitlementEntry.create({ data: { id: id("ent_e"), tenantId, entitlementId: entId, seq: 1, kind: "ISSUE", units: def.totalUnits, idempotencyKey: `sell:${b.idempotencyKey}`, actorRef: u.userId } });
      });
    } catch (e) { if ((e as { code?: string }).code === "P2002") { const again = await this.prisma.passportV2EntitlementEntry.findFirst({ where: { tenantId, idempotencyKey: `sell:${b.idempotencyKey}` } }); if (again) return view(await this.prisma.passportV2Entitlement.findFirstOrThrow({ where: { id: again.entitlementId, tenantId } })); } throw e; }
    return view(await this.prisma.passportV2Entitlement.findFirstOrThrow({ where: { id: entId } }));
  }

  /** Lock the row, then run `fn`. Everything inside sees one consistent entitlement. */
  private async withLock<T>(tenantId: string, entId: string, fn: (tx: Tx, e: Ent) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "PassportV2Entitlement" WHERE id = ${entId} AND "tenantId" = ${tenantId} FOR UPDATE`;
      if (locked.length !== 1) throw new NotFoundException("Package not found");
      const e = await tx.passportV2Entitlement.findFirstOrThrow({ where: { id: entId, tenantId } });
      return fn(tx, e);
    }, { timeout: 15_000 });
  }

  private async append(tx: Tx, e: Ent, kind: EntryKind, units: number, o: { key: string; actor: string; holdId?: string | null; clinicId?: string | null; appointmentRef?: string | null; reason?: string | null }) {
    const last = await tx.passportV2EntitlementEntry.findFirst({ where: { entitlementId: e.id }, orderBy: { seq: "desc" }, select: { seq: true } });
    await tx.passportV2EntitlementEntry.create({ data: { id: id("ent_e"), tenantId: e.tenantId, entitlementId: e.id, seq: (last?.seq ?? 0) + 1, kind, units, holdId: o.holdId ?? null, clinicId: o.clinicId ?? null, appointmentRef: o.appointmentRef ?? null, idempotencyKey: o.key, actorRef: o.actor, reason: o.reason ?? null } });
  }
  private async replay(tx: Tx, tenantId: string, key: string) { return tx.passportV2EntitlementEntry.findFirst({ where: { tenantId, idempotencyKey: key } }); }
  private async save(tx: Tx, e: Ent, data: Prisma.PassportV2EntitlementUpdateInput) { return tx.passportV2Entitlement.update({ where: { id: e.id }, data: { ...data, rev: { increment: 1 } } }); }

  /** Reserve one or more units for an appointment. Held units are not available to anyone else and not yet consumed. */
  async hold(tenantId: string, u: JwtUser, entId: string, b: { idempotencyKey: string; clinicId: string; patientId: string; serviceId: string; appointmentRef?: string; units?: number }, now = new Date()) {
    this.assertStaff(u);
    const units = b.units ?? 1;
    return this.withLock(tenantId, entId, async (tx, e) => {
      const key = `hold:${b.idempotencyKey}`;
      const prev = await this.replay(tx, tenantId, key);
      if (prev) return { ...view(e), holdId: prev.holdId, replayed: true };
      const g = canUse(e.status as EntitlementStatus, { services: e.services, branches: e.branches.length ? e.branches : "ALL", expiresAt: e.expiresAt, ownerPatientId: e.ownerPatientId, familyPatientIds: e.familyPatientIds }, counters(e), { now, serviceId: b.serviceId, clinicId: b.clinicId, patientId: b.patientId, units });
      if (!g.ok) throw new ConflictException({ code: g.reason });
      const holdId = id("hold");
      await this.append(tx, e, "HOLD", units, { key, actor: u.userId, holdId, clinicId: b.clinicId, appointmentRef: b.appointmentRef });
      const n = await this.save(tx, e, { heldUnits: { increment: units } });
      return { ...view(n), holdId, replayed: false };
    });
  }

  /** Consume units. With a holdId the held units become redeemed; without one the units must be available right now. Last unit race: the lock lets exactly one caller through. */
  async redeem(tenantId: string, u: JwtUser, entId: string, b: { idempotencyKey: string; clinicId: string; patientId: string; serviceId: string; appointmentRef?: string; units?: number; holdId?: string }, now = new Date()) {
    this.assertStaff(u);
    return this.withLock(tenantId, entId, async (tx, e) => {
      const key = `redeem:${b.idempotencyKey}`;
      const prev = await this.replay(tx, tenantId, key);
      if (prev) return { ...view(e), replayed: true };
      let units = b.units ?? 1;
      if (b.holdId) {
        const h = await tx.passportV2EntitlementEntry.findFirst({ where: { entitlementId: e.id, holdId: b.holdId, kind: "HOLD" } });
        const closed = await tx.passportV2EntitlementEntry.findFirst({ where: { entitlementId: e.id, holdId: b.holdId, kind: { in: ["REDEEM", "RELEASE", "EXPIRE_HOLD"] } } });
        if (!h || closed) throw new ConflictException({ code: "HOLD_NOT_OPEN" });
        if (holdExpired(h.createdAt, now)) throw new ConflictException({ code: "HOLD_EXPIRED" });
        units = h.units;
        if (e.status !== "ACTIVE") throw new ConflictException({ code: "NOT_ACTIVE" });
        await this.append(tx, e, "REDEEM", units, { key, actor: u.userId, holdId: b.holdId, clinicId: b.clinicId, appointmentRef: b.appointmentRef });
        const n = await this.save(tx, e, { heldUnits: { decrement: units }, redeemedUnits: { increment: units }, status: e.redeemedUnits + units + e.voidedUnits >= e.totalUnits && e.heldUnits - units === 0 ? "EXHAUSTED" : undefined });
        return { ...view(n), replayed: false };
      }
      const g = canUse(e.status as EntitlementStatus, { services: e.services, branches: e.branches.length ? e.branches : "ALL", expiresAt: e.expiresAt, ownerPatientId: e.ownerPatientId, familyPatientIds: e.familyPatientIds }, counters(e), { now, serviceId: b.serviceId, clinicId: b.clinicId, patientId: b.patientId, units });
      if (!g.ok) throw new ConflictException({ code: g.reason });
      await this.append(tx, e, "REDEEM", units, { key, actor: u.userId, clinicId: b.clinicId, appointmentRef: b.appointmentRef });
      const used = e.redeemedUnits + units + e.voidedUnits;
      const n = await this.save(tx, e, { redeemedUnits: { increment: units }, status: used >= e.totalUnits && e.heldUnits === 0 ? "EXHAUSTED" : undefined });
      return { ...view(n), replayed: false };
    });
  }

  async release(tenantId: string, u: JwtUser, entId: string, holdId: string, b: { idempotencyKey: string; reason?: string }, kind: "RELEASE" | "EXPIRE_HOLD" = "RELEASE") {
    this.assertStaff(u);
    return this.withLock(tenantId, entId, async (tx, e) => {
      const key = `release:${b.idempotencyKey}`;
      if (await this.replay(tx, tenantId, key)) return { ...view(e), replayed: true };
      const h = await tx.passportV2EntitlementEntry.findFirst({ where: { entitlementId: e.id, holdId, kind: "HOLD" } });
      const closed = await tx.passportV2EntitlementEntry.findFirst({ where: { entitlementId: e.id, holdId, kind: { in: ["REDEEM", "RELEASE", "EXPIRE_HOLD"] } } });
      if (!h || closed) throw new ConflictException({ code: "HOLD_NOT_OPEN" });
      await this.append(tx, e, kind, h.units, { key, actor: u.userId, holdId, reason: b.reason });
      const n = await this.save(tx, e, { heldUnits: { decrement: h.units } });
      return { ...view(n), replayed: false };
    });
  }

  /** Reverse a redemption (visit cancelled after the unit was consumed). Explicit, audited, and bounded by what was redeemed. */
  async reverse(tenantId: string, u: JwtUser, entId: string, b: { idempotencyKey: string; units?: number; reason?: string }) {
    this.assertStaff(u);
    return this.withLock(tenantId, entId, async (tx, e) => {
      const key = `reverse:${b.idempotencyKey}`;
      if (await this.replay(tx, tenantId, key)) return { ...view(e), replayed: true };
      const units = b.units ?? 1;
      if (units > e.redeemedUnits) throw new ConflictException({ code: "NOTHING_TO_REVERSE" });
      await this.append(tx, e, "REVERSE", units, { key, actor: u.userId, reason: b.reason });
      const n = await this.save(tx, e, { redeemedUnits: { decrement: units }, status: e.status === "EXHAUSTED" ? "ACTIVE" : undefined });
      return { ...view(n), replayed: false };
    });
  }

  async freeze(tenantId: string, u: JwtUser, entId: string, b: { idempotencyKey: string; reason?: string }, now = new Date()) {
    this.assertStaff(u);
    return this.withLock(tenantId, entId, async (tx, e) => {
      const key = `freeze:${b.idempotencyKey}`;
      if (await this.replay(tx, tenantId, key)) return { ...view(e), replayed: true };
      if (e.status !== "ACTIVE") throw new ConflictException({ code: "NOT_ACTIVE" });
      await this.append(tx, e, "FREEZE", 0, { key, actor: u.userId, reason: b.reason });
      return { ...view(await this.save(tx, e, { status: "FROZEN", frozenAt: now })), replayed: false };
    });
  }
  async resume(tenantId: string, u: JwtUser, entId: string, b: { idempotencyKey: string }, now = new Date()) {
    this.assertStaff(u);
    return this.withLock(tenantId, entId, async (tx, e) => {
      const key = `resume:${b.idempotencyKey}`;
      if (await this.replay(tx, tenantId, key)) return { ...view(e), replayed: true };
      if (e.status !== "FROZEN" || !e.frozenAt || e.paidMinor < e.priceMinor) throw new ConflictException({ code: "NOT_FROZEN_OR_UNPAID" });
      await this.append(tx, e, "RESUME", 0, { key, actor: u.userId });
      return { ...view(await this.save(tx, e, { status: "ACTIVE", frozenAt: null, activatedAt: e.activatedAt ?? now, expiresAt: resumeExpiry(e.expiresAt, e.frozenAt, now) })), replayed: false };
    });
  }

  /** Pay confirmed more money for an instalment sale. Never lowers paid; activates the package when fully paid. */
  async paymentNotice(tenantId: string, u: JwtUser, entId: string, b: { payRef: string; paidMinor: number }, now = new Date()) {
    this.assertStaff(u);
    return this.withLock(tenantId, entId, async (tx, e) => {
      const paid = Math.min(e.priceMinor, Math.max(e.paidMinor, b.paidMinor));
      const full = paid >= e.priceMinor;
      const def = await tx.passportV2PackageDefinition.findFirst({ where: { id: e.definitionId } });
      const n = await this.save(tx, e, { paidMinor: paid, payRef: b.payRef, ...(full && e.status === "FROZEN" && !e.activatedAt ? { status: "ACTIVE", activatedAt: now, expiresAt: def?.validityDays ? new Date(now.getTime() + def.validityDays * 86_400_000) : null } : {}) });
      return view(n);
    });
  }

  /** Refund notice from Pay. Idempotent on payRefundRef. Redeemed units stay redeemed; only unused, un-held value is returned and the matching units are voided. */
  async refundNotice(tenantId: string, u: JwtUser, entId: string, b: { payRefundRef: string; amountMinor: number }) {
    this.assertStaff(u);
    return this.withLock(tenantId, entId, async (tx, e) => {
      const prev = await tx.passportV2EntitlementRefund.findFirst({ where: { tenantId, payRefundRef: b.payRefundRef } });
      if (prev) return { ...view(e), replayed: true, outcome: prev.outcome, unitsVoided: prev.unitsVoided };
      const plan = planRefund({ priceMinor: e.priceMinor, paidMinor: e.paidMinor, refundedMinor: e.refundedMinor, ...counters(e) }, b.amountMinor);
      if (!plan.ok) {
        await tx.passportV2EntitlementRefund.create({ data: { id: id("ref"), tenantId, entitlementId: e.id, payRefundRef: b.payRefundRef, amountMinor: b.amountMinor, unitsVoided: 0, outcome: `REJECTED_${plan.reason}` } });
        throw new ConflictException({ code: plan.reason, maxRefundableMinor: plan.maxRefundableMinor, maxWithHoldsReleasedMinor: plan.maxWithHoldsReleasedMinor });
      }
      if (plan.unitsToVoid > 0) await this.append(tx, e, "VOID_REFUND", plan.unitsToVoid, { key: `refund:${b.payRefundRef}`, actor: u.userId, reason: "refund" });
      await tx.passportV2EntitlementRefund.create({ data: { id: id("ref"), tenantId, entitlementId: e.id, payRefundRef: b.payRefundRef, amountMinor: b.amountMinor, unitsVoided: plan.unitsToVoid, outcome: "APPLIED" } });
      const voidedAll = e.voidedUnits + plan.unitsToVoid;
      const n = await this.save(tx, e, { refundedMinor: { increment: b.amountMinor }, voidedUnits: { increment: plan.unitsToVoid }, status: e.redeemedUnits + voidedAll >= e.totalUnits && e.heldUnits === 0 ? (e.redeemedUnits === 0 ? "CANCELLED" : "EXHAUSTED") : undefined });
      return { ...view(n), replayed: false, outcome: "APPLIED", unitsVoided: plan.unitsToVoid };
    });
  }

  /** Expire stale holds so no unit stays stranded. Safe to run repeatedly. */
  async expireHolds(tenantId: string, u: JwtUser, now = new Date()) {
    this.assertStaff(u);
    const open = await this.prisma.passportV2EntitlementEntry.findMany({ where: { tenantId, kind: "HOLD", createdAt: { lt: new Date(now.getTime() - 15 * 60_000) } }, take: 200 });
    let expired = 0;
    for (const h of open) {
      try { await this.release(tenantId, u, h.entitlementId, h.holdId!, { idempotencyKey: `exp:${h.holdId}`, reason: "hold expired" }, "EXPIRE_HOLD"); expired++; } catch (e) { if (!(e instanceof ConflictException)) throw e; }
    }
    return { expired };
  }

  /** Compare stored counters with the ledger. A drift is reported, never silently repaired. */
  async reconcile(tenantId: string, u: JwtUser, entId: string) {
    this.assertStaff(u);
    const e = await this.prisma.passportV2Entitlement.findFirst({ where: { id: entId, tenantId } });
    if (!e) throw new NotFoundException("Package not found");
    const entries = await this.prisma.passportV2EntitlementEntry.findMany({ where: { entitlementId: entId }, orderBy: { seq: "asc" } });
    const folded = foldLedger(entries.map((x) => ({ kind: x.kind as EntryKind, units: x.units, holdId: x.holdId })), e.totalUnits);
    const stored = counters(e);
    const drift = (Object.keys(stored) as (keyof Counters)[]).filter((k) => stored[k] !== folded[k]);
    return { entitlementId: entId, ok: drift.length === 0, drift, stored, ledger: folded, entries: entries.length };
  }

  async get(tenantId: string, u: JwtUser, entId: string) {
    this.assertStaff(u);
    const e = await this.prisma.passportV2Entitlement.findFirst({ where: { id: entId, tenantId } });
    if (!e) throw new NotFoundException("Package not found");
    const entries = await this.prisma.passportV2EntitlementEntry.findMany({ where: { entitlementId: entId }, orderBy: { seq: "asc" }, select: { seq: true, kind: true, units: true, holdId: true, clinicId: true, appointmentRef: true, createdAt: true, reason: true } });
    return { ...view(e), entries };
  }
  async forPatient(tenantId: string, patientId: string) {
    const rows = await this.prisma.passportV2Entitlement.findMany({ where: { tenantId, OR: [{ ownerPatientId: patientId }, { familyPatientIds: { has: patientId } }] }, orderBy: { createdAt: "desc" }, take: 50 });
    return rows;
  }
}
