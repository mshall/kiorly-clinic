/**
 * G01 S05-R024 (invoice-linked partial payment) end to end on real Postgres 18, through the REAL services (invoice create, split payment, refund):
 * the reference rows appear without anybody calling sync, and a failing link never blocks money.
 *
 * Hand-calculated (cents): invoice CONS 300.00 + LAB 200.00 = 500.00; the visit fee is a 500.00 balance due.
 *   split payment cash 300.50 + card 100.25 = 400.75 -> two collected ledger entries
 *     300.50 over 300/200: 30050 x 300/500 = 18030, 30050 x 200/500 = 12020
 *     100.25 over 300/200: 10025 x 300/500 = 6015,  10025 x 200/500 = 4010
 *     line collected: CONS 24045 (240.45), LAB 16030 (160.30), total 40075 = 400.75
 *     line outstanding: CONS 30000-24045 = 5955, LAB 20000-16030 = 3970, total 9925 = 99.25 (the K1 figure)
 *   refund 50.00 -> entry -50.00 -> -3000 / -2000: CONS 21045, LAB 14030, total 35075 = 350.75
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { BillingService } from "../billing/billing.service";
import { PatientMoneyService } from "../billing/patient-money.service";
import { SplitPaymentService } from "../billing/split-payment.service";
import { postRevenue } from "../compliance/post-revenue";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { syncInvoiceLedgerLinksAfterCommit } from "./g01-w329-invoice-ledger-link";
import { InvoicesService } from "./invoices.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const invoices = new InvoicesService(svc, {} as never);
const split = new SplitPaymentService(svc);
const billing = new BillingService(svc);
const money = new PatientMoneyService(svc);
const stamp = Date.now();

const lineSums = async (tenantId: string, invoiceId: string) => {
  const rows = await prisma.invoiceLineLedgerLink.findMany({ where: { tenantId, invoiceId }, include: { invoiceLine: { select: { purpose: true } } } });
  const m: Record<string, number> = {};
  for (const r of rows) m[r.invoiceLine.purpose] = (m[r.invoiceLine.purpose] ?? 0) + Math.round(Number(r.allocatedAmount) * 100);
  return m;
};

describe("G01 invoice to ledger reference is written by the real money flows", () => {
  let tenantId = "", clinicId = "", patientId = "", encounterId = "";
  let desk: JwtUser, owner: JwtUser;
  const newEncounter = async () => (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: desk.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 500, visitFeeCurrency: "EGP" } as never })).id;
  const balanceDue = (enc: string, amount: number) => prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId: enc, patientId, category: "VISIT_FEE", description: "Visit fee balance due", grossAmount: amount, taxAmount: 0, netAmount: amount, currency: "EGP", status: RevenueStatus.RECEIVABLE }));

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `W329 hooks ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "W329 hooks Branch", nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w329h", timezone: base.timezone, phone: base.phone, email: `w329.hooks.${stamp}@example.com`, licenseNumber: `W329H-${stamp}`, defaultCurrency: base.defaultCurrency } as never })).id;
    const mk = async (role: UserRole, t: string) => {
      const u = await prisma.user.create({ data: { tenantId, email: `w329.hooks.${t}.${stamp}@example.com`, passwordHash: "x", displayName: t, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
    };
    desk = await mk(UserRole.RECEPTIONIST, "desk");
    owner = await mk(UserRole.GROUP_ADMIN, "owner");
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W329H-${stamp}`, firstNameEn: "Hook", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055532902" } })).id;
  });
  after(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  let inv: Awaited<ReturnType<InvoicesService["create"]>>;

  it("invoice first, then a split payment of 400.75: the reference rows exist with no explicit sync, and 99.25 stays outstanding by line", async () => {
    encounterId = await newEncounter();
    await balanceDue(encounterId, 500);
    inv = await invoices.create(tenantId, { encounterId, lines: [{ purpose: "CONS", amountPaid: 300 }, { purpose: "LAB", amountPaid: 200 }] } as never, desk);
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId } }), 0, "nothing is collected yet, so nothing to link");
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CASH", amount: 300.5 }, { method: "CARD", amount: 100.25 }] as never }, `w329-${stamp}`);
    const got = await lineSums(tenantId, inv.id);
    assert.deepEqual(got, { CONS: 24045, LAB: 16030 });
    assert.equal(got.CONS! + got.LAB!, 40075, "400.75");
    assert.deepEqual([30000 - got.CONS!, 20000 - got.LAB!], [5955, 3970], "outstanding by line");
    assert.equal(30000 + 20000 - 40075, 9925, "99.25 outstanding, the K1 figure");
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId } }), 4, "2 entries x 2 lines");
  });

  it("a replay of the same payment posts nothing and appends no reference row", async () => {
    const before = await prisma.invoiceLineLedgerLink.count({ where: { tenantId } });
    const replay = await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CASH", amount: 300.5 }, { method: "CARD", amount: 100.25 }] as never }, `w329-${stamp}`);
    assert.equal((replay as { idempotentReplay?: boolean }).idempotentReplay, true);
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId } }), before);
  });

  it("recording an invoice payment through billing posts no revenue and appends no reference (the printout stays a printout)", async () => {
    const entries = await prisma.revenueEntry.count({ where: { tenantId } });
    const links = await prisma.invoiceLineLedgerLink.count({ where: { tenantId } });
    await billing.recordPayment(tenantId, desk, { clinicId, patientId, invoiceId: inv.id, allocations: [{ method: "CASH" as never, amount: 10 }] });
    assert.equal(await prisma.revenueEntry.count({ where: { tenantId } }), entries);
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId } }), links);
  });

  it("a completed refund of 50.00 is linked through the refund flow: -30.00 / -20.00, totals 350.75", async () => {
    const pay = await prisma.billingPayment.findFirstOrThrow({ where: { tenantId, patientId, allocations: { some: {} } }, orderBy: { createdAt: "asc" } });
    const refund = await money.createRefund(tenantId, owner, { paymentId: pay.id, amount: 50, reason: "W329 synthetic refund" } as never);
    assert.equal((refund as { status: string }).status, "COMPLETED");
    const got = await lineSums(tenantId, inv.id);
    assert.deepEqual(got, { CONS: 21045, LAB: 14030 });
    assert.equal(got.CONS! + got.LAB!, 35075);
  });

  it("an invoice created AFTER the money is linked at creation: 1.00 collected over 0.40 + 0.60 gives 40 / 60 cents", async () => {
    const enc = await newEncounter();
    await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId: enc, patientId, category: "VISIT_FEE", grossAmount: 1, taxAmount: 0, netAmount: 1, currency: "EGP" }));
    const i2 = await invoices.create(tenantId, { encounterId: enc, lines: [{ purpose: "A", amountPaid: 0.4 }, { purpose: "B", amountPaid: 0.6 }] } as never, desk);
    assert.deepEqual(await lineSums(tenantId, i2.id), { A: 40, B: 60 });
  });

  it("a failing link never blocks or undoes money: the helper swallows the error, and the payment path has already committed", async () => {
    const broken = { $transaction: async () => { throw new Error("link store down"); } } as unknown as PrismaService;
    await assert.doesNotReject(() => syncInvoiceLedgerLinksAfterCommit(broken, tenantId, { encounterId }, desk.userId));
    const payments = await prisma.billingPayment.count({ where: { tenantId } });
    assert.ok(payments >= 2);
  });

  it("another organisation's payment never creates references in this organisation", async () => {
    const other = await prisma.tenant.create({ data: { name: `W329 other ${stamp}`, deploymentCell: (await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).deploymentCell, marketId: (await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).marketId } });
    const before = await prisma.invoiceLineLedgerLink.count({ where: { tenantId } });
    await syncInvoiceLedgerLinksAfterCommit(svc, other.id, { encounterId }, null);
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId } }), before);
    assert.equal(await prisma.invoiceLineLedgerLink.count({ where: { tenantId: other.id } }), 0);
    await prisma.tenant.delete({ where: { id: other.id } });
  });
});
