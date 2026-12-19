import { BadRequestException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { decideCapability } from "../auth/authorization-matrix";
import type { JwtUser } from "../auth/jwt-user";

/**
 * D-53: the actor check is the `group_admin.create` row of the authoritative capability matrix
 * (primary GROUP_ADMIN, explicitly approved for additional-role access — the owner-physician flow relies on it).
 */
function actorMayGrantGroupAdmin(actor?: JwtUser | null): boolean {
  return Boolean(actor && decideCapability(actor, "group_admin.create").allowed);
}

/** Group administrators may be added by an existing group administrator; others cannot promote or create them. */
export function assertCanAssignGroupAdminRole(
  existingRole: UserRole,
  nextRole: UserRole,
  actor?: JwtUser | null,
): void {
  if (nextRole === UserRole.GROUP_ADMIN && existingRole !== UserRole.GROUP_ADMIN && !actorMayGrantGroupAdmin(actor)) {
    throw new BadRequestException(
      "Only an organization administrator can assign the group administrator role.",
    );
  }
}

export function assertCanCreateGroupAdminRole(role: UserRole, actor?: JwtUser | null): void {
  if (role === UserRole.GROUP_ADMIN && !actorMayGrantGroupAdmin(actor)) {
    throw new BadRequestException(
      "Only an organization administrator can create another group administrator account.",
    );
  }
}
