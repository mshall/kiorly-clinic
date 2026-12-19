/**
 * D-51 — RP-02 report-export authorization matrix enforcement, without a database.
 *
 * - field-level authorization: `payments` carries patient name + MRN; a role that may export the
 *   money report but may not view patient records (FINANCE_OFFICER) gets the ledger with those two
 *   columns dropped from BOTH encodings and no identifier value anywhere in the artifact;
 *   the owner / a patient-record role still gets the full row set.
 * - default-deny: an export without a principal is refused (the money + field gates are never
 *   skipped); an unsupported format is refused instead of being coerced to xlsx.
 * - audit: every allowed export writes exactly one `reports.export_downloaded` row carrying the
 *   matrix `exportType` and the names of the dropped columns (never a value); denied exports write none.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { FinancialVisibilityOverride, UserRole } from "@prisma/client";
import type { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { ReportsExportService } from "./reports-export.service";
import type { ReportsService } from "./reports.service";

type AuditEvent = Parameters<AuditService["recordEvent"]>[0];

const PATIENT_NAME = "Ada Lovelace";
const PATIENT_NAME_AR = "عبدالله النجار";
const PATIENT_MRN = "MRN-777-D51";
const PAYMENT_ID = "pay-d51-1";

const owner: JwtUser = {
  userId: "user-owner",
  tenantId: "tenant-1",
  email: "owner@test.local",
  role: UserRole.GROUP_ADMIN,
  roles: [UserRole.GROUP_ADMIN],
  additionalRoles: [],
  isTenantOwner: true,
} as JwtUser;

const groupAdminNotOwner: JwtUser = {
  userId: "user-group-admin",
  tenantId: "tenant-1",
  email: "group-admin@test.local",
  role: UserRole.GROUP_ADMIN,
  additionalRoles: [],
  isTenantOwner: false,
} as JwtUser;

const finance: JwtUser = {
  userId: "user-finance",
  tenantId: "tenant-1",
  email: "finance@test.local",
  role: UserRole.FINANCE_OFFICER,
  additionalRoles: [],
  isTenantOwner: false,
} as JwtUser;

const receptionist: JwtUser = {
  userId: "user-desk",
  tenantId: "tenant-1",
  email: "desk@test.local",
  role: UserRole.RECEPTIONIST,
  additionalRoles: [],
  isTenantOwner: false,
} as JwtUser;

function buildService(overrideRow?: Record<string, unknown>) {
  const events: AuditEvent[] = [];
  const payment = {
    id: PAYMENT_ID,
    createdAt: new Date("2030-01-15T10:00:00.000Z"),
    totalAmount: 125.5,
    currency: "EGP",
    clinicId: "clinic-1",
    patient: {
      mrn: PATIENT_MRN,
      firstNameEn: "Ada",
      lastNameEn: "Lovelace",
      firstNameAr: PATIENT_NAME_AR,
      lastNameAr: "",
    },
    allocations: [],
  };
  const prisma = {
    clinic: {
      findFirst: async () => ({ id: "clinic-1", timezone: "UTC" }),
    },
    tenant: { findFirst: async () => null },
    userMoneyVisibilityOverride: { findFirst: async () => overrideRow ?? null },
    billingPayment: { findMany: async () => [payment] },
    revenueEntry: { findMany: async () => [] },
  } as unknown as PrismaService;
  // payments rows do not call ReportsService; an empty stub keeps the constructor honest.
  const reports = {} as unknown as ReportsService;
  const audit = {
    recordEvent: async (event: AuditEvent) => {
      events.push(event);
    },
  } as unknown as AuditService;
  return { service: new ReportsExportService(prisma, reports, audit), events };
}

const FROM = "2030-01-01";
const TO = "2030-01-31";

function errorCode(err: unknown): string | undefined {
  const response = (err as { getResponse?: () => unknown }).getResponse?.();
  return response && typeof response === "object" ? (response as { code?: string }).code : undefined;
}

describe("D-51 RP-02 report export — field-level authorization", () => {
  it("owner receives the full payments row set, including patient name and MRN, and the audit row says nothing was dropped", async () => {
    const { service, events } = buildService();
    const result = await service.export("tenant-1", "payments", "xlsx", FROM, TO, undefined, owner);

    assert.deepEqual(result.redactedFields, []);
    assert.equal(result.rowCount, 1);
    const xml = result.body.toString("utf8");
    assert.ok(xml.includes(PATIENT_NAME), "owner xlsx contains the patient name");
    assert.ok(xml.includes(PATIENT_MRN), "owner xlsx contains the patient MRN");
    assert.ok(xml.includes(PAYMENT_ID));

    assert.equal(events.length, 1);
    const event = events[0]!;
    assert.equal(event.action, "reports.export_downloaded");
    assert.equal(event.actorId, "user-owner");
    assert.equal(event.resource, "Report");
    assert.equal(event.resourceId, "payments");
    assert.equal(event.metadata?.exportType, "rp02-report");
    assert.deepEqual(event.metadata?.redactedFields, []);
  });

  it("a non-owner GROUP_ADMIN (role whose default navigation includes patient records) keeps the patient identifiers", async () => {
    const { service, events } = buildService();
    const result = await service.export("tenant-1", "payments", "xlsx", FROM, TO, undefined, groupAdminNotOwner);
    assert.deepEqual(result.redactedFields, []);
    assert.ok(result.body.toString("utf8").includes(PATIENT_NAME));
    assert.deepEqual(events[0]!.metadata?.redactedFields, []);
  });

  it("FINANCE_OFFICER: allowed to export the payments ledger, but patient name and MRN are dropped from xlsx, PDF and audit metadata values", async () => {
    for (const format of ["xlsx", "pdf"] as const) {
      const { service, events } = buildService();
      const result = await service.export("tenant-1", "payments", format, FROM, TO, undefined, finance);

      assert.equal(result.key, "payments");
      assert.equal(result.format, format);
      assert.deepEqual(result.redactedFields, ["patient", "mrn"]);
      assert.equal(result.rowCount, 1, "the payment row itself is still exported");

      const text = result.body.toString(format === "pdf" ? "latin1" : "utf8");
      assert.ok(!text.includes(PATIENT_NAME), `${format}: patient name must not appear in the artifact`);
      assert.ok(!text.includes("Lovelace"), `${format}: no name fragment may appear in the artifact`);
      assert.ok(!text.includes(PATIENT_MRN), `${format}: MRN must not appear in the artifact`);
      assert.ok(!text.includes(PATIENT_NAME_AR), `${format}: Arabic name must not appear in the artifact`);
      // The finance ledger is still useful: payment id, amount, currency and method/headers survive.
      assert.ok(text.includes(PAYMENT_ID), `${format}: paymentId stays`);
      assert.ok(text.includes("paymentId"), `${format}: paymentId header stays`);
      assert.ok(text.includes("125.5"), `${format}: amount stays`);

      assert.equal(events.length, 1, `${format}: exactly one audit row`);
      const event = events[0]!;
      assert.equal(event.action, "reports.export_downloaded");
      assert.equal(event.actorId, "user-finance");
      assert.equal(event.metadata?.exportType, "rp02-report");
      assert.deepEqual(event.metadata?.redactedFields, ["patient", "mrn"]);
      assert.ok(
        !JSON.stringify(event.metadata).includes(PATIENT_NAME) &&
          !JSON.stringify(event.metadata).includes(PATIENT_MRN),
        "audit metadata names the dropped columns only — never a patient value",
      );
    }
  });

  it("non-identifier report keys are unaffected for FINANCE_OFFICER (no columns dropped)", async () => {
    const reports = {
      operationsReport: async () => ({
        noShow: { rate: 0 },
        utilisation: { rate: 0 },
        revenuePerDoctorHour: 0,
        newVsReturning: { newPatients: 0 },
        bookingSources: [],
      }),
    } as unknown as ReportsService;
    const audit = { recordEvent: async () => undefined } as unknown as AuditService;
    const prisma = {
      clinic: { findFirst: async () => ({ id: "clinic-1", timezone: "UTC" }) },
      tenant: { findFirst: async () => null },
      userMoneyVisibilityOverride: { findFirst: async () => null },
    } as unknown as PrismaService;
    const svc = new ReportsExportService(prisma, reports, audit);
    const result = await svc.export("tenant-1", "operations", "xlsx", FROM, TO, undefined, finance);
    assert.deepEqual(result.redactedFields, []);
    assert.ok(result.rowCount > 0);
  });
});

describe("D-51 RP-02 report export — default-deny and audit", () => {
  it("refuses a missing principal with 403 EXPORT_PRINCIPAL_REQUIRED and writes no audit row", async () => {
    const { service, events } = buildService();
    await assert.rejects(
      () => service.export("tenant-1", "payments", "xlsx", FROM, TO, undefined, undefined),
      (err: unknown) =>
        err instanceof ForbiddenException &&
        err.getStatus() === 403 &&
        errorCode(err) === "EXPORT_PRINCIPAL_REQUIRED",
    );
    assert.equal(events.length, 0);
  });

  it("refuses an unsupported export format (never coerces it to xlsx) with 400 EXPORT_FORMAT_UNSUPPORTED and writes no audit row", async () => {
    const { service, events } = buildService();
    for (const bad of ["csv", "json", "html", "xlsx;drop"]) {
      await assert.rejects(
        () => service.export("tenant-1", "payments", bad, FROM, TO, undefined, owner),
        (err: unknown) =>
          err instanceof BadRequestException &&
          err.getStatus() === 400 &&
          errorCode(err) === "EXPORT_FORMAT_UNSUPPORTED",
        `${bad} must be refused`,
      );
    }
    assert.equal(events.length, 0);
    // absent format keeps the documented xlsx default
    const ok = await service.export("tenant-1", "payments", undefined, FROM, TO, undefined, owner);
    assert.equal(ok.format, "xlsx");
    assert.equal(events.length, 1);
  });

  it("refuses an unknown export type with 404 and writes no audit row", async () => {
    const { service, events } = buildService();
    await assert.rejects(
      () => service.export("tenant-1", "not-a-report", "xlsx", FROM, TO, undefined, owner),
      (err: unknown) => err instanceof NotFoundException,
    );
    assert.equal(events.length, 0);
  });

  it("denies a money export to a role without money visibility (RECEPTIONIST) with 403 and writes no audit row", async () => {
    const { service, events } = buildService();
    await assert.rejects(
      () => service.export("tenant-1", "payments", "xlsx", FROM, TO, undefined, receptionist),
      (err: unknown) =>
        err instanceof ForbiddenException &&
        err.getStatus() === 403 &&
        errorCode(err) === "MONEY_VISIBILITY_DENIED",
    );
    assert.equal(events.length, 0);
  });

  it("a per-user HIDE override still denies FINANCE_OFFICER with no audit row", async () => {
    const { service, events } = buildService({
      operationsOverride: FinancialVisibilityOverride.HIDE_VISIBILITY_AND_EDIT,
    });
    await assert.rejects(
      () => service.export("tenant-1", "payments", "xlsx", FROM, TO, undefined, finance),
      (err: unknown) =>
        err instanceof ForbiddenException && errorCode(err) === "MONEY_VISIBILITY_DENIED",
    );
    assert.equal(events.length, 0);
  });
});
