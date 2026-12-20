/**
 * D-51 — Clinic export-control matrix.
 *
 * One place that states, for each structured export surface: who may call it (role), what it may
 * contain (field set), which rows it may read (scope), how a file is handed over (download/token)
 * and which audit action records it. The register below is the reviewable matrix; the RP-02 report
 * export controls are also enforced by `ReportsExportService`.
 *
 * Rules are additive to the existing gates — no route, audit action string, token lifetime or role
 * set is loosened here.
 */
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRoleInSet, isTenantOwnerPrincipal } from "../common/effective-roles";
import {
  MONEY_REPORT_KEYS,
  REPORT_EXPORT_KEYS,
  type ExportRow,
  type ReportExportKey,
} from "./report-export-format";
import { PATIENTS_VIEW_ROLES } from "../user-nav-tabs/nav-tab-module-roles.contract";

/** Canonical audit action for an RP-02 report export (the file is streamed in the same request, so export == download). */
export const REPORT_EXPORT_AUDIT_ACTION = "reports.export_downloaded" as const;

/** Stable matrix id written to the RP-02 audit metadata as `exportType`. */
export const RP02_REPORT_EXPORT_TYPE = "rp02-report" as const;

/** RP-02 is synchronous: only these two encodings are produced. Anything else is refused, never coerced. */
export const REPORT_EXPORT_FORMATS = ["xlsx", "pdf"] as const;
export type ReportExportFormat = (typeof REPORT_EXPORT_FORMATS)[number];

/**
 * Normalise the requested report-export format. An absent value keeps the existing `xlsx` default;
 * a present value must be on the allowlist, otherwise `null` (the caller denies the request).
 */
export function normaliseReportExportFormat(raw: string | undefined | null): ReportExportFormat | null {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "") return "xlsx";
  return (REPORT_EXPORT_FORMATS as readonly string[]).includes(value)
    ? (value as ReportExportFormat)
    : null;
}

export type ReportExportControl = {
  /** Matrix export type (`reports/:key/export`). */
  readonly exportType: ReportExportKey;
  /** Money-bearing report: the viewer's money-visibility gate (role default + per-user override) applies. */
  readonly requiresMoneyVisibility: boolean;
  /** Column names that are patient identifiers and are dropped unless the viewer may receive them. */
  readonly patientIdentifierFields: readonly string[];
  /** Row scope of the export: tenant-wide, narrowed by the caller's clinic scope / explicit clinicId. */
  readonly scope: "tenant-or-clinic";
  /** The one audit action written for a successful export of this type. */
  readonly auditAction: typeof REPORT_EXPORT_AUDIT_ACTION;
};

function reportControl(
  exportType: ReportExportKey,
  patientIdentifierFields: readonly string[] = [],
): ReportExportControl {
  return {
    exportType,
    requiresMoneyVisibility: MONEY_REPORT_KEYS.has(exportType),
    patientIdentifierFields,
    scope: "tenant-or-clinic",
    auditAction: REPORT_EXPORT_AUDIT_ACTION,
  };
}

/**
 * RP-02 report-export matrix (role gate: `reports` nav-tab role or explicit per-user grant, checked by
 * the controller; money-bearing keys additionally require money visibility — checked again in the
 * service; `payments` carries patient identifiers that are field-authorized below).
 */
export const REPORT_EXPORT_CONTROLS: Readonly<Record<ReportExportKey, ReportExportControl>> = {
  "profit-loss": reportControl("profit-loss"),
  performance: reportControl("performance"),
  operations: reportControl("operations"),
  payments: reportControl("payments", ["patient", "mrn"]),
  "clinic-breakdown": reportControl("clinic-breakdown"),
  "monthly-series": reportControl("monthly-series"),
  "patient-acquisition": reportControl("patient-acquisition"),
  "operation-acquisition": reportControl("operation-acquisition"),
  "encounter-acquisition": reportControl("encounter-acquisition"),
};

/** Every report key must have one matrix row (and no row may exist for a non-key). */
export function reportExportControl(key: string): ReportExportControl | null {
  return (REPORT_EXPORT_CONTROLS as Record<string, ReportExportControl | undefined>)[key] ?? null;
}

