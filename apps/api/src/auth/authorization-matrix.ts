/**
 * D-53 — authoritative capability authorization matrix.
 *
 * One register states, for each role-gated capability tracked by the E02 golden table:
 *  - `primaryRoles`: the roles that hold the capability as their PRIMARY role;
 *  - `additionalRoleAccess`: `"approved"` means an additional role in `primaryRoles` also grants it;
 *    `"primary-only"` (the default for every row that does not say otherwise) means additional roles NEVER
 *    grant it — the sensitive capabilities reserved by GM-16 (`invoice.generate`, `operation.admin_edit_completed`,
 *    `employee.manage`, `employee.archive`) stay primary-role-only;
 *  - `explicitDenials`: role-level deny entries that override EVERY grant (primary role, approved additional
 *    role, tenant-owner flag). Deny is evaluated before any allow;
 *  - `makerChecker`: separation-of-duties rule (the engine's NOT_SELF condition) — the requester of a record
 *    may never decide/approve that same record, even when their role holds the capability;
 *  - `tenantOwner`: the tenant-owner flag is a grant for this capability (money capabilities, as today).
 *
 * `decideCapability(principal, capability, context)` is the resolver. It is fail-closed: an absent principal,
 * an unknown capability, a cross-tenant subject, a role that is not granted, an additional role with no explicit
 * approval, an explicit denial and a maker-checker conflict are all denials.
 *
 * This module is additive to the existing gates. Wiring the live capability helpers to it must not change any
 * current allow/deny decision (the D-53 matrix tests compare every role × additional-role pair with the
 * pre-D-53 role tables); the only new thing it can do is deny — never grant more than the live contract did.
 */
import { UserRole } from "@prisma/client";

/** The capabilities in the register. A new role-gated capability must add a row here (unknown ids are default-deny). */
export const CAPABILITY_IDS = [
  "invoice.generate",
  "operation.admin_edit_completed",
  "employee.manage",
  "employee.archive",
  "org.clinical_delete",
  "money.handle_patient_money",
  "money.approve_refund",
  "patients.self_registration.manage",
  "group_admin.create",
  "integration_clients.admin",
  "audit_integrity.verify",
  "inbound_events.replay",
] as const;

export type CapabilityId = (typeof CAPABILITY_IDS)[number];

/**
 * `"approved"` must be written on the row explicitly for an additional role to grant the capability.
 * Anything else (including an omitted field) is `"primary-only"`: sensitive by default.
 */
export type AdditionalRoleAccess = "approved" | "primary-only";

/** A role that is denied the capability regardless of any grant on the same row. */
export type ExplicitDenial = {
  readonly role: UserRole;
  readonly reason: string;
};

export type CapabilityPolicy = {
  readonly id: CapabilityId;
  readonly description: string;
  /** Roles that hold the capability as their primary role. Also the only roles an approved additional-role grant can come from. */
  readonly primaryRoles: readonly UserRole[];
  readonly additionalRoleAccess: AdditionalRoleAccess;
  /** Explicit denies checked before any allow; a match denies the whole principal. */
  readonly explicitDenials: readonly ExplicitDenial[];
  /** Separation of duties (NOT_SELF): the user who requested a record may not decide it. */
  readonly makerChecker: boolean;
  /** The tenant-owner flag is a grant for this capability (the live money gates allow owners today). */
  readonly tenantOwner: boolean;
};

export type CapabilityMatrix = Readonly<Record<string, CapabilityPolicy | undefined>>;

/** The part of a principal the resolver reads. `JwtUser`, `RolePrincipal` and a Prisma user row all satisfy it. */
export type CapabilityPrincipal = {
  readonly role: UserRole;
  readonly additionalRoles?: readonly UserRole[] | null;
  readonly isTenantOwner?: boolean;
  readonly tenantId?: string | null;
  readonly userId?: string;
};

export type CapabilityContext = {
  /** Tenant the action targets. When present, a principal from another tenant (or with no tenant) is denied before any policy is read. */
  readonly tenantId?: string;
  /** Maker-checker: the user who requested/created the record being decided. Omit for the plain "does this principal hold the capability" question. */
  readonly requestedByUserId?: string;
  /** Maker-checker: the acting user. Defaults to `principal.userId`. */
  readonly actorUserId?: string;
};

export type CapabilityGrantVia = "primary-role" | "additional-role" | "tenant-owner";

