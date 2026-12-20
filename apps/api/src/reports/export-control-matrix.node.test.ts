/**
 * D-51 — the export-control matrix (role × export type × field set × scope × audit) is complete,
 * closed (default-deny) and the RP-02 helpers behave as the matrix says. Pure unit test, no DB.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import {
  CLINIC_EXPORT_SURFACES,
  normaliseReportExportFormat,
  mayExportPatientIdentifiers,
  redactReportExportRows,
  redactedReportExportFields,
  REPORT_EXPORT_AUDIT_ACTION,
  REPORT_EXPORT_CONTROLS,
  REPORT_EXPORT_FORMATS,
  REPORT_EXPORT_MATRIX_KEYS,
  reportExportControl,
  RP02_REPORT_EXPORT_TYPE,
} from "./export-control-matrix";
import { MONEY_REPORT_KEYS, REPORT_EXPORT_KEYS } from "./report-export-format";

const user = (role: UserRole, extra: Partial<JwtUser> = {}): JwtUser => ({
  userId: `u-${role.toLowerCase()}`,
  tenantId: "tenant-1",
  email: `${role.toLowerCase()}@test.local`,
  role,
  additionalRoles: [],
  isTenantOwner: false,
  ...extra,
});

describe("D-51 export-control matrix — RP-02 rows", () => {
  it("has exactly one control per report key, in the same order as the report-format key list", () => {
    assert.deepEqual(REPORT_EXPORT_MATRIX_KEYS, REPORT_EXPORT_KEYS);
    assert.deepEqual(Object.keys(REPORT_EXPORT_CONTROLS), [...REPORT_EXPORT_KEYS]);
    for (const key of REPORT_EXPORT_KEYS) {
      const control = reportExportControl(key);
      assert.ok(control, `${key} has a matrix row`);
      assert.equal(control.exportType, key);
      assert.equal(control.scope, "tenant-or-clinic");
      assert.equal(control.auditAction, REPORT_EXPORT_AUDIT_ACTION);
    }
    assert.equal(reportExportControl("not-a-report"), null, "unknown export types have no matrix row");
  });

  it("the money-bearing flag matches MONEY_REPORT_KEYS for every report key", () => {
    for (const key of REPORT_EXPORT_KEYS) {
      assert.equal(
        REPORT_EXPORT_CONTROLS[key].requiresMoneyVisibility,
        MONEY_REPORT_KEYS.has(key),
        `${key} money flag`,
      );
    }
  });

  it("only payments declares patient-identifier fields, and the audit wording is the existing reports.export_downloaded", () => {
    assert.equal(REPORT_EXPORT_AUDIT_ACTION, "reports.export_downloaded");
    assert.equal(RP02_REPORT_EXPORT_TYPE, "rp02-report");
    for (const key of REPORT_EXPORT_KEYS) {
      const fields = REPORT_EXPORT_CONTROLS[key].patientIdentifierFields;
      if (key === "payments") assert.deepEqual(fields, ["patient", "mrn"]);
      else assert.deepEqual(fields, [], `${key} declares no patient-identifier field`);
    }
  });
});

describe("D-51 export-control matrix — format allowlist (default-deny)", () => {
  it("allows only xlsx and pdf, keeps the absent-format xlsx default, and refuses everything else", () => {
    assert.deepEqual(REPORT_EXPORT_FORMATS, ["xlsx", "pdf"]);
    assert.equal(normaliseReportExportFormat(undefined), "xlsx");
    assert.equal(normaliseReportExportFormat(null), "xlsx");
    assert.equal(normaliseReportExportFormat(""), "xlsx");
    assert.equal(normaliseReportExportFormat("  "), "xlsx");
    assert.equal(normaliseReportExportFormat("xlsx"), "xlsx");
    assert.equal(normaliseReportExportFormat("XLSX"), "xlsx");
    assert.equal(normaliseReportExportFormat("pdf"), "pdf");
    assert.equal(normaliseReportExportFormat(" PDF "), "pdf");
    for (const bad of ["csv", "json", "html", "xml", "xls", "xlsx2", "pdf;x", "../pdf"]) {
      assert.equal(normaliseReportExportFormat(bad), null, `${bad} is not on the allowlist`);
    }
  });
});

describe("D-51 export-control matrix — field-level authorization", () => {
  it("tenant owner may receive patient identifiers", () => {
    assert.equal(mayExportPatientIdentifiers(user(UserRole.FINANCE_OFFICER, { isTenantOwner: true })), true);
    assert.deepEqual(redactedReportExportFields(user(UserRole.GROUP_ADMIN, { isTenantOwner: true }), "payments"), []);
  });

  it("a role whose default navigation includes patient records keeps the identifiers; FINANCE_OFFICER does not", () => {
    for (const role of [
      UserRole.GROUP_ADMIN,
      UserRole.GROUP_SUPERVISOR,
      UserRole.CLINIC_ADMIN,
      UserRole.BRANCH_MANAGER,
      UserRole.PHYSICIAN,
    ]) {
      assert.equal(mayExportPatientIdentifiers(user(role)), true, `${role} is a patient-record role`);
      assert.deepEqual(redactedReportExportFields(user(role), "payments"), [], `${role} keeps identifiers`);
    }
    assert.equal(mayExportPatientIdentifiers(user(UserRole.FINANCE_OFFICER)), false);
    assert.deepEqual(redactedReportExportFields(user(UserRole.FINANCE_OFFICER), "payments"), ["patient", "mrn"]);
    // Front-desk roles do have the patients tab: the money gate (not this field gate) is what refuses them payments.
    assert.equal(mayExportPatientIdentifiers(user(UserRole.RECEPTIONIST)), true);
    assert.deepEqual(redactedReportExportFields(user(UserRole.RECEPTIONIST), "payments"), []);
  });

  it("additionalRoles count (effective roles) and a missing viewer fails closed", () => {
    const financeWithPhysician = user(UserRole.FINANCE_OFFICER, { additionalRoles: [UserRole.PHYSICIAN] });
    assert.equal(mayExportPatientIdentifiers(financeWithPhysician), true);
    assert.deepEqual(redactedReportExportFields(financeWithPhysician, "payments"), []);

    assert.equal(mayExportPatientIdentifiers(undefined), false);
    assert.equal(mayExportPatientIdentifiers(null), false);
    assert.deepEqual(redactedReportExportFields(undefined, "payments"), ["patient", "mrn"]);
    assert.deepEqual(redactedReportExportFields(undefined, "operations"), [], "keys without identifiers have nothing to drop");
  });

  it("redactReportExportRows drops the listed columns without mutating the source rows", () => {
    const rows = [
      { date: "2030-01-15", patient: "Ada Lovelace", mrn: "MRN-777", amount: 125.5, paymentId: "pay-1" },
      { date: "2030-01-16", patient: "Grace Hopper", mrn: "MRN-778", amount: 10, paymentId: "pay-2" },
    ];
    const snapshot = JSON.stringify(rows);
    const redacted = redactReportExportRows(rows, ["patient", "mrn"]);
    assert.deepEqual(redacted, [
      { date: "2030-01-15", amount: 125.5, paymentId: "pay-1" },
      { date: "2030-01-16", amount: 10, paymentId: "pay-2" },
    ]);
    assert.ok(!JSON.stringify(redacted).includes("Ada") && !JSON.stringify(redacted).includes("MRN-777"));
    assert.equal(JSON.stringify(rows), snapshot, "input rows are untouched");
    assert.deepEqual(redactReportExportRows(rows, []), rows, "no field list means no change");
  });
});

describe("D-51 export-control matrix — consolidated register", () => {
  it("lists each reviewed export surface once with role gate, scope, field set, download rule and audit actions", () => {
    const ids = CLINIC_EXPORT_SURFACES.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, "surface ids are unique");
    for (const expected of [
      "rp02-report",
      "sc05-tenant-export",
      "cm10-accountant-export",
      "admin-org-backup",
      "admin-sync-sql",
      "admin-sync-documents",
      "kiorly-commissions",
    ]) {
      assert.ok(ids.includes(expected), `${expected} is in the register`);
    }
    for (const surface of CLINIC_EXPORT_SURFACES) {
      assert.ok(surface.routes.length > 0, `${surface.id} routes`);
      for (const part of [surface.roleGate, surface.scope, surface.fieldSet, surface.download]) {
        assert.ok(part.trim().length > 0, `${surface.id} has a non-empty role/scope/field/download rule`);
      }
      assert.ok(surface.auditActions.length > 0, `${surface.id} names its audit action(s)`);
      assert.ok(
        surface.auditActions.every((a) => /^[A-Za-z0-9_.]+$/.test(a)),
        `${surface.id} audit actions are plain action names`,
      );
    }
    const rp02 = CLINIC_EXPORT_SURFACES.find((s) => s.id === RP02_REPORT_EXPORT_TYPE)!;
    assert.deepEqual(rp02.auditActions, ["reports.export_downloaded"]);
    assert.equal(rp02.download, "Synchronous authenticated stream (no download token)");
  });

  it("states the token scoping/expiry of the two token-based families", () => {
    const sc05 = CLINIC_EXPORT_SURFACES.find((s) => s.id === "sc05-tenant-export")!;
    assert.match(sc05.download, /72h TTL/);
    assert.match(sc05.download, /TENANT\/PATIENT scope family/);
    assert.match(sc05.download, /revocable/);
    const org = CLINIC_EXPORT_SURFACES.find((s) => s.id === "admin-org-backup")!;
    assert.match(org.download, /72h TTL/);
    assert.match(org.download, /ORG_SQL\/ORG_DOCUMENTS\/ORG_FULL scope family/);
  });
});
