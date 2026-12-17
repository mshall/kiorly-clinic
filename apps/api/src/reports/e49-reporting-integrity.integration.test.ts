import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { PayrollExpensesService } from "../payroll/payroll-expenses.service";
import { ReportsService } from "./reports.service";

/**
 * E49 Reporting and Analytics (Clinic side, no warehouse): integrity of the existing reports on real Postgres. Nothing is changed; the suite pins
 *  - tenant isolation: another organisation's revenue never enters a report;
 *  - consistency: P&L total == sum of branch P&L == the seeded ledger, and branchPl says it reconciles;
 *  - scope: a branch manager assigned to one clinic sees that clinic only, and cannot ask for another;
 *  - fail-closed scope: a branch manager / clinic admin with NO clinic assignment (empty ClinicAdminScope) sees no rows at all;
 *  - physicians: no branch P&L.
 * Round 51 G1 fix: the revenue/expense/encounter filters used to fall through on an empty scope (`scopeClinicIds?.length` is falsy
 * for []), so such a user saw the whole organisation's revenue. They now filter on `scopeClinicIds != null` ([] => no rows).
 */
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const reports = new ReportsService(p, new PayrollExpensesService(p));
const stamp = Date.now();
const ju = (tenantId: string, userId: string, role: UserRole) => ({ userId, tenantId, email: `${userId}@x.test`, role, additionalRoles: [] }) as unknown as JwtUser;

describe("E49 reporting integrity", () => {
  const S: Record<string, string> = {};
  let adminA: JwtUser; let mgrA1: JwtUser; let mgrNone: JwtUser; let docA: JwtUser; let adminB: JwtUser;
  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const mkTenant = async (tag: string) => (await prisma.tenant.create({ data: { name: `E49 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId, baseCurrency: "EGP" } })).id;
    const mkClinic = async (tenantId: string, tag: string) => (await prisma.clinic.create({ data: { tenantId, nameEn: `E49 ${tag}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "S", addressAr: "ش", locationUrl: "https://maps.example/e49", timezone: base.timezone, phone: base.phone, email: `e49.${tag}.${stamp}@example.com`, licenseNumber: `E49${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
    const mkUser = async (tenantId: string, role: UserRole, n: string) => { const u = await prisma.user.create({ data: { tenantId, email: `e49.${n}.${stamp}@example.com`, passwordHash: "x", displayName: n, role } }); return ju(tenantId, u.id, role); };
    const A = await mkTenant("A"); const B = await mkTenant("B");
    S.A = A; S.c1 = await mkClinic(A, "A1"); S.c2 = await mkClinic(A, "A2"); S.cb = await mkClinic(B, "B1");
    S.zone = await clinicDayZone(p, A);
    adminA = await mkUser(A, UserRole.GROUP_ADMIN, "adminA"); mgrA1 = await mkUser(A, UserRole.BRANCH_MANAGER, "mgrA1"); mgrNone = await mkUser(A, UserRole.BRANCH_MANAGER, "mgrNone"); docA = await mkUser(A, UserRole.PHYSICIAN, "docA"); adminB = await mkUser(B, UserRole.GROUP_ADMIN, "adminB");
    await prisma.clinicAdminScope.create({ data: { tenantId: A, userId: mgrA1.userId, clinicId: S.c1 } });
    const rev = (tenantId: string, clinicId: string, net: string) => prisma.revenueEntry.create({ data: { tenantId, clinicId, category: "VISIT", grossAmount: net, taxAmount: "0", netAmount: net, currency: "EGP", postedAt: new Date() } });
    await rev(A, S.c1, "100.00"); await rev(A, S.c1, "50.50"); await rev(A, S.c2, "300.00"); await rev(B, S.cb, "99999.00");
  });
  after(async () => { await prisma.$disconnect(); });
  // "today" is the business day of the organisation, not the server: reports resolve YYYY-MM-DD in the clinic zone
  const ymd = () => clinicDay(S.zone).date;

  it("P&L equals the seeded ledger and excludes the other organisation", async () => {
    const pl = await reports.profitLoss(S.A, ymd(), ymd(), undefined, adminA);
    assert.equal(pl.revenue, 450.5);
    assert.equal(pl.expenses, 0);
    const other = await reports.profitLoss(adminB.tenantId!, ymd(), ymd(), undefined, adminB);
    assert.equal(other.revenue, 99999);
    assert.ok(!JSON.stringify(await reports.branchPl(S.A, ymd(), ymd(), adminA)).includes("E49 B"));
  });

  it("branch P&L sums to the organisation total and reports that it reconciles", async () => {
    const b = await reports.branchPl(S.A, ymd(), ymd(), adminA);
    const rows = b.branches.filter((x) => [S.c1, S.c2].includes(x.clinicId));
    assert.deepEqual(rows.map((r) => [r.clinicId, r.revenue]).sort(), [[S.c1, 150.5], [S.c2, 300]].sort());
    assert.equal(b.reconcilesWithBilling, true);
    assert.equal(b.totals.revenue, 450.5);
  });

  it("a branch manager assigned to one clinic sees that clinic only and cannot ask for another", async () => {
    assert.equal((await reports.profitLoss(S.A, ymd(), ymd(), undefined, mgrA1)).revenue, 150.5);
    assert.equal((await reports.profitLoss(S.A, ymd(), ymd(), S.c1, mgrA1)).revenue, 150.5);
    await assert.rejects(() => reports.profitLoss(S.A, ymd(), ymd(), S.c2, mgrA1), ForbiddenException);
    const b = await reports.branchPl(S.A, ymd(), ymd(), mgrA1);
    assert.deepEqual(b.branches.map((x) => x.clinicId), [S.c1]);
  });

  it("physicians get no branch P&L", async () => {
    await assert.rejects(() => reports.branchPl(S.A, ymd(), ymd(), docA), ForbiddenException);
  });

  it("G1 (fixed): a branch manager with no clinic assignment sees no revenue (fail closed)", async () => {
    const pl = await reports.profitLoss(S.A, ymd(), ymd(), undefined, mgrNone);
    assert.equal(pl.revenue, 0, "an empty scope must not fall through to the whole organisation");
    assert.equal(pl.expenses, 0);
    const b = await reports.branchPl(S.A, ymd(), ymd(), mgrNone);
    assert.deepEqual(b.branches, []);
    assert.equal(b.totals.revenue, 0);
  });
});