export type CapabilityDenialCode =
  | "not-authenticated"
  | "unknown-capability"
  | "cross-tenant"
  | "explicit-deny"
  | "additional-role-not-approved"
  | "role-not-granted"
  | "separation-of-duties";

export type CapabilityDecision =
  | {
      readonly allowed: true;
      readonly capability: CapabilityId;
      readonly via: CapabilityGrantVia;
      /** Role whose grant applied (primary role, or the approved additional role). Absent for the tenant-owner grant. */
      readonly matchedRole?: UserRole;
      readonly reason: string;
    }
  | {
      readonly allowed: false;
      readonly capability: string;
      readonly code: CapabilityDenialCode;
      readonly reason: string;
      /** The role that triggered an explicit denial, when one did. */
      readonly deniedByRole?: UserRole;
    };

/**
 * Platform-only roles are never tenant capabilities. They are explicitly denied on every row (and can never be
 * granted as an additional role — `sanitizeAdditionalRoles` already drops PLATFORM_SUPER_ADMIN; the matrix
 * denies both roles on every capability even if someone adds them to a row or to `additionalRoles` directly).
 * These are the production explicit-deny entries; tests also inject a matrix whose row grants a role and
 * explicitly denies the same role, proving deny wins over a real grant.
 */
export const PLATFORM_ROLE_DENIALS: readonly ExplicitDenial[] = Object.freeze([
  Object.freeze({
    role: UserRole.PLATFORM_SUPER_ADMIN,
    reason: "platform super administrators are not tenant principals; the platform plane is separate",
  }),
  Object.freeze({
    role: UserRole.SALES_REP,
    reason: "field-sales representatives are platform principals with no tenant clinic capability",
  }),
]);

export type CapabilitySpec = {
  readonly description: string;
  readonly primaryRoles: readonly UserRole[];
  /** Defaults to "primary-only". Only an explicit "approved" lets an additional role grant the capability. */
  readonly additionalRoleAccess?: AdditionalRoleAccess;
  /** Defaults to no explicit denials (platform-role defaults are opt-in via a matrix row). */
  readonly explicitDenials?: readonly ExplicitDenial[];
  readonly makerChecker?: boolean;
  readonly tenantOwner?: boolean;
};

/** Build a frozen matrix row. Omitted fields default to the safe choice: primary-only, no owner grant, no maker-checker, platform-role explicit denials. */
export function defineCapabilityPolicy(id: CapabilityId, spec: CapabilitySpec): CapabilityPolicy {
  return Object.freeze({
    id,
    description: spec.description,
    primaryRoles: Object.freeze([...spec.primaryRoles]),
    additionalRoleAccess: spec.additionalRoleAccess ?? "primary-only",
    explicitDenials: Object.freeze([...(spec.explicitDenials ?? [])]),
    makerChecker: spec.makerChecker === true,
    tenantOwner: spec.tenantOwner === true,
  });
}

const R = UserRole;

/**
 * The authoritative register. The role lists are the live E02 capability tables (GM-16 + the E02 golden
 * table). The four GM-16 capabilities are `"primary-only"`; the other eight keep the additional-role access
 * the live contract already gave them, now as an explicit `"approved"` policy instead of an implicit one.
 */
