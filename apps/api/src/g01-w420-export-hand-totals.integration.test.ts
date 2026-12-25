/**
 * G01 S15 "independent hand totals agree with the accounting export, the doctor statement PDF and the tax snapshot" (real Postgres, real services,
 * synthetic organisation, VAT-inclusive 14 %). Worked out on paper before running anything, in cents. Same scenario as g01-w329-hand-totals:
 *   invoice 1: lines 300.00 + 200.00, paid cash 300.50 + card 100.25 = 400.75 (99.25 outstanding); invoice 2: one line 500.00 paid by card in two parts, 300.00 + 200.00
 *   invoices gross 1000.00; VAT carved out per line, half up: 300.00 -> 36.84, 200.00 -> 24.56, 500.00 -> 61.40  => VAT 122.80, net 877.20
 *   receipts (outside VAT) 400.75 + 500.00 = 900.75; doctor on 40 %: share 360.30, clinic 540.45
 *   tax snapshot: the clinic rate then changes to 5 %; a new invoice of 105.00 carries 5 % (VAT 5.00, net 100.00) and the 14 % invoices do not move
 *   refund of 50.00 on invoice 1: collected net 850.75, doctor share 340.30, clinic share 510.45 (the PDF says the same as the ledger)
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { AuditService } from "./audit/audit.service";
import type { JwtUser } from "./auth/jwt-user";
import { PatientMoneyService } from "./billing/patient-money.service";
import { SplitPaymentService } from "./billing/split-payment.service";
import { postRevenue } from "./compliance/post-revenue";
import { InvoicesService } from "./invoices/invoices.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";
import { AccountantExportService } from "./reports/accountant-export.service";
import { RevenueShareService } from "./revenue-share/revenue-share.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const invoices = new InvoicesService(svc, {} as never);
const split = new SplitPaymentService(svc);
const money = new PatientMoneyService(svc);
const exporter = new AccountantExportService(svc, new AuditService(svc));
const stamp = Date.now();
const month = new Date().toISOString().slice(0, 7);

describe("G01 S15 hand totals agree with the accounting export", () => {
  let tenantId = "", clinicId = "", patientId = "";
  let desk: JwtUser, owner: JwtUser, doctor: JwtUser;
  let inv1 = "";

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `W420 export ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "W420 export Branch", nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w420x", timezone: base.timezone, phone: base.phone, email: `w420.export.${stamp}@example.com`, licenseNumber: `W420X-${stamp}`, defaultCurrency: base.defaultCurrency, invoiceVatPercent: 14 } as never })).id;
    const mk = async (role: UserRole, t: string, isTenantOwner = false) => {
      const u = await prisma.user.create({ data: { tenantId, email: `w420.export.${t}.${stamp}@example.com`, passwordHash: "x", displayName: `Dr ${t}`, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner } as unknown as JwtUser;
    };
    desk = await mk(UserRole.RECEPTIONIST, "desk");
    owner = await mk(UserRole.GROUP_ADMIN, "owner", true);
    doctor = await mk(UserRole.PHYSICIAN, "dr");
    await new RevenueShareService(svc).createRule(tenantId, owner, { clinicianId: doctor.userId, ruleType: "PERCENT", percent: 40 });
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W420X-${stamp}`, firstNameEn: "Export", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055532907" } })).id;
    const visit = async (lines: [string, number][], allocations: { method: string; amount: number }[]) => {
      const encounterId = (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 500, visitFeeCurrency: "EGP" } as never })).id;
      await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId, patientId, category: "VISIT_FEE", description: "Visit fee balance due", grossAmount: 500, taxAmount: 0, netAmount: 500, currency: "EGP", status: "RECEIVABLE" as never }));
      const inv = await invoices.create(tenantId, { encounterId, lines: lines.map(([purpose, amountPaid]) => ({ purpose, amountPaid })) } as never, desk);
      await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: allocations as never });
      return inv.id;
    };
    inv1 = await visit([["CONS", 300], ["LAB", 200]], [{ method: "CASH", amount: 300.5 }, { method: "CARD", amount: 100.25 }]);
    await visit([["FULL", 500]], [{ method: "CARD", amount: 300 }, { method: "CARD", amount: 200 }]);
  });
  after(async () => {
    await prisma.doctorStatement.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const bucket = (t: Record<string, { netMinor: number; vatMinor: number; grossMinor: number }>, k: string) => {
    const hit = Object.entries(t).find(([name]) => name.endsWith(`:${k}`));
    assert.ok(hit, `no ${k} bucket in the export totals`);
    return hit[1];
  };
  const cents = (n: number) => Math.round(n * 100);
  const share = new RevenueShareService(svc);
  /** The latin text of the statement PDF: its page content is not compressed, so the drawn strings are readable as `(text) Tj`. */
  const pdfLines = async () => {
    const st = (await share.statements(tenantId, owner)).statements.find((x) => x.clinicianId === doctor.userId)!;
    const { pdf } = await share.pdf(tenantId, owner, st.id);
    return [...pdf.toString("latin1").matchAll(/\(((?:[^()\\]|\\.)*)\) Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, "$1"));
  };
  const valueAfter = (lines: string[], label: string) => lines[lines.indexOf(label) + 1];

  it("invoices gross 1000.00 (VAT 122.80, net 877.20) and receipts 900.75: the export says what the hand totals say, and 99.25 is outstanding", async () => {
    const r = await exporter.export(tenantId, owner, { clinicId, month });
    assert.deepEqual(r.problems, []);
    const t = r.totals;
    assert.deepEqual(bucket(t, "VAT_1400"), { netMinor: 87720, vatMinor: 12280, grossMinor: 100000 });
    assert.deepEqual(bucket(t, "OUTSIDE_VAT"), { netMinor: 90075, vatMinor: 0, grossMinor: 90075 });
    assert.equal(bucket(t, "VAT_1400").grossMinor - bucket(t, "OUTSIDE_VAT").grossMinor, 9925);
  });

  it("the doctor statement PDF carries the hand totals: collections 900.75, doctor share 360.30, clinic share 540.45", async () => {
    const lines = await pdfLines();
    assert.equal(valueAfter(lines, "Collections (net)"), "900.75 EGP");
    assert.equal(valueAfter(lines, "Doctor share"), "360.30 EGP");
    assert.equal(valueAfter(lines, "Clinic share"), "540.45 EGP");
    assert.equal(cents(Number(valueAfter(lines, "Doctor share").split(" ")[0])) + cents(Number(valueAfter(lines, "Clinic share").split(" ")[0])), 90075, "the two shares add up to what was collected");
  });

  it("a later rate change does not move the earlier invoices: the new 105.00 invoice carries its own 5 % snapshot (VAT 5.00, net 100.00)", async () => {
    await prisma.clinic.update({ where: { id: clinicId }, data: { invoiceVatPercent: 5 } as never });
    const later = (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 105, visitFeeCurrency: "EGP" } as never })).id;
    await invoices.create(tenantId, { encounterId: later, lines: [{ purpose: "LATER", amountPaid: 105 }] } as never, desk);
    const t = (await exporter.export(tenantId, owner, { clinicId, month })).totals;
    assert.deepEqual(bucket(t, "VAT_1400"), { netMinor: 87720, vatMinor: 12280, grossMinor: 100000 });
    assert.deepEqual(bucket(t, "VAT_500"), { netMinor: 10000, vatMinor: 500, grossMinor: 10500 });
  });

  it("after a 50.00 refund the PDF follows the ledger: collections 850.75, doctor share 340.30, clinic share 510.45", async () => {
    const pay = await prisma.billingPayment.findFirstOrThrow({ where: { tenantId, patientId, allocations: { some: {} } }, orderBy: { createdAt: "asc" } });
    await money.createRefund(tenantId, owner, { paymentId: pay.id, amount: 50, reason: "W420 synthetic partial refund" } as never);
    const lines = await pdfLines();
    assert.equal(valueAfter(lines, "Collections (net)"), "850.75 EGP");
    assert.equal(valueAfter(lines, "Doctor share"), "340.30 EGP");
    assert.equal(valueAfter(lines, "Clinic share"), "510.45 EGP");
    void inv1;
  });
});
