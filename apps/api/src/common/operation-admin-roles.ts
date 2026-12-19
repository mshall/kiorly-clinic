import { UserRole } from "@prisma/client";
import { decideCapability, primaryRolesForCapability } from "../auth/authorization-matrix";

/**
 * Roles that may correct completed operations (including physician reassignment).
 * D-53: derived from the authoritative capability matrix; `operation.admin_edit_completed` is primary-role-only (GM-16).
 */
export const OPERATIONS_ADMIN_EDIT_ROLES: ReadonlySet<UserRole> = primaryRolesForCapability("operation.admin_edit_completed");

export function canAdminEditCompletedOperation(role: UserRole): boolean {
  // Primary-role-only capability: callers pass a single role, and the matrix also refuses any additional-role shortcut.
  return decideCapability({ role }, "operation.admin_edit_completed").allowed;
}