export const CAPABILITY_MATRIX: Readonly<Record<CapabilityId, CapabilityPolicy>> = Object.freeze({
  "invoice.generate": defineCapabilityPolicy("invoice.generate", {
    description: "Create and view patient invoices (not clinic branding settings).",
    primaryRoles: [
      R.GROUP_ADMIN,
      R.GROUP_SUPERVISOR,
      R.BRANCH_MANAGER,
      R.CLINIC_ADMIN,
      R.CLINIC_ASSISTANT,
      R.RECEPTIONIST,
      R.CALL_CENTER,
      R.PHYSICIAN,
      R.FINANCE_OFFICER,
    ],
    additionalRoleAccess: "primary-only", // GM-16 sensitive capability
  }),
  "operation.admin_edit_completed": defineCapabilityPolicy("operation.admin_edit_completed", {
    description: "Correct a completed operation (including physician reassignment).",
    primaryRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER],
    additionalRoleAccess: "primary-only", // GM-16 sensitive capability
  }),
  "employee.manage": defineCapabilityPolicy("employee.manage", {
    description: "Create, update and deactivate/reactivate employees.",
    primaryRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.HR_OFFICER, R.BRANCH_MANAGER],
    additionalRoleAccess: "primary-only", // GM-16 sensitive capability
  }),
  "employee.archive": defineCapabilityPolicy("employee.archive", {
    description: "Archive (soft-delete) employees.",
    primaryRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER, R.HR_OFFICER],
    additionalRoleAccess: "primary-only", // GM-16 sensitive capability
  }),
  "org.clinical_delete": defineCapabilityPolicy("org.clinical_delete", {
    description: "Permanently delete appointments and encounters.",
    primaryRoles: [R.GROUP_ADMIN, R.GROUP_SUPERVISOR, R.CALL_CENTER],
    additionalRoleAccess: "approved",
  }),
  "money.handle_patient_money": defineCapabilityPolicy("money.handle_patient_money", {
    description: "Record and handle patient money at the desk.",
    primaryRoles: [
      R.GROUP_ADMIN,
      R.CLINIC_ADMIN,
      R.FINANCE_OFFICER,
      R.BRANCH_MANAGER,
      R.RECEPTIONIST,
      R.CLINIC_ASSISTANT,
    ],
    additionalRoleAccess: "approved",
    tenantOwner: true,
  }),
  "money.approve_refund": defineCapabilityPolicy("money.approve_refund", {
    description: "Approve or reject a pending patient refund.",
    primaryRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.FINANCE_OFFICER, R.BRANCH_MANAGER],
    additionalRoleAccess: "approved",
    makerChecker: true,
    tenantOwner: true,
  }),
  "patients.self_registration.manage": defineCapabilityPolicy("patients.self_registration.manage", {
    description: "Manage QR patient self-registration (role default; nav-tab grants can still narrow it).",
    primaryRoles: [
      R.GROUP_ADMIN,
      R.GROUP_SUPERVISOR,
      R.CLINIC_ADMIN,
      R.CLINIC_ASSISTANT,
      R.BRANCH_MANAGER,
      R.CALL_CENTER,
      R.RECEPTIONIST,
    ],
    additionalRoleAccess: "approved",
  }),
  "group_admin.create": defineCapabilityPolicy("group_admin.create", {
    description: "Create another group administrator, or promote a user to GROUP_ADMIN.",
    primaryRoles: [R.GROUP_ADMIN],
    additionalRoleAccess: "approved",
  }),
  "integration_clients.admin": defineCapabilityPolicy("integration_clients.admin", {
    description: "Manage organisation integration clients.",
    primaryRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN],
    additionalRoleAccess: "approved",
  }),
  "audit_integrity.verify": defineCapabilityPolicy("audit_integrity.verify", {
    description: "Verify the organisation's audit log chain.",
    primaryRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN],
    additionalRoleAccess: "approved",
  }),
  "inbound_events.replay": defineCapabilityPolicy("inbound_events.replay", {
    description: "List and replay dead-lettered inbound lab events.",
    primaryRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN],
    additionalRoleAccess: "approved",
  }),
});

/** Look up a matrix row. Unknown capabilities return null (the resolver then denies). */
export function capabilityPolicy(
  capability: string,
  matrix: CapabilityMatrix = CAPABILITY_MATRIX,
): CapabilityPolicy | null {
  const row = matrix[capability];
  return row && row.id === capability ? row : null;
}

/** The primary-role set of a capability, for the existing exported role constants (single source of truth). */
export function primaryRolesForCapability(capability: CapabilityId): ReadonlySet<UserRole> {
  return new Set(CAPABILITY_MATRIX[capability].primaryRoles);
}

function deny(
  capability: string,
  code: CapabilityDenialCode,
  reason: string,
  deniedByRole?: UserRole,
): CapabilityDecision {
  return deniedByRole === undefined
    ? { allowed: false, capability, code, reason }
    : { allowed: false, capability, code, reason, deniedByRole };
}

function distinctAdditionalRoles(principal: CapabilityPrincipal): UserRole[] {
  const out: UserRole[] = [];
  for (const role of principal.additionalRoles ?? []) {
    if (role && role !== principal.role && !out.includes(role)) out.push(role);
  }
  return out;
}

