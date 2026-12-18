/** Privileged roles that must enroll MFA (mirrors API `PRIVILEGED_MFA_ROLES`). */
export const PRIVILEGED_MFA_ROLES: ReadonlySet<string> = new Set([
  "platform_super_admin",
  "group_admin",
  "group_supervisor",
  "branch_manager",
  "clinic_admin",
  "finance_officer",
]);

export type PrivilegedMfaBannerUser =
  | {
      mfaEnabled?: boolean;
      isTenantOwner?: boolean;
      role?: string;
      roles?: string[];
      additionalRoles?: string[];
    }
  | null
  | undefined;

/**
 * Show the enrollment banner only for a signed-in privileged principal (or tenant owner) that the
 * server reports as `mfaEnabled === false`. `undefined` hides the banner (older cached sessions
 * before `/auth/me` refresh) so we never show it to unenrolled-unaware accounts by mistake.
 */
export function userNeedsPrivilegedMfaBanner(user: PrivilegedMfaBannerUser): boolean {
  if (!user || user.mfaEnabled !== false) return false;
  if (user.isTenantOwner) return true;
  const roles = [user.role, ...(user.roles ?? []), ...(user.additionalRoles ?? [])];
  return roles.some((role) => typeof role === "string" && PRIVILEGED_MFA_ROLES.has(role));
}
