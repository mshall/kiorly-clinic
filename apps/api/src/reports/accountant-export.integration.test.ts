/** CM10 on a real database (own organisation): flag OFF refuses; owner, managers and finance only; branch scope; CSV with the shared columns and a BOM; XLSX workbook; read only. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ledgerExport } from "@kiorly/engines";
import { PaymentMethod, PlanKey, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { buildKit, buildWorld, cleanup, snapshotFor, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { AccountantExportService } from "./accountant-export.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const code = async (x: Promise<unknown>) => {
  try { await x; return "OK"; } catch (e) {
    const r = (e as { getResponse?: () => { code?: string } | string }).getResponse?.();
    return (typeof r === "object" && r?.code) || (e as { status?: number }).status || String(e);
  }
};

describe("CM10 accountant export", () => {
  let w: World, on: AccountantExportService, off: AccountantExportService;
  const month = "2027-01";
  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}ax`, { plan: PlanKey.ENTERPRISE });
    await prisma.clinicAdminScope.create({ data: { tenantId: w.tenantId, userId: w.admin.row.id, clinicId: w.clinicId } }); // the clinic admin's branch (as today)
    const clinic = await prisma.clinic.findUniqueOrThrow({ where: { id: w.clinicId } });
    const inv = await prisma.invoice.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, invoiceNumber: `AX-${suffix}`, issueDate: new Date("2027-01-15T10:00:00Z"), currency: "EGP", vatPercentSnapshot: 14, backgroundColor: "#fff", sectionsSnapshot: {}, patientName: "Test Patient", patientMrn: `MRN-${suffix}`, clinicNameEn: clinic.nameEn, clinicNameAr: clinic.nameAr, clinicAddressEn: "a", clinicAddressAr: "a", clinicPhone: "1", clinicEmail: "e@x.test", clinicLicenseNumber: "L", clinicTaxRegistrationNumber: "TRN-1", lines: { create: [{ purpose: "Consultation", amountPaid: 228, unitPrice: 228, taxPercent: 14 }] } } });
    const pay = await prisma.billingPayment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, invoiceId: inv.id, totalAmount: "228.00", currency: "EGP", allocations: { create: [{ method: PaymentMethod.CASH, amount: "228.00" }] } } });
    await prisma.$executeRaw`UPDATE "BillingPayment" SET "createdAt" = '2027-01-15T10:05:00Z' WHERE id = ${pay.id}`;
    on = new AccountantExportService(p, new AuditService(p), (await buildKit(prisma, snapshotFor({ gates: { "clinic.accountant_export": true } }))).flags);
    off = new AccountantExportService(p, new AuditService(p), (await buildKit(prisma, snapshotFor({ off: ["clinic.accountant_export"] }))).flags);
  });
  after(async () => {
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("flag OFF refuses; a clinician cannot export; bad month or format refused; another branch outside a manager's scope is refused", async () => {
    assert.equal(await code(off.export(w.tenantId, w.admin.jwt, { clinicId: w.clinicId, month })), "FEATURE_DISABLED");
    assert.equal(await code(on.export(w.tenantId, w.clinician.jwt, { clinicId: w.clinicId, month })), "FINANCE_ROLE_REQUIRED");
    assert.equal(await code(on.export(w.tenantId, w.admin.jwt, { clinicId: w.clinicId, month: "2027-13" })), 400);
    assert.equal(await code(on.export(w.tenantId, w.admin.jwt, { clinicId: w.clinicId, month, format: "pdf" })), 400);
    const manager = { ...w.clinician.jwt, role: UserRole.BRANCH_MANAGER, isTenantOwner: false } as JwtUser; // a manager with no ClinicAdminScope row: no branch in scope
    assert.equal(await code(on.export(w.tenantId, manager, { clinicId: w.clinicId, month })), 403);
  });

  it("CSV: BOM, the shared columns, invoice VAT carved out, the receipt outside VAT, MRN not the name; nothing is written but the audit row", async () => {
    const before = await prisma.invoice.count({ where: { tenantId: w.tenantId } });
    const r = await on.export(w.tenantId, w.admin.jwt, { clinicId: w.clinicId, month });
    const text = r.body.toString("utf8");
    assert.ok(text.charCodeAt(0) === 0xfeff && text.charCodeAt(1) !== 0xfeff, "exactly one BOM");
    assert.ok(text.slice(1).startsWith(ledgerExport.LEDGER_EXPORT_COLUMNS.map((c) => `"${c}"`).join(",")) || text.slice(1).startsWith(ledgerExport.LEDGER_EXPORT_COLUMNS.join(",")));
    assert.deepEqual(r.problems, []);
    assert.equal(r.rows, 2);
    assert.ok(text.includes("200.00") && text.includes("28.00") && text.includes("228.00"), "net 200, VAT 28, gross 228");
    assert.ok(text.includes(`MRN-${suffix}`) && !text.includes("Test Patient"));
    assert.equal(r.filename, `accounts-${month}-${w.clinicId.slice(-6)}.csv`);
    assert.equal(await prisma.invoice.count({ where: { tenantId: w.tenantId } }), before);
    assert.equal(await prisma.auditLog.count({ where: { tenantId: w.tenantId, action: "accounts.export_downloaded" } }), 1);
  });

  it("XLSX: a workbook (zip) with the ledger and totals sheets", async () => {
    const r = await on.export(w.tenantId, w.admin.jwt, { clinicId: w.clinicId, month, format: "xlsx" });
    assert.equal(r.body.subarray(0, 2).toString("latin1"), "PK");
    assert.match(r.contentType, /spreadsheetml/);
    assert.ok(r.body.includes(Buffer.from("xl/worksheets/sheet2.xml")), "a totals sheet");
  });
});
