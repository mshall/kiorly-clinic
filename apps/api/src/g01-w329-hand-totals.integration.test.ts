/**
 * G01 S15 "independent hand totals agree with ledger, dashboard and doctor statement" (real Postgres 18, real services, synthetic organisation).
 * Worked out on paper before the implementation, in cents. Doctor on a 40 % rule. Two visits billed 500.00 each:
 *   visit 1 paid cash 300.50 + card 100.25 = 400.75 (99.25 still outstanding); visit 2 paid card 500.00
 *   collected 400.75 + 500.00 = 900.75, outstanding 99.25, billed 900.75 + 99.25 = 1000.00, refunded 0
 *   doctor share 40 % of 900.75 = 360.30; clinic keeps 540.45
 *   then a partial refund of 50.00 on visit 1: collected net 850.75, refunded 50.00, doctor share 40 % of 850.75 = 340.30
 * The same numbers must come out of the revenue ledger (SUM of POSTED), the owner dashboard (moneyPosition), the doctor statement and the
 * invoice/ledger reconcile; any disagreement is a failure, never netted off. Lives at the source root because it crosses contexts on purpose (like the K1 day test).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { PatientMoneyService } from "./billing/patient-money.service";
import { SplitPaymentService } from "./billing/split-payment.service";
import { postRevenue } from "./compliance/post-revenue";
import { moneyPosition } from "./dashboard/money-position";
import { InvoicesService } from "./invoices/invoices.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";
import { InvoiceLedgerReconcileService } from "./revenue-share/g01-w329-invoice-ledger-reconcile.service";
import { RevenueShareService } from "./revenue-share/revenue-share.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const invoices = new InvoicesService(svc, {} as never);
const split = new SplitPaymentService(svc);
const money = new PatientMoneyService(svc);
const share = new RevenueShareService(svc);
const recon = new InvoiceLedgerReconcileService(svc, share);
const stamp = Date.now();
const cents = (n: number) => Math.round(n * 100);

describe("G01 hand totals agree across ledger, dashboard, doctor statement and reconcile", () => {
  let tenantId = "", clinicId = "", patientId = "";
  let desk: JwtUser, owner: JwtUser, doctor: JwtUser;
  let enc1 = "", inv1 = "", inv2 = "";
  const range = () => ({ from: new Date(Date.now() - 86_400_000), to: new Date(Date.now() + 86_400_000) });
  const ledgerPosted = async () => cents(Number((await prisma.revenueEntry.aggregate({ where: { tenantId, status: RevenueStatus.POSTED }, _sum: { netAmount: true } }))._sum.netAmount ?? 0));

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `W329 hand ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "W329 hand Branch", nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w329t", timezone: base.timezone, phone: base.phone, email: `w329.hand.${stamp}@example.com`, licenseNumber: `W329T-${stamp}`, defaultCurrency: base.defaultCurrency } as never })).id;
    const mk = async (role: UserRole, t: string) => {
      const u = await prisma.user.create({ data: { tenantId, email: `w329.hand.${t}.${stamp}@example.com`, passwordHash: "x", displayName: `Dr ${t}`, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
    };
    desk = await mk(UserRole.RECEPTIONIST, "desk");
    owner = await mk(UserRole.GROUP_ADMIN, "owner");
    doctor = await mk(UserRole.PHYSICIAN, "dr");
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W329T-${stamp}`, firstNameEn: "Hand", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055532905" } })).id;
    await share.createRule(tenantId, owner, { clinicianId: doctor.userId, ruleType: "PERCENT", percent: 40 });
    const visit = async (lines: [string, number][], allocations: { method: string; amount: number }[]) => {
      const encounterId = (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 500, visitFeeCurrency: "EGP" } as never })).id;
      await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId, patientId, category: "VISIT_FEE", description: "Visit fee balance due", grossAmount: 500, taxAmount: 0, netAmount: 500, currency: "EGP", status: RevenueStatus.RECEIVABLE }));
      const inv = await invoices.create(tenantId, { encounterId, lines: lines.map(([purpose, amountPaid]) => ({ purpose, amountPaid })) } as never, desk);
      await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: allocations as never });
      return { encounterId, invoiceId: inv.id };
    };
    const v1 = await visit([["CONS", 300], ["LAB", 200]], [{ method: "CASH", amount: 300.5 }, { method: "CARD", amount: 100.25 }]);
    enc1 = v1.encounterId; inv1 = v1.invoiceId;
    inv2 = (await visit([["FULL", 500]], [{ method: "CARD", amount: 500 }])).invoiceId;
  });
  after(async () => {
    await prisma.doctorStatement.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const statement = async () => (await share.statements(tenantId, owner)).statements.find((s) => s.clinicianId === doctor.userId)!;

  it("collected 900.75, outstanding 99.25, billed 1000.00: ledger, dashboard, statement and reconcile say the same", async () => {
    assert.equal(await ledgerPosted(), 90075);
    const pos = await moneyPosition(svc, tenantId, range());
    assert.deepEqual([pos.billed, pos.collected, pos.outstanding, pos.refunded, pos.balanced], [1000, 900.75, 99.25, 0, true]);
    const s = await statement();
    assert.deepEqual([cents(s.totals.collectedNet), cents(s.totals.doctorShare), cents(s.totals.clinicShare)], [90075, 36030, 54045]);
    const r = await recon.reconcilePeriod(tenantId, owner);
    assert.deepEqual(r.totalsMinor, { statement: 90075, invoice: 90075, ledger: 90075 });
    assert.equal(r.reconciled, true);
    const a = await recon.reconcileInvoice(tenantId, owner, inv1);
    const b = await recon.reconcileInvoice(tenantId, owner, inv2);
    assert.equal(a.collection.collectedMinor + b.collection.collectedMinor, 90075, "the two invoices collected 900.75");
    assert.equal(a.collection.outstandingMinor + b.collection.outstandingMinor, 9925, "and 99.25 is outstanding");
  });

  it("after a partial refund of 50.00 every source agrees on collected net 850.75 and refunded 50.00; the doctor share follows (340.30)", async () => {
    const pay = await prisma.billingPayment.findFirstOrThrow({ where: { tenantId, patientId, allocations: { some: {} }, createdAt: { gte: new Date(Date.now() - 3_600_000) } }, orderBy: { createdAt: "asc" } });
    await money.createRefund(tenantId, owner, { paymentId: pay.id, amount: 50, reason: "W329 synthetic partial refund" } as never);
    assert.equal(await ledgerPosted(), 85075);
    const pos = await moneyPosition(svc, tenantId, range());
    assert.deepEqual([pos.collected, pos.refunded, pos.netCollected], [900.75, 50, 850.75]);
    const s = await statement();
    assert.deepEqual([cents(s.totals.collectedNet), cents(s.totals.doctorShare)], [85075, 34030]);
    const r = await recon.reconcilePeriod(tenantId, owner);
    assert.deepEqual(r.totalsMinor, { statement: 85075, invoice: 85075, ledger: 85075 });
    assert.equal(r.reconciled, true, "the refund entry is linked too, so all three sources still agree");
    const a = await recon.reconcileInvoice(tenantId, owner, inv1);
    assert.equal(a.collection.collectedMinor, 40075 - 5000, "invoice 1 collected 350.75 after the refund");
    void enc1;
  });
});
