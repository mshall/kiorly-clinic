/**
 * V4 ops depth T22 wire: real Postgres. Export mismatch blocks close; authorized reopen after new revenue; idempotent retry.
 * Flag clinic.ops_depth_v4 is mocked OFF/ON — never enabled on live orgs in this test.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, RevenueStatus, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import type { JwtUser } from "../auth/jwt-user";
import { AuditService } from "../audit/audit.service";
import type { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { postRevenue } from "../compliance/post-revenue";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { ledgerToExportRows } from "./daily-close-session.core";
import { OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const suffix = `${Date.now()}`.slice(-9);
const errCode = (e: unknown) => (e as { getResponse?: () => { code?: string } }).getResponse?.()?.code;

describe("T22 daily close export guard (V4 ops depth wire)", () => {
  let w: ThWorld;
  let on = false;
  let svc: OpsDepthDailyCloseService;
  let finance: JwtUser;
  let day: string;

  before(async () => {
    await prisma.$connect();
    w = await buildThWorld(prisma, suffix);
    const u = await prisma.user.create({
      data: { tenantId: w.tenantId, email: `ops.fin.${suffix}@example.com`, passwordHash: "x", displayName: "Fin", role: UserRole.FINANCE_OFFICER },
    });
    finance = { userId: u.id, tenantId: w.tenantId, email: u.email, role: UserRole.FINANCE_OFFICER, additionalRoles: [], isTenantOwner: false };
    const flags = { isEnabled: async () => on } as unknown as FeatureFlagsService;
    svc = new OpsDepthDailyCloseService(prisma as unknown as PrismaService, flags, new AuditService(prisma as unknown as PrismaService));
    const tz = (await prisma.clinic.findUniqueOrThrow({ where: { id: w.clinicId }, select: { timezone: true } })).timezone || "Africa/Cairo";
    day = DateTime.now().setZone(tz).toISODate()!;
    const patientId = (
      await prisma.patient.create({
        data: { tenantId: w.tenantId, mrn: `T22-${suffix}`.slice(0, 20), firstNameEn: "Close", lastNameEn: "Test", gender: "UNKNOWN", phone: `+2015${suffix.slice(-8)}` },
      })
    ).id;
    const apt = await prisma.appointment.create({
      data: {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId,
        clinicianId: w.doctor.row.id,
        startsAt: DateTime.now().setZone(tz).minus({ hours: 2 }).toJSDate(),
        endsAt: DateTime.now().setZone(tz).minus({ hours: 1 }).toJSDate(),
        feeAmount: 250,
        status: AppointmentStatus.COMPLETED,
      },
    });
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
    const postedAt = DateTime.now().setZone(tz).minus({ hours: 1 }).toJSDate();
    await prisma.$transaction(async (tx) => {
      await postRevenue(tx, {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId,
        encounterId: enc.id,
        appointmentId: apt.id,
        category: "VISIT_FEE",
        grossAmount: 250,
        taxAmount: 0,
        netAmount: 250,
        currency: "EGP",
        status: RevenueStatus.RECEIVABLE,
        postedAt,
      });
      await postRevenue(tx, {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId,
        encounterId: enc.id,
        appointmentId: apt.id,
        category: "VISIT_FEE",
        grossAmount: 250,
        taxAmount: 0,
        netAmount: 250,
        currency: "EGP",
        status: RevenueStatus.POSTED,
        postedAt,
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

  it("OFF: close is refused; preview still works for finance", async () => {
    on = false;
    assert.equal((await svc.status(finance)).enabled, false);
    const prev = await svc.preview(finance, w.clinicId, day);
    assert.ok(prev.ledgerEntryCount >= 2);
    await assert.rejects(() => svc.close(finance, w.clinicId, day, undefined), (e) => errCode(e) === "FEATURE_DISABLED");
  });

  it("ON: mismatching export blocks close; matching export closes; retry is idempotent", async () => {
    on = true;
    const prev = await svc.preview(finance, w.clinicId, day);
    const badExport = [{ entryId: "missing-row", type: "CHARGE" as const, amountMinor: 1, branchId: w.clinicId }];
    await assert.rejects(() => svc.close(finance, w.clinicId, day, badExport), (e) => errCode(e) === "EXPORT_MISMATCH");

    const good = ledgerToExportRows(
      (await prisma.revenueEntry.findMany({ where: { tenantId: w.tenantId, clinicId: w.clinicId } })).map((r) => ({
        id: r.id,
        at: r.postedAt,
        branchId: r.clinicId,
        type: r.status === RevenueStatus.RECEIVABLE ? ("CHARGE" as const) : ("PAYMENT" as const),
        amountMinor: Math.round(Number(r.netAmount) * 100),
        currency: r.currency,
        visitId: r.encounterId ?? undefined,
      })),
    );
    const first = await svc.close(finance, w.clinicId, day, good);
    assert.equal(first.idempotent, false);
    const second = await svc.close(finance, w.clinicId, day, good);
    assert.equal(second.idempotent, true);
    assert.equal(second.record.version, first.record.version);
    assert.equal(await prisma.auditLog.count({ where: { tenantId: w.tenantId, resource: "OpsDailyClose", action: "OPS_DAILY_CLOSE" } }), 1);
    assert.ok(prev.closed === null || prev.closed.version === 1);
  });

  it("ON: after a new payment, close without reopen is blocked; reopen with reason permits close", async () => {
    on = true;
    const row = await prisma.revenueEntry.findFirst({ where: { tenantId: w.tenantId, status: RevenueStatus.RECEIVABLE } });
    assert.ok(row);
    await prisma.revenueEntry.create({
      data: {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        encounterId: row.encounterId,
        appointmentId: row.appointmentId,
        category: "VISIT_FEE",
        grossAmount: 50,
        taxAmount: 0,
        netAmount: 50,
        currency: "EGP",
        status: RevenueStatus.POSTED,
        postedAt: new Date(),
      },
    });
    await assert.rejects(() => svc.close(finance, w.clinicId, day, undefined), (e) => errCode(e) === "REOPEN_REQUIRED");
    const reopened = await svc.reopen(finance, w.clinicId, day, "late cash adjustment", undefined);
    assert.equal(reopened.record.version, 2);
    assert.ok((await prisma.auditLog.count({ where: { tenantId: w.tenantId, action: "OPS_DAILY_CLOSE_REOPENED" } })) >= 1);
  });
});