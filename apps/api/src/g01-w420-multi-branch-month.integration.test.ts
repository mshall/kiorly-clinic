/**
 * G01 S15 synthetic multi-branch month close (real Postgres, real services, synthetic organisation with two branches, VAT-inclusive 14 %).
 * Worked out on paper first, in cents:
 *   branch 1: one visit 500.00 invoiced and paid in cash 500.00
 *   branch 2: one visit 300.00 invoiced, 200.00 paid by card, 100.00 still owed
 *   organisation: billed 800.00, collected 700.00, outstanding 100.00
 *   per-branch month exports: branch 1 sales 500.00 (VAT 61.40, net 438.60) receipts 500.00; branch 2 sales 300.00 (VAT 36.84, net 263.16) receipts 200.00
 *   the two branch files add up to the organisation: sales 800.00 (VAT 98.24, net 701.76), receipts 700.00, so 100.00 is owed
 *   the organisation reconcile (statement = invoice references = ledger) is 700.00 with no difference, and each branch alone sees only its own money
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { AuditService } from "./audit/audit.service";
import type { JwtUser } from "./auth/jwt-user";
import { SplitPaymentService } from "./billing/split-payment.service";
import { postRevenue } from "./compliance/post-revenue";
import { moneyPosition } from "./dashboard/money-position";
import { InvoicesService } from "./invoices/invoices.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";
import { AccountantExportService } from "./reports/accountant-export.service";
import { InvoiceLedgerReconcileService } from "./revenue-share/g01-w329-invoice-ledger-reconcile.service";
import { RevenueShareService } from "./revenue-share/revenue-share.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const invoices = new InvoicesService(svc, {} as never);
const split = new SplitPaymentService(svc);
const share = new RevenueShareService(svc);
const recon = new InvoiceLedgerReconcileService(svc, share);
const exporter = new AccountantExportService(svc, new AuditService(svc));
const stamp = Date.now();
const month = new Date().toISOString().slice(0, 7);
type Totals = Record<string, { netMinor: number; vatMinor: number; grossMinor: number }>;
const of = (t: Totals, k: string) => t[`EGP:${k}`] ?? { netMinor: 0, vatMinor: 0, grossMinor: 0 };

describe("G01 S15 synthetic multi-branch month close", () => {
  let tenantId = "", patientId = "";
  let branch1 = "", branch2 = "";
  let desk: JwtUser, owner: JwtUser, doctor: JwtUser;
  const range = () => ({ from: new Date(Date.now() - 86_400_000), to: new Date(Date.now() + 86_400_000) });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `W420 month ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const branch = async (n: number) =>
      (await prisma.clinic.create({ data: { tenantId, nameEn: `W420 month Branch ${n}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: `https://maps.example/w420m${n}`, timezone: base.timezone, phone: base.phone, email: `w420.month.${n}.${stamp}@example.com`, licenseNumber: `W420M${n}-${stamp}`, defaultCurrency: base.defaultCurrency, invoiceVatPercent: 14 } as never })).id;
    branch1 = await branch(1);
    branch2 = await branch(2);
    const mk = async (role: UserRole, t: string, isTenantOwner = false) => {
      const u = await prisma.user.create({ data: { tenantId, email: `w420.month.${t}.${stamp}@example.com`, passwordHash: "x", displayName: `Dr ${t}`, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner } as unknown as JwtUser;
    };
    desk = await mk(UserRole.RECEPTIONIST, "desk");
    owner = await mk(UserRole.GROUP_ADMIN, "owner", true);
    doctor = await mk(UserRole.PHYSICIAN, "dr");
    await share.createRule(tenantId, owner, { clinicianId: doctor.userId, ruleType: "PERCENT", percent: 40 });
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W420M-${stamp}`, firstNameEn: "Month", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055532909" } })).id;
    const visit = async (clinicId: string, fee: number, allocation: { method: string; amount: number }) => {
      const encounterId = (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: fee, visitFeeCurrency: "EGP" } as never })).id;
      await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId, patientId, category: "VISIT_FEE", description: "Visit fee balance due", grossAmount: fee, taxAmount: 0, netAmount: fee, currency: "EGP", status: "RECEIVABLE" as never }));
      await invoices.create(tenantId, { encounterId, lines: [{ purpose: "VISIT", amountPaid: fee }] } as never, desk);
      await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [allocation] as never });
    };
    await visit(branch1, 500, { method: "CASH", amount: 500 });
    await visit(branch2, 300, { method: "CARD", amount: 200 });
  });
  after(async () => {
    await prisma.doctorStatement.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("each branch month file carries only its own money, and the two files add up to the organisation: sales 800.00, receipts 700.00, 100.00 owed", async () => {
    const [a, b] = await Promise.all([exporter.export(tenantId, owner, { clinicId: branch1, month }), exporter.export(tenantId, owner, { clinicId: branch2, month })]);
    assert.deepEqual([a.problems, b.problems], [[], []]);
    assert.deepEqual(of(a.totals, "VAT_1400"), { netMinor: 43860, vatMinor: 6140, grossMinor: 50000 });
    assert.equal(of(a.totals, "OUTSIDE_VAT").grossMinor, 50000);
    assert.deepEqual(of(b.totals, "VAT_1400"), { netMinor: 26316, vatMinor: 3684, grossMinor: 30000 });
    assert.equal(of(b.totals, "OUTSIDE_VAT").grossMinor, 20000);
    const sum = (k: string, f: "netMinor" | "vatMinor" | "grossMinor") => of(a.totals, k)[f] + of(b.totals, k)[f];
    assert.deepEqual([sum("VAT_1400", "netMinor"), sum("VAT_1400", "vatMinor"), sum("VAT_1400", "grossMinor")], [70176, 9824, 80000]);
    assert.equal(sum("VAT_1400", "grossMinor") - sum("OUTSIDE_VAT", "grossMinor"), 10000, "100.00 is owed across the two branches");
  });

  it("the dashboard and the three-way reconcile say the same for the whole organisation, and per branch the dashboard sees only its own rows", async () => {
    const all = await moneyPosition(svc, tenantId, range());
    assert.deepEqual([all.billed, all.collected, all.outstanding, all.balanced], [800, 700, 100, true]);
    const one = await moneyPosition(svc, tenantId, range(), { clinicId: branch1 });
    const two = await moneyPosition(svc, tenantId, range(), { clinicId: branch2 });
    assert.deepEqual([one.billed, one.collected, one.outstanding], [500, 500, 0]);
    assert.deepEqual([two.billed, two.collected, two.outstanding], [300, 200, 100]);
    const r = await recon.reconcilePeriod(tenantId, owner);
    assert.deepEqual(r.totalsMinor, { statement: 70000, invoice: 70000, ledger: 70000 });
    assert.equal(r.reconciled, true);
  });
});
