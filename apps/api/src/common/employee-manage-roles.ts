import { UserRole } from "@prisma/client";
import { decideCapability, primaryRolesForCapability } from "../auth/authorization-matrix";

/**
 * Roles that may create, update, and deactivate/reactivate employees.
 * D-53: derived from the authoritative capability matrix; `employee.manage` is primary-role-only (GM-16).
 */
export const EMPLOYEE_MANAGE_ROLES: ReadonlySet<UserRole> = primaryRolesForCapability("employee.manage");

/**
 * Roles that may archive (soft-delete) employees.
 * D-53: derived from the authoritative capability matrix; `employee.archive` is primary-role-only (GM-16).
 */
export const EMPLOYEE_ARCHIVE_ROLES: ReadonlySet<UserRole> = primaryRolesForCapability("employee.archive");

export function roleCanManageEmployees(role: UserRole): boolean {
  // Primary-role-only capability: callers pass a single role, and the matrix also refuses any additional-role shortcut.
  return decideCapability({ role }, "employee.manage").allowed;
}

export function roleCanArchiveEmployees(role: UserRole): boolean {
  // Primary-role-only capability: callers pass a single role, and the matrix also refuses any additional-role shortcut.
  return decideCapability({ role }, "employee.archive").allowed;
}

export function roleUsesHrProvisionerFlow(role: UserRole): boolean {
  return role === UserRole.HR_OFFICER || role === UserRole.GROUP_ADMIN;
}
