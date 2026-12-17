/**
 * S15 — the owner money-position read model is routed through DashboardService / DashboardController.
 *
 * Real Postgres, real services, synthetic data only:
 *   - billed / collected / outstanding / refunded stay four separate numbers (billed = collected + outstanding);
 *     refunds are not negative charges, rejected transfers are ignored, VOID rows are not in the ledger view;
 *   - the endpoint is role-gated to the owner (isTenantOwner / GROUP_ADMIN) and the finance/reporting roles
 *     (GROUP_SUPERVISOR, FINANCE_OFFICER, CLINIC_ADMIN, BRANCH_MANAGER), additional roles count, everyone else 403;
 *   - CLINIC_ADMIN / BRANCH_MANAGER are branch-scoped: no clinicId aggregates only their assigned clinics,
 *     a clinicId outside their scope is 403, an empty scope is fail-closed (zeros, never the whole tenant);
 *   - clinicId is resolved inside the caller's tenant only (another organisation's clinic is 404);
 *   - from/to default to the current calendar month in the business zone, invalid/partial/reversed dates are 400,
 *     and one MoneyPosition is one currency (other-currency rows are never added in).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, TransferVerificationStatus, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { DashboardController } from "./dashboard.controller";
import { DashboardService, canViewMoneyPosition } from "./dashboard.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const svc = new DashboardService(ps, { ensureForRange: async () => undefined } as never);
const controller = new DashboardController(svc);

const statusOf = (e: unknown): number => {
  const x = e as { getStatus?: () => number; status?: number };
  return x.getStatus?.() ?? x.status ?? 0;
};
const rejectedWith = (status: number) => (e: unknown) => statusOf(e) === status;

const RANGE = { from: "2027-02-01", to: "2027-02-28" } as const;
const C1_EGP = {
  currency: "EGP",
  billed: 1001.11,
  collected: 901.86,
  outstanding: 99.25,
  refunded: 100,
  netCollected: 801.86,
  balanced: true,
  entryCount: 6,
};
const C2_EGP = {
  currency: "EGP",
  billed: 250,
  collected: 200,
  outstanding: 50,
  refunded: 0,
  netCollected: 200,
  balanced: true,
  entryCount: 2,
};
const TENANT_A_EGP = {
  currency: "EGP",
  billed: 1251.11,
  collected: 1101.86,
  outstanding: 149.25,
  refunded: 100,
  netCollected: 1001.86,
  balanced: true,
  entryCount: 8,
};
const ZEROS = { currency: "EGP", billed: 0, collected: 0, outstanding: 0, refunded: 0, netCollected: 0, balanced: true, entryCount: 0 };

const pick = (r: {
  currency: string;
  billed: number;
  collected: number;
  outstanding: number;
  refunded: number;
  netCollected: number;
  balanced: boolean;
  entryCount: number;
}) => ({
  currency: r.currency,
  billed: r.billed,
  collected: r.collected,
  outstanding: r.outstanding,
  refunded: r.refunded,
  netCollected: r.netCollected,
  balanced: r.balanced,
  entryCount: r.entryCount,
});

describe("S15 owner money-position endpoint (role + branch scope, real ledger rows)", () => {
  const stamp = `${Date.now()}`.slice(-9);
  let tenantA = "";
  let tenantB = "";
  let c1 = "";
  let c2 = "";
  let c3 = "";
  let zone = "UTC";
  let owner: JwtUser;
  let supervisor: JwtUser;
  let finance: JwtUser;
  let caA: JwtUser;
  let bmA: JwtUser;
  let bmB: JwtUser;
  let bmNone: JwtUser;
  let receptionPlusFinance: JwtUser;
  let physicianOwner: JwtUser;

  const jwtOf = (
    row: { id: string; email: string },
    tenantId: string,
    role: UserRole,
    extra: { additionalRoles?: UserRole[]; isTenantOwner?: boolean } = {},
  ): JwtUser =>
    ({
      userId: row.id,
      tenantId,
      email: row.email,
      role,
      additionalRoles: extra.additionalRoles ?? [],
      isTenantOwner: extra.isTenantOwner ?? false,
    }) as JwtUser;

  const mkUser = async (
    tenantId: string,
    tag: string,
    role: UserRole,
    extra: { additionalRoles?: UserRole[]; isTenantOwner?: boolean } = {},
  ): Promise<JwtUser> => {
    const row = await prisma.user.create({
      data: {
        tenantId,
        email: `w133.${tag}.${stamp}@example.com`,
        passwordHash: "x",
        displayName: `W133 ${tag}`,
        role,
        additionalRoles: extra.additionalRoles ?? [],
        isTenantOwner: extra.isTenantOwner ?? false,
      },
    });
    return jwtOf(row, tenantId, role, extra);
  };

  const synthetic = (tenantId: string, tag: string, role: UserRole, extra: { additionalRoles?: UserRole[]; isTenantOwner?: boolean } = {}): JwtUser => ({
    userId: `w133-synthetic-${tag}-${stamp}`,
    tenantId,
    email: `w133.${tag}.${stamp}@example.com`,
    role,
    additionalRoles: extra.additionalRoles ?? [],
    isTenantOwner: extra.isTenantOwner ?? false,
  });

  const mkRev = (
    tenantId: string,
    clinicId: string,
    tag: string,
    data: { net: number; at: Date | string; currency?: string; status?: RevenueStatus; rejected?: boolean },
  ) =>
    prisma.revenueEntry.create({
      data: {
        tenantId,
        clinicId,
        category: "VISIT",
        description: `w133 ${tag}`,
        grossAmount: data.net,
        taxAmount: 0,
        netAmount: data.net,
        currency: data.currency ?? "EGP",
        postedAt: new Date(data.at),
        status: data.status ?? RevenueStatus.POSTED,
        transferVerificationStatus: data.rejected
          ? TransferVerificationStatus.REJECTED
          : TransferVerificationStatus.NOT_APPLICABLE,
      },
    });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    // The first seeded clinic may carry no timezone (the service then resolves the market default); pin ours explicitly.
    zone = base.timezone ?? "Africa/Cairo";

    const mkTenant = async (tag: string) =>
      (
        await prisma.tenant.create({
          data: {
            name: `W133 money ${tag} ${stamp}`,
            nameAr: "مالية",
            deploymentCell: base.tenant.deploymentCell,
            marketId: market.id,
            baseCurrency: "EGP",
          },
        })
      ).id;
    tenantA = await mkTenant("A");
    tenantB = await mkTenant("B");

    const mkClinic = async (tenantId: string, tag: string) =>
      (
        await prisma.clinic.create({
          data: {
            tenantId,
            nameEn: `W133 clinic ${tag} ${stamp}`,
            nameAr: "فرع",
            country: base.country,
            city: base.city,
            addressEn: "Street",
            addressAr: "شارع",
            locationUrl: "https://maps.example/w133",
            timezone: zone,
            phone: base.phone,
            email: `w133.${tag}.${stamp}@example.com`,
            licenseNumber: `W133-${tag}-${stamp}`,
            defaultCurrency: "EGP",
          },
        })
      ).id;
    c1 = await mkClinic(tenantA, "c1");
    c2 = await mkClinic(tenantA, "c2");
    c3 = await mkClinic(tenantB, "c3");

    owner = await mkUser(tenantA, "owner", UserRole.GROUP_ADMIN);
    supervisor = await mkUser(tenantA, "supervisor", UserRole.GROUP_SUPERVISOR);
    finance = await mkUser(tenantA, "finance", UserRole.FINANCE_OFFICER);
    caA = await mkUser(tenantA, "ca-a", UserRole.CLINIC_ADMIN);
    bmA = await mkUser(tenantA, "bm-a", UserRole.BRANCH_MANAGER);
    bmB = await mkUser(tenantA, "bm-b", UserRole.BRANCH_MANAGER);
    bmNone = await mkUser(tenantA, "bm-none", UserRole.BRANCH_MANAGER);
    receptionPlusFinance = await mkUser(tenantA, "rec-fin", UserRole.RECEPTIONIST, {
      additionalRoles: [UserRole.FINANCE_OFFICER],
    });
    physicianOwner = await mkUser(tenantA, "phys-owner", UserRole.PHYSICIAN, { isTenantOwner: true });

    // Branch A admins/managers see c1 only; branch B manager sees c2 only; bmNone has no scope row (fail-closed).
    await prisma.clinicAdminScope.createMany({
      data: [
        { tenantId: tenantA, userId: caA.userId, clinicId: c1 },
        { tenantId: tenantA, userId: bmA.userId, clinicId: c1 },
        { tenantId: tenantA, userId: bmB.userId, clinicId: c2 },
      ],
    });

    // c1 EGP ledger: 400.75 + 500 collected, 99.25 still receivable, 100 refunded, one rejected transfer,
    // one row exactly at the last millisecond of 28 Feb in the business zone (inclusive `to`), plus AED / January / VOID rows.
    const lastMoment = DateTime.fromISO("2027-02-28", { zone }).endOf("day").toUTC().toJSDate();
    await mkRev(tenantA, c1, "a1", { net: 400.75, at: "2027-02-10T10:00:00.000Z" });
    await mkRev(tenantA, c1, "a2", { net: 500, at: "2027-02-11T10:00:00.000Z" });
    await mkRev(tenantA, c1, "a3", { net: 99.25, at: "2027-02-12T10:00:00.000Z", status: RevenueStatus.RECEIVABLE });
    await mkRev(tenantA, c1, "a4", { net: -100, at: "2027-02-13T10:00:00.000Z" });
    await mkRev(tenantA, c1, "a5", { net: 250, at: "2027-02-14T10:00:00.000Z", rejected: true });
    await mkRev(tenantA, c1, "a6", { net: 77, currency: "AED", at: "2027-02-15T10:00:00.000Z" });
    await mkRev(tenantA, c1, "a7", { net: 50, at: "2027-01-15T10:00:00.000Z" });
    await mkRev(tenantA, c1, "a8", { net: 66, at: "2027-02-16T10:00:00.000Z", status: RevenueStatus.VOID });
    await mkRev(tenantA, c1, "a9", { net: 1.11, at: lastMoment });
    // c2 EGP ledger.
    await mkRev(tenantA, c2, "b1", { net: 200, at: "2027-02-10T10:00:00.000Z" });
    await mkRev(tenantA, c2, "b2", { net: 50, at: "2027-02-11T10:00:00.000Z", status: RevenueStatus.RECEIVABLE });
    // Another organisation's ledger must never appear in tenant A's numbers.
    await mkRev(tenantB, c3, "other", { net: 999, at: "2027-02-10T10:00:00.000Z" });
  });

  after(async () => {
    await prisma.clinicAdminScope.deleteMany({ where: { userId: { in: [caA?.userId ?? "", bmA?.userId ?? "", bmB?.userId ?? ""] } } }).catch(() => undefined);
    await prisma.revenueEntry.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }).catch(() => undefined);
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("returns the four separate numbers, with source/definitions and the period, for the owner", async () => {
    const r = await controller.moneyPosition(owner, RANGE.from, RANGE.to);
    assert.deepEqual(pick(r), TENANT_A_EGP);
    assert.equal(r.from, "2027-02-01");
    assert.equal(r.to, "2027-02-28");
    assert.equal(r.timeZone, zone);
    assert.equal(r.clinicId, null);
    assert.equal(r.source, "RevenueEntry");
    assert.match(r.definitions.billed, /collected \+ outstanding/);
    assert.match(r.definitions.refunded, /negative/);
    assert.equal(Math.round(r.billed * 100), Math.round((r.collected + r.outstanding) * 100), "billed = collected + outstanding (no mixed refunds)");
    assert.equal(Math.round(r.netCollected * 100), Math.round((r.collected - r.refunded) * 100));

    // A branch filter narrows the ledger; the rejected transfer and the last-millisecond row both participate correctly.
    const onlyC1 = await svc.moneyPosition(tenantA, owner, { ...RANGE, clinicId: c1 });
    assert.deepEqual(pick(onlyC1), C1_EGP);
    assert.equal(onlyC1.clinicId, c1);
    const onlyC2 = await svc.moneyPosition(tenantA, owner, { ...RANGE, clinicId: c2 });
    assert.deepEqual(pick(onlyC2), C2_EGP);

    // One MoneyPosition is one currency: AED rows are not added into the EGP total.
    const aed = await svc.moneyPosition(tenantA, owner, { ...RANGE, clinicId: c1, currency: "AED" });
    assert.deepEqual(pick(aed), {
      currency: "AED",
      billed: 77,
      collected: 77,
      outstanding: 0,
      refunded: 0,
      netCollected: 77,
      balanced: true,
      entryCount: 1,
    });
    await assert.rejects(
      svc.moneyPosition(tenantA, owner, { ...RANGE, clinicId: c1, currency: "aed" }),
      rejectedWith(400),
      "currency codes are ISO upper-case, not arbitrary strings",
    );
  });

  it("allows the owner and finance/reporting roles and refuses every other role with 403", async () => {
    const allowed: Array<[string, JwtUser, string]> = [
      ["GROUP_ADMIN", owner, c1],
      ["GROUP_SUPERVISOR", supervisor, ""],
      ["FINANCE_OFFICER", finance, ""],
      ["CLINIC_ADMIN (scoped c1)", caA, c1],
      ["BRANCH_MANAGER (scoped c1)", bmA, c1],
      ["BRANCH_MANAGER (scoped c2)", bmB, c2],
      ["RECEPTIONIST + additional FINANCE_OFFICER", receptionPlusFinance, ""],
      ["tenant owner with primary PHYSICIAN", physicianOwner, ""],
    ];
    for (const [label, user, clinicId] of allowed) {
      const r = await svc.moneyPosition(tenantA, user, { ...RANGE, ...(clinicId ? { clinicId } : {}) });
      assert.ok(r.currency === "EGP", `${label} is allowed to read the money position`);
    }
    const full = await svc.moneyPosition(tenantA, receptionPlusFinance, RANGE);
    assert.deepEqual(pick(full), TENANT_A_EGP, "an additional finance role grants the same tenant-wide view");

    const deniedRoles = [
      UserRole.RECEPTIONIST,
      UserRole.PHYSICIAN,
      UserRole.NURSE,
      UserRole.CALL_CENTER,
      UserRole.HR_OFFICER,
      UserRole.CLINIC_ASSISTANT,
      UserRole.SALES_REP,
    ];
    for (const role of deniedRoles) {
      const user = synthetic(tenantA, `denied-${role}`, role);
      await assert.rejects(
        svc.moneyPosition(tenantA, user, RANGE),
        rejectedWith(403),
        `${role} must not see the owner money position`,
      );
      // Even a clinic they are scoped to (or an arbitrary filter) does not unlock the endpoint for a denied role.
      await assert.rejects(svc.moneyPosition(tenantA, user, { ...RANGE, clinicId: c1 }), rejectedWith(403));
    }
    assert.equal(canViewMoneyPosition(undefined), false);
    assert.equal(canViewMoneyPosition(synthetic(tenantA, "denied-default", UserRole.RECEPTIONIST)), false);
    assert.equal(canViewMoneyPosition(owner), true);
  });

  it("enforces branch scope: scoped users aggregate only their clinics, out-of-scope clinicId is 403, empty scope is zeros", async () => {
    // CLINIC_ADMIN scoped to c1
    assert.deepEqual(pick(await svc.moneyPosition(tenantA, caA, RANGE)), C1_EGP);
    assert.deepEqual(pick(await svc.moneyPosition(tenantA, caA, { ...RANGE, clinicId: c1 })), C1_EGP);
    await assert.rejects(
      svc.moneyPosition(tenantA, caA, { ...RANGE, clinicId: c2 }),
      rejectedWith(403),
      "branch A admin cannot read branch B",
    );

    // BRANCH_MANAGER scoped to c1
    assert.deepEqual(pick(await svc.moneyPosition(tenantA, bmA, RANGE)), C1_EGP);
    await assert.rejects(svc.moneyPosition(tenantA, bmA, { ...RANGE, clinicId: c2 }), rejectedWith(403));

    // BRANCH_MANAGER scoped to c2
    assert.deepEqual(pick(await svc.moneyPosition(tenantA, bmB, RANGE)), C2_EGP);
    assert.deepEqual(pick(await svc.moneyPosition(tenantA, bmB, { ...RANGE, clinicId: c2 })), C2_EGP);
    await assert.rejects(svc.moneyPosition(tenantA, bmB, { ...RANGE, clinicId: c1 }), rejectedWith(403));

    // BRANCH_MANAGER with no ClinicAdminScope row: fail-closed, never tenant-wide.
    assert.deepEqual(pick(await svc.moneyPosition(tenantA, bmNone, RANGE)), ZEROS);
    await assert.rejects(svc.moneyPosition(tenantA, bmNone, { ...RANGE, clinicId: c1 }), rejectedWith(403));

    // Tenant-wide finance/owner roles keep full access and can still narrow to one clinic.
    assert.deepEqual(pick(await svc.moneyPosition(tenantA, finance, RANGE)), TENANT_A_EGP);
    assert.deepEqual(pick(await svc.moneyPosition(tenantA, finance, { ...RANGE, clinicId: c2 })), C2_EGP);
    assert.deepEqual(pick(await svc.moneyPosition(tenantA, supervisor, { ...RANGE, clinicId: c1 })), C1_EGP);

    // clinicId is resolved inside the caller's tenant: another organisation's clinic is 404, never queried.
    await assert.rejects(svc.moneyPosition(tenantA, owner, { ...RANGE, clinicId: c3 }), rejectedWith(404));
    await assert.rejects(svc.moneyPosition(tenantA, caA, { ...RANGE, clinicId: c3 }), rejectedWith(404));
    await assert.rejects(
      svc.moneyPosition(tenantA, owner, { ...RANGE, clinicId: "w133-no-such-clinic" }),
      rejectedWith(404),
    );
  });

  it("defaults to the current calendar month and rejects malformed, partial or reversed dates with 400", async () => {
    const now = new Date("2027-02-15T10:00:00.000Z");
    const dflt = await svc.moneyPosition(tenantA, owner, {}, now);
    assert.equal(dflt.from, "2027-02-01");
    assert.equal(dflt.to, "2027-02-28");
    assert.equal(dflt.timeZone, zone);
    assert.deepEqual(pick(dflt), TENANT_A_EGP);

    const jan = await svc.moneyPosition(tenantA, owner, { from: "2027-01-01", to: "2027-01-31" });
    assert.deepEqual(pick(jan), {
      currency: "EGP",
      billed: 50,
      collected: 50,
      outstanding: 0,
      refunded: 0,
      netCollected: 50,
      balanced: true,
      entryCount: 1,
    });

    const badRanges: Array<{ from?: string; to?: string }> = [
      { from: "2027-02-30", to: "2027-02-28" },
      { from: "02/01/2027", to: "2027-02-28" },
      { from: "2027-02-01", to: "not-a-date" },
      { from: "2027-02-01" },
      { to: "2027-02-28" },
      { from: "2027-02-28", to: "2027-02-01" },
    ];
    for (const range of badRanges) {
      await assert.rejects(svc.moneyPosition(tenantA, owner, range), rejectedWith(400), `expected 400 for ${JSON.stringify(range)}`);
    }
    await assert.rejects(svc.moneyPosition(tenantA, owner, { ...RANGE, currency: "XYZ" }), rejectedWith(400));
  });

  it("the controller handler requires a tenant, forwards all filters and returns the same body", async () => {
    const r = await controller.moneyPosition(owner, RANGE.from, RANGE.to, c1, "EGP");
    assert.deepEqual(pick(r), C1_EGP);
    assert.equal(r.clinicId, c1);
    assert.equal(r.currency, "EGP");

    assert.throws(
      () => controller.moneyPosition({ ...owner, tenantId: null }, RANGE.from, RANGE.to),
      rejectedWith(403),
      "a platform super admin without an organisation is rejected by requireTenantId",
    );
    await assert.rejects(
      Promise.resolve().then(() => controller.moneyPosition(synthetic(tenantA, "ctl-denied", UserRole.RECEPTIONIST), RANGE.from, RANGE.to)),
      rejectedWith(403),
    );
  });
});
