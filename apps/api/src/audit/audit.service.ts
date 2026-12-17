import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { resolvePatientAuditContext } from "../common/audit-patient-context";
import { PrismaService } from "../prisma/prisma.service";

// patients/identity/, patients/onboarding/draft/ and registration/submissions carry search values, transcripts and form data: their handlers record field names and counts only. patients/passport/ (scan tokens and released fields), patients/offline-drafts/ and patients/emergency/ follow the same rule.
const SKIP_PATH_PREFIXES = ["health/", "patients/identity/", "patients/onboarding/draft/", "registration/submissions", "patients/passport/", "patients/offline-drafts/", "patients/emergency/"];

const RESOURCE_NAMES: Record<string, string> = {
  patients: "Patient",
  users: "User",
  clinics: "Clinic",
  encounters: "Encounter",
  appointments: "Appointment",
  expenses: "Expense",
  revenue: "RevenueEntry",
  operations: "Operation",
  hr: "HR",
  auth: "Auth",
  "user-nav-tabs": "UserNavTab",
  "data-explorer": "DataExplorer",
  "tenant-settings": "Tenant",
  "feature-flags": "FeatureFlag",
  "audit-logs": "AuditLog",
  "org-hierarchy": "OrgHierarchy",
  platform: "Platform",
  overview: "Admin",
};

function resourceFromPath(parts: string[]): string {
  if (parts[0] === "admin") {
    const sub = parts[1] ?? "admin";
    return RESOURCE_NAMES[sub] ?? sub.replace(/-/g, " ");
  }
  if (parts.includes("encounter-documents")) return "EncounterDocument";
  if (parts.includes("documents")) return "Document";
  return RESOURCE_NAMES[parts[0] ?? ""] ?? (parts[0] ?? "Unknown").replace(/-/g, " ");
}

function looksLikeId(segment: string): boolean {
  return /^[a-z0-9]{20,}$/i.test(segment);
}

function actionFromRequest(method: string, parts: string[]): string {
  const m = method.toUpperCase();
  const last = parts[parts.length - 1] ?? "";
  const root = parts[0] ?? "resource";

  if (parts.includes("login")) return "LOGIN";
  if (last === "bulk-delete") return `BULK_DELETE_${root.toUpperCase()}`;
  if (last === "crop") return parts.includes("encounter-documents") ? "CROP_ENCOUNTER_DOCUMENT" : "CROP_PATIENT_DOCUMENT";
  if (last === "finalize") return "FINALIZE_ENCOUNTER";

  if (parts.includes("encounter-documents")) {
    if (m === "DELETE") return "DELETE_ENCOUNTER_DOCUMENT";
  }

  if (parts.includes("national-id-document")) {
    if (m === "POST") return "UPLOAD_NATIONAL_ID_DOCUMENT";
    if (m === "GET") return "VIEW_NATIONAL_ID_DOCUMENT";
  }

  if (parts.includes("documents")) {
    const documentsIdx = parts.indexOf("documents");
    const segmentAfterDocuments = parts[documentsIdx + 1];
    // Each document root keeps its own label family: encounters, operations, or (default) patient documents.
    const documentOwner = root === "encounters" ? "ENCOUNTER" : root === "operations" ? "OPERATION" : "PATIENT";
    if (m === "POST" && last === "documents") {
      return `UPLOAD_${documentOwner}_DOCUMENT`;
    }
    if (m === "DELETE" && looksLikeId(last)) {
      return `DELETE_${documentOwner}_DOCUMENT`;
    }
    if (m === "GET" && (last === "file" || (looksLikeId(last) && segmentAfterDocuments === last))) {
      return `VIEW_${documentOwner}_DOCUMENT`;
    }
  }

  if (m === "GET" && parts.length === 2 && looksLikeId(parts[1]!)) {
    const viewActions: Record<string, string> = {
      patients: "VIEW_PATIENT",
      encounters: "VIEW_ENCOUNTER",
      appointments: "VIEW_APPOINTMENT",
      operations: "VIEW_OPERATION",
      expenses: "VIEW_EXPENSE",
      revenue: "VIEW_REVENUE",
      clinics: "VIEW_CLINIC",
      users: "VIEW_USER",
    };
    if (viewActions[root]) return viewActions[root]!;
  }

  if (m === "GET" && last === "clinical-documents" && root === "patients") {
    return "VIEW_PATIENT_CLINICAL_DOCUMENTS";
  }

  const resourceToken = resourceFromPath(parts).replace(/\s+/g, "_").toUpperCase();
  if (m === "POST") return `CREATE_${resourceToken}`;
  if (m === "PATCH") return `UPDATE_${resourceToken}`;
  if (m === "DELETE") return `DELETE_${resourceToken}`;
  if (m === "PUT") return `UPDATE_${resourceToken}`;
  if (m === "GET") return `VIEW_${resourceToken}`;
  return `${m}_${resourceToken}`;
}

