/**
 * G01 S15 FG-04 (W521): supplier payables on real Postgres. Hand totals (organisation A, EGP, as of 2027-02-28):
 *   b1 c1 Al Nour N-1  billed 10 Jan due 9 Feb  1000.00  paid 300.00 (20 Jan) + 200.00 (5 Mar, after the day)  -> open 700.00 at 28 Feb, 500.00 at 31 Mar; age 19 days, DUE_DATE, 0-30
 *   b2 c1 Delta D-7    billed 30 Nov 2026 no due  450.50  unpaid                                            -> open 450.50; age 90 days, BILL_DATE, 61-90
 *   b3 c2 Nile L-3     billed 15 Feb due 15 Mar   800.00  paid 800.00 (20 Feb)                              -> open 0 (PAID)
 *   b4 c1 Void Co V-1  billed 2 Feb               999.00  voided 3 Feb                                       -> never open
 *   b5 c1 Gulf G-1     AED 500.00                                                                           -> other currency
 *   b6 c1 Later X-9    billed 2 Mar               111.11                                                    -> after the day, open at 31 Mar
 *   b7 c1 Old Co O-1   billed 1 Oct 2026 no due   75.25                                                     -> age 150 days, 90+
 *   b8 c1 Future F-1   billed 10 Feb due 10 Mar   20.00                                                     -> not yet due, 0-30
 *   b9 c1 Late Void    billed 5 Feb               60.00   voided 10 Mar (after the day)                    -> still open on 28 Feb: age 23 days, 0-30
 *   open at 28 Feb: 700.00 + 450.50 + 75.25 + 20.00 + 60.00 = 1305.75 in 5 bills; 0-30 = 780.00 (3), 61-90 = 450.50 (1), 90+ = 75.25 (1), not yet due 20.00 (1)
 *   open at 31 Mar: 500.00 + 450.50 + 75.25 + 20.00 + 111.11 = 1156.86 in 5 bills (b9 is void by then)
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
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

describe("W521 supplier payables (real Postgres)", () => {
  let tA = "", tB = "", c1 = "", c2 = "", cB = "";
  let owner: JwtUser, finance: JwtUser, supervisor: JwtUser, bm1: JwtUser, bmNone: JwtUser, reception: JwtUser, ownerB: JwtUser;
  const id: Record<string, string> = {};

  const mkUser = async (tenantId: string, tag: string, role: UserRole): Promise<JwtUser> => {
    const u = await prisma.user.create({ data: { tenantId, email: `w521.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `W521 ${tag}`, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false } as JwtUser;
  };
  const bill = (u: JwtUser, clinicId: string, supplierName: string, billNumber: string, totalAmount: string, billDate: string, extra: { dueDate?: string; currency?: string; expenseId?: string } = {}) =>
    svc.create(u.tenantId!, u, { clinicId, supplierName, billNumber, billDate, totalAmount, currency: extra.currency ?? "EGP", ...(extra.dueDate ? { dueDate: extra.dueDate } : {}), ...(extra.expenseId ? { expenseId: extra.expenseId } : {}) });
  const pay = (u: JwtUser, billId: string, amount: string | number, paidAt: string, extra: { idempotencyKey?: string } = {}) =>
    svc.pay(u.tenantId!, u, billId, { amount, paidAt, method: "TRANSFER", ...extra }, NOW);

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const zone = base.timezone ?? "Africa/Cairo";
    const mkTenant = async (tag: string) => (await prisma.tenant.create({ data: { name: `W521 ${tag} ${stamp}`, nameAr: "موردون", deploymentCell: base.tenant.deploymentCell, marketId: market.id, baseCurrency: "EGP" } })).id;
    const mkClinic = async (tenantId: string, tag: string) =>
      (await prisma.clinic.create({ data: { tenantId, nameEn: `W521 ${tag} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w521", timezone: zone, phone: base.phone, email: `w521.${tag}.${stamp}@example.com`, licenseNumber: `W521-${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
    tA = await mkTenant("A"); tB = await mkTenant("B");
    c1 = await mkClinic(tA, "c1"); c2 = await mkClinic(tA, "c2"); cB = await mkClinic(tB, "cb");
    owner = await mkUser(tA, "owner", UserRole.GROUP_ADMIN);
    finance = await mkUser(tA, "finance", UserRole.FINANCE_OFFICER);
    supervisor = await mkUser(tA, "supervisor", UserRole.GROUP_SUPERVISOR);
    bm1 = await mkUser(tA, "bm1", UserRole.BRANCH_MANAGER);
    bmNone = await mkUser(tA, "bmnone", UserRole.BRANCH_MANAGER);
    reception = await mkUser(tA, "reception", UserRole.RECEPTIONIST);
    ownerB = await mkUser(tB, "ownerb", UserRole.GROUP_ADMIN);
    await prisma.clinicAdminScope.create({ data: { tenantId: tA, userId: bm1.userId, clinicId: c1 } });

    id.b1 = (await bill(owner, c1, "Al Nour Medical", "N-1", "1000.00", "2027-01-10", { dueDate: "2027-02-09" })).id;
    id.b2 = (await bill(owner, c1, "Delta Supplies", "D-7", "450.50", "2026-11-30")).id;
    id.b3 = (await bill(owner, c2, "Nile Lab", "L-3", "800.00", "2027-02-15", { dueDate: "2027-03-15" })).id;
    id.b4 = (await bill(owner, c1, "Void Co", "V-1", "999.00", "2027-02-02")).id;
    id.b5 = (await bill(owner, c1, "Gulf Trading", "G-1", "500.00", "2027-02-03", { currency: "AED" })).id;
    id.b6 = (await bill(owner, c1, "Later Co", "X-9", "111.11", "2027-03-02")).id;
    id.b7 = (await bill(owner, c1, "Old Co", "O-1", "75.25", "2026-10-01")).id;
    id.b8 = (await bill(owner, c1, "Future Co", "F-1", "20.00", "2027-02-10", { dueDate: "2027-03-10" })).id;
    id.b9 = (await bill(owner, c1, "Late Void", "LV-1", "60.00", "2027-02-05")).id;
    await pay(owner, id.b1, "300.00", "2027-01-20");
    await pay(owner, id.b1, "200.00", "2027-03-05");
    await pay(owner, id.b3, "800.00", "2027-02-20");
    await svc.voidBill(tA, owner, id.b4, { reasonCode: "ENTERED_IN_ERROR" }, new Date("2027-02-03T10:00:00.000Z"));
    await svc.voidBill(tA, owner, id.b9, { reasonCode: "DUPLICATE_BILL" }, new Date("2027-03-10T10:00:00.000Z"));
  });

  after(async () => {
    for (const t of [tA, tB]) {
      if (!t) continue;
      await prisma.supplierBill.deleteMany({ where: { tenantId: t } }); // payments cascade
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("stores the bill exactly and derives status and balances from the payments", async () => {
    const b1 = await svc.getOne(tA, owner, id.b1);
    assert.equal(b1.total, "1000.00");
    assert.equal(b1.paid, "500.00");
    assert.equal(b1.open, "500.00");
    assert.equal(b1.status, "PARTLY_PAID");
    assert.deepEqual(b1.payments.map((p) => p.amount), ["300.00", "200.00"]);
    assert.equal((await svc.getOne(tA, owner, id.b3)).status, "PAID");
    assert.equal((await svc.getOne(tA, owner, id.b2)).status, "OPEN");
    const b4 = await svc.getOne(tA, owner, id.b4);
    assert.equal(b4.status, "VOID");
    assert.equal(b4.voidReasonCode, "ENTERED_IN_ERROR");
    assert.equal(b4.open, "0.00");
  });

  it("refuses the same supplier and bill number twice (case and spacing ignored), but not another supplier or another organisation", async () => {
    const dup = await refused(bill(owner, c1, "  AL   NOUR medical ", "N-1", "5.00", "2027-02-01"));
    assert.deepEqual(dup, { status: 409, code: "DUPLICATE_BILL" });
    await bill(owner, c1, "Other Supplier", "N-1", "5.00", "2027-02-01").then((b) => prisma.supplierBill.delete({ where: { id: b.id } }));
    const other = await bill(ownerB, cB, "Al Nour Medical", "N-1", "5.00", "2027-02-01");
    assert.equal(other.status, "OPEN");
  });

  it("refuses bad input with a code: amount, date order, currency, clinic of another organisation", async () => {
    assert.equal((await refused(bill(owner, c1, "Bad", "B-1", "0", "2027-02-01"))).code, "AMOUNT_INVALID");
    assert.equal((await refused(bill(owner, c1, "Bad", "B-2", "10.005", "2027-02-01"))).code, "AMOUNT_INVALID");
    assert.equal((await refused(bill(owner, c1, "Bad", "B-3", "10", "2027-02-01", { dueDate: "2027-01-31" }))).code, "DUE_BEFORE_BILL");
    assert.equal((await refused(bill(owner, c1, "Bad", "B-4", "10", "2027-02-30"))).code, "DATE_INVALID");
    assert.equal((await refused(bill(owner, c1, "Bad", "B-5", "10", "2027-02-01", { currency: "XXX" }))).code, "CURRENCY_INVALID");
    assert.equal((await refused(bill(owner, cB, "Bad", "B-6", "10", "2027-02-01"))).status, 404);
    assert.equal(await prisma.supplierBill.count({ where: { tenantId: tA, supplierKey: "bad" } }), 0);
  });

  it("an expense link must exist in the same organisation and the same currency", async () => {
    const exp = await prisma.expense.create({ data: { tenantId: tA, clinicId: c1, category: "SUPPLIES", amount: 10, currency: "EGP", incurredAt: new Date("2027-02-01T00:00:00Z"), status: "APPROVED" } });
    const expB = await prisma.expense.create({ data: { tenantId: tB, clinicId: cB, category: "SUPPLIES", amount: 10, currency: "EGP", incurredAt: new Date("2027-02-01T00:00:00Z"), status: "APPROVED" } });
    const ok = await bill(owner, c1, "Linked", "LK-1", "10.00", "2027-02-01", { expenseId: exp.id });
    assert.equal(ok.expenseId, exp.id);
    assert.equal((await refused(bill(owner, c1, "Linked", "LK-2", "10.00", "2027-02-01", { expenseId: expB.id }))).code, "EXPENSE_NOT_FOUND");
    assert.equal((await refused(bill(owner, c1, "Linked", "LK-3", "10.00", "2027-02-01", { expenseId: exp.id, currency: "AED" }))).code, "EXPENSE_CURRENCY_MISMATCH");
    await prisma.supplierBill.delete({ where: { id: ok.id } });
    await prisma.expense.deleteMany({ where: { id: { in: [exp.id, expB.id] } } });
  });

  it("an overpayment by one minor unit is refused and leaves the bill and its payments untouched", async () => {
    const before = await svc.getOne(tA, owner, id.b2);
    const r = await refused(pay(owner, id.b2, "450.51", "2027-03-01"));
    assert.deepEqual(r, { status: 409, code: "OVERPAYMENT" });
    const after = await svc.getOne(tA, owner, id.b2);
    assert.equal(after.paid, before.paid);
    assert.equal(after.payments.length, 0);
    assert.equal(after.status, "OPEN");
  });

  it("two simultaneous payments that together exceed the balance: exactly one is recorded", async () => {
    const b = await bill(owner, c1, "Race Co", "R-1", "100.00", "2027-02-01", { currency: "USD" });
    const results = await Promise.allSettled([pay(owner, b.id, "60.00", "2027-02-02"), pay(owner, b.id, "60.00", "2027-02-02")]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    assert.equal(codeOf(rejected.reason), "OVERPAYMENT");
    const after = await svc.getOne(tA, owner, b.id);
    assert.equal(after.paid, "60.00");
    assert.equal(after.payments.length, 1);
    assert.equal(after.status, "PARTLY_PAID");
  });

  it("ten parallel payments of 10.00 on a 100.00 bill end exactly paid, never over", async () => {
    const b = await bill(owner, c1, "Ten Co", "T-1", "100.00", "2027-02-01", { currency: "USD" });
    const results = await Promise.allSettled(Array.from({ length: 12 }, () => pay(owner, b.id, "10.00", "2027-02-02")));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 10);
    const after = await svc.getOne(tA, owner, b.id);
    assert.equal(after.paid, "100.00");
    assert.equal(after.status, "PAID");
    assert.equal(after.payments.length, 10);
  });

  it("a retried payment with the same idempotencyKey records once; the same key for a different amount is refused", async () => {
    const b = await bill(owner, c1, "Retry Co", "RT-1", "100.00", "2027-02-01", { currency: "USD" });
    const first = await pay(owner, b.id, "40.00", "2027-02-02", { idempotencyKey: `w521-key-${stamp}` });
    const again = await pay(owner, b.id, "40.00", "2027-02-02", { idempotencyKey: `w521-key-${stamp}` });
    assert.equal(first.replayed, false);
    assert.equal(again.replayed, true);
    assert.equal(again.payment.id, first.payment.id);
    assert.equal((await svc.getOne(tA, owner, b.id)).paid, "40.00");
    assert.deepEqual(await refused(pay(owner, b.id, "41.00", "2027-02-02", { idempotencyKey: `w521-key-${stamp}` })), { status: 409, code: "IDEMPOTENCY_KEY_REUSED" });
  });

  it("a paid bill takes no more; a bill with payments cannot be voided; a void bill cannot be paid or voided again", async () => {
    assert.equal((await refused(pay(owner, id.b3, "0.01", "2027-02-21"))).code, "BILL_ALREADY_PAID");
    assert.equal((await refused(svc.voidBill(tA, owner, id.b1, { reasonCode: "OTHER" }))).code, "BILL_HAS_PAYMENTS");
    assert.equal((await refused(pay(owner, id.b4, "1.00", "2027-02-21"))).code, "BILL_VOID");
    assert.equal((await refused(svc.voidBill(tA, owner, id.b4, { reasonCode: "OTHER" }))).code, "BILL_VOID");
  });

  it("a payment cannot be dated before the bill or more than a day ahead", async () => {
    assert.equal((await refused(pay(owner, id.b2, "1.00", "2026-11-29"))).code, "DATE_INVALID");
    assert.equal((await refused(pay(owner, id.b2, "1.00", "2027-04-05"))).code, "DATE_INVALID");
  });

  it("aging at 28 Feb equals the hand figures; each row names its basis", async () => {
    const r = await svc.aging(tA, owner, { asOf: "2027-02-28", currency: "EGP" }, NOW);
    assert.equal(r.totalOpen, "1305.75");
    assert.equal(r.rows, 5);
    assert.equal(r.complete, true);
    assert.deepEqual(r.buckets["0-30"], { count: 3, openMinor: 78000 });
    assert.deepEqual(r.buckets["31-60"], { count: 0, openMinor: 0 });
    assert.deepEqual(r.buckets["61-90"], { count: 1, openMinor: 45050 });
    assert.deepEqual(r.buckets["90+"], { count: 1, openMinor: 7525 });
    assert.deepEqual(r.notYetDue, { count: 1, openMinor: 2000 });
    const b1 = r.items.find((i) => i.id === id.b1)!;
    assert.deepEqual([b1.open, b1.agingBasis, b1.ageDays, b1.bucket], ["700.00", "DUE_DATE", 19, "0-30"]);
    const b2 = r.items.find((i) => i.id === id.b2)!;
    assert.deepEqual([b2.agingBasis, b2.ageDays, b2.bucket], ["BILL_DATE", 90, "61-90"]);
    assert.equal(r.items.find((i) => i.id === id.b8)!.notYetDue, true);
    assert.equal(r.items.find((i) => i.id === id.b3), undefined, "a paid bill is not open");
    assert.ok(r.items.find((i) => i.id === id.b9), "a bill voided after the day was still open on the day");
  });

  it("aging at 31 Mar counts the March payment and the March bill and drops the bill voided on 10 Mar", async () => {
    const r = await svc.aging(tA, owner, { asOf: "2027-03-31", currency: "EGP" }, NOW);
    assert.equal(r.totalOpen, "1156.86");
    assert.equal(r.rows, 5);
    assert.equal(r.items.find((i) => i.id === id.b1)!.open, "500.00");
    assert.equal(r.items.find((i) => i.id === id.b9), undefined);
  });

  it("currencies are never added: AED has its own 500.00 and the EGP total ignores it", async () => {
    const aed = await svc.aging(tA, owner, { asOf: "2027-02-28", currency: "AED" }, NOW);
    assert.equal(aed.totalOpen, "500.00");
    assert.equal(aed.rows, 1);
    const egp = await svc.aging(tA, owner, { asOf: "2027-02-28", currency: "EGP" }, NOW);
    assert.ok(!egp.items.some((i) => i.currency !== "EGP"));
  });

  it("branch scope: a branch manager sees only their branch, a missing and a hidden bill look the same, and cannot write to another branch", async () => {
    const own = await svc.list(tA, bm1, {});
    assert.ok(own.items.length > 0 && own.items.every((i) => i.clinicId === c1));
    assert.ok(!own.items.some((i) => i.id === id.b3));
    assert.equal((await refused(svc.getOne(tA, bm1, id.b3))).status, 404);
    assert.equal((await refused(pay(bm1, id.b3, "1.00", "2027-02-21"))).status, 404);
    assert.equal((await refused(bill(bm1, c2, "Hidden", "H-1", "1.00", "2027-02-01"))).status, 403);
    assert.equal((await svc.list(tA, bm1, { clinicId: c2 })).items.length, 0);
    assert.equal((await svc.list(tA, bmNone, {})).items.length, 0);
    const aging = await svc.aging(tA, bm1, { asOf: "2027-02-28", currency: "EGP" }, NOW);
    assert.equal(aging.totalOpen, "1305.75", "every open bill is in c1 apart from the fully paid c2 bill");
  });

  it("roles: supervisors read but cannot write; reception cannot read", async () => {
    assert.ok((await svc.list(tA, supervisor, {})).items.length > 0);
    assert.equal((await refused(bill(supervisor, c1, "Sup", "S-1", "1.00", "2027-02-01"))).status, 403);
    assert.equal((await refused(pay(supervisor, id.b2, "1.00", "2027-02-21"))).status, 403);
    assert.equal((await refused(svc.voidBill(tA, supervisor, id.b2, { reasonCode: "OTHER" }))).status, 403);
    assert.equal((await refused(svc.list(tA, reception, {}))).status, 403);
    assert.equal((await refused(svc.aging(tA, reception, {}))).status, 403);
    const b = await bill(finance, c1, "Fin Co", "FN-1", "9.00", "2027-02-01", { currency: "USD" });
    assert.equal(b.status, "OPEN");
  });

  it("another organisation sees none of it and cannot pay or void it", async () => {
    const list = await svc.list(tB, ownerB, {});
    assert.ok(!list.items.some((i) => Object.values(id).includes(i.id)));
    assert.equal((await refused(svc.getOne(tB, ownerB, id.b2))).status, 404);
    assert.equal((await refused(pay(ownerB, id.b2, "1.00", "2027-02-21"))).status, 404);
    assert.equal((await refused(svc.voidBill(tB, ownerB, id.b2, { reasonCode: "OTHER" }))).status, 404);
    assert.equal((await svc.aging(tB, ownerB, { asOf: "2027-02-28", currency: "EGP" }, NOW)).totalOpen, "5.00", "only its own 5.00 bill");
    assert.equal((await svc.getOne(tA, owner, id.b2)).status, "OPEN");
  });

  it("list pages by keyset without gaps or repeats, and filters by status, currency and supplier", async () => {
    const all: string[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 40; i += 1) {
      const page = await svc.list(tA, owner, { limit: "3", ...(cursor ? { cursor } : {}) });
      all.push(...page.items.map((x) => x.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    assert.equal(new Set(all).size, all.length, "no repeats");
    assert.equal(all.length, await prisma.supplierBill.count({ where: { tenantId: tA } }), "no gaps");
    assert.deepEqual((await svc.list(tA, owner, { status: "VOID" })).items.map((x) => x.id).sort(), [id.b4, id.b9].sort());
    assert.deepEqual((await svc.list(tA, owner, { currency: "AED" })).items.map((x) => x.id), [id.b5]);
    assert.deepEqual((await svc.list(tA, owner, { supplier: "  NILE  " })).items.map((x) => x.id), [id.b3]);
    assert.equal((await refused(svc.list(tA, owner, { status: "NOPE" }))).code, "STATUS_INVALID");
    assert.equal((await refused(svc.list(tA, owner, { limit: "0" }))).code, "LIMIT_INVALID");
  });

  it("every change leaves an audit row with no free text", async () => {
    const rows = await prisma.auditLog.findMany({ where: { tenantId: tA, resource: "SupplierBill", resourceId: id.b1 }, orderBy: { createdAt: "asc" } });
    assert.deepEqual(rows.map((r) => r.action), ["SUPPLIER_BILL_CREATE", "SUPPLIER_BILL_PAYMENT", "SUPPLIER_BILL_PAYMENT"]);
    const meta = rows[1].metadata as { amountMinor: number; paidMinorAfter: number; statusAfter: string };
    assert.deepEqual([meta.amountMinor, meta.paidMinorAfter, meta.statusAfter], [30000, 30000, "PARTLY_PAID"]);
    const voided = await prisma.auditLog.findFirst({ where: { tenantId: tA, resourceId: id.b4, action: "SUPPLIER_BILL_VOID" } });
    assert.equal((voided?.metadata as { reasonCode?: string } | null)?.reasonCode, "ENTERED_IN_ERROR");
    assert.ok(!JSON.stringify(rows.map((r) => r.metadata)).includes("Al Nour"), "supplier names stay out of the audit trail");
  });

  it("the database refuses what the application never does: overpaid, void with payments, zero payment, bad status", async () => {
    const fails = async (sql: string) => {
      try {
        await prisma.$executeRawUnsafe(sql);
      } catch {
        return true;
      }
      return false;
    };
    assert.ok(await fails(`UPDATE "SupplierBill" SET "paidAmount" = 1000.01 WHERE id = '${id.b1}'`), "paid above total");
    assert.ok(await fails(`UPDATE "SupplierBill" SET "paidAmount" = -1 WHERE id = '${id.b2}'`), "negative paid");
    assert.ok(await fails(`UPDATE "SupplierBill" SET "status" = 'VOID' WHERE id = '${id.b1}'`), "void with payments");
    assert.ok(await fails(`UPDATE "SupplierBill" SET "status" = 'WHATEVER' WHERE id = '${id.b2}'`), "unknown status");
    assert.ok(await fails(`UPDATE "SupplierBill" SET "totalAmount" = 0 WHERE id = '${id.b2}'`), "zero total");
    assert.ok(await fails(`UPDATE "SupplierBill" SET "dueDate" = '2000-01-01' WHERE id = '${id.b2}'`), "due before bill");
    assert.ok(await fails(`INSERT INTO "SupplierBillPayment" (id, "tenantId", "clinicId", "billId", amount, currency, "paidAt", method) VALUES ('w521-zero', '${tA}', '${c1}', '${id.b2}', 0, 'EGP', now(), 'CASH')`), "zero payment");
    assert.equal((await svc.getOne(tA, owner, id.b1)).paid, "500.00");
  });

});