/**
 * Resolve whether `principal` may exercise `capability`.
 *
 * Order (fail-closed):
 *  1. no principal / no role                                  -> `not-authenticated`
 *  2. capability not in the matrix                            -> `unknown-capability` (default deny)
 *  3. context.tenantId present and != principal.tenantId      -> `cross-tenant` (before any policy)
 *  4. any held role (primary or additional) explicitly denied -> `explicit-deny`
 *  5. primary role in `primaryRoles`                          -> allow (via `primary-role`)
 *     else tenant-owner flag and `tenantOwner`                -> allow (via `tenant-owner`)
 *     else an additional role in `primaryRoles`:
 *        `additionalRoleAccess === "approved"`               -> allow (via `additional-role`)
 *        otherwise                                           -> `additional-role-not-approved`
 *     else                                                    -> `role-not-granted`
 *  6. `makerChecker` and a `requestedByUserId` is supplied and the actor is the requester
 *     (or the actor cannot be established)                   -> `separation-of-duties`
 */
export function decideCapability(
  principal: CapabilityPrincipal | null | undefined,
  capability: string,
  context: CapabilityContext = {},
  matrix: CapabilityMatrix = CAPABILITY_MATRIX,
): CapabilityDecision {
  if (!principal || typeof principal !== "object" || typeof principal.role !== "string") {
    return deny(capability, "not-authenticated", "No authenticated principal.");
  }

  const row = capabilityPolicy(capability, matrix);
  if (!row) {
    return deny(capability, "unknown-capability", `Capability "${capability}" is not in the authorization matrix (default deny).`);
  }

  if (context.tenantId !== undefined && principal.tenantId !== context.tenantId) {
    return deny(row.id, "cross-tenant", "Cross-tenant access is never allowed.");
  }

  const extraRoles = distinctAdditionalRoles(principal);
  for (const role of [principal.role, ...extraRoles]) {
    const denied = row.explicitDenials.find((d) => d.role === role);
    if (denied) {
      return deny(row.id, "explicit-deny", `Explicit deny for role ${role}: ${denied.reason}`, role);
    }
  }

  const additionalMatches = extraRoles.filter((r) => row.primaryRoles.includes(r));
  let grant: { via: CapabilityGrantVia; matchedRole?: UserRole; reason: string } | null = null;

  if (row.primaryRoles.includes(principal.role)) {
    grant = { via: "primary-role", matchedRole: principal.role, reason: `Granted by primary role ${principal.role}.` };
  } else if (row.tenantOwner && principal.isTenantOwner === true) {
    grant = { via: "tenant-owner", reason: "Granted by tenant ownership." };
  } else if (additionalMatches.length > 0) {
    if (row.additionalRoleAccess !== "approved") {
      return deny(
        row.id,
        "additional-role-not-approved",
        `Capability "${row.id}" is primary-role-only; additional role ${additionalMatches[0]} cannot grant it.`,
      );
    }
    grant = {
      via: "additional-role",
      matchedRole: additionalMatches[0],
      reason: `Granted by explicitly approved additional role ${additionalMatches[0]}.`,
    };
  }

  if (!grant) {
    return deny(row.id, "role-not-granted", `Role ${principal.role} is not granted capability "${row.id}".`);
  }

  // Separation of duties — maker-checker (NOT_SELF). Only evaluated when the caller supplies the request's maker.
  if (row.makerChecker && context.requestedByUserId !== undefined) {
    const actor = context.actorUserId ?? principal.userId;
    if (!actor) {
      return deny(
        row.id,
        "separation-of-duties",
        `Capability "${row.id}" requires a distinct approver, but the acting user could not be established.`,
      );
    }
    if (actor === context.requestedByUserId) {
      return deny(
        row.id,
        "separation-of-duties",
        `Separation of duties: the requester ${context.requestedByUserId} cannot exercise "${row.id}" on their own request.`,
      );
    }
  }

  return grant.matchedRole === undefined
    ? { allowed: true, capability: row.id, via: grant.via, reason: grant.reason }
    : { allowed: true, capability: row.id, via: grant.via, matchedRole: grant.matchedRole, reason: grant.reason };
}

/** Convenience boolean form of `decideCapability`. */
export function isCapabilityAllowed(
  principal: CapabilityPrincipal | null | undefined,
  capability: string,
  context: CapabilityContext = {},
  matrix: CapabilityMatrix = CAPABILITY_MATRIX,
): boolean {
  return decideCapability(principal, capability, context, matrix).allowed;
}
