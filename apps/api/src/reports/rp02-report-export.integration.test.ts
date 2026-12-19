import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { FinancialVisibilityOverride, PrismaClient, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { ReportsExportService } from "./reports-export.service";
import { ReportsService } from "./reports.service";
import { createPrismaClient } from "../prisma/create-prisma-client";

function isMoneyDenied(err: unknown): boolean {
  return (
    err instanceof ForbiddenException &&
    JSON.stringify(err.getResponse()).includes("MONEY_VISIBILITY_DENIED")
  );
}

const prisma = createPrismaClient();
const AUDIT_ACTION = "reports.export_downloaded";

describe("RP-02 report export integration", () => {
  let tenantId: string;
  let clinicId: string;
  let exports: ReportsExportService;
  let owner: JwtUser;
  let receptionist: JwtUser;

  before(async () => {
    await prisma.$connect();
    const clinic = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" } });
    tenantId = clinic.tenantId;
    clinicId = clinic.id;
    const ownerRow = await prisma.user.findFirstOrThrow({
      where: { tenantId, isTenantOwner: true },
      select: { id: true, role: true, additionalRoles: true, email: true },
    });
    owner = {
      userId: ownerRow.id,
      tenantId,
      email: ownerRow.email,
      role: ownerRow.role,
      roles: [ownerRow.role, ...ownerRow.additionalRoles],
    } as JwtUser;

    const desk = await prisma.user.findFirst({
      where: {
        tenantId,
        OR: [{ role: UserRole.RECEPTIONIST }, { additionalRoles: { has: UserRole.RECEPTIONIST } }],
      },
      select: { id: true, role: true, additionalRoles: true, email: true },
    });
    receptionist = desk
      ? ({
          userId: desk.id,
          tenantId,
          email: desk.email,
          role: desk.role,
          roles: [desk.role, ...desk.additionalRoles],
        } as JwtUser)
      : ({
          userId: "missing-desk",
          tenantId,
          email: "desk@test.local",
          role: UserRole.RECEPTIONIST,
          roles: [UserRole.RECEPTIONIST],
        } as JwtUser);

    const reports = new ReportsService(prisma as unknown as PrismaService, {
      ensureForRange: async () => undefined,
    } as never);
    exports = new ReportsExportService(
      prisma as unknown as PrismaService,
      reports,
      new AuditService(prisma as unknown as PrismaService),
    );
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("owner can export payments as xlsx and the download is audited; RBAC money hide denies without audit", async () => {
    const auditWhere = { tenantId, action: AUDIT_ACTION };
    const beforeExport = await prisma.auditLog.count({ where: auditWhere });
    const result = await exports.export(tenantId, "payments", "xlsx", "2020-01-01", "2030-12-31", undefined, owner);
    assert.equal(result.format, "xlsx");
    assert.ok(result.body.length > 50);
    assert.ok(result.filename.includes("payments"));
    assert.ok(result.contentType.includes("excel"));

    assert.equal(await prisma.auditLog.count({ where: auditWhere }), beforeExport + 1);
    const row = await prisma.auditLog.findFirstOrThrow({
      where: { ...auditWhere, actorId: owner.userId, resourceId: "payments" },
      orderBy: { createdAt: "desc" },
    });
    assert.equal(row.tenantId, tenantId);
    assert.equal(row.actorId, owner.userId);
    assert.equal(row.clinicId, null);
    assert.equal(row.resource, "Report");
    assert.equal(row.resourceId, "payments");
    const meta = row.metadata as Record<string, unknown>;
    assert.deepEqual(
      Object.keys(meta).sort(),
      ["clinicId", "exportType", "fileName", "format", "from", "key", "redactedFields", "rowCount", "to"],
      "audit metadata is the export envelope only — no patient rows or record-level fields",
    );
    assert.equal(meta.exportType, "rp02-report");
    assert.deepEqual(meta.redactedFields, []);
    assert.equal(meta.key, "payments");
    assert.equal(meta.format, "xlsx");
    assert.equal(meta.from, "2020-01-01");
    assert.equal(meta.to, "2030-12-31");
    assert.equal(meta.clinicId, null);
    assert.equal(meta.rowCount, result.rowCount);
    assert.equal(meta.fileName, result.filename);

    await prisma.userMoneyVisibilityOverride.upsert({
      where: { userId: owner.userId },
      create: {
        tenantId,
        userId: owner.userId,
        operationsOverride: FinancialVisibilityOverride.HIDE_VISIBILITY_AND_EDIT,
      },
      update: { operationsOverride: FinancialVisibilityOverride.HIDE_VISIBILITY_AND_EDIT },
    });
    try {
      const beforeDenied = await prisma.auditLog.count({ where: auditWhere });
      await assert.rejects(
        () => exports.export(tenantId, "payments", "xlsx", "2020-01-01", "2030-12-31", undefined, owner),
        isMoneyDenied,
      );
      assert.equal(await prisma.auditLog.count({ where: auditWhere }), beforeDenied);
    } finally {
      await prisma.userMoneyVisibilityOverride.deleteMany({ where: { userId: owner.userId } });
    }
  });

  it("receptionist without money role is denied payments export", async () => {
    if (receptionist.userId === "missing-desk") return;
    const auditWhere = { tenantId, action: AUDIT_ACTION };
    const beforeDenied = await prisma.auditLog.count({ where: auditWhere });
    await assert.rejects(
      () => exports.export(tenantId, "payments", "pdf", "2020-01-01", "2030-12-31", undefined, receptionist),
      isMoneyDenied,
    );
    assert.equal(await prisma.auditLog.count({ where: auditWhere }), beforeDenied);
  });

  it("failed exports (unknown key) are not audited; a PDF export with a clinic filter records it", async () => {
    const auditWhere = { tenantId, action: AUDIT_ACTION };
    const beforeExport = await prisma.auditLog.count({ where: auditWhere });
    await assert.rejects(
      () => exports.export(tenantId, "not-a-report", "xlsx", "2020-01-01", "2030-12-31", undefined, owner),
      (err: unknown) => err instanceof NotFoundException,
    );
    assert.equal(await prisma.auditLog.count({ where: auditWhere }), beforeExport);

    const result = await exports.export(tenantId, "operations", "pdf", "2030-01-01", "2030-01-31", clinicId, owner);
    assert.equal(result.format, "pdf");
    assert.equal(await prisma.auditLog.count({ where: auditWhere }), beforeExport + 1);
    const row = await prisma.auditLog.findFirstOrThrow({
      where: { ...auditWhere, actorId: owner.userId, resourceId: "operations" },
      orderBy: { createdAt: "desc" },
    });
    assert.equal(row.clinicId, clinicId);
    const meta = row.metadata as Record<string, unknown>;
    assert.deepEqual(Object.keys(meta).sort(), [
      "clinicId",
      "exportType",
      "fileName",
      "format",
      "from",
      "key",
      "redactedFields",
      "rowCount",
      "to",
    ]);
    assert.equal(meta.key, "operations");
    assert.equal(meta.format, "pdf");
    assert.equal(meta.from, "2030-01-01");
    assert.equal(meta.to, "2030-01-31");
    assert.equal(meta.clinicId, clinicId);
    assert.equal(meta.rowCount, result.rowCount);
    assert.equal(meta.fileName, result.filename);
    assert.equal(row.resource, "Report");
    assert.equal(row.resourceId, "operations");
  });

  it("schedule upsert persists weekly delivery prefs", async () => {
    const row = await exports.putSchedule(tenantId, {
      enabled: true,
      format: "pdf",
      reportKeys: ["payments", "operations"],
      dayOfWeek: 1,
      hourLocal: 9,
      channelEmail: true,
      channelWhatsApp: true,
    });
    assert.equal(row.format, "pdf");
    assert.equal(row.dayOfWeek, 1);
    const got = await exports.getSchedule(tenantId);
    assert.equal(got.enabled, true);
  });
});
