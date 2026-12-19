import { ClinicRecordStatus, EmployeeRecordStatus, Prisma, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasPrimaryRole, loadResolvedEmployeePrivilegeGrants } from "./employee-privilege-grants";
import type { PrismaService } from "../prisma/prisma.service";
import { hasAnyRole, hasAnyRoleInSet, hasRole } from "./effective-roles";

/**
 * ClinicAdminScope rows gate visibility for both CLINIC_ADMIN and BRANCH_MANAGER (same join table).
 * Returns null when the caller is not limited by clinic assignment.
 */
export const CLINIC_SCOPE_ROLES: ReadonlySet<UserRole> = new Set([UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER]);

export async function fetchClinicScopeIds(prisma: PrismaService, tenantId: string, user: JwtUser): Promise<string[] | null> {
  if (!hasAnyRoleInSet(user, CLINIC_SCOPE_ROLES)) return null;
  const scopes = await prisma.clinicAdminScope.findMany({
    where: { tenantId, userId: user.userId },
    select: { clinicId: true },
  });
  return scopes.map((s) => s.clinicId);
}

/** Clinics an HR manager may act on: their linked employee primary clinic only. */
export async function fetchHrOfficerClinicScopeIds(
  prisma: PrismaService,
  tenantId: string,
  userId: string,
): Promise<string[]> {
  const link = await prisma.employee.findFirst({
    where: { tenantId, userId, deletedAt: null },
    select: { clinicId: true },
  });
  return link ? [link.clinicId] : [];
}

/**
 * Employee HR actions scope: clinic admins/managers via scope table; HR via linked clinic; null = whole tenant.
 */
export async function fetchEmployeeManageScopeIds(
  prisma: PrismaService,
  tenantId: string,
  user: JwtUser,
): Promise<string[] | null> {
  // employee.manage is primary-role-only (GM-16): an additionalRoles entry never grants employee
  // management scope. Only the primary role, or an explicit per-user clinic HR privilege grant,
  // decides the clinics a user may act on. `null` (whole tenant) is reserved for primary GROUP_ADMIN.
  if (hasPrimaryRole(user, UserRole.GROUP_ADMIN)) return null;
  if (CLINIC_SCOPE_ROLES.has(user.role)) return fetchClinicScopeIds(prisma, tenantId, user);
  if (hasPrimaryRole(user, UserRole.HR_OFFICER)) return fetchHrOfficerClinicScopeIds(prisma, tenantId, user.userId);
  const delegated = await loadResolvedEmployeePrivilegeGrants(prisma, tenantId, user.userId);
  return [...new Set(delegated.filter((g) => g.canManageEmployees).map((g) => g.clinicId))];
}

/** HQ clinic plus its branches — used for group physician assignment from a clinic HR desk. */
export async function fetchClinicGroupNetworkIds(
  prisma: PrismaService,
  tenantId: string,
  clinicId: string,
): Promise<string[]> {
  let walkId: string | null = clinicId;
  let hqId: string | null = null;
  for (let guard = 0; guard < 32 && walkId; guard += 1) {
    const cur: { id: string; parentClinicId: string | null } | null = await prisma.clinic.findFirst({
      where: { id: walkId, tenantId },
      select: { id: true, parentClinicId: true },
    });
    if (!cur) break;
    if (!cur.parentClinicId) {
      hqId = cur.id;
      break;
    }
    walkId = cur.parentClinicId;
  }
  if (!hqId) return [clinicId];
  const clinics = await prisma.clinic.findMany({
    where: {
      tenantId,
      recordStatus: ClinicRecordStatus.ACTIVE,
      OR: [{ id: hqId }, { parentClinicId: hqId }],
    },
    select: { id: true },
  });
  return [...new Set(clinics.map((c) => c.id))];
}

/**
 * D-45 / D-46 clinical-role boundary: the clinics a physician may see are derived from their
 * explicit HR assignment, never from the tenant's clinic list.
 *
 * - An active, non-deleted {@link Employee} record is the explicit assignment. A physician with
 *   no such link (or only a revoked/inactive/deleted link) gets `[]` — fail closed, the same way
 *   D-50 treats an empty integration allowlist. There is NO whole-tenant fallback.
 * - The assigned clinic's group root (parent HQ) is the organization-level boundary: HQ plus its
 *   active branches are in scope, so a care-team physician can cover the group; clinics under a
 *   different root in the same tenant, another tenant's clinics and inactive clinics stay out.
 */
export async function fetchPhysicianNetworkClinicIds(prisma: PrismaService, tenantId: string, userId: string): Promise<string[]> {
  const links = await prisma.employee.findMany({
    where: { tenantId, userId, deletedAt: null, recordStatus: EmployeeRecordStatus.ACTIVE },
    select: { clinicId: true },
  });
  if (links.length === 0) return [];
  const roots = new Set<string>();
  for (const { clinicId } of links) {
    let walkId: string | null = clinicId;
    for (let guard = 0; guard < 32 && walkId; guard += 1) {
      let cur: { id: string; parentClinicId: string | null } | null;
      cur = await prisma.clinic.findFirst({
        where: { id: walkId, tenantId },
        select: { id: true, parentClinicId: true },
      });
      if (!cur) break;
      if (!cur.parentClinicId) {
        roots.add(cur.id);
        break;
      }
      walkId = cur.parentClinicId;
    }
  }
  if (roots.size === 0) return [];
  const ors: Prisma.ClinicWhereInput[] = [];
  for (const hq of roots) {
    ors.push({ id: hq });
    ors.push({ parentClinicId: hq });
  }
  const clinics = await prisma.clinic.findMany({
    where: { tenantId, recordStatus: ClinicRecordStatus.ACTIVE, OR: ors },
    select: { id: true },
  });
  return [...new Set(clinics.map((c) => c.id))];
}

/**
 * Clinic IDs used to filter patient registry / demographics for the current user.
 * `null` means no clinic-based restriction (full tenant).
 */
export async function fetchPatientListClinicScopeIds(
  prisma: PrismaService,
  tenantId: string,
  user: JwtUser
): Promise<string[] | null> {
  if (hasRole(user, UserRole.PHYSICIAN)) {
    return await fetchPhysicianNetworkClinicIds(prisma, tenantId, user.userId);
  }
  return await fetchClinicScopeIds(prisma, tenantId, user);
}
