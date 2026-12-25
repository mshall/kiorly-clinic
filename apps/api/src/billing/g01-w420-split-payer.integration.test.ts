/**
 * G01 S15 synthetic "split payer": one visit paid partly by the patient (co-payment) and partly by a corporate payer (real Postgres, real claims
 * service, synthetic organisation). Worked out on paper first, in cents, with a 20 % co-payment on the contract:
 *   invoice A  500.00 -> co-payment 100.00, claimed from the payer 400.00        (100.00 + 400.00 = 500.00)
 *   invoice B  333.33 -> co-payment 66.67 (66.666 half up), claimed 266.66        (66.67 + 266.66 = 333.33, no cent lost)
 *   the payer remits 400.00 for A and 200.00 for B: A matches exactly and is applied (paid in full); B is a SHORT payment (200.00 against 266.66), which is
 *   held as a suggestion for a person to accept and is NOT applied, so B still owes 266.66 and the payer receivable is 266.66, not 66.66
 *   the patients' co-payments (166.67) are never claimed from the payer
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Prisma, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { ClaimsService } from "./claims.service";

const prisma = createPrismaClient();
const claims = new ClaimsService(prisma as unknown as PrismaService);
const cents = (v: unknown) => Math.round(Number(v) * 100);

describe("G01 S15 synthetic split payer (patient co-payment + payer share)", () => {
  const stamp = Date.now();
  let tenantId = "", clinicId = "", patientId = "", payerId = "", batchId = "";
  let finance: JwtUser;
  const invoice = async (n: string, amount: number, catalogItemId: string) => {
    const clinic = await prisma.clinic.findUniqueOrThrow({ where: { id: clinicId } });
    return prisma.invoice.create({
      data: {
        tenantId, clinicId, patientId, payerCompanyId: payerId, invoiceNumber: n, issueDate: new Date("2026-11-10T10:00:00Z"), currency: "EGP", backgroundColor: "#fff", sectionsSnapshot: {},
        patientName: "Split Payer", clinicNameEn: clinic.nameEn, clinicNameAr: clinic.nameAr, clinicAddressEn: "Street", clinicAddressAr: "شارع", clinicPhone: clinic.phone, clinicEmail: clinic.email, clinicLicenseNumber: clinic.licenseNumber,
        vatPercentSnapshot: new Prisma.Decimal(0),
        lines: { create: [{ purpose: "VISIT", amountPaid: new Prisma.Decimal(amount), serviceCatalogItemId: catalogItemId, sortOrder: 0 }] },
      },
    });
  };

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `W420 split payer ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "W420 payer Branch", nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w420s", timezone: base.timezone, phone: base.phone, email: `w420.payer.${stamp}@example.com`, licenseNumber: `W420S-${stamp}`, defaultCurrency: base.defaultCurrency } as never })).id;
    const u = await prisma.user.create({ data: { tenantId, email: `w420.payer.fin.${stamp}@example.com`, passwordHash: "x", displayName: "Finance", role: UserRole.FINANCE_OFFICER } });
    finance = { userId: u.id, tenantId, email: u.email, role: UserRole.FINANCE_OFFICER, additionalRoles: [] } as unknown as JwtUser;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W420S-${stamp}`, firstNameEn: "Split", lastNameEn: "Payer", gender: "UNKNOWN", phone: "+201055532908" } })).id;
    payerId = (await prisma.payerCompany.create({ data: { tenantId, nameEn: `W420 TPA ${stamp}`, nameAr: "أكمي", contractRef: `TPA-${stamp}` } })).id;
    const item = await prisma.serviceCatalogItem.create({ data: { tenantId, code: `W420-${stamp}`, nameEn: "Consultation" } });
    await prisma.contractServicePrice.create({ data: { tenantId, payerCompanyId: payerId, catalogItemId: item.id, amount: 500, currency: "EGP", effectiveFrom: new Date("2026-01-01"), patientCopayPercent: 20 } });
    await invoice(`W420-A-${stamp}`, 500, item.id);
    await invoice(`W420-B-${stamp}`, 333.33, item.id);
  });
  after(async () => {
    await prisma.claimRemittance.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.claimLine.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.claimBatch.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.outboxEvent.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("the claim carries only the payer share: A claims 400.00 with 100.00 co-payment, B claims 266.66 with 66.67; each pair adds up to its invoice to the cent", async () => {
    const batch = await claims.createBatch(tenantId, finance, { payerCompanyId: payerId, periodFrom: "2026-11-01", periodTo: "2026-11-30" });
    batchId = batch.id;
    const byRef = new Map(batch.lines.map((l) => [l.externalRef, l]));
    const a = byRef.get(`W420-A-${stamp}`)!, b = byRef.get(`W420-B-${stamp}`)!;
    assert.deepEqual([cents(a.amountClaimed), cents(a.amountCopay)], [40000, 10000]);
    assert.deepEqual([cents(b.amountClaimed), cents(b.amountCopay)], [26666, 6667]);
    assert.equal(cents(a.amountClaimed) + cents(a.amountCopay), 50000);
    assert.equal(cents(b.amountClaimed) + cents(b.amountCopay), 33333);
  });

  it("a short remittance (200.00 of 266.66) is held for a person, not applied: the payer still owes 266.66 and the co-payments (166.67) are not part of it", async () => {
    await claims.submitBatch(tenantId, finance, batchId);
    const rem = await claims.importRemittance(tenantId, finance, { payerCompanyId: payerId, batchId, reference: `REM-${stamp}`, lines: [{ externalRef: `W420-A-${stamp}`, amount: 400 }, { externalRef: `W420-B-${stamp}`, amount: 200 }] });
    assert.deepEqual(rem.results.map((r) => [r.externalRef.slice(0, 7), r.state, r.reason]), [["W420-A-", "APPLIED", "EXACT_REF_AMOUNT"], ["W420-B-", "SUGGESTED", "SHORT_PAYMENT"]]);
    const lines = await prisma.claimLine.findMany({ where: { tenantId, batchId } });
    const claimed = lines.reduce((s, l) => s + cents(l.amountClaimed), 0);
    const paid = lines.reduce((s, l) => s + cents(l.amountPaid ?? 0), 0);
    const copay = lines.reduce((s, l) => s + cents(l.amountCopay), 0);
    assert.deepEqual([claimed, paid, claimed - paid, copay], [66666, 40000, 26666, 16667]);
    const a = lines.find((l) => l.externalRef === `W420-A-${stamp}`)!;
    const b = lines.find((l) => l.externalRef === `W420-B-${stamp}`)!;
    assert.equal(a.status, "PAID");
    assert.notEqual(b.status, "PAID", "B received a short payment and must not read as paid");
    assert.equal(cents(b.amountPaid ?? 0), 0, "the held 200.00 is not booked until a person accepts it");
  });
});
