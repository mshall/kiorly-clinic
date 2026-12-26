/**
 * D-FIN-PERIOD-CLOSE-1 U2: the ONE mapping from Kiorly Clinic staff roles onto the fixed Accounting Period Engine enum
 * (OWNER, FINANCE_MANAGER, ACCOUNTANT, ACCOUNTANT_OF_RECORD, BRANCH_MANAGER, CASHIER, SUPPORT, SYSTEM).
 *
 * Design section 8: support never writes or approves and never reads amounts; an unknown role maps to no capability
 * (fail closed); system jobs act as SYSTEM:<job>, never a null actor. The engine owns the capability table
 * (`hasCapability`); this file only translates the product's role names. Tests: accounting-period-rbac.node.test.ts (one per role).
 */
import { UserRole } from "@prisma/client";
import { accountingPeriod } from "@kiorly/engines";

export type PeriodRole = accountingPeriod.PeriodRole;
export type Capability = accountingPeriod.Capability;

/**
 * Clinic's UserRole -> engine enum. Every declared UserRole appears exactly once (a Record over the enum keeps it exhaustive at compile time).
 * GROUP_ADMIN is the organisation owner; CLINIC_ADMIN and FINANCE_OFFICER run the provider's finance function (finance manager capability);
 * branch managers read their branch only; clinical/reception roles are operational cashier-class users with no period capability;
 * platform staff and sales reps map to SUPPORT (status/counts only, never writes, approvals or amounts).
 */
export const CLINIC_TO_PERIOD_ROLE: Readonly<Record<UserRole, PeriodRole>> = {
  [UserRole.PLATFORM_SUPER_ADMIN]: "SUPPORT",
  [UserRole.GROUP_ADMIN]: "OWNER",
  [UserRole.GROUP_SUPERVISOR]: "BRANCH_MANAGER",
  [UserRole.BRANCH_MANAGER]: "BRANCH_MANAGER",
  [UserRole.PHYSICIAN]: "CASHIER",
  [UserRole.NURSE]: "CASHIER",
  [UserRole.RECEPTIONIST]: "CASHIER",
  [UserRole.CALL_CENTER]: "CASHIER",
  [UserRole.HR_OFFICER]: "CASHIER",
  [UserRole.FINANCE_OFFICER]: "FINANCE_MANAGER",
  [UserRole.CLINIC_ADMIN]: "FINANCE_MANAGER",
  [UserRole.CLINIC_ASSISTANT]: "CASHIER",
  [UserRole.SALES_REP]: "SUPPORT",
};

/** Priority when a principal carries additional roles: the highest accounting capability wins. */
const ROLE_RANK: Readonly<Record<PeriodRole, number>> = {
  OWNER: 8,
  FINANCE_MANAGER: 7,
  ACCOUNTANT_OF_RECORD: 6,
  ACCOUNTANT: 5,
  BRANCH_MANAGER: 4,
  CASHIER: 2,
  SYSTEM: 0,
  SUPPORT: 1,
};

/** Maps one Clinic role. Anything unknown (null, undefined, a future enum value not mapped here) maps to null: no capability, fail closed. */
export function mapClinicRoleToPeriodRole(role: UserRole | string | null | undefined): PeriodRole | null {
  if (typeof role !== "string") return null;
  return Object.prototype.hasOwnProperty.call(CLINIC_TO_PERIOD_ROLE, role) ? CLINIC_TO_PERIOD_ROLE[role as UserRole] : null;
}

export type ClinicPrincipal = {
  userId: string;
  role: UserRole | string;
  additionalRoles?: readonly UserRole[] | null;
  isTenantOwner?: boolean;
};

/** Actor for the engine/audit. Unknown roles map to the non-capable SUPPORT sentinel so the engine refuses rather than silently allowing. */
export function periodActorForPrincipal(principal: ClinicPrincipal): { id: string; role: PeriodRole; known: boolean } {
  const roles = [principal.role, ...(principal.additionalRoles ?? [])];
  const mapped = roles.map(mapClinicRoleToPeriodRole).filter((r): r is PeriodRole => r !== null);
  if (mapClinicRoleToPeriodRole(principal.role) === null) {
    return { id: principal.userId, role: "SUPPORT", known: false };
  }
  let role = mapped.sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a])[0] ?? "SUPPORT";
  if (principal.isTenantOwner && ROLE_RANK[role] < ROLE_RANK.OWNER) role = "OWNER";
  return { id: principal.userId, role, known: true };
}

/** System jobs act as SYSTEM:<job>, never a null or blank actor. */
export function systemPeriodActor(job: string): { id: string; role: PeriodRole; known: true } {
  const clean = (job ?? "").trim().replace(/^SYSTEM:/, "").replace(/[^A-Za-z0-9_.:-]/g, "_");
  if (!clean) throw new Error("SYSTEM_JOB_REQUIRED");
  return { id: `SYSTEM:${clean}`, role: "SYSTEM", known: true };
}

export function canViewPeriods(role: PeriodRole): boolean {
  return accountingPeriod.hasCapability(role, "VIEW");
}
export function canPrepareClose(role: PeriodRole): boolean {
  return accountingPeriod.hasCapability(role, "PREPARE");
}
export function canApproveClose(role: PeriodRole): boolean {
  return accountingPeriod.hasCapability(role, "APPROVE");
}
/** Kiorly support never writes or approves and never reads amounts (design section 8). */
export function supportNeverWrites(role: PeriodRole): boolean {
  return role === "SUPPORT";
}