/**
 * Routes whose handler writes its own, richer audit row (before/after snapshot, outcome) inside the same
 * transaction; the generic HTTP row would only duplicate it.
 */
export function hasExplicitAudit(method: string, path: string): boolean {
  const m = method.toUpperCase();
  const parts = path.split("/").filter(Boolean);
  if (m === "DELETE" && parts.length === 2 && parts[0] === "operations") return true;
  if (m === "PUT" && parts.length === 2 && parts[0] === "user-nav-tabs") return true;
  return false;
}

/** Device and network fingerprint for an audit row: user agent (truncated) and a hashed IP, never the raw IP. */
export type AuditClientMeta = { userAgent?: string; ipHash?: string };

function shouldAuditGet(path: string): boolean {
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) return false;
  if (parts.includes("national-id-document")) return true;
  if (lastSegmentIsClinicalDocumentsList(parts)) return true;
  if (parts.includes("documents")) {
    const documentsIdx = parts.indexOf("documents");
    const after = parts[documentsIdx + 1];
    if (after && looksLikeId(after)) return true;
  }
  if (parts.length === 2 && looksLikeId(parts[1]!)) {
    return ["patients", "encounters", "appointments", "operations", "expenses", "revenue", "clinics", "users"].includes(
      parts[0]!,
    );
  }
  return false;
}

function lastSegmentIsClinicalDocumentsList(parts: string[]): boolean {
  return parts[parts.length - 1] === "clinical-documents" && parts[parts.length - 2] !== undefined;
}

function pickResourceId(parts: string[], response: unknown): string | null {
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (looksLikeId(parts[i]!)) return parts[i]!;
  }
  if (response && typeof response === "object" && "id" in response) {
    const id = (response as { id?: unknown }).id;
    if (typeof id === "string" && id.length > 0) return id;
  }
  return null;
}

function pickClinicId(body: unknown, response: unknown): string | null {
  const fromObj = (o: unknown): string | null => {
    if (!o || typeof o !== "object") return null;
    const rec = o as Record<string, unknown>;
    const cid = rec.clinicId ?? rec.homeBranchId;
    return typeof cid === "string" && cid.length > 0 ? cid : null;
  };
  return fromObj(body) ?? fromObj(response);
}

/** Home-visit PHI that must never reach audit metadata (BR52 address masking, geostamp minimisation): addresses, coordinates, live location. */
export const AUDIT_REDACTED_BODY_KEYS = ["visitAddress", "address", "lat", "lng", "liveLocation", "geostamp"] as const;

export function safeMetadata(method: string, path: string, body: unknown): Record<string, unknown> | undefined {
  const meta: Record<string, unknown> = { method, path };
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const rec = { ...(body as Record<string, unknown>) };
    delete rec.password;
    delete rec.passwordHash;
    for (const k of AUDIT_REDACTED_BODY_KEYS) delete rec[k];
    if (Object.keys(rec).length > 0) meta.body = rec;
  }
  return meta;
}

