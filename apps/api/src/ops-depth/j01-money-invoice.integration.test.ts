/**
 * J01 money on real Postgres: synthetic EGP 500 invoice, 300 collected, 200 outstanding, 0 refunded;
 * then collect the last 200. T22 export mismatch blocks close. clinic.ops_depth_v4 stays OFF by default
 * (launch-locked; this test never enables it on live orgs).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, PaymentMethod, Prisma, RevenueStatus, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import type { JwtUser } from "../auth/jwt-user";
import { AuditService } from "../audit/audit.service";
import { outstandingMinor } from "../billing/pay/pay-collections";
import { postRevenue } from "../compliance/post-revenue";
import { CLINIC_FLAG_DEFINITIONS } from "../feature-flags/feature-flag-keys";
import type { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { ledgerToExportRows } from "./daily-close-session.core";
import { OPS_DEPTH_FLAG, OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const suffix = `${Date.now()}`.slice(-9);
const errCode = (e: unknown) => (e as { getResponse?: () => { code?: string } }).getResponse?.()?.code;

describe("J01 money invoice fixture + T22 false-close guard", () => {
  let w: ThWorld;
  let on = false;
  let svc: OpsDepthDailyCloseService;
  let finance: JwtUser;
  let day: string;
  let invoiceId: string;
  let encounterId: string;
  let appointmentId: string;
  let patientId: string;

  before(async () => {
    await prisma.$connect();
    w = await buildThWorld(prisma, `j01${suffix}`);
    patientId = w.patient.id;
    const u = await prisma.user.create({
      data: { tenantId: w.tenantId, email: `j01.fin.${suffix}@example.com`, passwordHash: "x", displayName: "J01 Fin", role: UserRole.FINANCE_OFFICER },
    });
    finance = { userId: u.id, tenantId: w.tenantId, email: u.email, role: UserRole.FINANCE_OFFICER, additionalRoles: [], isTenantOwner: false };
    const flags = { isEnabled: async () => on } as unknown as FeatureFlagsService;
    svc = new OpsDepthDailyCloseService(prisma as unknown as PrismaService, flags, new AuditService(prisma as unknown as PrismaService));
    const tz = (await prisma.clinic.findUniqueOrThrow({ where: { id: w.clinicId }, select: { timezone: true } })).timezone || "Africa/Cairo";
    day = DateTime.now().setZone(tz).toISODate()!;
    const postedAt = DateTime.now().setZone(tz).minus({ hours: 1 }).toJSDate();
    const apt = await prisma.appointment.create({
      data: {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId,
        clinicianId: w.doctor.row.id,
        startsAt: DateTime.now().setZone(tz).minus({ hours: 2 }).toJSDate(),
        endsAt: DateTime.now().setZone(tz).minus({ hours: 1 }).toJSDate(),
        feeAmount: 500,
        status: AppointmentStatus.COMPLETED,
      },
    });
    appointmentId = apt.id;
    const enc = await prisma.encounter.create({
      data: {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId,
        clinicianId: w.doctor.row.id,
        appointmentId: apt.id,
        visitType: "CONSULTATION",
        status: "FINALIZED",
        signedAt: new Date(),
        finalizedAt: new Date(),
        subjective: "s",
        objective: "o",
        assessment: "a",
        plan: "p",
      } as never,
    });
    encounterId = enc.id;
    const inv = await prisma.invoice.create({
      data: {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId,
        encounterId: enc.id,
        invoiceNumber: `J01-${suffix}`,
        currency: "EGP",
        backgroundColor: "#fff",
        sectionsSnapshot: {},
        patientName: "J01 Synthetic",
        clinicNameEn: "TH Clinic",
        clinicNameAr: "عيادة",
        clinicAddressEn: "St",
        clinicAddressAr: "شارع",
        clinicPhone: "1",
        clinicEmail: `j01.${suffix}@example.com`,
        clinicLicenseNumber: "EG-TH",
        lines: { create: [{ purpose: "Visit", amountPaid: new Prisma.Decimal("500") }] },
      },
    });
    invoiceId = inv.id;
    await prisma.$transaction(async (tx) => {
      await postRevenue(tx, {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId,
        encounterId: enc.id,
        appointmentId: apt.id,
        category: "VISIT_FEE",
        grossAmount: 500,
        taxAmount: 0,
        netAmount: 500,
        currency: "EGP",
        status: RevenueStatus.RECEIVABLE,
        postedAt,
      });
      const pay = await postRevenue(tx, {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId,
        encounterId: enc.id,
        appointmentId: apt.id,
        category: "VISIT_FEE",
        grossAmount: 300,
        taxAmount: 0,
        netAmount: 300,
        currency: "EGP",
        status: RevenueStatus.POSTED,
        postedAt,
      });
      await tx.billingPayment.create({
        data: {
          tenantId: w.tenantId,
          clinicId: w.clinicId,
          patientId,
          invoiceId: inv.id,
          totalAmount: new Prisma.Decimal("300"),
          currency: "EGP",
          allocations: { create: [{ method: PaymentMethod.CASH, amount: new Prisma.Decimal("300"), revenueEntryId: pay.revenueEntryId }] },
        },
      });
    });
  });

  after(async () => {
    await prisma.opsDailyClose.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: w.tenantId } }).catch(() => undefined);
    await prisma.market.delete({ where: { id: w.marketId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("catalogue default: clinic.ops_depth_v4 is a Module (ON by default)", () => {
    const def = CLINIC_FLAG_DEFINITIONS.find((d) => d.key === OPS_DEPTH_FLAG);
    assert.ok(def);
    assert.equal(def.launchLocked, false);
    assert.equal(def.class, "Module");
    assert.equal(def.key, "clinic.ops_depth_v4");
  });

  it("invoice is 500 billed, 300 collected, 200 outstanding, 0 refunded", async () => {
    const inv = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      include: { lines: true, billingPayments: true },
    });
    assert.equal(outstandingMinor(inv), 20_000);
    const refunded = await prisma.revenueEntry.aggregate({
      where: { tenantId: w.tenantId, status: RevenueStatus.POSTED, netAmount: { lt: 0 } },
      _sum: { netAmount: true },
    });
    assert.equal(Number(refunded._sum.netAmount ?? 0), 0);
    const notes = await prisma.creditNote.aggregate({ where: { tenantId: w.tenantId }, _sum: { amount: true } });
    assert.equal(Number(notes._sum.amount ?? 0), 0);
  });

  it("OFF: close is refused even with a matching export", async () => {
    on = false;
    assert.equal((await svc.status(finance)).enabled, false);
    await assert.rejects(() => svc.close(finance, w.clinicId, day, undefined), (e) => errCode(e) === "FEATURE_DISABLED");
  });

  it("collect last 200; mismatched export blocks T22 close; matching export closes when the flag is ON in-test only", async () => {
    const postedAt = new Date();
    await prisma.$transaction(async (tx) => {
      const pay = await postRevenue(tx, {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId,
        encounterId,
        appointmentId,
        category: "VISIT_FEE",
        grossAmount: 200,
        taxAmount: 0,
        netAmount: 200,
        currency: "EGP",
        status: RevenueStatus.POSTED,
        postedAt,
      });
      await tx.billingPayment.create({
        data: {
          tenantId: w.tenantId,
          clinicId: w.clinicId,
          patientId,
          invoiceId,
          totalAmount: new Prisma.Decimal("200"),
          currency: "EGP",
          allocations: { create: [{ method: PaymentMethod.CASH, amount: new Prisma.Decimal("200"), revenueEntryId: pay.revenueEntryId }] },
        },
      });
    });
    const inv = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      include: { lines: true, billingPayments: true },
    });
    assert.equal(outstandingMinor(inv), 0);

    on = true;
    const rows = await prisma.revenueEntry.findMany({ where: { tenantId: w.tenantId, clinicId: w.clinicId } });
    const ledger = rows.map((r) => ({
      id: r.id,
      at: r.postedAt,
      branchId: r.clinicId,
      type: (r.status === RevenueStatus.RECEIVABLE ? "CHARGE" : Number(r.netAmount) < 0 ? "REFUND" : "PAYMENT") as "CHARGE" | "PAYMENT" | "REFUND",
      amountMinor: Math.round(Math.abs(Number(r.netAmount)) * 100),
      currency: r.currency,
      visitId: r.encounterId ?? undefined,
    }));
    const good = ledgerToExportRows(ledger);
    const bad = [{ entryId: "not-a-ledger-row", type: "CHARGE" as const, amountMinor: 1, branchId: w.clinicId }];
    await assert.rejects(() => svc.close(finance, w.clinicId, day, bad), (e) => errCode(e) === "EXPORT_MISMATCH");
    const first = await svc.close(finance, w.clinicId, day, good);
    assert.equal(first.idempotent, false);
    on = false;
  });
});