/**
 * Field-level authorization for patient identifiers (patient name, MRN) in exports: default-deny.
 * A principal may receive them only when they are the tenant owner or hold a role whose default
 * navigation includes patient records (`PATIENTS_VIEW_ROLES`, effective roles incl. additionalRoles).
 * Per-user nav-tab grants are deliberately not treated as permission for identifiers inside an export.
 */
export function mayExportPatientIdentifiers(viewer: JwtUser | undefined | null): boolean {
  if (!viewer) return false;
  if (isTenantOwnerPrincipal(viewer)) return true;
  return hasAnyRoleInSet(viewer, PATIENTS_VIEW_ROLES);
}

/**
 * Fields dropped from this export for this viewer. Empty array = the viewer receives the full field
 * set. Unknown keys and absent viewers fail closed (nothing is allowed to carry identifiers).
 */
export function redactedReportExportFields(
  viewer: JwtUser | undefined | null,
  key: ReportExportKey,
): string[] {
  const control = REPORT_EXPORT_CONTROLS[key];
  if (!control || control.patientIdentifierFields.length === 0) return [];
  return mayExportPatientIdentifiers(viewer) ? [] : [...control.patientIdentifierFields];
}

/** Drop the listed fields from every row (never mutates the input rows or their values). */
export function redactReportExportRows(
  rows: readonly ExportRow[],
  fields: readonly string[],
): ExportRow[] {
  if (fields.length === 0) return [...rows];
  const dropped = new Set(fields);
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([name]) => !dropped.has(name))),
  );
}

/**
 * Consolidated register of the structured Clinic export surfaces reviewed for D-51
 * (role × export type × field set × scope × audit). Descriptive only: each surface keeps its
 * existing enforcement; the rows state what that enforcement is today.
 */
export type ClinicExportSurface = {
  readonly id: string;
  /** HTTP entry points (`/api/v1` is the global prefix). */
  readonly routes: readonly string[];
  readonly roleGate: string;
  readonly scope: string;
  readonly fieldSet: string;
  readonly download: string;
  readonly auditActions: readonly string[];
};