function withClient(meta: Record<string, unknown>, client?: AuditClientMeta): Record<string, unknown> {
  if (!client || (!client.userAgent && !client.ipHash)) return meta;
  return { ...meta, client: { ...(client.userAgent ? { userAgent: client.userAgent } : {}), ...(client.ipHash ? { ipHash: client.ipHash } : {}) } };
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async recordFromHttp(
    user: JwtUser | undefined,
    method: string,
    rawPath: string,
    body: unknown,
    response: unknown,
    client?: AuditClientMeta,
  ): Promise<void> {
    if (!user?.tenantId || !user.userId) return;

    const path = rawPath.split("?")[0].replace(/^\/api\/v1\/?/, "");
    if (!path || SKIP_PATH_PREFIXES.some((p) => path.startsWith(p))) return;

    const m = method.toUpperCase();
    const isRead = ["GET", "HEAD", "OPTIONS"].includes(m);
    if (isRead && !shouldAuditGet(path)) return;
    if (hasExplicitAudit(m, path)) return;

    const parts = path.split("/").filter(Boolean);
    const resource = resourceFromPath(parts);
    const action = actionFromRequest(m, parts);
    const resourceId = pickResourceId(parts, response);
    const clinicId = pickClinicId(body, response);

    await this.record({
      tenantId: user.tenantId,
      actorId: user.userId,
      clinicId,
      action,
      resource,
      resourceId,
      metadata: withClient({ ...safeMetadata(m, path, body), outcome: "SUCCESS" }, client),
      body,
      response,
    });
  }

  /**
   * A mutation the API refused (403). Recorded so admins see attempted actions, with the request body
   * left out (only method, path, the refusal and the client fingerprint).
   */
  async recordDeniedFromHttp(
    user: JwtUser | undefined,
    method: string,
    rawPath: string,
    status: number,
    client?: AuditClientMeta,
  ): Promise<void> {
    if (!user?.tenantId || !user.userId) return;
    const m = method.toUpperCase();
    if (["GET", "HEAD", "OPTIONS"].includes(m)) return;
    const path = rawPath.split("?")[0].replace(/^\/api\/v1\/?/, "");
    if (!path || SKIP_PATH_PREFIXES.some((p) => path.startsWith(p))) return;
    const parts = path.split("/").filter(Boolean);
    await this.record({
      tenantId: user.tenantId,
      actorId: user.userId,
      clinicId: null,
      action: `${actionFromRequest(m, parts)}_DENIED`,
      resource: resourceFromPath(parts),
      resourceId: pickResourceId(parts, null),
      metadata: withClient({ method: m, path, outcome: "DENIED", httpStatus: status }, client),
    });
  }

  async recordEvent(entry: {
    tenantId: string;
    actorId: string | null;
    clinicId: string | null;
    action: string;
    resource: string;
    resourceId: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.record({
      tenantId: entry.tenantId,
      actorId: entry.actorId,
      clinicId: entry.clinicId,
      action: entry.action,
      resource: entry.resource,
      resourceId: entry.resourceId,
      metadata: entry.metadata,
    });
  }

  async recordLogin(user: { id: string; tenantId: string | null }, email: string): Promise<void> {
    if (!user.tenantId) return;
    await this.record({
      tenantId: user.tenantId,
      actorId: user.id,
      clinicId: null,
      action: "LOGIN",
      resource: "Auth",
      resourceId: user.id,
      metadata: { email },
    });
  }

  async recordIntegration(entry: {
    tenantId: string;
    clinicId: string | null;
    integrationClientId: string;
    integrationClientName: string;
    action: string;
    resourceId: string;
    resource?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const metadata = {
      integrationClientId: entry.integrationClientId,
      integrationClientName: entry.integrationClientName,
      ...entry.metadata,
    };
    await this.record({
      tenantId: entry.tenantId,
      actorId: null,
      clinicId: entry.clinicId,
      action: entry.action,
      resource: entry.resource ?? "IntegrationAppointment",
      resourceId: entry.resourceId,
      metadata,
    });
  }

  private async record(entry: {
    tenantId: string;
    actorId: string | null;
    clinicId: string | null;
    action: string;
    resource: string;
    resourceId: string | null;
    metadata?: Record<string, unknown>;
    body?: unknown;
    response?: unknown;
  }): Promise<void> {
    try {
      const patientCtx = await resolvePatientAuditContext(this.prisma, entry.tenantId, {
        resource: entry.resource,
        resourceId: entry.resourceId,
        body: entry.body,
        response: entry.response,
        metadata: entry.metadata ?? null,
      });
      await this.prisma.auditLog.create({
        data: {
          tenantId: entry.tenantId,
          actorId: entry.actorId,
          clinicId: entry.clinicId,
          action: entry.action,
          resource: entry.resource,
          resourceId: entry.resourceId,
          patientId: patientCtx.patientId,
          patientMrn: patientCtx.patientMrn,
          metadata: entry.metadata ? (entry.metadata as Prisma.InputJsonValue) : undefined,
        },
      });
    } catch (err) {
      this.logger.warn(`Audit log write failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
