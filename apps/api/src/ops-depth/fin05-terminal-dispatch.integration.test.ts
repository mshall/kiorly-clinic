import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Prisma, UserRole } from "@prisma/client";
import type { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import type { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { OpsDepthTerminalDispatchService, TERMINAL_DISPATCH_FLAG, type TerminalDispatchBody } from "./ops-depth-terminal-dispatch.service";
import type { PosDevice } from "./pos-device-picker.core";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const on = new Set<string>([TERMINAL_DISPATCH_FLAG]);
const flags = { isEnabled: async (_t: string, k: string) => on.has(k) } as unknown as FeatureFlagsService;
const audit = { recordEvent: async (e: Record<string, unknown>) => void (await prisma.auditLog.create({ data: { tenantId: e.tenantId as string, actorId: e.actorId as string | null, clinicId: e.clinicId as string | null, action: e.action as string, resource: e.resource as string, resourceId: e.resourceId as string | null, metadata: (e.metadata ?? {}) as Prisma.InputJsonValue } })) } as unknown as AuditService;
const guard = new OpsDepthTerminalDispatchService(svc, flags, audit);
const code = (c: string) => (e: { response?: { code?: string; providerCalls?: number } }) => e.response?.code === c && (c === "FEATURE_DISABLED" || e.response?.providerCalls === 0 || c === "CLINIC_NOT_FOUND");

describe("V5 POS-02b terminal dispatch guard against real shifts, roles and clinics", () => {
  const stamp = Date.now();
  let tenantId: string;
  let tenant2Id: string;
  let clinicA: string;
  let clinicB: string;
  let clinicOtherTenant: string;
  let cashier: JwtUser;
  let cashier2: JwtUser;
  let physician: JwtUser;
  let branchMgr: JwtUser;
  let outsider: JwtUser;
  let shiftA: string;
  let n = 0;
  const NOW = Date.now();
  const dev = (over: Partial<PosDevice> = {}): PosDevice => ({ id: "term-1", friendlyName: "T1", kind: "PAYMENT_TERMINAL", vendorModel: "mock", branchId: clinicA, registerId: "reg-1", health: "CONNECTED", lastSeenMs: NOW - 500, capabilities: ["SALE"], ...over });
  const user = (tid: string, id: string, email: string, role: UserRole) => ({ userId: id, tenantId: tid, email, role, additionalRoles: [] }) as unknown as JwtUser;
  const req = (over: Partial<TerminalDispatchBody> = {}, d: PosDevice = dev()): TerminalDispatchBody => ({
    dispatchId: `disp-${stamp}-${++n}`,
    clinicId: clinicA,
    cashierId: cashier.userId,
    amountMinor: 25000,
    currency: "EGP",
    deviceId: d.id,
    registerId: "reg-1",
    deviceView: { devices: [d], defaultByCashier: {} },
    nowMs: NOW,
    ...over,
  });
  const refusals = () => prisma.auditLog.count({ where: { tenantId, action: "TERMINAL_DISPATCH_REFUSED" } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const mkTenant = async (label: string) => (await prisma.tenant.create({ data: { name: `FIN05T ${label} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    tenantId = await mkTenant("a");
    tenant2Id = await mkTenant("b");
    const mkClinic = async (tid: string, label: string) =>
      (await prisma.clinic.create({ data: { tenantId: tid, nameEn: `FIN05T ${label} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/fin05t", timezone: "Africa/Cairo", phone: base.phone, email: `fin05t.${label}.${stamp}@example.com`, licenseNumber: `FIN05T-${label}-${stamp}`, defaultCurrency: "EGP" } })).id;
    clinicA = await mkClinic(tenantId, "a");
    clinicB = await mkClinic(tenantId, "b");
    clinicOtherTenant = await mkClinic(tenant2Id, "x");
    const mk = (tid: string, email: string, role: UserRole) => prisma.user.create({ data: { tenantId: tid, email: `${email}.${stamp}@example.com`, passwordHash: "x", displayName: email, role } });
    const c = await mk(tenantId, "c1", UserRole.RECEPTIONIST);
    const c2 = await mk(tenantId, "c2", UserRole.RECEPTIONIST);
    const p = await mk(tenantId, "phys", UserRole.PHYSICIAN);
    const m = await mk(tenantId, "mgr", UserRole.BRANCH_MANAGER);
    const o = await mk(tenant2Id, "out", UserRole.RECEPTIONIST);
    cashier = user(tenantId, c.id, c.email, UserRole.RECEPTIONIST);
    cashier2 = user(tenantId, c2.id, c2.email, UserRole.RECEPTIONIST);
    physician = user(tenantId, p.id, p.email, UserRole.PHYSICIAN);
    branchMgr = user(tenantId, m.id, m.email, UserRole.BRANCH_MANAGER);
    outsider = user(tenant2Id, o.id, o.email, UserRole.RECEPTIONIST);
    await prisma.clinicAdminScope.create({ data: { tenantId, userId: m.id, clinicId: clinicB } });
    shiftA = (await prisma.cashierShift.create({ data: { tenantId, clinicId: clinicA, zNumber: 1, currency: "EGP", openingFloat: new Prisma.Decimal("100"), openedBy: c.id } })).id;
  });

  after(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenant2Id } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("flag OFF: FEATURE_DISABLED, nothing authorised", async () => {
    on.delete(TERMINAL_DISPATCH_FLAG);
    await assert.rejects(guard.authorize(cashier, req()), code("FEATURE_DISABLED"));
    on.add(TERMINAL_DISPATCH_FLAG);
  });

  it("the shift holder with a usable terminal is authorised, and the decision is audited with zero provider calls", async () => {
    const r = await guard.authorize(cashier, req());
    assert.ok(r.ok);
    assert.deepEqual([r.authorization.shiftId, r.authorization.cashierId, r.authorization.clinicId, r.authorization.amountMinor, r.authorization.currency], [shiftA, cashier.userId, clinicA, 25000, "EGP"]);
    const a = await prisma.auditLog.findFirst({ where: { tenantId, action: "TERMINAL_DISPATCH_AUTHORISED" } });
    assert.equal((a!.metadata as { providerCalls: number }).providerCalls, 0);
  });

  it("no open shift for the clinic -> NO_OPEN_SHIFT", async () => {
    await assert.rejects(guard.authorize(cashier, req({ clinicId: clinicB }, dev({ branchId: clinicB }))), code("NO_OPEN_SHIFT"));
  });

  it("a closed shift -> SHIFT_NOT_OPEN; a shift of another clinic -> SHIFT_CLINIC_MISMATCH", async () => {
    const closed = await prisma.cashierShift.create({ data: { tenantId, clinicId: clinicB, zNumber: 1, status: "CLOSED", currency: "EGP", openingFloat: new Prisma.Decimal("0"), openedBy: cashier.userId, closedBy: cashier.userId, closedAt: new Date() } });
    await assert.rejects(guard.authorize(cashier, req({ clinicId: clinicB, shiftId: closed.id }, dev({ branchId: clinicB }))), code("SHIFT_NOT_OPEN"));
    await assert.rejects(guard.authorize(cashier, req({ shiftId: shiftA, clinicId: clinicB }, dev({ branchId: clinicB }))), code("SHIFT_CLINIC_MISMATCH"));
  });

  it("another cashier of the same clinic cannot dispatch on a shift they do not hold -> SHIFT_CASHIER_MISMATCH", async () => {
    await assert.rejects(guard.authorize(cashier2, req({ cashierId: cashier2.userId })), code("SHIFT_CASHIER_MISMATCH"));
  });

  it("a terminal session cannot charge for another user -> CASHIER_IDENTITY_MISMATCH", async () => {
    await assert.rejects(guard.authorize(cashier2, req({ cashierId: cashier.userId })), code("CASHIER_IDENTITY_MISMATCH"));
  });

  it("a non money-desk role is refused -> CASHIER_ROLE_NOT_AUTHORISED", async () => {
    await assert.rejects(guard.authorize(physician, req({ cashierId: physician.userId })), code("CASHIER_ROLE_NOT_AUTHORISED"));
  });

  it("a branch manager limited to another clinic -> CLINIC_SCOPE_DENIED", async () => {
    await assert.rejects(guard.authorize(branchMgr, req({ cashierId: branchMgr.userId })), code("CLINIC_SCOPE_DENIED"));
  });

  it("another organisation's clinic id is indistinguishable from an unknown one -> CLINIC_NOT_FOUND (404), and an outsider cannot use our clinic", async () => {
    await assert.rejects(guard.authorize(cashier, req({ clinicId: clinicOtherTenant })), code("CLINIC_NOT_FOUND"));
    await assert.rejects(guard.authorize(outsider, req({ cashierId: outsider.userId })), code("CLINIC_NOT_FOUND"));
  });

  it("amount, currency and request fields: explicit 400s; a currency that differs from the shift's -> SHIFT_CURRENCY_MISMATCH", async () => {
    await assert.rejects(guard.authorize(cashier, req({ amountMinor: 0 })), code("AMOUNT_INVALID"));
    await assert.rejects(guard.authorize(cashier, req({ amountMinor: 10.5 })), code("AMOUNT_INVALID"));
    await assert.rejects(guard.authorize(cashier, req({ currency: "" })), code("CURRENCY_REQUIRED"));
    await assert.rejects(guard.authorize(cashier, req({ dispatchId: "" })), code("DISPATCH_ID_REQUIRED"));
    await assert.rejects(guard.authorize(cashier, req({ currency: "AED" })), code("SHIFT_CURRENCY_MISMATCH"));
  });

  it("device refusals: wrong branch, wrong register, offline, stale heartbeat, simulator", async () => {
    await assert.rejects(guard.authorize(cashier, req({}, dev({ branchId: clinicB }))), code("WRONG_BRANCH"));
    await assert.rejects(guard.authorize(cashier, req({}, dev({ registerId: "reg-9" }))), code("WRONG_REGISTER"));
    await assert.rejects(guard.authorize(cashier, req({}, dev({ health: "OFFLINE" }))), code("DEVICE_OFFLINE"));
    await assert.rejects(guard.authorize(cashier, req({}, dev({ lastSeenMs: NOW - 600_000 }))), code("STALE_HEARTBEAT"));
    await assert.rejects(guard.authorize(cashier, req({}, dev({ health: "SIMULATED" }))), code("SIMULATION_FORBIDDEN"));
  });

  it("a closed shift cannot be used once the cashier's shift closes mid-session; every refusal above is in the audit trail", async () => {
    await prisma.cashierShift.update({ where: { id: shiftA }, data: { status: "CLOSED", closedAt: new Date(), closedBy: cashier.userId } });
    await assert.rejects(guard.authorize(cashier, req()), code("NO_OPEN_SHIFT"));
    assert.ok((await refusals()) >= 17);
    const sample = await prisma.auditLog.findFirst({ where: { tenantId, action: "TERMINAL_DISPATCH_REFUSED" }, orderBy: { createdAt: "desc" } });
    assert.equal((sample!.metadata as { code: string }).code, "NO_OPEN_SHIFT");
  });
});
