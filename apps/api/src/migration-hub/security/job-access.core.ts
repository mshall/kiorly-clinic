/** TEMPORARY_FACADE (ADR-211): duplicate pure core retained for Nest until Hub package consume. Do not expand — land new logic in mshall/kiorly-migration-hub. */
/**
 * Object-level access rules for Migration Hub jobs (pure).
 * Platform operators may cross tenants; tenant-bound operators may not.
 */

export type MhJobAccessSubject = {
  userId: string;
  tenantId: string | null | undefined;
  isPlatformSuperAdmin: boolean;
};

export type MhJobAccessRecord = {
  id: string;
  tenantId: string | null;
  createdBy: string;
};

export type MhJobAccessResult =
  | { ok: true }
  | { ok: false; reason: "CROSS_TENANT" | "UNSCOPED_OPERATOR" | "FOREIGN_JOB" };

/** Tenant-bound actors must share the job tenant; null-tenant jobs only for creator or platform. */
export function assertMhJobAccess(subject: MhJobAccessSubject, job: MhJobAccessRecord): MhJobAccessResult {
  if (subject.isPlatformSuperAdmin) return { ok: true };

  const actorTenant = (subject.tenantId || "").trim();
  if (!actorTenant) {
    // Sales/platform-adjacent users without a tenant may only touch jobs they created.
    if (job.createdBy === subject.userId) return { ok: true };
    return { ok: false, reason: "UNSCOPED_OPERATOR" };
  }

  const jobTenant = (job.tenantId || "").trim();
  if (!jobTenant) {
    if (job.createdBy === subject.userId) return { ok: true };
    return { ok: false, reason: "FOREIGN_JOB" };
  }

  if (jobTenant !== actorTenant) return { ok: false, reason: "CROSS_TENANT" };
  return { ok: true };
}

/** Non-platform callers may not override tenantId on create/list. */
export function resolveMhJobTenantId(args: {
  isPlatformSuperAdmin: boolean;
  jwtTenantId: string | null | undefined;
  requestedTenantId?: string | null;
}): { tenantId: string | null; rejectedOverride: boolean } {
  const jwtTenant = (args.jwtTenantId || "").trim() || null;
  const requested = args.requestedTenantId == null ? null : String(args.requestedTenantId).trim() || null;

  if (args.isPlatformSuperAdmin) {
    return { tenantId: requested ?? jwtTenant, rejectedOverride: false };
  }

  if (requested && jwtTenant && requested !== jwtTenant) {
    return { tenantId: jwtTenant, rejectedOverride: true };
  }
  if (requested && !jwtTenant) {
    return { tenantId: null, rejectedOverride: true };
  }
  return { tenantId: jwtTenant, rejectedOverride: false };
}
