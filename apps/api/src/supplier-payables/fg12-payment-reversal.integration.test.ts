import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { parseDay, decimalMinor } from "./g01-w521-supplier-payables.core";
import { SupplierPayablesService } from "./g01-w521-supplier-payables.service";

const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const svc = new SupplierPayablesService(ps);
const stamp = Date.now();
const NOW = new Date("2027-04-01T09:00:00.000Z");
const statusOf = (e: unknown): number => (e as { getStatus?: () => number; status?: number }).getStatus?.() ?? (e as { status?: number }).status ?? 0;
const codeOf = (e: unknown): string => ((e as { getResponse?: () => unknown }).getResponse?.() as { code?: string } | undefined)?.code ?? "";
async function refused(p: Promise<unknown>): Promise<{ status: number; code: string }> {
  try {
    await p;
  } catch (e) {
    return { status: statusOf(e), code: codeOf(e) };
  }
  return { status: 0, code: "NO_ERROR" };
}

interface ReversalResult {
  paid: string;
  paidMinor: number;
  openMinor: number;
  status: string;
  replayed: boolean;
  reversal: { id: string; paymentId: string; amount: string; amountMinor: number; reasonCode: string; reversedByUserId: string };
}

describe("FG-12 supplier payment reversals on real Postgres", () => {
  let tA = "", tB = "", c1 = "", cB = "", c2 = "";
  let owner: JwtUser, finance: JwtUser, supervisor: JwtUser, bm1: JwtUser, ownerB: JwtUser;
  let seq = 0;

  const bill = (u: JwtUser, clinicId: string, total = "1000.00") => {
    seq += 1;
    return svc.create(u.tenantId!, u, { clinicId, supplierName: `Rev Supplier ${seq}`, billNumber: `REV-${seq}-${stamp}`, billDate: "2027-01-10", totalAmount: total, currency: "EGP" });
  };
  const pay = (billId: string, amount: string, paidAt = "2027-01-20T10:00:00.000Z", idempotencyKey?: string, u: JwtUser = owner) =>
    svc.pay(u.tenantId!, u, billId, { amount, paidAt, method: "TRANSFER", ...(idempotencyKey ? { idempotencyKey } : {}) }, new Date(paidAt));
  const rev = async (billId: string, paymentId: string, u: JwtUser = owner, extra: { reasonCode?: string; idempotencyKey?: string } = {}, now = NOW): Promise<ReversalResult> =>
    (await (svc as unknown as { reversePayment: (t: string, user: JwtUser, b: string, p: string, dto: unknown, n?: Date) => Promise<ReversalResult> }).reversePayment(
      u.tenantId!, u, billId, paymentId, { reasonCode: extra.reasonCode ?? "ENTERED_IN_ERROR", ...(extra.idempotencyKey ? { idempotencyKey: extra.idempotencyKey } : {}) }, now,
    ));

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const mkTenant = async (tag: string) => (await prisma.tenant.create({ data: { name: `FG12 ${tag} ${stamp}`, nameAr: "موردون", deploymentCell: base.tenant.deploymentCell, marketId: market.id, baseCurrency: "EGP" } })).id;
    const mkClinic = async (tenantId: string, tag: string) =>
      (await prisma.clinic.create({
        data: {
          tenantId, nameEn: `FG12 ${tag} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع",
          locationUrl: "https://maps.example/fg12", timezone: base.timezone ?? "Africa/Cairo", phone: base.phone, email: `fg12.${tag}.${stamp}@example.com`,
          licenseNumber: `FG12-${tag}-${stamp}`, defaultCurrency: "EGP",
        },
      })).id;
    const mkUser = async (tenantId: string, tag: string, role: UserRole): Promise<JwtUser> => {
      const u = await prisma.user.create({ data: { tenantId, email: `fg12.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `FG12 ${tag}`, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false } as JwtUser;
    };
    tA = await mkTenant("A"); tB = await mkTenant("B");
    c1 = await mkClinic(tA, "c1"); c2 = await mkClinic(tA, "c2"); cB = await mkClinic(tB, "cb");
    owner = await mkUser(tA, "owner", UserRole.GROUP_ADMIN);
    finance = await mkUser(tA, "finance", UserRole.FINANCE_OFFICER);
    supervisor = await mkUser(tA, "supervisor", UserRole.GROUP_SUPERVISOR);
    bm1 = await mkUser(tA, "bm1", UserRole.BRANCH_MANAGER);
    ownerB = await mkUser(tB, "ownerb", UserRole.GROUP_ADMIN);
    await prisma.clinicAdminScope.create({ data: { tenantId: tA, userId: bm1.userId, clinicId: c1 } });
  });

  after(async () => {
    for (const t of [tA, tB]) {
      if (!t) continue;
      await (prisma as unknown as { supplierPaymentReversal: { deleteMany: (a: unknown) => Promise<unknown> } }).supplierPaymentReversal.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.supplierBill.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("reversing one partial payment keeps original payment append-only, reduces paid and stores negative effect, reason and actor", async () => {
    const b = await bill(owner, c1, "1000.00");
    const p = await pay(b.id, "600.00", "2027-01-20T10:00:00.000Z", "pay-key-fg12-a");
    const out = await rev(b.id, p.payment.id, finance, { reasonCode: "AMOUNT_ERROR", idempotencyKey: "rev-key-fg12-a" });
    assert.equal(out.paid, "0.00");
    assert.equal(out.paidMinor, 0);
    assert.equal(out.openMinor, 100000);
    assert.equal(out.status, "OPEN");
    assert.equal(out.replayed, false);
    assert.equal(out.reversal.amount, "-600.00");
    assert.equal(out.reversal.amountMinor, -60000);
    assert.equal(out.reversal.paymentId, p.payment.id);
    assert.equal(out.reversal.reasonCode, "AMOUNT_ERROR");
    assert.equal(out.reversal.reversedByUserId, finance.userId);

    const g = await svc.getOne(tA, owner, b.id);
    assert.equal(g.payments.length, 1, "original payment row is still present and never deleted or rewritten");
    assert.equal(g.payments[0]!.amount, "600.00");
    assert.equal(g.payments[0]!.id, p.payment.id);
    assert.equal(g.reversals.length, 1);

    const raw = await prisma.supplierBill.findUniqueOrThrow({ where: { id: b.id } });
    assert.equal(decimalMinor(raw.paidAmount), 0);
    const audit = await prisma.auditLog.findFirst({ where: { tenantId: tA, action: "SUPPLIER_PAYMENT_REVERSAL", resourceId: out.reversal.id } });
    assert.ok(audit, "audit row written for reversal");
    assert.equal(audit.actorId, finance.userId);
  });

  it("after reversing all payments a paid bill returns to OPEN and can be voided (CHECK paidAmount = 0)", async () => {
    const b = await bill(owner, c1, "500.00");
    const p1 = await pay(b.id, "300.00");
    const p2 = await pay(b.id, "200.00");
    assert.equal((await svc.getOne(tA, owner, b.id)).status, "PAID");
    const r1 = await rev(b.id, p1.payment.id);
    assert.equal(r1.status, "PARTLY_PAID");
    assert.equal(r1.paid, "200.00");
    const r2 = await rev(b.id, p2.payment.id);
    assert.equal(r2.status, "OPEN");
    assert.equal(r2.paid, "0.00");
    const v = await svc.voidBill(tA, owner, b.id, { reasonCode: "ENTERED_IN_ERROR" }, NOW);
    assert.equal(v.status, "VOID");
  });

  it("same idempotencyKey replays without double-decrementing; different-key repeat is 409 PAYMENT_ALREADY_REVERSED", async () => {
    const b = await bill(owner, c1, "800.00");
    const p = await pay(b.id, "500.00");
    const first = await rev(b.id, p.payment.id, owner, { idempotencyKey: "rev-replay-001" });
    const second = await rev(b.id, p.payment.id, owner, { idempotencyKey: "rev-replay-001" });
    assert.equal(second.replayed, true);
    assert.equal(second.reversal.id, first.reversal.id);
    assert.equal(second.paid, first.paid);
    const third = await refused(rev(b.id, p.payment.id, owner, { idempotencyKey: "rev-other-002" }));
    assert.equal(third.status, 409);
    assert.equal(third.code, "PAYMENT_ALREADY_REVERSED");
    assert.equal(first.paid, "0.00");
    assert.equal((await svc.getOne(tA, owner, b.id)).paid, first.paid);
  });

  it("same idempotencyKey on a different payment is refused with 409 IDEMPOTENCY_KEY_REUSED", async () => {
    const b = await bill(owner, c1, "900.00");
    const p1 = await pay(b.id, "300.00");
    const p2 = await pay(b.id, "200.00");
    await rev(b.id, p1.payment.id, owner, { idempotencyKey: "rev-same-key-9" });
    const r = await refused(rev(b.id, p2.payment.id, owner, { idempotencyKey: "rev-same-key-9" }));
    assert.equal(r.status, 409);
    assert.equal(r.code, "IDEMPOTENCY_KEY_REUSED");
    assert.equal((await svc.getOne(tA, owner, b.id)).paid, "200.00");
  });

  it("two concurrent reversals of the same payment never double-reduce paidAmount (row lock serialises)", async () => {
    const b = await bill(owner, c1, "700.00");
    const p = await pay(b.id, "700.00");
    const settled = await Promise.allSettled([
      rev(b.id, p.payment.id, owner, { idempotencyKey: `rev-conc-a-${b.id}` }),
      rev(b.id, p.payment.id, owner, { idempotencyKey: `rev-conc-b-${b.id}` }),
    ]);
    const fulfilled = settled.filter((s) => s.status === "fulfilled") as PromiseFulfilledResult<ReversalResult>[];
    const rejected = settled.filter((s) => s.status === "rejected") as PromiseRejectedResult[];
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(statusOf(rejected[0]!.reason), 409);
    assert.equal(codeOf(rejected[0]!.reason), "PAYMENT_ALREADY_REVERSED");
    const afterB = await svc.getOne(tA, owner, b.id);
    assert.equal(afterB.paid, "0.00");
    assert.equal(afterB.paidMinor, 0);
    assert.equal(afterB.reversals.length, 1);
  });

  it("unknown payment, other-bill payment, cross-tenant and branch-invisible bill answer 404 without writing", async () => {
    const b1 = await bill(owner, c1, "400.00");
    const p1 = await pay(b1.id, "100.00");
    const b2 = await bill(owner, c1, "400.00");
    assert.equal((await refused(rev(b1.id, "pay_nonexistent_1"))).status, 404);
    assert.equal((await refused(rev(b2.id, p1.payment.id))).status, 404);
    assert.equal((await refused(rev(b1.id, p1.payment.id, ownerB))).status, 404);
    const bOtherBranch = await bill(owner, c2, "400.00");
    const pOther = await pay(bOtherBranch.id, "100.00");
    assert.equal((await refused(rev(bOtherBranch.id, pOther.payment.id, bm1))).status, 404);
    assert.equal((await svc.getOne(tA, owner, b1.id)).paid, "100.00");
    assert.equal((await svc.getOne(tA, owner, bOtherBranch.id)).paid, "100.00");
  });

  it("read-only supervisor gets 403, invalid reasonCode gets 400, reversal on void bill refused with 409 BILL_VOID", async () => {
    const b = await bill(owner, c1, "300.00");
    const p = await pay(b.id, "300.00");
    assert.equal((await refused(rev(b.id, p.payment.id, supervisor))).status, 403);
    assert.equal((await refused(rev(b.id, p.payment.id, owner, { reasonCode: "NOT_A_REASON" }))).status, 400);
    const afterRefusals = await svc.getOne(tA, owner, b.id);
    assert.equal(afterRefusals.reversals.length, 0);
    assert.equal(afterRefusals.paid, "300.00");

    const bVoid = await bill(owner, c1, "200.00");
    await svc.voidBill(tA, owner, bVoid.id, { reasonCode: "OTHER" }, NOW);
    const pOnVoid = await prisma.supplierBillPayment.create({ data: { tenantId: tA, clinicId: c1, billId: bVoid.id, amount: "50.00", currency: "EGP", paidAt: NOW, method: "CASH" } });
    assert.equal((await refused(rev(bVoid.id, pOnVoid.id))).status, 409);
    assert.equal((await refused(rev(bVoid.id, pOnVoid.id))).code, "BILL_VOID");
  });

  it("openAsOf counts reversals only from their timestamp so point-in-time open balances are exact", async () => {
    const b = await bill(owner, c1, "1000.00");
    const p1 = await pay(b.id, "400.00", "2027-02-10T10:00:00.000Z");
    await pay(b.id, "200.00", "2027-02-10T11:00:00.000Z");
    await rev(b.id, p1.payment.id, owner, { reasonCode: "DUPLICATE_PAYMENT" }, new Date("2027-02-12T09:00:00.000Z"));

    const day11 = await svc.openAsOf(tA, null, undefined, "EGP", parseDay("2027-02-11", "asOf"), "UTC");
    const row11 = day11.rows.find((r) => r.bill.id === b.id);
    assert.ok(row11);
    assert.equal(row11.paidMinor, 60000, "before reversal instant paid = 400 + 200");
    assert.equal(row11.openMinor, 40000);

    const day12 = await svc.openAsOf(tA, null, undefined, "EGP", parseDay("2027-02-12", "asOf"), "UTC");
    const row12 = day12.rows.find((r) => r.bill.id === b.id);
    assert.ok(row12);
    assert.equal(row12.paidMinor, 20000, "from reversal timestamp paid = 600 - 400");
    assert.equal(row12.openMinor, 80000);
  });

  it("database CHECK and unique constraints reject positive reversal amount, unknown reason and duplicate payment reversal", async () => {
    const b = await bill(owner, c1, "500.00");
    const p = await pay(b.id, "120.00");
    const pFresh = await pay(b.id, "80.00");
    await rev(b.id, p.payment.id, owner, { idempotencyKey: "rev-db-check-1" });

    await assert.rejects(
      prisma.$executeRaw`INSERT INTO "SupplierPaymentReversal" ("id","tenantId","clinicId","billId","paymentId","amount","currency","reasonCode","reversedByUserId","createdAt") VALUES ('raw-pos-1', ${tA}, ${c1}, ${b.id}, ${pFresh.id}, 50.00, 'EGP', 'OTHER', ${owner.userId}, NOW())`,
    );
    await assert.rejects(
      prisma.$executeRaw`INSERT INTO "SupplierPaymentReversal" ("id","tenantId","clinicId","billId","paymentId","amount","currency","reasonCode","reversedByUserId","createdAt") VALUES ('raw-bad-r', ${tA}, ${c1}, ${b.id}, ${pFresh.id}, -50.00, 'EGP', 'BOGUS_REASON', ${owner.userId}, NOW())`,
    );
    await assert.rejects(
      prisma.$executeRaw`INSERT INTO "SupplierPaymentReversal" ("id","tenantId","clinicId","billId","paymentId","amount","currency","reasonCode","reversedByUserId","createdAt") VALUES ('raw-dup-p', ${tA}, ${c1}, ${b.id}, ${p.payment.id}, -10.00, 'EGP', 'OTHER', ${owner.userId}, NOW())`,
    );
    const revRows = await prisma.$queryRaw<{ amount: string }[]>`SELECT "amount"::text AS amount FROM "SupplierPaymentReversal" WHERE "billId" = ${b.id}`;
    assert.equal(revRows.length, 1, "failed raw inserts rolled back and left exactly one reversal row");
    assert.equal(Number(revRows[0]!.amount), -120);
  });
});
