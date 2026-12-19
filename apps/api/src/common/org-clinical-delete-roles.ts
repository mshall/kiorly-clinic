import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { decideCapability, primaryRolesForCapability } from "../auth/authorization-matrix";
import type { JwtUser } from "../auth/jwt-user";

/**
 * Organization roles that may permanently delete appointments and encounters.
 * D-53: derived from the authoritative capability matrix; `org.clinical_delete` is explicitly approved for
 * additional-role access (it already honoured effective roles before the matrix).
 */
export const ORG_CLINICAL_DELETE_ROLES: ReadonlySet<UserRole> = primaryRolesForCapability("org.clinical_delete");

export function assertOrgClinicalDeleteRole(
  viewer: JwtUser,
  resource: "appointments" | "encounters",
): void {
  if (!decideCapability(viewer, "org.clinical_delete").allowed) {
    throw new ForbiddenException(
      resource === "appointments"
        ? "Only group administrators, supervisors, and call center staff can delete appointments"
        : "Only group administrators, supervisors, and call center staff can delete encounters",
    );
  }
}
