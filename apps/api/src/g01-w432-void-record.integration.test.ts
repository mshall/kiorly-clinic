/**
 * G01 S15 gap 2 (W432): a void keeps what it removed. On real Postgres with synthetic organisations; every figure below is a hand total.
 *   branch c1 (organisation A, EGP, February 2027): POSTED 100.50 and RECEIVABLE 30.00 are voided by the owner (reason OPERATION_CANCELLED);
 *   a POSTED 0.00 row is not a void. A VOID row created without a record stands for a void from before this feature.
 *   branch c2: POSTED 40.25 voided by a system path (no actor, reason UNSPECIFIED); an AED row 9.00 voided (another currency, never added in).
 *   -> summary February, EGP: 3 voided entries with a record (100.50 + 30.00 + 40.25 = 170.75), 1 EGP void without a record, 1 AED record apart.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { voidPostedRevenues } from "./compliance/void-revenue-adjustments";
import { upsertEncounterVisitFeeRevenue } from "./common/visit-fee-ledger";
import { OwnerFinanceSummaryService } from "./dashboard/g01-s15a-owner-finance-summary.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";

const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const summary = new OwnerFinanceSummaryService(ps);
const stamp = Date.now();
const NOW = new Date("2027-02-20T09:00:00.000Z");
const RANGE = { from: "2027-02-01", to: "2027-02-28", currency: "EGP" } as const;

describe("W432 revenue void record (real Postgres)", () => {
  let tA = "";
  let tB = "";
  let c1 = "";
  let c2 = "";
  let cB = "";
  let owner: JwtUser;
  let ownerB: JwtUser;
  let bm1: JwtUser;
  const ids: Record<string, string> = {};

  const mkUser = async (tenantId: string, tag: string, role: UserRole): Promise<JwtUser> => {
    const u = await prisma.user.create({ data: { tenantId, email: `w432.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `W432 ${tag}`, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false } as JwtUser;
  };
  const mkRev = async (tag: string, tenantId: string, clinicId: string, net: number, at: string, extra: { currency?: string; status?: RevenueStatus } = {}) => {
    const r = await prisma.revenueEntry.create({ data: { tenantId, clinicId, category: "VISIT", description: `w432 ${tag}`, grossAmount: net, taxAmount: 0, netAmount: net, currency: extra.currency ?? "EGP", postedAt: new Date(at), status: extra.status ?? RevenueStatus.POSTED } });
    ids[tag] = r.id;
    return r;
  };
  const inTx = <T>(fn: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<T>) => prisma.$transaction(fn);
  const fig = (r: Awaited<ReturnType<typeof summary.summary>>, key: string) => {
    const f = r.figures.find((x) => x.key === key);
    assert.ok(f, key);
    return f;
  };

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const mkTenant = async (tag: string) => (await prisma.tenant.create({ data: { name: `W432 void ${tag} ${stamp}`, nameAr: "ملخص", deploymentCell: base.tenant.deploymentCell, marketId: market.id, baseCurrency: "EGP" } })).id;
    const mkClinic = async (tenantId: string, tag: string) =>
      (await prisma.clinic.create({ data: { tenantId, nameEn: `W432 clinic ${tag} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w432", timezone: base.timezone ?? "Africa/Cairo", phone: base.phone, email: `w432.${tag}.${stamp}@example.com`, licenseNumber: `W432-${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
    tA = await mkTenant("A");
    tB = await mkTenant("B");
    c1 = await mkClinic(tA, "c1");
    c2 = await mkClinic(tA, "c2");
    cB = await mkClinic(tB, "cb");
    owner = await mkUser(tA, "owner", UserRole.GROUP_ADMIN);
    ownerB = await mkUser(tB, "ownerb", UserRole.GROUP_ADMIN);
    bm1 = await mkUser(tA, "bm1", UserRole.BRANCH_MANAGER);
    await prisma.clinicAdminScope.create({ data: { tenantId: tA, userId: bm1.userId, clinicId: c1 } });
    await mkRev("posted", tA, c1, 100.5, "2027-02-10T10:00:00.000Z");
    await mkRev("recv", tA, c1, 30, "2027-02-11T10:00:00.000Z", { status: RevenueStatus.RECEIVABLE });
    await mkRev("zero", tA, c1, 0, "2027-02-12T10:00:00.000Z");
    await mkRev("legacyVoid", tA, c1, 0, "2027-02-13T10:00:00.000Z", { status: RevenueStatus.VOID });
    await mkRev("sys", tA, c2, 40.25, "2027-02-14T10:00:00.000Z");
    await mkRev("aed", tA, c2, 9, "2027-02-15T10:00:00.000Z", { currency: "AED" });
    await mkRev("bOnly", tB, cB, 55, "2027-02-10T10:00:00.000Z");
  });
  after(async () => {
    for (const t of [tA, tB]) {
      if (!t) continue;
      await prisma.revenueVoidRecord.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("a void writes one record per voided entry with amount, currency, posting date, actor and reason, and still zeroes the entry", async () => {
    await inTx((tx) => voidPostedRevenues(tx, tA, { id: { in: [ids.posted, ids.recv, ids.zero] } }, { actorUserId: owner.userId, reasonCode: "OPERATION_CANCELLED" }));
    const recs = await prisma.revenueVoidRecord.findMany({ where: { tenantId: tA }, orderBy: { voidedAmount: "desc" } });
    assert.equal(recs.length, 2, "the zero-amount POSTED row is not a void");
    assert.deepEqual(recs.map((r) => r.voidedAmount.toFixed(2)), ["100.50", "30.00"]);
    assert.deepEqual(recs.map((r) => r.revenueEntryId), [ids.posted, ids.recv]);
    assert.ok(recs.every((r) => r.voidedByUserId === owner.userId && r.reasonCode === "OPERATION_CANCELLED" && r.currency === "EGP" && r.clinicId === c1));
    assert.equal(recs[0].revenuePostedAt.toISOString(), "2027-02-10T10:00:00.000Z");
    const entry = await prisma.revenueEntry.findUniqueOrThrow({ where: { id: ids.posted } });
    assert.equal(entry.status, RevenueStatus.VOID);
    assert.equal(entry.netAmount.toFixed(2), "0.00");
    assert.equal((await prisma.revenueEntry.findUniqueOrThrow({ where: { id: ids.zero } })).status, RevenueStatus.POSTED);
  });

  it("with no audit argument the amount is still kept (no actor, reason UNSPECIFIED); an AED entry keeps its own currency", async () => {
    await inTx((tx) => voidPostedRevenues(tx, tA, { id: { in: [ids.sys, ids.aed] } }));
    const sys = await prisma.revenueVoidRecord.findFirstOrThrow({ where: { tenantId: tA, revenueEntryId: ids.sys } });
    assert.equal(sys.voidedAmount.toFixed(2), "40.25");
    assert.equal(sys.voidedByUserId, null);
    assert.equal(sys.reasonCode, "UNSPECIFIED");
    const aed = await prisma.revenueVoidRecord.findFirstOrThrow({ where: { tenantId: tA, revenueEntryId: ids.aed } });
    assert.equal(aed.currency, "AED");
  });

  it("atomic: a void inside a transaction that fails leaves the entry as it was and writes no record", async () => {
    const e = await mkRev("atomic", tA, c1, 77, "2027-02-16T10:00:00.000Z");
    await assert.rejects(() => inTx(async (tx) => { await voidPostedRevenues(tx, tA, { id: e.id }, { actorUserId: owner.userId, reasonCode: "OPERATION_DELETED" }); throw new Error("boom"); }), /boom/);
    assert.equal((await prisma.revenueEntry.findUniqueOrThrow({ where: { id: e.id } })).status, RevenueStatus.POSTED);
    assert.equal(await prisma.revenueVoidRecord.count({ where: { revenueEntryId: e.id } }), 0);
  });

  it("tenant isolation (write): organisation B's void cannot reach A's entry and writes no record", async () => {
    const e = await mkRev("iso", tA, c1, 61, "2027-02-17T10:00:00.000Z");
    await inTx((tx) => voidPostedRevenues(tx, tB, { id: e.id }, { actorUserId: ownerB.userId, reasonCode: "OPERATION_DELETED" }));
    assert.equal((await prisma.revenueEntry.findUniqueOrThrow({ where: { id: e.id } })).status, RevenueStatus.POSTED);
    assert.equal(await prisma.revenueVoidRecord.count({ where: { revenueEntryId: e.id } }), 0);
  });

  it("the real visit-fee amend path records its void with reason VISIT_FEE_ADJUSTED", async () => {
    const patient = await prisma.patient.create({ data: { tenantId: tA, mrn: `W432-${stamp}`, firstNameEn: "Void", lastNameEn: "Rec", gender: "UNKNOWN", phone: "+201055532009" } });
    const doctor = await mkUser(tA, "dr", UserRole.PHYSICIAN);
    const enc = await prisma.encounter.create({ data: { tenantId: tA, clinicId: c1, patientId: patient.id, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 500, visitFeeCurrency: "EGP" } as never });
    const params = { tenantId: tA, clinicId: c1, encounterId: enc.id, appointmentId: null, currency: "EGP", patientId: patient.id, vatPercent: 0 };
    await prisma.$transaction((tx) => upsertEncounterVisitFeeRevenue(tx, { ...params, amount: 500 }));
    await prisma.$transaction((tx) => upsertEncounterVisitFeeRevenue(tx, { ...params, amount: 0 }));
    const rec = await prisma.revenueVoidRecord.findFirstOrThrow({ where: { tenantId: tA, reasonCode: "VISIT_FEE_ADJUSTED" } });
    assert.equal(rec.voidedAmount.toFixed(2), "500.00");
    assert.equal(rec.clinicId, c1);
  });

  it("owner summary: the voids figure shows the voided amount from the records, counts the record-less void apart and never adds another currency", async () => {
    // Clean the extra rows of the tests above out of the period so the hand totals hold.
    await prisma.revenueVoidRecord.deleteMany({ where: { tenantId: tA, reasonCode: { in: ["VISIT_FEE_ADJUSTED"] } } });
    await prisma.revenueEntry.updateMany({ where: { tenantId: tA, id: { in: [ids.atomic, ids.iso] } }, data: { postedAt: new Date("2027-01-05T10:00:00.000Z") } });
    await prisma.revenueEntry.updateMany({ where: { tenantId: tA, encounterId: { not: null } }, data: { postedAt: new Date("2027-01-05T10:00:00.000Z") } });
    const r = await summary.summary(tA, owner, RANGE, NOW);
    const f = fig(r, "voids");
    assert.equal(f.status, "AVAILABLE");
    assert.equal(f.value, 5, "hand count: posted, recv, legacyVoid, sys, aed");
    assert.equal(f.breakdown?.voidedAmount, 170.75);
    assert.equal(f.breakdown?.recordedVoids, 3);
    assert.equal(f.breakdown?.voidedByDistinctActors, 1);
    assert.equal(f.coverage.complete, false);
    assert.deepEqual(f.coverage.excluded.map((x) => x.rows), [1, 1]);
    assert.match(f.coverage.excluded[0].reason, /before the void record existed/);
  });

  it("branch scope: a branch manager of c1 sees only c1's voided amount (130.50); tenant isolation: B's summary shows none of A's voids", async () => {
    const mine = fig(await summary.summary(tA, bm1, RANGE, NOW), "voids");
    assert.equal(mine.breakdown?.voidedAmount, 130.5);
    assert.equal(mine.breakdown?.recordedVoids, 2);
    const theirs = fig(await summary.summary(tB, ownerB, RANGE, NOW), "voids");
    assert.equal(theirs.breakdown?.voidedAmount, 0);
    assert.equal(theirs.breakdown?.recordedVoids, 0);
    assert.equal(theirs.value, 0);
    assert.equal(await prisma.revenueVoidRecord.count({ where: { tenantId: tB } }), 0);
  });
});
