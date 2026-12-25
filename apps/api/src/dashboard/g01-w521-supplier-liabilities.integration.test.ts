/**
 * G01 S15 FG-04 (W521): the owner summary figure `supplierLiabilities` on real Postgres, hand totals (organisation A, EGP):
 *   s1 c1 billed 10 Jan 1000.00, paid 300.00 (20 Jan) and 200.00 (5 Mar)  -> open 700.00 at 28 Feb, 500.00 at 31 Mar
 *   s2 c1 billed 30 Nov 2026 450.50, unpaid                               -> open 450.50 on both days
 *   s3 c2 billed 15 Feb 800.00, paid 800.00 (20 Feb)                      -> nothing open
 *   s4 c1 999.00 voided 3 Feb                                             -> never counted
 *   s5 c1 AED 500.00                                                      -> its own currency
 *   s6 c1 billed 2 Mar 111.11                                             -> open at 31 Mar only
 *   s7 c1 billed 5 Feb 60.00, voided 10 Mar                               -> open at 28 Feb (void came after), gone at 31 Mar
 *   s8 c2 billed 12 Feb 25.00, unpaid                                     -> open on both days, the only open bill of c2
 *   28 Feb: 700.00 + 450.50 + 60.00 + 25.00 = 1235.50 in 4 bills (c1 alone 1210.50, c2 alone 25.00).  31 Mar: 500.00 + 450.50 + 111.11 + 25.00 = 1086.61 in 4 bills.
 * Organisation B has one 5.00 bill that no A viewer may ever see.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { SupplierPayablesService } from "../supplier-payables/g01-w521-supplier-payables.contract";
import { OwnerFinanceSummaryService, type OwnerFinanceSummary } from "./g01-s15a-owner-finance-summary.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const suppliers = new SupplierPayablesService(ps);
const summary = new OwnerFinanceSummaryService(ps, undefined, suppliers);
const stamp = Date.now();
const NOW = new Date("2027-04-01T09:00:00.000Z");
const FEB = { from: "2027-02-01", to: "2027-02-28", currency: "EGP" };
const figure = (r: OwnerFinanceSummary) => r.figures.find((x) => x.key === "supplierLiabilities")!;

describe("W521 owner summary: supplier liabilities (real Postgres)", () => {
  let tA = "", tB = "", c1 = "", c2 = "", cB = "";
  let owner: JwtUser, ownerB: JwtUser, bm1: JwtUser, bmNone: JwtUser;

  const mkUser = async (tenantId: string, tag: string, role: UserRole): Promise<JwtUser> => {
    const u = await prisma.user.create({ data: { tenantId, email: `w521s.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `W521 ${tag}`, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false } as JwtUser;
  };
  const bill = (u: JwtUser, clinicId: string, name: string, no: string, total: string, billDate: string, currency = "EGP") =>
    suppliers.create(u.tenantId!, u, { clinicId, supplierName: name, billNumber: no, billDate, totalAmount: total, currency });
  const pay = (u: JwtUser, id: string, amount: string, paidAt: string) => suppliers.pay(u.tenantId!, u, id, { amount, paidAt, method: "TRANSFER" }, NOW);

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const zone = base.timezone ?? "Africa/Cairo";
    const mkTenant = async (tag: string) => (await prisma.tenant.create({ data: { name: `W521s ${tag} ${stamp}`, nameAr: "موردون", deploymentCell: base.tenant.deploymentCell, marketId: market.id, baseCurrency: "EGP" } })).id;
    const mkClinic = async (tenantId: string, tag: string) =>
      (await prisma.clinic.create({ data: { tenantId, nameEn: `W521s ${tag} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w521s", timezone: zone, phone: base.phone, email: `w521s.${tag}.${stamp}@example.com`, licenseNumber: `W521S-${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
    tA = await mkTenant("A"); tB = await mkTenant("B");
    c1 = await mkClinic(tA, "c1"); c2 = await mkClinic(tA, "c2"); cB = await mkClinic(tB, "cb");
    owner = await mkUser(tA, "owner", UserRole.GROUP_ADMIN);
    ownerB = await mkUser(tB, "ownerb", UserRole.GROUP_ADMIN);
    bm1 = await mkUser(tA, "bm1", UserRole.BRANCH_MANAGER);
    bmNone = await mkUser(tA, "bmnone", UserRole.BRANCH_MANAGER);
    await prisma.clinicAdminScope.create({ data: { tenantId: tA, userId: bm1.userId, clinicId: c1 } });
    const s1 = await bill(owner, c1, "S One", "S-1", "1000.00", "2027-01-10");
    await bill(owner, c1, "S Two", "S-2", "450.50", "2026-11-30");
    const s3 = await bill(owner, c2, "S Three", "S-3", "800.00", "2027-02-15");
    const s4 = await bill(owner, c1, "S Four", "S-4", "999.00", "2027-02-02");
    await bill(owner, c1, "S Five", "S-5", "500.00", "2027-02-03", "AED");
    await bill(owner, c1, "S Six", "S-6", "111.11", "2027-03-02");
    const s7 = await bill(owner, c1, "S Seven", "S-7", "60.00", "2027-02-05");
    await pay(owner, s1.id, "300.00", "2027-01-20");
    await pay(owner, s1.id, "200.00", "2027-03-05");
    await pay(owner, s3.id, "800.00", "2027-02-20");
    await suppliers.voidBill(tA, owner, s4.id, { reasonCode: "ENTERED_IN_ERROR" }, new Date("2027-02-03T10:00:00.000Z"));
    await suppliers.voidBill(tA, owner, s7.id, { reasonCode: "DUPLICATE_BILL" }, new Date("2027-03-10T10:00:00.000Z"));
    await bill(owner, c2, "S Eight", "S-8", "25.00", "2027-02-12");
    await bill(ownerB, cB, "S One", "S-1", "5.00", "2027-02-01");
  });

  after(async () => {
    for (const t of [tA, tB]) {
      if (!t) continue;
      await prisma.supplierBill.deleteMany({ where: { tenantId: t } });
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("organisation view at 28 Feb equals the hand figure, with its definition, coverage and exclusions", async () => {
    const f = figure(await summary.summary(tA, owner, FEB, NOW));
    assert.equal(f.status, "AVAILABLE");
    assert.equal(f.value, 1235.5);
    assert.equal(f.kind, "LIABILITY");
    assert.equal(f.coverage.rows, 4);
    assert.equal(f.coverage.complete, false, "bills nobody entered are never confirmed absent");
    assert.match(f.definition, /not a statutory liability/);
    assert.deepEqual(f.coverage.excluded.map((e) => e.rows), [1, 2], "one AED bill; two bills now void");
    assert.deepEqual(f.drillDown, { route: "/supplier-bills/aging", query: { asOf: "2027-02-28", currency: "EGP" } });
  });

  it("a later day counts the March payment and bill and drops the bill voided on 10 Mar", async () => {
    assert.equal(figure(await summary.summary(tA, owner, { from: "2027-03-01", to: "2027-03-31", currency: "EGP" }, NOW)).value, 1086.61);
  });

  it("each currency has its own figure; EGP never includes AED", async () => {
    assert.equal(figure(await summary.summary(tA, owner, { ...FEB, currency: "AED" }, NOW)).value, 500);
  });

  it("branch views: c1 carries it all, c2 only its own 25.00, an assigned-branch manager sees c1, a viewer with no branch gets a reason and no value", async () => {
    assert.equal(figure(await summary.summary(tA, owner, { ...FEB, clinicId: c1 }, NOW)).value, 1210.5);
    assert.equal(figure(await summary.summary(tA, owner, { ...FEB, clinicId: c2 }, NOW)).value, 25);
    const scoped = await summary.summary(tA, bm1, FEB, NOW);
    assert.equal(scoped.scope, "ASSIGNED_BRANCHES");
    assert.equal(figure(scoped).value, 1210.5);
    const none = figure(await summary.summary(tA, bmNone, FEB, NOW));
    assert.equal(none.value, null);
    assert.match(none.unavailableReason ?? "", /^NO_BRANCH_ASSIGNED/);
  });

  it("another organisation sees only its own bill", async () => {
    assert.equal(figure(await summary.summary(tB, ownerB, FEB, NOW)).value, 5);
  });

  it("the figure equals the aging report total for the same day, scope and currency", async () => {
    for (const [asOf, from] of [["2027-02-28", "2027-02-01"], ["2027-03-31", "2027-03-01"]] as const) {
      const aging = await suppliers.aging(tA, owner, { asOf, currency: "EGP" }, NOW);
      const f = figure(await summary.summary(tA, owner, { from, to: asOf, currency: "EGP" }, NOW));
      assert.equal(Math.round((f.value as number) * 100), aging.totalOpenMinor);
      assert.equal(f.coverage.rows, aging.rows);
    }
  });
});
