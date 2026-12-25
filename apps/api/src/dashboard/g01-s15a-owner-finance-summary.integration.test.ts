/**
 * G01 S15 (rows R001-R013, R014-R017, R020, R021, R023): the owner finance summary on REAL Postgres rows, with figures computed by hand from the fixtures below.
 *
 * Fixture (tenant A, EGP, February 2027; every number is a hand total, never read back from the code under test):
 *   branch c1 ledger : collected 400.75 + 500 + 1.11 (last millisecond of the 28th) = 901.86, outstanding 99.25, refunded 100, billed 1001.11,
 *                      a rejected transfer (250), an AED row (77), a VOID row (66), a January row, a January RECEIVABLE of 30 and a March RECEIVABLE of 10
 *   branch c2 ledger : collected 200, outstanding 50
 *   expenses         : c1 approved 120.50 + 79.50 = 200 (pending 40, rejected 10, AED 5, January 33 not counted), c2 approved 25
 *   cash movements   : c1 in 500 + 400.75, out 100 (net 800.75); before February in 300, out 50 (opening 250, closing 1050.75); AED in 77 not mixed; c2 in 200
 *   practitioner dues: approved and unpaid statements 300.50 + 200 = 500.50 (draft, paid, zero and AED statements not counted); another organisation has its own
 *   instalments     : c1 overdue 100 + 50.25, expected (today .. 30 days) 200 + 300, later 999 and paid 77 not counted; c2 overdue 40; an AED one not mixed
 *   mismatches c1   : two payments whose allocations differ from what they should be + one rejected transfer = 3
 *   discounts c1    : 2 x 100.00 at 10% = 20.00, 33.33 at 15% = 5.00 (a discounted line without a unit price is listed apart)
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ExpenseStatus, PaymentMethod, Prisma, RevenueStatus, TransferVerificationStatus, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { DashboardService } from "./dashboard.service";
import { OwnerFinanceSummaryController } from "./g01-s15a-owner-finance-summary.controller";
import type { Figure } from "./g01-s15a-owner-finance-summary.core";
import { InvoiceLedgerReconcileService } from "../revenue-share/g01-s15a-reconcile.contract";
import { RevenueShareService } from "../revenue-share/revenue-share.service";
import { SupplierPayablesService } from "../supplier-payables/g01-w521-supplier-payables.contract";
import { PractitionerDuesAccruedService } from "../revenue-share/g01-w521-practitioner-dues-accrued.contract";
import { OwnerFinanceSummaryService, type OwnerFinanceSummary } from "./g01-s15a-owner-finance-summary.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const shareSvc = new RevenueShareService(ps);
const svc = new OwnerFinanceSummaryService(ps, new InvoiceLedgerReconcileService(ps, shareSvc), new SupplierPayablesService(ps), new PractitionerDuesAccruedService(ps, shareSvc));
const dash = new DashboardService(ps, { ensureForRange: async () => undefined } as never);
const controller = new OwnerFinanceSummaryController(svc);

const statusOf = (e: unknown): number => (e as { getStatus?: () => number; status?: number }).getStatus?.() ?? (e as { status?: number }).status ?? 0;
const rejectedWith = (status: number) => (e: unknown) => statusOf(e) === status;

const RANGE = { from: "2027-02-01", to: "2027-02-28" } as const;
const NOW = new Date("2027-02-20T09:00:00.000Z");
const fig = (r: OwnerFinanceSummary, key: string): Figure => {
  const f = r.figures.find((x) => x.key === key);
  assert.ok(f, `figure ${key} is present`);
  return f;
};
const money = (r: OwnerFinanceSummary, key: string) => {
  const f = fig(r, key);
  assert.equal(f.status, "AVAILABLE", `${key} is available`);
  return f.value;
};

describe("G01 S15 owner finance summary (real ledger, expense, cash, statement, instalment, payment and invoice rows)", () => {
  const stamp = `${Date.now()}`.slice(-9);
  let tenantA = "";
  let tenantB = "";
  let c1 = "";
  let c2 = "";
  let c3 = "";
  let zone = "UTC";
  let owner: JwtUser;
  let bmA: JwtUser;
  let bmNone: JwtUser;
  let reception: JwtUser;

  const mkUser = async (tenantId: string, tag: string, role: UserRole): Promise<JwtUser> => {
    const row = await prisma.user.create({ data: { tenantId, email: `w419.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `W419 ${tag}`, role } });
    return { userId: row.id, tenantId, email: row.email, role, additionalRoles: [], isTenantOwner: false } as JwtUser;
  };
  const mkRev = (tenantId: string, clinicId: string, tag: string, d: { net: number; at: Date | string; currency?: string; status?: RevenueStatus; rejected?: boolean }) =>
    prisma.revenueEntry.create({
      data: {
        tenantId, clinicId, category: "VISIT", description: `w419 ${tag}`, grossAmount: d.net, taxAmount: 0, netAmount: d.net, currency: d.currency ?? "EGP",
        postedAt: new Date(d.at), status: d.status ?? RevenueStatus.POSTED,
        transferVerificationStatus: d.rejected ? TransferVerificationStatus.REJECTED : TransferVerificationStatus.NOT_APPLICABLE,
      },
    });
  const mkExpense = (tenantId: string, clinicId: string, amount: number, at: string, extra: { status?: ExpenseStatus; currency?: string } = {}) =>
    prisma.expense.create({ data: { tenantId, clinicId, category: "SUPPLIES", amount, currency: extra.currency ?? "EGP", incurredAt: new Date(at), status: extra.status ?? ExpenseStatus.APPROVED } });
  const mkCash = (tenantId: string, clinicId: string, direction: "IN" | "OUT", amount: number, at: string, currency = "EGP") =>
    prisma.cashMovement.create({ data: { tenantId, clinicId, direction, method: PaymentMethod.CASH, amount, currency, sourceType: "PAYMENT", sourceId: `w419-${stamp}-${Math.random()}`, createdAt: new Date(at) } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    zone = base.timezone ?? "Africa/Cairo";
    const mkTenant = async (tag: string) =>
      (await prisma.tenant.create({ data: { name: `W419 summary ${tag} ${stamp}`, nameAr: "ملخص", deploymentCell: base.tenant.deploymentCell, marketId: market.id, baseCurrency: "EGP" } })).id;
    tenantA = await mkTenant("A");
    tenantB = await mkTenant("B");
    const mkClinic = async (tenantId: string, tag: string) =>
      (
        await prisma.clinic.create({
          data: {
            tenantId, nameEn: `W419 clinic ${tag} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع",
            locationUrl: "https://maps.example/w419", timezone: zone, phone: base.phone, email: `w419.${tag}.${stamp}@example.com`, licenseNumber: `W419-${tag}-${stamp}`, defaultCurrency: "EGP",
          },
        })
      ).id;
    c1 = await mkClinic(tenantA, "c1");
    c2 = await mkClinic(tenantA, "c2");
    c3 = await mkClinic(tenantB, "c3");
    owner = await mkUser(tenantA, "owner", UserRole.GROUP_ADMIN);
    bmA = await mkUser(tenantA, "bm-a", UserRole.BRANCH_MANAGER);
    bmNone = await mkUser(tenantA, "bm-none", UserRole.BRANCH_MANAGER);
    reception = await mkUser(tenantA, "reception", UserRole.RECEPTIONIST);
    const doctor = await mkUser(tenantA, "doctor", UserRole.PHYSICIAN);
    await prisma.clinicAdminScope.create({ data: { tenantId: tenantA, userId: bmA.userId, clinicId: c1 } });

    // Ledger.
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
    await mkRev(tenantA, c1, "a10", { net: 30, at: "2027-01-05T10:00:00.000Z", status: RevenueStatus.RECEIVABLE });
    await mkRev(tenantA, c1, "a11", { net: 10, at: "2027-03-05T10:00:00.000Z", status: RevenueStatus.RECEIVABLE });
    await mkRev(tenantA, c2, "b1", { net: 200, at: "2027-02-10T10:00:00.000Z" });
    await mkRev(tenantA, c2, "b2", { net: 50, at: "2027-02-11T10:00:00.000Z", status: RevenueStatus.RECEIVABLE });
    await mkRev(tenantB, c3, "other", { net: 999, at: "2027-02-10T10:00:00.000Z" });
    await mkRev(tenantB, c3, "other-void", { net: 5, at: "2027-02-10T10:00:00.000Z", status: RevenueStatus.VOID });

    // Expenses.
    await mkExpense(tenantA, c1, 120.5, "2027-02-05T10:00:00.000Z");
    await mkExpense(tenantA, c1, 79.5, "2027-02-06T10:00:00.000Z");
    await mkExpense(tenantA, c1, 40, "2027-02-07T10:00:00.000Z", { status: ExpenseStatus.PENDING });
    await mkExpense(tenantA, c1, 10, "2027-02-08T10:00:00.000Z", { status: ExpenseStatus.REJECTED });
    await mkExpense(tenantA, c1, 5, "2027-02-09T10:00:00.000Z", { currency: "AED" });
    await mkExpense(tenantA, c1, 33, "2027-01-20T10:00:00.000Z");
    await mkExpense(tenantA, c2, 25, "2027-02-05T10:00:00.000Z");
    await mkExpense(tenantB, c3, 77, "2027-02-05T10:00:00.000Z");

    // Cash movements.
    await mkCash(tenantA, c1, "IN", 500, "2027-02-10T10:00:00.000Z");
    await mkCash(tenantA, c1, "IN", 400.75, "2027-02-11T10:00:00.000Z");
    await mkCash(tenantA, c1, "OUT", 100, "2027-02-13T10:00:00.000Z");
    await mkCash(tenantA, c1, "IN", 300, "2027-01-10T10:00:00.000Z");
    await mkCash(tenantA, c1, "OUT", 50, "2027-01-12T10:00:00.000Z");
    await mkCash(tenantA, c1, "IN", 77, "2027-02-15T10:00:00.000Z", "AED");
    await mkCash(tenantA, c2, "IN", 200, "2027-02-10T10:00:00.000Z");
    await mkCash(tenantB, c3, "IN", 5000, "2027-02-10T10:00:00.000Z");

    // Practitioner statements.
    const stmt = (tenantId: string, clinicianId: string, periodKey: string, status: string, netPayable: number, currency = "EGP") =>
      prisma.doctorStatement.create({ data: { tenantId, clinicianId, periodKey, currency, status, totalsJson: { netPayable } } });
    await stmt(tenantA, `w419-doc1-${stamp}`, "2027-01", "APPROVED", 300.5);
    await stmt(tenantA, `w419-doc2-${stamp}`, "2027-01", "APPROVED", 200);
    await stmt(tenantA, `w419-doc3-${stamp}`, "2027-01", "APPROVED", 0);
    await stmt(tenantA, `w419-doc4-${stamp}`, "2027-01", "PAID", 0);
    await stmt(tenantA, `w419-doc5-${stamp}`, "2027-02", "DRAFT", 77);
    await stmt(tenantA, `w419-doc6-${stamp}`, "2027-01", "APPROVED", 55, "AED");
    await stmt(tenantB, `w419-docb-${stamp}`, "2027-01", "APPROVED", 999);

    // Instalments.
    const patientA = await prisma.patient.create({ data: { tenantId: tenantA, mrn: `W419-A-${stamp}`, firstNameEn: "Sum", lastNameEn: "Mary", gender: "UNKNOWN", phone: "+201055519001" } });
    const mkOp = (clinicId: string, feeCurrency: string) =>
      prisma.operation.create({ data: { tenantId: tenantA, clinicId, patientId: patientA.id, clinicianId: doctor.userId, operationDate: new Date("2027-01-01"), totalCost: new Prisma.Decimal("5000"), feeCurrency } });
    const op1 = await mkOp(c1, "EGP");
    const opAed = await mkOp(c1, "AED");
    const op2 = await mkOp(c2, "EGP");
    const inst = (operationId: string, dueOn: string, amount: number, paid = false) =>
      prisma.operationInstallment.create({ data: { tenantId: tenantA, operationId, dueOn: new Date(dueOn), amount, ...(paid ? { paidAt: new Date("2027-02-01") } : {}) } });
    await inst(op1.id, "2027-02-10", 100);
    await inst(op1.id, "2027-01-01", 50.25);
    await inst(op1.id, "2027-02-20", 200);
    await inst(op1.id, "2027-03-10", 300);
    await inst(op1.id, "2027-04-30", 999);
    await inst(op1.id, "2027-02-01", 77, true);
    await inst(opAed.id, "2027-02-01", 11);
    await inst(op2.id, "2027-02-15", 40);

    // Payments and their allocations (two mismatches, one overpayment that is consistent, one that is not).
    const pay = async (total: number, allocated: number, at: string, applied?: number) => {
      const p = await prisma.billingPayment.create({
        data: { tenantId: tenantA, clinicId: c1, patientId: patientA.id, totalAmount: total, currency: "EGP", createdAt: new Date(at), allocations: { create: [{ method: PaymentMethod.CASH, amount: allocated }] } },
      });
      if (applied !== undefined) {
        await prisma.billingOverpayment.create({
          data: { tenantId: tenantA, clinicId: c1, patientId: patientA.id, paymentId: p.id, currency: "EGP", policy: "CREDIT_ON_ACCOUNT", receivedAmount: total, appliedAmount: applied, excessAmount: total - applied, owner: "w419" },
        });
      }
    };
    await pay(100, 100, "2027-02-10T10:00:00.000Z");
    await pay(100, 60, "2027-02-11T10:00:00.000Z");
    await pay(100, 70, "2027-02-12T10:00:00.000Z", 70);
    await pay(100, 60, "2027-02-13T10:00:00.000Z", 70);

    // Invoice with discounted lines (and one discounted line with no unit price, one January invoice).
    const inv = (invoiceNumber: string, issueDate: string, lines: Prisma.InvoiceLineCreateWithoutInvoiceInput[]) =>
      prisma.invoice.create({
        data: {
          tenantId: tenantA, clinicId: c1, patientId: patientA.id, invoiceNumber, issueDate: new Date(issueDate), currency: "EGP", backgroundColor: "white", sectionsSnapshot: [],
          patientName: "Sum Mary", clinicNameEn: "W419", clinicNameAr: "ع", clinicAddressEn: "A", clinicAddressAr: "ع", clinicPhone: "1", clinicEmail: "a@example.com", clinicLicenseNumber: "L-1",
          lines: { create: lines },
        },
      });
    await inv(`W419-${stamp}-1`, "2027-02-12T10:00:00.000Z", [
      { purpose: "a", amountPaid: 180, quantity: 2, unitPrice: 100, discountPercent: 10, discountNeedsApproval: true },
      { purpose: "b", amountPaid: 28.33, quantity: 1, unitPrice: 33.33, discountPercent: 15 },
      { purpose: "c", amountPaid: 80, quantity: 1, unitPrice: null, discountPercent: 20 },
      { purpose: "d", amountPaid: 50, quantity: 1, unitPrice: 50, discountPercent: 0 },
    ]);
    await inv(`W419-${stamp}-2`, "2027-01-12T10:00:00.000Z", [{ purpose: "e", amountPaid: 90, quantity: 1, unitPrice: 100, discountPercent: 10 }]);
  });

  after(async () => {
    for (const t of [tenantA, tenantB]) {
      await prisma.billingOverpayment.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.cashMovement.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.doctorStatement.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
    }
    await prisma.clinicAdminScope.deleteMany({ where: { tenantId: tenantA } }).catch(() => undefined);
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("hand totals, organisation view: every figure equals the number computed by hand from the fixtures", async () => {
    const r = await svc.summary(tenantA, owner, { ...RANGE }, NOW);
    assert.equal(r.currency, "EGP");
    assert.equal(r.scope, "ORGANISATION");
    assert.equal(money(r, "sales"), 1251.11);
    assert.equal(money(r, "collections"), 1101.86);
    assert.deepEqual(fig(r, "collections").breakdown, { refunded: 100, netCollected: 1001.86 });
    assert.equal(money(r, "expenses"), 225);
    assert.equal(money(r, "netCashMovement"), 1000.75);
    assert.equal(money(r, "cashOpeningBalance"), 250);
    assert.equal(money(r, "cashClosingBalance"), 1250.75);
    assert.equal(money(r, "recordedResult"), 776.86);
    assert.equal(money(r, "patientReceivables"), 179.25);
    assert.equal(money(r, "practitionerDues"), 500.5);
    assert.equal(money(r, "overdueItems"), 190.25);
    assert.equal(money(r, "expectedReceipts"), 500);
    assert.equal(money(r, "voids"), 1);
    // The organisation view includes branch c2 only through the clinic filter, never another organisation.
    assert.equal(fig(r, "expectedReceipts").coverage.rows, 2);
    assert.equal(fig(r, "overdueItems").coverage.rows, 3);
  });

  it("hand totals, one branch: c1 only, mismatches and discounts and every exclusion are counted apart", async () => {
    const r = await svc.summary(tenantA, owner, { ...RANGE, clinicId: c1 }, NOW);
    assert.equal(r.scope, "BRANCH");
    assert.equal(r.clinicId, c1);
    assert.equal(money(r, "sales"), 1001.11);
    assert.equal(money(r, "collections"), 901.86);
    assert.equal(money(r, "expenses"), 200);
    assert.equal(money(r, "netCashMovement"), 800.75);
    assert.equal(money(r, "cashOpeningBalance"), 250);
    assert.equal(money(r, "cashClosingBalance"), 1050.75);
    assert.equal(money(r, "recordedResult"), 601.86);
    assert.equal(money(r, "patientReceivables"), 129.25, "February 99.25 + January 30; the March row and the other branch are not in it");
    assert.equal(money(r, "overdueItems"), 150.25);
    assert.equal(money(r, "expectedReceipts"), 500);
    assert.equal(money(r, "mismatches"), 3);
    assert.deepEqual(fig(r, "mismatches").breakdown, { paymentAllocationDifferences: 2, rejectedTransfers: 1 });
    assert.equal(money(r, "discounts"), 45);
    assert.deepEqual(fig(r, "discounts").breakdown, { linesNeedingApproval: 1 });
    assert.equal(fig(r, "discounts").coverage.rows, 3);
    assert.deepEqual(fig(r, "discounts").coverage.excluded, [{ reason: "discounted lines without a unit price (amount unknown)", rows: 0 }]);
    assert.equal(money(r, "voids"), 1);
    const exp = fig(r, "expenses").coverage.excluded;
    assert.deepEqual(exp.map((e) => [e.reason, e.rows]), [["pending approval", 1], ["rejected", 1], ["other currency (never added in)", 1]]);
    assert.equal(fig(r, "sales").coverage.rows, 6);
    assert.deepEqual(fig(r, "sales").coverage.excluded.map((e) => e.rows), [1, 1]);
    assert.equal(fig(r, "netCashMovement").coverage.excluded[0]!.rows, 1, "the AED movement is counted apart, never added in");
    assert.deepEqual(fig(r, "netCashMovement").breakdown, { in: 900.75, out: 100 });
  });

  it("the sales and collections figures are the same numbers the money-position endpoint returns for the same request", async () => {
    for (const q of [{ ...RANGE }, { ...RANGE, clinicId: c1 }, { ...RANGE, clinicId: c2 }, { ...RANGE, clinicId: c1, currency: "AED" }]) {
      const mp = await dash.moneyPosition(tenantA, owner, q, NOW);
      const r = await svc.summary(tenantA, owner, q, NOW);
      assert.equal(money(r, "sales"), mp.billed, JSON.stringify(q));
      assert.equal(money(r, "collections"), mp.collected, JSON.stringify(q));
      assert.equal(fig(r, "collections").breakdown!.refunded, mp.refunded);
    }
  });

  it("one currency per summary: AED figures are never mixed into EGP and EGP never into AED", async () => {
    const aed = await svc.summary(tenantA, owner, { ...RANGE, clinicId: c1, currency: "AED" }, NOW);
    assert.equal(aed.currency, "AED");
    assert.equal(money(aed, "sales"), 77);
    assert.equal(money(aed, "expenses"), 5);
    assert.equal(money(aed, "netCashMovement"), 77);
    assert.equal(money(aed, "overdueItems"), 11);
    assert.equal(money(aed, "expectedReceipts"), 0, "a tracked source with no row is a real zero, and its coverage says zero rows");
    assert.equal(fig(aed, "expectedReceipts").coverage.rows, 0);
  });

  it("unavailable is never shown as zero: branch-scoped dues, an unwired supplier source and a viewer with no branch all return a reason and no value; supplier liabilities with no bill entered say so (FG-04, W521)", async () => {
    const r = await svc.summary(tenantA, owner, { ...RANGE }, NOW);
    const sup = fig(r, "supplierLiabilities");
    assert.equal(sup.status, "AVAILABLE");
    assert.equal(sup.value, 0, "no bill entered: zero by record");
    assert.equal(sup.coverage.rows, 0);
    assert.equal(sup.coverage.complete, false, "bills nobody entered are never confirmed absent");
    assert.match(sup.coverage.note ?? "", /No supplier bill has been entered yet/);
    const unwired = await new OwnerFinanceSummaryService(ps).summary(tenantA, owner, { ...RANGE }, NOW);
    assert.match(fig(unwired, "supplierLiabilities").unavailableReason ?? "", /^SOURCE_NOT_AVAILABLE/);
    assert.equal(fig(unwired, "supplierLiabilities").value, null);

    const branch = await svc.summary(tenantA, owner, { ...RANGE, clinicId: c1 }, NOW);
    const dues = fig(branch, "practitionerDues");
    assert.equal(dues.status, "UNAVAILABLE");
    assert.equal(dues.value, null);
    assert.match(dues.unavailableReason ?? "", /^NOT_BRANCH_SCOPED/);

    const none = await svc.summary(tenantA, bmNone, { ...RANGE }, NOW);
    assert.equal(none.scope, "NONE");
    assert.equal(none.figures.length, 18);
    for (const f of none.figures) {
      assert.equal(f.status, "UNAVAILABLE", f.key);
      assert.equal(f.value, null, f.key);
      assert.match(f.unavailableReason ?? "", /^NO_BRANCH_ASSIGNED/, f.key);
    }
    for (const f of [...r.figures, ...branch.figures, ...none.figures]) {
      if (f.status === "UNAVAILABLE") assert.equal(f.value, null, `${f.key}: an unavailable figure carries no number`);
      else assert.equal(typeof f.value, "number", `${f.key}: an available figure carries a number`);
    }
  });

  it("every figure carries definition, source, coverage (period, scope, exclusions), last update and, where a route exists, a drill-down", async () => {
    const r = await svc.summary(tenantA, owner, { ...RANGE }, NOW);
    assert.equal(r.from, "2027-02-01");
    assert.equal(r.to, "2027-02-28");
    assert.equal(r.timeZone, zone);
    assert.equal(r.generatedAt, NOW.toISOString());
    assert.equal(r.figures.length, 18);
    for (const f of r.figures) {
      assert.ok(f.definition.length > 20, `${f.key} has a definition`);
      assert.ok(f.source.name && f.source.filter, `${f.key} names its source`);
      assert.equal(f.coverage.from, "2027-02-01", f.key);
      assert.equal(f.coverage.to, "2027-02-28", f.key);
      assert.equal(f.coverage.scope, "ORGANISATION", f.key);
      assert.ok(Array.isArray(f.coverage.excluded), f.key);
      assert.ok(r.kindDefinitions[f.kind], `${f.key} has a kind definition`);
      if (f.status === "AVAILABLE" && f.coverage.rows > 0 && f.key !== "recordedResult") assert.match(f.lastUpdated ?? "", /^\d{4}-\d{2}-\d{2}T/, `${f.key} shows when its newest source row changed`);
    }
    for (const key of ["sales", "collections", "patientReceivables", "overdueItems", "mismatches", "practitionerDues", "expenses"]) {
      const d = fig(r, key).drillDown;
      assert.ok(d && d.route.startsWith("/"), `${key} has a drill-down route`);
    }
    assert.equal(fig(r, "patientReceivables").drillDown!.route, "/revenue-share/invoice-ledger/receivables");
    assert.equal(fig(r, "patientReceivables").drillDown!.query.asOf, "2027-02-28");
    assert.equal(fig(r, "mismatches").drillDown!.query.period, "2027-02");
    assert.ok(r.lastUpdated && r.lastUpdated >= (fig(r, "sales").lastUpdated ?? ""), "the summary shows the newest change among all sources");
  });

  it("last update is the newest changed source row, and it moves when a source row changes", async () => {
    const where = { tenantId: tenantA, postedAt: { gte: new Date("2027-02-01T00:00:00Z"), lt: new Date("2027-03-01T00:00:00Z") } };
    const before1 = await svc.summary(tenantA, owner, { ...RANGE, clinicId: c2 }, NOW);
    const maxRow = await prisma.revenueEntry.aggregate({ where: { ...where, clinicId: c2, status: { in: [RevenueStatus.POSTED, RevenueStatus.RECEIVABLE] }, currency: "EGP" }, _max: { updatedAt: true } });
    assert.equal(fig(before1, "sales").lastUpdated, maxRow._max.updatedAt!.toISOString());
    await new Promise((res) => setTimeout(res, 15));
    const touched = await prisma.revenueEntry.findFirstOrThrow({ where: { tenantId: tenantA, clinicId: c2, description: "w419 b1" } });
    await prisma.revenueEntry.update({ where: { id: touched.id }, data: { description: "w419 b1 edited" } });
    const after1 = await svc.summary(tenantA, owner, { ...RANGE, clinicId: c2 }, NOW);
    assert.ok(fig(after1, "sales").lastUpdated! > fig(before1, "sales").lastUpdated!, "a changed source row moves the last-update time");
  });

  it("revenue, cash, profit and estimates are separate groups; an estimate is never part of a revenue, cash or profit figure", async () => {
    const r = await svc.summary(tenantA, owner, { ...RANGE }, NOW);
    assert.deepEqual(r.groups.REVENUE, ["sales"]);
    assert.deepEqual(r.groups.CASH, ["collections", "netCashMovement", "cashOpeningBalance", "cashClosingBalance"]);
    assert.deepEqual(r.groups.PROFIT, ["recordedResult"]);
    assert.deepEqual(r.groups.ESTIMATE, ["practitionerDuesAccrued", "expectedReceipts"]);
    assert.deepEqual(r.groups.LIABILITY, ["supplierLiabilities", "practitionerDues"]);
    assert.deepEqual(r.groups.RECEIVABLE, ["patientReceivables", "invoiceReceivables", "overdueItems"]);
    assert.deepEqual(r.groups.CONTROL, ["invoiceLedgerDifferences", "mismatches", "discounts", "voids"]);
    assert.equal(fig(r, "expectedReceipts").kind, "ESTIMATE");
    assert.notEqual(money(r, "sales"), money(r, "collections"), "billed and collected are different numbers");
    assert.match(r.kindDefinitions.PROFIT, /Not accounting profit/);
    assert.match(r.kindDefinitions.ESTIMATE, /Never added to revenue, cash or profit/);
    // The estimate does not leak into the recorded result: 1101.86 collected - 100 refunded - 225 expenses, with 500 of expected receipts ignored.
    assert.equal(money(r, "recordedResult"), 776.86);
    assert.equal(fig(r, "cashClosingBalance").value, fig(r, "cashOpeningBalance").value! + fig(r, "netCashMovement").value!, "closing = opening + net movement");
    assert.ok(r.notes.some((n) => /never added together/.test(n)));
  });

  it("an empty period is a real zero where the source is tracked, with zero rows shown in the coverage", async () => {
    const r = await svc.summary(tenantA, owner, { from: "2027-06-01", to: "2027-06-30" }, new Date("2027-06-15T09:00:00Z"));
    assert.equal(money(r, "sales"), 0);
    assert.equal(fig(r, "sales").coverage.rows, 0);
    assert.equal(fig(r, "sales").lastUpdated, null, "no source row, so no last-update time is invented");
    assert.equal(money(r, "expenses"), 0);
    assert.equal(money(r, "netCashMovement"), 0);
    assert.equal(money(r, "cashOpeningBalance"), 1250.75, "opening carries every earlier movement of every branch");
  });

  it("access: owner and finance roles only, branch scope enforced, another organisation never counted", async () => {
    await assert.rejects(svc.summary(tenantA, reception, { ...RANGE }, NOW), rejectedWith(403));
    const scoped = await svc.summary(tenantA, bmA, { ...RANGE }, NOW);
    assert.equal(scoped.scope, "ASSIGNED_BRANCHES");
    assert.equal(money(scoped, "sales"), 1001.11, "a branch manager aggregates only the assigned branch");
    assert.equal(money(scoped, "expenses"), 200);
    assert.equal(fig(scoped, "practitionerDues").status, "UNAVAILABLE");
    await assert.rejects(svc.summary(tenantA, bmA, { ...RANGE, clinicId: c2 }, NOW), rejectedWith(403));
    await assert.rejects(svc.summary(tenantA, owner, { ...RANGE, clinicId: c3 }, NOW), rejectedWith(404));
    await assert.rejects(svc.summary(tenantA, owner, { ...RANGE, currency: "egp" }, NOW), rejectedWith(400));
    const b = await svc.summary(tenantB, await mkUser(tenantB, "owner-b", UserRole.GROUP_ADMIN), { ...RANGE }, NOW);
    assert.equal(money(b, "sales"), 999, "tenant B sees only its own ledger");
    assert.equal(money(b, "expenses"), 77);
    assert.equal(money(b, "netCashMovement"), 5000);
    assert.equal(money(b, "practitionerDues"), 999);
    assert.equal(money(b, "voids"), 1);
    assert.equal(money(b, "overdueItems"), 0);
  });

  it("invoice receivables (expected minus collected, aged by issue date) and the invoice-statement-ledger differences come from the reconciliation the owner summary was missing", async () => {
    const r = await svc.summary(tenantA, owner, { ...RANGE }, NOW);
    // Invoice 1 (issued 12 Feb) expects 180 + 28.33 + 80 + 50 = 338.33, invoice 2 (12 Jan) expects 90; nothing is collected through a reference yet.
    assert.equal(money(r, "invoiceReceivables"), 428.33);
    assert.deepEqual(fig(r, "invoiceReceivables").breakdown, { "0-30": 338.33, "31-60": 90, "61-90": 0, "90+": 0 });
    assert.equal(fig(r, "invoiceReceivables").coverage.rows, 2);
    assert.equal(fig(r, "invoiceReceivables").drillDown!.route, "/revenue-share/invoice-ledger/receivables");
    // The February EGP ledger holds five collected entries (400.75, 500, -100, 1.11, and branch c2's 200); none has an invoice reference or a statement line.
    // FG-07 (W489): the AED 77 entry used to be mixed into this count; the period view now answers in the summary currency only.
    assert.equal(money(r, "invoiceLedgerDifferences"), 5);
    assert.equal(fig(r, "invoiceLedgerDifferences").coverage.rows, 5);
    assert.equal(fig(r, "invoiceLedgerDifferences").drillDown!.query.period, "2027-02");

    const branch = await svc.summary(tenantA, owner, { ...RANGE, clinicId: c1 }, NOW);
    assert.equal(money(branch, "invoiceReceivables"), 428.33);
    assert.match(fig(branch, "invoiceLedgerDifferences").unavailableReason ?? "", /^NOT_ORGANISATION_SCOPE/);
    assert.equal(money(await svc.summary(tenantA, owner, { ...RANGE, clinicId: c2 }, NOW), "invoiceReceivables"), 0, "a branch with no invoice has a real zero");
    const mid = await svc.summary(tenantA, owner, { from: "2027-02-01", to: "2027-02-20" }, NOW);
    assert.match(fig(mid, "invoiceLedgerDifferences").unavailableReason ?? "", /^NOT_A_CALENDAR_MONTH/);
    const scoped = await svc.summary(tenantA, bmA, { ...RANGE }, NOW);
    assert.match(fig(scoped, "invoiceReceivables").unavailableReason ?? "", /^NOT_BRANCH_SCOPED/);
    assert.match(fig(scoped, "invoiceLedgerDifferences").unavailableReason ?? "", /^NOT_ORGANISATION_SCOPE/);
    const aed = await svc.summary(tenantA, owner, { ...RANGE, clinicId: c1, currency: "AED" }, NOW);
    assert.equal(money(aed, "invoiceReceivables"), 0);
    assert.deepEqual(fig(aed, "invoiceReceivables").coverage.excluded, [{ reason: "invoices in EGP (never added in)", rows: 2 }]);
    // Without the reconciliation service the two figures say so instead of showing zero.
    const bare = await new OwnerFinanceSummaryService(ps).summary(tenantA, owner, { ...RANGE }, NOW);
    assert.match(fig(bare, "invoiceReceivables").unavailableReason ?? "", /^SOURCE_NOT_AVAILABLE/);
    assert.equal(fig(bare, "invoiceLedgerDifferences").value, null);
  });

  it("an organisation with invoices in two currencies gets the receivables of the summary currency only, the other currency listed and never added in (FG-07, W489)", async () => {
    const base = await prisma.clinic.findFirstOrThrow({ where: { id: c1 } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const t = (await prisma.tenant.create({ data: { name: `W419 mixed ${stamp}`, nameAr: "مختلط", deploymentCell: "frankfurt", marketId: market.id, baseCurrency: "EGP" } })).id;
    try {
      const clinic = await prisma.clinic.create({
        data: { tenantId: t, nameEn: `W419 mixed ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "S", addressAr: "ش", locationUrl: "https://maps.example/w419", timezone: zone, phone: base.phone, email: `w419.mixed.${stamp}@example.com`, licenseNumber: `W419-M-${stamp}`, defaultCurrency: "EGP" },
      });
      const patient = await prisma.patient.create({ data: { tenantId: t, mrn: `W419-M-${stamp}`, firstNameEn: "Mix", lastNameEn: "Ed", gender: "UNKNOWN", phone: "+201055519002" } });
      const mk = (n: number, currency: string, amount: number) =>
        prisma.invoice.create({
          data: { tenantId: t, clinicId: clinic.id, patientId: patient.id, invoiceNumber: `W419-M-${stamp}-${n}`, issueDate: new Date("2027-02-12T10:00:00.000Z"), currency, backgroundColor: "white", sectionsSnapshot: [], patientName: "Mix Ed", clinicNameEn: "W", clinicNameAr: "ع", clinicAddressEn: "A", clinicAddressAr: "ع", clinicPhone: "1", clinicEmail: "a@example.com", clinicLicenseNumber: "L", lines: { create: [{ purpose: "x", amountPaid: amount }] } },
        });
      await mk(1, "EGP", 100);
      await mk(2, "AED", 50);
      const mixedOwner = await mkUser(t, "owner-mixed", UserRole.GROUP_ADMIN);
      const r = await svc.summary(t, mixedOwner, { ...RANGE }, NOW);
      const f = fig(r, "invoiceReceivables");
      assert.equal(f.unavailableReason, null);
      assert.equal(money(r, "invoiceReceivables"), 100, "EGP only: the 50 AED invoice is not added in");
      assert.deepEqual(f.coverage.excluded.filter((e) => e.reason.startsWith("invoices in")), [{ reason: "invoices in AED (never added in)", rows: 1 }]);
      const asAed = await svc.summary(t, mixedOwner, { ...RANGE, currency: "AED" }, NOW);
      assert.equal(money(asAed, "invoiceReceivables"), 50);
      assert.deepEqual(fig(asAed, "invoiceReceivables").coverage.excluded.filter((e) => e.reason.startsWith("invoices in")), [{ reason: "invoices in EGP (never added in)", rows: 1 }]);
    } finally {
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
  });

  it("the controller handler requires a tenant, forwards every filter and returns the service body", async () => {
    const body = await controller.ownerFinanceSummary(owner, RANGE.from, RANGE.to, c1, undefined);
    assert.equal(body.clinicId, c1);
    assert.equal(money(body, "sales"), 1001.11);
    await assert.rejects(async () => controller.ownerFinanceSummary({ ...owner, tenantId: undefined } as unknown as JwtUser, RANGE.from, RANGE.to), rejectedWith(403));
  });
});
