/** S12 G9: every successful RP-02 report export writes exactly one `reports.export_downloaded` audit row. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NotFoundException } from "@nestjs/common";
import { FinancialVisibilityOverride, UserRole } from "@prisma/client";
import type { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { ReportsExportService } from "./reports-export.service";
import type { ReportsService } from "./reports.service";

type AuditEvent = Parameters<AuditService["recordEvent"]>[0];

const owner = {
  userId: "user-owner",
  tenantId: "tenant-1",
  email: "owner@test.local",
  role: UserRole.GROUP_ADMIN,
  roles: [UserRole.GROUP_ADMIN],
  isTenantOwner: true,
} as JwtUser;

const clinic = { id: "clinic-1", timezone: "UTC" };

function buildService(overrideRow?: Record<string, unknown>) {
  const events: AuditEvent[] = [];
  const prisma = {
    clinic: {
      findFirst: async (args: { where?: { id?: string; tenantId?: string } }) => {
        if (args?.where?.id && args.where.id !== clinic.id) return null;
        return { id: clinic.id, timezone: clinic.timezone };
      },
    },
    tenant: { findFirst: async () => null },
    userMoneyVisibilityOverride: { findFirst: async () => overrideRow ?? null },
  } as unknown as PrismaService;
  const reports = {
    operationsReport: async () => ({
      noShow: { rate: 0 },
      utilisation: { rate: 0 },
      revenuePerDoctorHour: 0,
      newVsReturning: { newPatients: 0 },
      bookingSources: [],
    }),
  } as unknown as ReportsService;
  const audit = {
    recordEvent: async (event: AuditEvent) => {
      events.push(event);
    },
  } as unknown as AuditService;
  return { service: new ReportsExportService(prisma, reports, audit), events };
}

describe("RP-02 report export audit (S12 G9)", () => {
  it("successful export writes one reports.export_downloaded event with envelope metadata only", async () => {
    const { service, events } = buildService();
    const result = await service.export(
      "tenant-1",
      "operations",
      "xlsx",
      "2030-01-01",
      "2030-01-31",
      "clinic-1",
      owner,
    );
    assert.equal(events.length, 1);
    const event = events[0]!;
    assert.equal(event.action, "reports.export_downloaded");
    assert.equal(event.resource, "Report");
    assert.equal(event.resourceId, "operations");
    assert.equal(event.tenantId, "tenant-1");
    assert.equal(event.actorId, "user-owner");
    assert.equal(event.clinicId, "clinic-1");
    assert.equal(result.rowCount, 5);
    assert.deepEqual(event.metadata, {
      exportType: "rp02-report",
      key: "operations",
      format: "xlsx",
      from: "2030-01-01",
      to: "2030-01-31",
      clinicId: "clinic-1",
      rowCount: result.rowCount,
      fileName: result.filename,
      redactedFields: [],
    });
    assert.deepEqual(
      Object.keys(event.metadata ?? {}).sort(),
      ["clinicId", "exportType", "fileName", "format", "from", "key", "redactedFields", "rowCount", "to"],
      "no patient rows or record-level fields are copied into audit metadata",
    );
    assert.ok(!JSON.stringify(event.metadata).includes("rate"), "no report cell values leak into audit metadata");
  });

  it("PDF and default formats are each audited with their own format and filename", async () => {
    const { service, events } = buildService();
    const pdf = await service.export("tenant-1", "operations", "pdf", undefined, undefined, undefined, owner);
    const xls = await service.export("tenant-1", "operations", undefined, undefined, undefined, undefined, owner);
    assert.equal(events.length, 2);
    assert.equal(events[0]!.metadata?.format, "pdf");
    assert.equal(events[0]!.metadata?.fileName, pdf.filename);
    assert.equal(events[0]!.metadata?.from, null);
    assert.equal(events[0]!.metadata?.to, null);
    assert.equal(events[0]!.clinicId, null);
    assert.equal(events[1]!.metadata?.format, "xlsx");
    assert.equal(events[1]!.metadata?.fileName, xls.filename);
  });

  it("an unknown report key is refused before any audit row is written", async () => {
    const { service, events } = buildService();
    await assert.rejects(
      () => service.export("tenant-1", "not-a-report", "xlsx", "2030-01-01", "2030-01-31", undefined, owner),
      (err: unknown) => err instanceof NotFoundException,
    );
    assert.equal(events.length, 0);
  });

  it("a money-visibility denial writes no audit row", async () => {
    const { service, events } = buildService({ operationsOverride: FinancialVisibilityOverride.HIDE_VISIBILITY_AND_EDIT });
    await assert.rejects(
      () => service.export("tenant-1", "operations", "xlsx", "2030-01-01", "2030-01-31", "clinic-1", owner),
      (err: unknown) =>
        err instanceof Error && JSON.stringify((err as { getResponse?: () => unknown }).getResponse?.()).includes("MONEY_VISIBILITY_DENIED"),
    );
    assert.equal(events.length, 0);
  });

  it("a clinic filter outside the tenant stays in metadata but is not attached to the Clinic foreign key", async () => {
    const { service, events } = buildService();
    await service.export("tenant-1", "operations", "xlsx", undefined, undefined, "other-tenant-clinic", owner);
    assert.equal(events.length, 1);
    assert.equal(events[0]!.clinicId, null);
    assert.equal(events[0]!.metadata?.clinicId, "other-tenant-clinic");
  });
});
