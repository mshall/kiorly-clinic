/**
 * G01 S15 gap 3 (W432): the cash movements behind the owner finance summary, on real Postgres. Hand totals (organisation A, EGP, February 2027):
 *   c1: IN 500.00 (3 Feb 10:00), IN 400.75 (3 Feb 10:00, same instant), OUT 100.00 (9 Feb), IN 0.10 (last millisecond of the 28th)
 *   c2: IN 200.00 (5 Feb)
 *   before February (c1): IN 300.00, OUT 50.00 -> opening 250.00 ; an AED IN 77.00 and a March IN 999.00 are outside
 *   period totals, whole organisation: IN 1100.85, OUT 100.00, net 1000.85, 5 rows ; c1 alone: IN 900.85, OUT 100.00, net 800.85, 4 rows
 *   organisation B has an EGP IN 123.00 in February that no A viewer may ever see.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PaymentMethod, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { decodeCursor, decimalToMinor, encodeCursor, minorToText } from "./g01-w432-cash-movements.core";
import { CashMovementsController } from "./g01-w432-cash-movements.controller";
import { CashMovementsService } from "./g01-w432-cash-movements.service";
import { OwnerFinanceSummaryService } from "./g01-s15a-owner-finance-summary.service";

const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const svc = new CashMovementsService(ps);
const summary = new OwnerFinanceSummaryService(ps);
const stamp = Date.now();
const NOW = new Date("2027-02-20T09:00:00.000Z");
const RANGE = { from: "2027-02-01", to: "2027-02-28", currency: "EGP" } as const;
const statusOf = (e: unknown): number => (e as { getStatus?: () => number; status?: number }).getStatus?.() ?? (e as { status?: number }).status ?? 0;

describe("W432 cash movements drill-down (real Postgres)", () => {
  let tA = "", tB = "", c1 = "", c2 = "", cB = "", zone = "UTC";
  let owner: JwtUser, ownerB: JwtUser, bm1: JwtUser, bmNone: JwtUser, reception: JwtUser;
  let patientId = "";

  const mkUser = async (tenantId: string, tag: string, role: UserRole): Promise<JwtUser> => {
    const u = await prisma.user.create({ data: { tenantId, email: `w432c.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `W432 ${tag}`, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false } as JwtUser;
  };
  const mkCash = (tenantId: string, clinicId: string, direction: "IN" | "OUT", amount: number, at: Date | string, extra: { currency?: string; sourceType?: string; method?: PaymentMethod } = {}) =>
    prisma.cashMovement.create({ data: { tenantId, clinicId, patientId: tenantId === tA ? patientId : null, cashierUserId: tenantId === tA ? owner.userId : null, direction, method: extra.method ?? PaymentMethod.CASH, amount, currency: extra.currency ?? "EGP", sourceType: extra.sourceType ?? "PAYMENT", sourceId: `w432-${stamp}-${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date(at) } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    zone = base.timezone ?? "Africa/Cairo";
    const mkTenant = async (tag: string) => (await prisma.tenant.create({ data: { name: `W432 cash ${tag} ${stamp}`, nameAr: "ملخص", deploymentCell: base.tenant.deploymentCell, marketId: market.id, baseCurrency: "EGP" } })).id;
    const mkClinic = async (tenantId: string, tag: string) =>
      (await prisma.clinic.create({ data: { tenantId, nameEn: `W432 cash ${tag} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w432c", timezone: zone, phone: base.phone, email: `w432c.${tag}.${stamp}@example.com`, licenseNumber: `W432C-${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
    tA = await mkTenant("A"); tB = await mkTenant("B");
    c1 = await mkClinic(tA, "c1"); c2 = await mkClinic(tA, "c2"); cB = await mkClinic(tB, "cb");
    owner = await mkUser(tA, "owner", UserRole.GROUP_ADMIN);
    ownerB = await mkUser(tB, "ownerb", UserRole.GROUP_ADMIN);
    bm1 = await mkUser(tA, "bm1", UserRole.BRANCH_MANAGER);
    bmNone = await mkUser(tA, "bmnone", UserRole.BRANCH_MANAGER);
    reception = await mkUser(tA, "reception", UserRole.RECEPTIONIST);
    await prisma.clinicAdminScope.create({ data: { tenantId: tA, userId: bm1.userId, clinicId: c1 } });
    patientId = (await prisma.patient.create({ data: { tenantId: tA, mrn: `W432C-${stamp}`, firstNameEn: "Cash", lastNameEn: "Patient", gender: "UNKNOWN", phone: "+201055532555" } })).id;
    const last = DateTime.fromISO("2027-02-28", { zone }).endOf("day").toUTC().toJSDate();
    await mkCash(tA, c1, "IN", 500, "2027-02-03T10:00:00.000Z");
    await mkCash(tA, c1, "IN", 400.75, "2027-02-03T10:00:00.000Z", { sourceType: "DEPOSIT", method: PaymentMethod.CARD });
    await mkCash(tA, c1, "OUT", 100, "2027-02-09T10:00:00.000Z", { sourceType: "REFUND" });
    await mkCash(tA, c1, "IN", 0.1, last);
    await mkCash(tA, c2, "IN", 200, "2027-02-05T10:00:00.000Z");
    await mkCash(tA, c1, "IN", 300, "2027-01-20T10:00:00.000Z");
    await mkCash(tA, c1, "OUT", 50, "2027-01-21T10:00:00.000Z");
    await mkCash(tA, c1, "IN", 77, "2027-02-06T10:00:00.000Z", { currency: "AED" });
    await mkCash(tA, c1, "IN", 999, "2027-03-02T10:00:00.000Z");
    await mkCash(tB, cB, "IN", 123, "2027-02-08T10:00:00.000Z");
  });
  after(async () => {
    for (const t of [tA, tB]) {
      if (!t) continue;
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("whole organisation: totals, opening balance and rows equal the hand figures and the summary's net cash movement", async () => {
    const r = await svc.list(tA, owner, RANGE, NOW);
    assert.deepEqual(r.totals, { inMinor: 110_085, outMinor: 10_000, netMinor: 100_085, rows: 5 });
    assert.equal(r.openingMinor, 25_000);
    assert.equal(r.items.length, 5);
    assert.equal(r.scope, "ORGANISATION");
    const s = await summary.summary(tA, owner, RANGE, NOW);
    const net = s.figures.find((f) => f.key === "netCashMovement")!;
    assert.equal(net.value, 1000.85);
    assert.equal(net.value, r.totals.netMinor / 100);
    assert.deepEqual(net.drillDown, { route: "/dashboards/owner-finance-summary/cash-movements", query: { from: "2027-02-01", to: "2027-02-28", currency: "EGP" } });
  });

  it("newest first, ties broken by id; every row is a hand row; no patient, staff or tenant identity is returned", async () => {
    const r = await svc.list(tA, owner, RANGE, NOW);
    assert.deepEqual(r.items.slice(0, 3).map((i) => i.amount), ["0.10", "100.00", "200.00"]);
    assert.deepEqual(r.items.slice(3).map((i) => i.amount).sort(), ["400.75", "500.00"]);
    const [x, y] = r.items.slice(3);
    assert.ok(x.id > y.id, "same instant: larger id first");
    const times = r.items.map((i) => i.createdAt);
    assert.deepEqual([...times].sort().reverse(), times);
    assert.equal(r.items[0].amountMinor, 10);
    assert.equal(r.items[1].direction, "OUT");
    const text = JSON.stringify(r);
    assert.ok(!text.includes(patientId), "patient id leaked");
    assert.ok(!text.includes(owner.userId), "cashier id leaked");
    assert.ok(!text.includes(tA), "tenant id leaked");
    for (const item of r.items) assert.deepEqual(Object.keys(item).sort(), ["amount", "amountMinor", "clinicId", "createdAt", "currency", "direction", "id", "method", "sourceId", "sourceType"]);
  });

  it("pagination: pages of 2 cover all five rows once, in order, with no overlap, including the two rows that share one instant; totals stay whole-period", async () => {
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const r = await svc.list(tA, owner, { ...RANGE, limit: "2", cursor }, NOW);
      assert.equal(r.totals.rows, 5);
      assert.equal(r.totals.netMinor, 100_085);
      seen.push(...r.items.map((i) => i.id));
      cursor = r.page.nextCursor ?? undefined;
      pages++;
    } while (cursor && pages < 10);
    assert.equal(pages, 3);
    assert.equal(new Set(seen).size, 5);
    const all = await svc.list(tA, owner, RANGE, NOW);
    assert.deepEqual(seen, all.items.map((i) => i.id));
  });

  it("filters: direction and source type narrow the rows and the totals; a bad value is a 400; the limit is capped at 200", async () => {
    const out = await svc.list(tA, owner, { ...RANGE, direction: "out" }, NOW);
    assert.deepEqual(out.totals, { inMinor: 0, outMinor: 10_000, netMinor: -10_000, rows: 1 });
    const dep = await svc.list(tA, owner, { ...RANGE, sourceType: "DEPOSIT" }, NOW);
    assert.equal(dep.items.length, 1);
    assert.equal(dep.items[0].amount, "400.75");
    await assert.rejects(() => svc.list(tA, owner, { ...RANGE, direction: "SIDEWAYS" }, NOW), (e) => statusOf(e) === 400);
    await assert.rejects(() => svc.list(tA, owner, { ...RANGE, sourceType: "x'; drop" }, NOW), (e) => statusOf(e) === 400);
    await assert.rejects(() => svc.list(tA, owner, { ...RANGE, cursor: "not-a-cursor" }, NOW), (e) => statusOf(e) === 400);
    assert.equal((await svc.list(tA, owner, { ...RANGE, limit: "100000" }, NOW)).page.limit, 200);
    assert.equal((await svc.list(tA, owner, { ...RANGE, limit: "abc" }, NOW)).page.limit, 50);
  });

  it("other currency and other periods are never mixed in: AED has its own view, and the opening balance is per currency", async () => {
    const aed = await svc.list(tA, owner, { ...RANGE, currency: "AED" }, NOW);
    assert.deepEqual(aed.totals, { inMinor: 7_700, outMinor: 0, netMinor: 7_700, rows: 1 });
    assert.equal(aed.openingMinor, 0);
  });

  it("branch scope: a branch filter and a branch manager see only their branches; an out-of-scope branch is 403; a manager with no branch sees nothing", async () => {
    const c1Only = await svc.list(tA, owner, { ...RANGE, clinicId: c1 }, NOW);
    assert.deepEqual(c1Only.totals, { inMinor: 90_085, outMinor: 10_000, netMinor: 80_085, rows: 4 });
    assert.ok(c1Only.items.every((i) => i.clinicId === c1));
    const mine = await svc.list(tA, bm1, RANGE, NOW);
    assert.deepEqual(mine.totals, c1Only.totals);
    assert.equal(mine.scope, "ASSIGNED_BRANCHES");
    await assert.rejects(() => svc.list(tA, bm1, { ...RANGE, clinicId: c2 }, NOW), (e) => statusOf(e) === 403);
    const none = await svc.list(tA, bmNone, RANGE, NOW);
    assert.deepEqual(none.items, []);
    assert.equal(none.scope, "NONE");
  });

  it("permission: a receptionist is refused (403), exactly like the summary", async () => {
    await assert.rejects(() => svc.list(tA, reception, RANGE, NOW), (e) => statusOf(e) === 403);
    await assert.rejects(() => summary.summary(tA, reception, RANGE, NOW), (e) => statusOf(e) === 403);
  });

  it("tenant isolation: B sees only B's movement; A's clinic is 404 for B; a cursor copied from A's page gives B nothing of A's", async () => {
    const b = await svc.list(tB, ownerB, RANGE, NOW);
    assert.deepEqual(b.totals, { inMinor: 12_300, outMinor: 0, netMinor: 12_300, rows: 1 });
    assert.equal(b.items.length, 1);
    await assert.rejects(() => svc.list(tB, ownerB, { ...RANGE, clinicId: c1 }, NOW), (e) => statusOf(e) === 404);
    const aPage = await svc.list(tA, owner, { ...RANGE, limit: "1" }, NOW);
    const crossed = await svc.list(tB, ownerB, { ...RANGE, limit: "50", cursor: aPage.page.nextCursor! }, NOW);
    assert.equal(crossed.items.filter((i) => i.clinicId !== cB).length, 0);
    const a = await svc.list(tA, owner, RANGE, NOW);
    assert.ok(a.items.every((i) => i.clinicId === c1 || i.clinicId === c2));
  });

  it("the controller requires a tenant and forwards every filter", async () => {
    const calls: unknown[] = [];
    const ctl = new CashMovementsController({ list: async (...a: unknown[]) => (calls.push(a), { ok: true }) } as never);
    await ctl.list(owner, "2027-02-01", "2027-02-28", c1, "EGP", "IN", "PAYMENT", "10", "cur");
    assert.deepEqual(calls[0], [tA, owner, { from: "2027-02-01", to: "2027-02-28", clinicId: c1, currency: "EGP", direction: "IN", sourceType: "PAYMENT", limit: "10", cursor: "cur" }]);
    assert.throws(() => ctl.list({ ...owner, tenantId: undefined } as never));
  });

  it("core: cursor round trip, money conversion without floats, text formatting", () => {
    const c = { at: new Date("2027-02-03T10:00:00.000Z"), id: "abc" };
    assert.deepEqual(decodeCursor(encodeCursor(c)), c);
    assert.equal(decodeCursor("%%%"), null);
    assert.equal(decodeCursor(Buffer.from("nodate|x").toString("base64url")), null);
    assert.equal(decimalToMinor({ toFixed: () => "400.75" }), 40_075);
    assert.equal(decimalToMinor({ toFixed: () => "-0.05" }), -5);
    assert.equal(decimalToMinor(null), 0);
    assert.equal(minorToText(-5), "-0.05");
    assert.equal(minorToText(100_085), "1000.85");
  });
});