export const CLINIC_EXPORT_SURFACES: readonly ClinicExportSurface[] = [
  {
    id: RP02_REPORT_EXPORT_TYPE,
    routes: ["GET /api/v1/reports/:key/export?format=xlsx|pdf"],
    roleGate:
      "Reports nav tab (REPORTS_VIEW_ROLES role or explicit per-user grant, controller assertView) + money visibility for money-bearing keys (service); service refuses a missing viewer",
    scope: "Tenant-wide; clinic scope of the caller narrows rows and an out-of-scope clinicId is refused",
    fieldSet:
      "Per report key; payments drops patient name + MRN unless the viewer is tenant owner or holds a patient-record role",
    download: "Synchronous authenticated stream (no download token)",
    auditActions: [REPORT_EXPORT_AUDIT_ACTION],
  },
  {
    id: "sc05-tenant-export",
    routes: [
      "POST /api/v1/exports/tenant",
      "POST /api/v1/exports/patient",
      "POST /api/v1/exports/:id/revoke",
      "GET /api/v1/exports/download?token=",
    ],
    roleGate:
      "Tenant owner or GROUP_ADMIN (service assertExportAllowed) + subscription EXPORT action; invalid/expired/revoked tokens are 404",
    scope: "Whole tenant (scope TENANT) or one patient of the tenant (scope PATIENT)",
    fieldSet:
      "patients(id, mrn, firstNameEn, lastNameEn, phone, createdAt); encounters(id, patientId, status, finalizedAt, createdAt); invoices(id, patientId, invoiceNumber, currency, createdAt, patientName)",
    download:
      "Random 24-byte token stored as sha256 hash; 72h TTL; bound to the TENANT/PATIENT scope family; revocable; reusable until expiry; every successful download audited",
    auditActions: ["tenant.export.ready", "tenant_export.downloaded", "tenant_export.link_revoked"],
  },
  {
    id: "cm10-accountant-export",
    routes: ["GET /api/v1/reports/accountant-export?clinicId=&month=&format=csv|xlsx"],
    roleGate:
      "Tenant owner, GROUP_ADMIN, CLINIC_ADMIN, BRANCH_MANAGER or FINANCE_OFFICER; subscription EXPORT guard; feature clinic.accountant_export",
    scope: "One clinic and one month; restricted to the caller's assigned clinics",
    fieldSet:
      "Ledger rows: invoices, credit notes, payments, VAT lines, tax registration numbers, patient MRN (per ledgerDocs)",
    download: "Synchronous authenticated stream (no download token)",
    auditActions: ["accounts.export_downloaded"],
  },
  {
    id: "admin-org-backup",
    routes: [
      "POST /api/v1/admin/data-explorer/export/jobs",
      "GET /api/v1/admin/data-explorer/export/jobs/:id/download",
      "GET /api/v1/admin/org-backup/download?token=",
    ],
    roleGate:
      "GROUP_ADMIN with a tenant, or PLATFORM_SUPER_ADMIN; subscription EXPORT action",
    scope: "Whole organisation; format SQL / DOCUMENTS / FULL selects the exported entity set",
    fieldSet:
      "Full tenant rows for the selected entities; user credential columns (passwordHash, mfaTotpSecret, mfaRecoveryHashes) are never selected or emitted",
    download:
      "Random token stored as sha256 hash; 72h TTL (and artifact cleanup); bound to the ORG_SQL/ORG_DOCUMENTS/ORG_FULL scope family; also an authenticated JWT stream",
    auditActions: [
      "org.export.sql.ready",
      "org.export.documents.ready",
      "org.export.full.ready",
      "org.export.downloaded",
      "org.export.cancelled",
    ],
  },
  {
    id: "admin-sync-sql",
    routes: ["GET /api/v1/admin/data-explorer/export/sql?tables="],
    roleGate: "GROUP_ADMIN with a tenant, or PLATFORM_SUPER_ADMIN; subscription EXPORT action",
    scope: "Whole organisation; selected allowlisted entities only",
    fieldSet:
      "Entity rows with an explicit safe select; user credential columns are never selected or emitted",
    download: "Synchronous authenticated stream (no download token)",
    auditActions: ["data_explorer.export_sql"],
  },
  {
    id: "admin-sync-documents",
    routes: ["GET /api/v1/admin/data-explorer/export/documents?tables="],
    roleGate: "GROUP_ADMIN with a tenant, or PLATFORM_SUPER_ADMIN; subscription EXPORT action",
    scope: "Whole organisation; documents linked to the selected allowlisted entities",
    fieldSet: "Tenant documents ZIP with manifest (links only to the tenant's own uploaded files)",
    download: "Synchronous authenticated stream (no download token)",
    auditActions: ["data_explorer.export_documents"],
  },
  {
    id: "kiorly-commissions",
    routes: [
      "GET /api/v1/billing/kiorly-commissions/export/:view.csv",
      "GET /api/v1/billing/kiorly-commissions/statement/:period/export.csv",
      "GET /api/v1/billing/kiorly-commissions/statement/:period.pdf",
    ],
    roleGate:
      "canViewMarketplaceCommissions: tenant owner, GROUP_ADMIN, FINANCE_OFFICER always; CLINIC_ADMIN/BRANCH_MANAGER only when the organisation enables adminView; money visibility override applies",
    scope: "Whole tenant of the signed-in user (never a request parameter)",
    fieldSet:
      "Commission ledger, collection runs, deductions, disputes, timeline, settlement statement; no patient identifiers",
    download: "Synchronous authenticated stream (no download token)",
    auditActions: ["KIORLY_COMMISSION_EXPORT"],
  },
];

/** Roles a matrix reader can consult for the patient-record test (exported for documentation/tests). */
export const EXPORT_PATIENT_RECORD_ROLES: ReadonlySet<UserRole> = PATIENTS_VIEW_ROLES;

/** All report keys the matrix knows about, in the same order as `REPORT_EXPORT_KEYS`. */
export const REPORT_EXPORT_MATRIX_KEYS: readonly ReportExportKey[] = REPORT_EXPORT_KEYS;
