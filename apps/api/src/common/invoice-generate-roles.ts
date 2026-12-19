import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { decideCapability, primaryRolesForCapability } from "../auth/authorization-matrix";

/**
 * Roles allowed to create and view patient invoices (not clinic branding settings).
 * D-53: derived from the authoritative capability matrix; `invoice.generate` is primary-role-only (GM-16).
 */
export const INVOICE_GENERATE_ROLES: ReadonlySet<UserRole> = primaryRolesForCapability("invoice.generate");

export function assertCanGenerateInvoice(role: UserRole): void {
  // Primary-role-only capability: callers pass a single role, and the matrix also refuses any additional-role shortcut.
  if (!decideCapability({ role }, "invoice.generate").allowed) {
    throw new ForbiddenException("You do not have permission to generate invoices");
  }
}
