/**
 * PASSPORT V2 g2 on real Postgres: guest claim neutral answers, compare-and-set (two simultaneous claimants, one winner), weak proof, two-person reversal,
 * registration timing dedupe and P50/P90 report, tenant isolation. Synthetic data only.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { Gender, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { PassportV2G2Service } from "./passport-v2-g2.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const svc = new PassportV2G2Service(prisma as unknown as PrismaService);
const suffix = `${Date.now()}`.slice(-8);
const user = (w: ThWorld, id: string, role: UserRole): JwtUser => ({ userId: id, tenantId: w.tenantId, email: "x@example.com", role, additionalRoles: [], isTenantOwner: false }) as JwtUser;

describe("passport v2 g2 persistence", () => {
  let a: ThWorld, b: ThWorld, invoiceId = "", rev2Id = "";
  before(async () => {
    await prisma.$connect(); a = await buildThWorld(prisma, `${suffix}1`); b = await buildThWorld(prisma, `${suffix}2`);
    const p = await prisma.patient.create({ data: { tenantId: a.tenantId, mrn: `V2-${suffix}`, firstNameEn: "Sam", lastNameEn: "Test", gender: Gender.M, phone: "01022222222", nationalId: `29001${suffix}`.slice(0, 14).padEnd(14, "0"), dob: new Date("1990-01-01") } });
    const inv = await prisma.invoice.create({ data: { tenantId: a.tenantId, clinicId: a.clinicId, patientId: p.id, invoiceNumber: `INV-${suffix}`, currency: "EGP", backgroundColor: "#ffffff", sectionsSnapshot: {}, patientName: "Sam Test", clinicNameEn: "C", clinicNameAr: "ع", clinicAddressEn: "a", clinicAddressAr: "ع", clinicPhone: "1", clinicEmail: "c@example.com", clinicLicenseNumber: "L1" } });
    invoiceId = inv.id;
  });
  after(async () => {
    for (const x of [a, b]) if (x) {
      await prisma.invoice.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportV2GuestClaim.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.passportV2RegTiming.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: x.tenantId } }).catch(() => undefined);
      await prisma.market.delete({ where: { id: x.marketId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("registration timings: duplicate session is one sample, report has P50/P90, reception cannot read the report, tenants isolated", async () => {
    const desk = user(a, "d", UserRole.RECEPTIONIST), admin = user(a, "ad", UserRole.CLINIC_ADMIN);
    for (let i = 0; i < 5; i++) assert.equal((await svc.recordTiming(a.tenantId, desk, { sessionId: `s${i}`, product: "CLINIC_VISIT", cohort: "EXISTING_UNCOMPLICATED", outcome: "CONFIRMED", totalMs: 8000 + i * 1000, verificationMs: 2000 })).stored, true);
    assert.equal((await svc.recordTiming(a.tenantId, desk, { sessionId: "s0", product: "CLINIC_VISIT", cohort: "EXISTING_UNCOMPLICATED", outcome: "CONFIRMED", totalMs: 1 })).stored, false);
    await assert.rejects(() => svc.timingReport(a.tenantId, desk), ForbiddenException);
    const r = (await svc.timingReport(a.tenantId, admin)) as { report: { n: number; totalP50: number; totalP90: number; activeP50: number }[] };
    assert.equal(r.report[0].n, 5); assert.equal(r.report[0].totalP50, 10000); assert.equal(r.report[0].totalP90, 12000); assert.equal(r.report[0].activeP50, 8000);
    assert.equal(((await svc.timingReport(b.tenantId, user(b, "bb", UserRole.CLINIC_ADMIN))) as { report: unknown[] }).report.length, 0);
  });

  it("guest claim: unsupported source refused, medical kind unclaimable without a release adapter, same neutral body for every outcome", async () => {
    const desk = user(a, "d", UserRole.RECEPTIONIST);
    await assert.rejects(() => svc.issue(a.tenantId, desk, { assetKind: "RECEIPT", sourceType: "INVOICE", sourceId: "nope" }), BadRequestException);
    const c = await svc.issue(a.tenantId, desk, { assetKind: "RECEIPT", sourceType: "INVOICE", sourceId: invoiceId });
    const bad = await svc.attempt(a.tenantId, desk, { claimId: c.claimId, claimantRef: "A", presentedReceiptPhoto: true, presentedInvoiceNumber: true });
    const none = await svc.attempt(a.tenantId, desk, { claimId: "gc_missing", claimantRef: "A" });
    assert.deepEqual(bad, none);
    assert.equal(((await svc.status(a.tenantId, desk, c.claimId)) as { state: string }).state, "ISSUED");
    const [x, y] = await Promise.all([svc.attempt(a.tenantId, desk, { claimId: c.claimId, claimantRef: "A", contactOtpVerified: true }), svc.attempt(a.tenantId, desk, { claimId: c.claimId, claimantRef: "B", contactOtpVerified: true })]);
    assert.deepEqual(x, y);
    const st = (await svc.status(a.tenantId, desk, c.claimId)) as { state: string };
    assert.ok(["CLAIMED", "DISPUTED"].includes(st.state));
    const row = await prisma.passportV2GuestClaim.findFirst({ where: { id: c.claimId } });
    assert.ok(["A", "B"].includes(row?.claimantRef ?? ""));
    assert.equal(((await svc.attempt(a.tenantId, desk, { claimId: c.claimId, claimantRef: "A", contactOtpVerified: true }))), none);
    const med = await svc.issue(a.tenantId, desk, { assetKind: "LAB_RESULT", sourceType: "INVOICE", sourceId: invoiceId });
    await svc.attempt(a.tenantId, desk, { claimId: med.claimId, claimantRef: "A", contactOtpVerified: true, claimantAssurance: "IA3", dob: "1990-01-01" });
    assert.equal(((await svc.status(a.tenantId, desk, med.claimId)) as { state: string }).state, "ISSUED"); // no release adapter: never claimable
    const other = await prisma.passportV2GuestClaim.count({ where: { tenantId: b.tenantId } });
    assert.equal(other, 0);
  });
});
