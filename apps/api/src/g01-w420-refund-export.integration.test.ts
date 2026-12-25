/**
 * G01 S15 hand totals vs the accounting export after a refund (real Postgres, real services, synthetic organisation, VAT-inclusive 14 %).
 * Worked out on paper first, in cents:
 *   one visit 500.00 invoiced (VAT 61.40, net 438.60) and paid in cash 500.00; then a refund of 50.00
 *   the refund's credit note must name the invoice of that visit; the export then shows
 *     sales after credit: gross 450.00, VAT 55.26 (61.40 - 6.14), net 394.74 (438.60 - 43.86)
 *     cash after the refund: receipts 500.00 - refund 50.00 = 450.00 (a REFUND document, negative, outside VAT, naming the invoice)
 *     sales 450.00 - cash 450.00 = 0.00 owed, the same as the ledger (collected net 450.00, nothing outstanding)
 * Before the fix the credit note had no invoice (a visit payment is not linked to the invoice) so the export reported a problem and the refund
 * never left the cash side.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { AuditService } from "./audit/audit.service";
import type { JwtUser } from "./auth/jwt-user";
import { PatientMoneyService } from "./billing/patient-money.service";
import { SplitPaymentService } from "./billing/split-payment.service";
import { postRevenue } from "./compliance/post-revenue";
import { moneyPosition } from "./dashboard/money-position";
import { InvoicesService } from "./invoices/invoices.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";
import { AccountantExportService } from "./reports/accountant-export.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const invoices = new InvoicesService(svc, {} as never);
const split = new SplitPaymentService(svc);
const money = new PatientMoneyService(svc);
const exporter = new AccountantExportService(svc, new AuditService(svc));
const stamp = Date.now();
const month = new Date().toISOString().slice(0, 7);
const bucket = (t: Record<string, { netMinor: number; vatMinor: number; grossMinor: number }>, k: string) => t[`EGP:${k}`];

describe("G01 S15 a refund reaches the accounting export (credit note names the invoice, cash side reduced)", () => {
  let tenantId = "", clinicId = "", patientId = "", invoiceId = "", invoiceNumber = "";
  let owner: JwtUser, desk: JwtUser, doctor: JwtUser;

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `W420 refund ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "W420 refund Branch", nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w420r", timezone: base.timezone, phone: base.phone, email: `w420.refund.${stamp}@example.com`, licenseNumber: `W420R-${stamp}`, defaultCurrency: base.defaultCurrency, invoiceVatPercent: 14 } as never })).id;
    const mk = async (role: UserRole, t: string, isTenantOwner = false) => {
      const u = await prisma.user.create({ data: { tenantId, email: `w420.refund.${t}.${stamp}@example.com`, passwordHash: "x", displayName: `Dr ${t}`, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner } as unknown as JwtUser;
    };
    desk = await mk(UserRole.RECEPTIONIST, "desk");
    owner = await mk(UserRole.GROUP_ADMIN, "owner", true);
    doctor = await mk(UserRole.PHYSICIAN, "dr");
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W420R-${stamp}`, firstNameEn: "Refund", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055532910" } })).id;
    const encounterId = (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 500, visitFeeCurrency: "EGP" } as never })).id;
    await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId, patientId, category: "VISIT_FEE", description: "Visit fee balance due", grossAmount: 500, taxAmount: 0, netAmount: 500, currency: "EGP", status: "RECEIVABLE" as never }));
    const inv = await invoices.create(tenantId, { encounterId, lines: [{ purpose: "VISIT", amountPaid: 500 }] } as never, desk);
    invoiceId = inv.id;
    invoiceNumber = inv.invoiceNumber;
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CASH", amount: 500 }] as never });
    const pay = await prisma.billingPayment.findFirstOrThrow({ where: { tenantId, patientId } });
    await money.createRefund(tenantId, owner, { paymentId: pay.id, amount: 50, reason: "W420 synthetic partial refund" } as never);
  });
  after(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("the credit note of the refund names the invoice of that visit", async () => {
    const notes = await prisma.creditNote.findMany({ where: { tenantId } });
    assert.equal(notes.length, 1);
    assert.equal(notes[0].invoiceId, invoiceId);
  });

  it("the export has no problem, sales after credit 450.00 (VAT 55.26, net 394.74) and cash after the refund 450.00, so nothing is owed", async () => {
    const r = await exporter.export(tenantId, owner, { clinicId, month });
    assert.deepEqual(r.problems, []);
    assert.deepEqual(bucket(r.totals, "VAT_1400"), { netMinor: 39474, vatMinor: 5526, grossMinor: 45000 });
    assert.deepEqual(bucket(r.totals, "OUTSIDE_VAT"), { netMinor: 45000, vatMinor: 0, grossMinor: 45000 });
    assert.equal(r.totals["EGP:VAT_0"], undefined, "no credit lands in a zero-rate category");
    const cells = r.body.toString("utf8").split(/\r?\n/).filter((l) => l.includes("REFUND"))[0]!.split(",").map((c) => c.replace(/^"|"$/g, ""));
    assert.ok(cells.includes("REFUND") && cells.includes("-50.00") && cells.includes(invoiceNumber) && cells.includes("CASH"), "one REFUND row: negative 50.00 in cash, naming the invoice");
    const pos = await moneyPosition(svc, tenantId, { from: new Date(Date.now() - 86_400_000), to: new Date(Date.now() + 86_400_000) });
    assert.deepEqual([pos.collected - pos.refunded, pos.outstanding], [450, 0], "the ledger says the same: collected net 450.00, nothing outstanding");
  });

  it("when a visit has two invoices the credit note is not linked to either: no guessing", async () => {
    const encounterId = (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: doctor.userId, visitType: "Outpatient", status: "DRAFT", visitFeeAmount: 200, visitFeeCurrency: "EGP" } as never })).id;
    await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, encounterId, patientId, category: "VISIT_FEE", description: "Visit fee balance due", grossAmount: 200, taxAmount: 0, netAmount: 200, currency: "EGP", status: "RECEIVABLE" as never }));
    await invoices.create(tenantId, { encounterId, lines: [{ purpose: "ONE", amountPaid: 100 }] } as never, desk);
    await invoices.create(tenantId, { encounterId, lines: [{ purpose: "TWO", amountPaid: 100 }] } as never, desk);
    await split.record(tenantId, desk, { clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CASH", amount: 200 }] as never });
    const pay = await prisma.billingPayment.findFirstOrThrow({ where: { tenantId, patientId, totalAmount: 200 } });
    await money.createRefund(tenantId, owner, { paymentId: pay.id, amount: 20, reason: "W420 synthetic ambiguous" } as never);
    const note = await prisma.creditNote.findFirstOrThrow({ where: { tenantId, amount: 20 } });
    assert.equal(note.invoiceId, null);
  });
});
