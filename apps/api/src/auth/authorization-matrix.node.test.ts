/**
 * D-53 — authoritative capability authorization matrix (resolver + live-gate parity).
 *
 *  - additional roles grant a capability ONLY when the matrix row explicitly approves additional-role access;
 *    the four GM-16 sensitive capabilities stay primary-role-only;
 *  - explicit denials override every grant (primary role, approved additional role, tenant-owner flag);
 *  - separation of duties (maker-checker / NOT_SELF): the requester can never exercise the approval capability
 *    on their own request;
 *  - cross-tenant and unknown-capability decisions fail closed;
 *  - every live capability helper now routed through the matrix keeps its pre-D-53 decision for every
 *    primary role × additional role pair (the only intended differences are explicitly denied platform roles).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { AuditIntegrityService } from "../audit/audit-integrity.service";
import { canApproveRefunds, canHandlePatientMoney } from "../billing/patient-money";
import { InboundDeadLetterService } from "../clinical/inbound-dead-letter.service";
import { EMPLOYEE_ARCHIVE_ROLES, EMPLOYEE_MANAGE_ROLES, roleCanArchiveEmployees, roleCanManageEmployees } from "../common/employee-manage-roles";
import { assertCanAssignGroupAdminRole, assertCanCreateGroupAdminRole } from "../common/group-admin-role-policy";
import { INVOICE_GENERATE_ROLES, assertCanGenerateInvoice } from "../common/invoice-generate-roles";
import { OPERATIONS_ADMIN_EDIT_ROLES, canAdminEditCompletedOperation } from "../common/operation-admin-roles";
import { ORG_CLINICAL_DELETE_ROLES, assertOrgClinicalDeleteRole } from "../common/org-clinical-delete-roles";
import { IntegrationClientService } from "../integrations/integration-client.service";
import { selfRegistrationRoleDefault } from "../patient-identity/self-registration-access";
import {
  CAPABILITY_IDS,
  CAPABILITY_MATRIX,
  PLATFORM_ROLE_DENIALS,
  capabilityPolicy,
  decideCapability,
  defineCapabilityPolicy,
  isCapabilityAllowed,
  primaryRolesForCapability,
  type CapabilityId,
  type CapabilityMatrix,
  type CapabilityPolicy,
  type CapabilityPrincipal,
} from "./authorization-matrix";
import type { JwtUser } from "./jwt-user";

const R = UserRole;
const ALL_ROLES = Object.values(UserRole) as UserRole[];
const staff = (role: UserRole, extra: Partial<JwtUser> = {}): JwtUser => ({
  userId: "u-" + role,
  tenantId: "t1",
  email: role + "@x.test",
  role,
  additionalRoles: [],
  isTenantOwner: false,
  ...extra,
});
const pair = (primary: UserRole, extra: UserRole | null, owner = false): JwtUser =>
  staff(primary, { additionalRoles: extra === null ? [] : [extra], isTenantOwner: owner });

/** The pre-D-53 live role tables, verbatim from the helpers before the matrix (the parity oracle). */
const OLD_ROLES: Record<CapabilityId, ReadonlySet<UserRole>> = {
  "invoice.generate": new Set([
    R.GROUP_ADMIN, R.GROUP_SUPERVISOR, R.BRANCH_MANAGER, R.CLINIC_ADMIN, R.CLINIC_ASSISTANT,
    R.RECEPTIONIST, R.CALL_CENTER, R.PHYSICIAN, R.FINANCE_OFFICER,
  ]),
  "operation.admin_edit_completed": new Set([R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER]),
  "employee.manage": new Set([R.GROUP_ADMIN, R.CLINIC_ADMIN, R.HR_OFFICER, R.BRANCH_MANAGER]),
  "employee.archive": new Set([R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER, R.HR_OFFICER]),
  "org.clinical_delete": new Set([R.GROUP_ADMIN, R.GROUP_SUPERVISOR, R.CALL_CENTER]),
  "money.handle_patient_money": new Set([R.GROUP_ADMIN, R.CLINIC_ADMIN, R.FINANCE_OFFICER, R.BRANCH_MANAGER, R.RECEPTIONIST, R.CLINIC_ASSISTANT]),
  "money.approve_refund": new Set([R.GROUP_ADMIN, R.CLINIC_ADMIN, R.FINANCE_OFFICER, R.BRANCH_MANAGER]),
  "patients.self_registration.manage": new Set([R.GROUP_ADMIN, R.GROUP_SUPERVISOR, R.CLINIC_ADMIN, R.CLINIC_ASSISTANT, R.BRANCH_MANAGER, R.CALL_CENTER, R.RECEPTIONIST]),
  "group_admin.create": new Set([R.GROUP_ADMIN]),
  "integration_clients.admin": new Set([R.GROUP_ADMIN, R.CLINIC_ADMIN]),
  "audit_integrity.verify": new Set([R.GROUP_ADMIN, R.CLINIC_ADMIN]),
  "inbound_events.replay": new Set([R.GROUP_ADMIN, R.CLINIC_ADMIN]),
};

const allowed = (fn: () => unknown): boolean => {
  try {
    fn();
    return true;
  } catch (e) {
    if (e instanceof ForbiddenException || e instanceof UnauthorizedException || e instanceof BadRequestException) return false;
    throw e;
  }
};

const isExplicitlyDenied = (row: CapabilityPolicy, roles: Array<UserRole | null>): boolean =>
  roles.some((r) => r !== null && row.explicitDenials.some((d) => d.role === r));

describe("D-53 authoritative capability matrix", () => {
  it("registers every tracked capability exactly once and every row is self-consistent", () => {
    assert.deepEqual(Object.keys(CAPABILITY_MATRIX).sort(), [...CAPABILITY_IDS].sort());
    assert.equal(new Set(CAPABILITY_IDS).size, CAPABILITY_IDS.length);
    for (const id of CAPABILITY_IDS) {
      const row = CAPABILITY_MATRIX[id];
      assert.equal(row.id, id);
      assert.ok(row.primaryRoles.length > 0, id + ": has at least one primary role");
      assert.equal(new Set(row.primaryRoles).size, row.primaryRoles.length, id + ": primary roles are unique");
      assert.equal(row.primaryRoles.includes(R.PLATFORM_SUPER_ADMIN), false, id + ": platform super admin is never a grantable role");
      assert.equal(row.primaryRoles.includes(R.SALES_REP), false, id + ": sales rep is never a grantable tenant capability role");
      assert.equal(row.explicitDenials.length, 0, id + ": no default explicit denials (platform denials are opt-in)");
      assert.ok(row.description.length > 0, id + ": has a description");
      assert.ok(Object.isFrozen(row) && Object.isFrozen(row.primaryRoles) && Object.isFrozen(row.explicitDenials));
    }
    assert.ok(Object.isFrozen(CAPABILITY_MATRIX));
  });

  it("pins the additional-role policy: the four GM-16 capabilities are primary-role-only, the other eight are explicitly approved", () => {
    const byPolicy = (p: "primary-only" | "approved") =>
      CAPABILITY_IDS.filter((id) => CAPABILITY_MATRIX[id].additionalRoleAccess === p).sort();
    assert.deepEqual(byPolicy("primary-only"), [
      "employee.archive",
      "employee.manage",
      "invoice.generate",
      "operation.admin_edit_completed",
    ]);
    assert.deepEqual(byPolicy("approved"), [
      "audit_integrity.verify",
      "group_admin.create",
      "inbound_events.replay",
      "integration_clients.admin",
      "money.approve_refund",
      "money.handle_patient_money",
      "org.clinical_delete",
      "patients.self_registration.manage",
    ]);
    // maker-checker is pinned to the refund approval; tenant-owner grant to the two money capabilities.
    assert.deepEqual(CAPABILITY_IDS.filter((id) => CAPABILITY_MATRIX[id].makerChecker), ["money.approve_refund"]);
    assert.deepEqual(CAPABILITY_IDS.filter((id) => CAPABILITY_MATRIX[id].tenantOwner).sort(), ["money.approve_refund", "money.handle_patient_money"]);
    // the only production explicit-deny entries are the platform roles.
    assert.deepEqual(PLATFORM_ROLE_DENIALS.map((d) => d.role).sort(), [R.PLATFORM_SUPER_ADMIN, R.SALES_REP].sort());
  });

  it("keeps every pre-D-53 live role table and the owner grants unchanged (no capability was widened)", () => {
    for (const id of CAPABILITY_IDS) {
      assert.deepEqual([...CAPABILITY_MATRIX[id].primaryRoles].sort(), [...OLD_ROLES[id]].sort(), id + ": role table changed");
    }
  });

  it("defineCapabilityPolicy defaults to the safe choice: primary-only, no owner grant, no maker-checker, no default explicit denials", () => {
    const row = defineCapabilityPolicy("invoice.generate", { description: "fixture", primaryRoles: [R.NURSE] });
    assert.equal(row.additionalRoleAccess, "primary-only");
    assert.equal(row.tenantOwner, false);
    assert.equal(row.makerChecker, false);
    assert.deepEqual(row.explicitDenials, []);
    assert.equal(capabilityPolicy("invoice.generate", { "invoice.generate": row })?.id, "invoice.generate");
    assert.equal(capabilityPolicy("made.up.capability", { "invoice.generate": row }), null, "unknown capability has no row");
    assert.equal(capabilityPolicy("invoice.generate", {}), null);
  });

  it("primaryRolesForCapability derives the exported role constants from the matrix (single source of truth)", () => {
    assert.deepEqual([...INVOICE_GENERATE_ROLES].sort(), [...OLD_ROLES["invoice.generate"]].sort());
    assert.deepEqual([...OPERATIONS_ADMIN_EDIT_ROLES].sort(), [...OLD_ROLES["operation.admin_edit_completed"]].sort());
    assert.deepEqual([...EMPLOYEE_MANAGE_ROLES].sort(), [...OLD_ROLES["employee.manage"]].sort());
    assert.deepEqual([...EMPLOYEE_ARCHIVE_ROLES].sort(), [...OLD_ROLES["employee.archive"]].sort());
    assert.deepEqual([...ORG_CLINICAL_DELETE_ROLES].sort(), [...OLD_ROLES["org.clinical_delete"]].sort());
    for (const id of CAPABILITY_IDS) {
      assert.deepEqual([...primaryRolesForCapability(id)].sort(), [...OLD_ROLES[id]].sort(), id);
    }
  });
});

describe("D-53 decideCapability — fail-closed basics", () => {
  it("denies an absent principal, an unknown capability and an ungranted role", () => {
    const missing = decideCapability(null, "invoice.generate");
    assert.equal(missing.allowed, false);
    if (!missing.allowed) assert.equal(missing.code, "not-authenticated");
    const undefinedPrincipal = decideCapability(undefined, "invoice.generate");
    assert.equal(undefinedPrincipal.allowed, false);
    if (!undefinedPrincipal.allowed) assert.equal(undefinedPrincipal.code, "not-authenticated");

    const unknown = decideCapability(staff(R.GROUP_ADMIN), "made.up.capability");
    assert.equal(unknown.allowed, false);
    if (!unknown.allowed) assert.equal(unknown.code, "unknown-capability");

    const ungranted = decideCapability(staff(R.NURSE), "money.approve_refund");
    assert.equal(ungranted.allowed, false);
    if (!ungranted.allowed) assert.equal(ungranted.code, "role-not-granted");
    assert.equal(isCapabilityAllowed(staff(R.NURSE), "money.approve_refund"), false);
    assert.equal(isCapabilityAllowed(staff(R.FINANCE_OFFICER), "money.approve_refund"), true);
  });

  it("denies cross-tenant and tenant-less principals before any policy (engine SAME_TENANT behaviour)", () => {
    const foreign = decideCapability(staff(R.FINANCE_OFFICER, { tenantId: "t1" }), "money.approve_refund", { tenantId: "t2" });
    assert.equal(foreign.allowed, false);
    if (!foreign.allowed) assert.equal(foreign.code, "cross-tenant");
    const same = decideCapability(staff(R.FINANCE_OFFICER, { tenantId: "t1" }), "money.approve_refund", { tenantId: "t1" });
    assert.equal(same.allowed, true, "control: same tenant is allowed");
    const tenantless = decideCapability(staff(R.FINANCE_OFFICER, { tenantId: null }), "money.approve_refund", { tenantId: "t1" });
    assert.equal(tenantless.allowed, false);
    if (!tenantless.allowed) assert.equal(tenantless.code, "cross-tenant");
    // No tenant context = plain role question, unchanged for the pure helpers that have no request context.
    assert.equal(decideCapability(staff(R.FINANCE_OFFICER, { tenantId: "t1" }), "money.approve_refund").allowed, true);
  });
});

describe("D-53 additional-role access", () => {
  it("an explicitly approved capability is granted through an additional role (and says so)", () => {
    const viaExtra = decideCapability(staff(R.NURSE, { additionalRoles: [R.FINANCE_OFFICER] }), "money.approve_refund");
    assert.equal(viaExtra.allowed, true);
    if (viaExtra.allowed) {
      assert.equal(viaExtra.via, "additional-role");
      assert.equal(viaExtra.matchedRole, R.FINANCE_OFFICER);
    }
    const deleteViaExtra = decideCapability(staff(R.NURSE, { additionalRoles: [R.CALL_CENTER] }), "org.clinical_delete");
    assert.equal(deleteViaExtra.allowed, true, "org.clinical_delete is explicitly approved for additional roles");
    const selfRegViaExtra = decideCapability(staff(R.NURSE, { additionalRoles: [R.RECEPTIONIST] }), "patients.self_registration.manage");
    assert.equal(selfRegViaExtra.allowed, true);
    const adminViaExtra = decideCapability(staff(R.NURSE, { additionalRoles: [R.CLINIC_ADMIN], tenantId: "t1" }), "integration_clients.admin");
    assert.equal(adminViaExtra.allowed, true);
    // control: the primary role alone is not granted
    assert.equal(decideCapability(staff(R.NURSE), "money.approve_refund").allowed, false);
  });

  it("a primary-role-only capability is refused when the allowed role is only additional", () => {
    const cases: Array<[CapabilityId, UserRole]> = [
      ["invoice.generate", R.GROUP_ADMIN],
      ["operation.admin_edit_completed", R.GROUP_ADMIN],
      ["operation.admin_edit_completed", R.CLINIC_ADMIN],
      ["employee.manage", R.HR_OFFICER],
      ["employee.manage", R.CLINIC_ADMIN],
      ["employee.archive", R.HR_OFFICER],
      ["employee.archive", R.GROUP_ADMIN],
    ];
    for (const [id, extra] of cases) {
      const d = decideCapability(staff(R.NURSE, { additionalRoles: [extra] }), id);
      assert.equal(d.allowed, false, `${id}: NURSE + additional ${extra}`);
      if (!d.allowed) assert.equal(d.code, "additional-role-not-approved", `${id}: ${extra}`);
      // control: the same role as PRIMARY is allowed
      assert.equal(decideCapability(staff(extra), id).allowed, true, `${id}: primary ${extra}`);
    }
  });

  it("exhaustive: every capability × primary role × additional role follows the matrix (approved only when explicitly approved)", () => {
    for (const id of CAPABILITY_IDS) {
      const row = CAPABILITY_MATRIX[id];
      for (const primary of ALL_ROLES) {
        for (const extra of [null, ...ALL_ROLES]) {
          const principal = pair(primary, extra);
          const d = decideCapability(principal, id);
          const label = `${id}: primary=${primary} additional=${extra}`;
          const primaryHit = row.primaryRoles.includes(primary);
          const extraHit = extra !== null && extra !== primary && row.primaryRoles.includes(extra);
          const denied = isExplicitlyDenied(row, [primary, extra]);
          const expected = !denied && (primaryHit || (extraHit && row.additionalRoleAccess === "approved"));
          assert.equal(d.allowed, expected, label);
          if (d.allowed) {
            assert.equal(d.via, primaryHit ? "primary-role" : "additional-role", label);
            assert.equal(d.matchedRole, primaryHit ? primary : extra, label);
          } else if (denied) {
            assert.equal(d.code, "explicit-deny", label);
          } else if (extraHit && !primaryHit) {
            assert.equal(d.code, "additional-role-not-approved", label);
          } else {
            assert.equal(d.code, "role-not-granted", label);
          }
        }
      }
    }
  });

  it("exhaustive with the tenant-owner flag: owner grants only the money capabilities and never overrides a deny", () => {
    for (const id of CAPABILITY_IDS) {
      const row = CAPABILITY_MATRIX[id];
      for (const primary of ALL_ROLES) {
        for (const extra of [null, ...ALL_ROLES]) {
          const principal = pair(primary, extra, true);
          const d = decideCapability(principal, id);
          const label = `${id}: owner primary=${primary} additional=${extra}`;
          const roleHit =
            row.primaryRoles.includes(primary) ||
            (extra !== null && extra !== primary && row.additionalRoleAccess === "approved" && row.primaryRoles.includes(extra));
          const expected = !isExplicitlyDenied(row, [primary, extra]) && (roleHit || row.tenantOwner);
          assert.equal(d.allowed, expected, label);
          if (d.allowed && !roleHit) assert.equal(d.via, "tenant-owner", label);
        }
      }
    }
  });
});

describe("D-53 explicit denials override grants", () => {
  // Platform-role denials are opt-in matrix rows (not defaults, so pinned E02 parity is unchanged).
  const platformDenyMatrix: CapabilityMatrix = Object.fromEntries(
    CAPABILITY_IDS.map((id) => [id, defineCapabilityPolicy(id, { ...CAPABILITY_MATRIX[id], explicitDenials: PLATFORM_ROLE_DENIALS })]),
  ) as CapabilityMatrix;
  const decide = (p: Parameters<typeof decideCapability>[0], c: Parameters<typeof decideCapability>[1], ctx: Parameters<typeof decideCapability>[2] = {}) => decideCapability(p, c, ctx, platformDenyMatrix);

  it("a platform role explicitly denied on a capability cannot ride along on a granted primary role or as an additional role", () => {
    const withPlatformExtra = decide(
      staff(R.GROUP_ADMIN, { additionalRoles: [R.PLATFORM_SUPER_ADMIN] }),
      "group_admin.create",
    );
    assert.equal(withPlatformExtra.allowed, false);
    if (!withPlatformExtra.allowed) {
      assert.equal(withPlatformExtra.code, "explicit-deny");
      assert.equal(withPlatformExtra.deniedByRole, R.PLATFORM_SUPER_ADMIN);
    }
    // control: the same primary role without the denied platform role is granted
    assert.equal(decide(staff(R.GROUP_ADMIN), "group_admin.create").allowed, true);

    const salesExtra = decide(staff(R.FINANCE_OFFICER, { additionalRoles: [R.SALES_REP] }), "money.approve_refund");
    assert.equal(salesExtra.allowed, false);
    if (!salesExtra.allowed) {
      assert.equal(salesExtra.code, "explicit-deny");
      assert.equal(salesExtra.deniedByRole, R.SALES_REP);
    }
    assert.equal(decide(staff(R.FINANCE_OFFICER), "money.approve_refund").allowed, true, "control without the denied extra");

    const platformPrimary = decide(staff(R.PLATFORM_SUPER_ADMIN), "invoice.generate");
    assert.equal(platformPrimary.allowed, false);
    if (!platformPrimary.allowed) assert.equal(platformPrimary.code, "explicit-deny");
  });

  it("explicit deny overrides the tenant-owner grant", () => {
    const ownerWithDeniedExtra = decide(
      staff(R.NURSE, { isTenantOwner: true, additionalRoles: [R.SALES_REP] }),
      "money.handle_patient_money",
    );
    assert.equal(ownerWithDeniedExtra.allowed, false);
    if (!ownerWithDeniedExtra.allowed) assert.equal(ownerWithDeniedExtra.code, "explicit-deny");
    const ownerWithDeniedPrimary = decide(staff(R.PLATFORM_SUPER_ADMIN, { isTenantOwner: true }), "money.handle_patient_money");
    assert.equal(ownerWithDeniedPrimary.allowed, false);
    if (!ownerWithDeniedPrimary.allowed) assert.equal(ownerWithDeniedPrimary.code, "explicit-deny");
    // control: an owner without a denied role is granted by ownership
    const owner = decide(staff(R.NURSE, { isTenantOwner: true }), "money.handle_patient_money");
    assert.equal(owner.allowed, true);
    if (owner.allowed) assert.equal(owner.via, "tenant-owner");
  });

  it("in an injected matrix a role that is both granted and explicitly denied is denied (deny beats allow)", () => {
    const fixture: CapabilityMatrix = {
      "invoice.generate": defineCapabilityPolicy("invoice.generate", {
        description: "fixture: the same role is in the grant list and in the explicit-deny list",
        primaryRoles: [R.NURSE, R.FINANCE_OFFICER],
        additionalRoleAccess: "approved",
        explicitDenials: [{ role: R.FINANCE_OFFICER, reason: "fixture deny must win over the fixture grant" }],
      }),
    };
    // primary grant is overridden by the explicit deny
    const primaryDenied = decideCapability(staff(R.FINANCE_OFFICER), "invoice.generate", {}, fixture);
    assert.equal(primaryDenied.allowed, false);
    if (!primaryDenied.allowed) {
      assert.equal(primaryDenied.code, "explicit-deny");
      assert.equal(primaryDenied.deniedByRole, R.FINANCE_OFFICER);
    }
    // approved additional-role grant is overridden by the explicit deny of that additional role
    const extraDenied = decideCapability(staff(R.NURSE, { additionalRoles: [R.FINANCE_OFFICER] }), "invoice.generate", {}, fixture);
    assert.equal(extraDenied.allowed, false);
    if (!extraDenied.allowed) assert.equal(extraDenied.code, "explicit-deny");
    // control: the non-denied granted part still allows
    assert.equal(decideCapability(staff(R.NURSE), "invoice.generate", {}, fixture).allowed, true);
    // and default policy for an omitted additionalRoleAccess is primary-only even in the fixture builder
    const primaryOnlyFixture: CapabilityMatrix = {
      "invoice.generate": defineCapabilityPolicy("invoice.generate", {
        description: "fixture: approved role only as additional",
        primaryRoles: [R.GROUP_ADMIN],
      }),
    };
    const d = decideCapability(staff(R.NURSE, { additionalRoles: [R.GROUP_ADMIN] }), "invoice.generate", {}, primaryOnlyFixture);
    assert.equal(d.allowed, false);
    if (!d.allowed) assert.equal(d.code, "additional-role-not-approved");
  });
});

describe("D-53 separation of duties (maker-checker / NOT_SELF)", () => {
  const fin = staff(R.FINANCE_OFFICER, { userId: "u-fin" });

  it("the requester cannot approve their own refund even when their role holds money.approve_refund", () => {
    const own = decideCapability(fin, "money.approve_refund", { requestedByUserId: "u-fin" });
    assert.equal(own.allowed, false);
    if (!own.allowed) {
      assert.equal(own.code, "separation-of-duties");
      assert.match(own.reason, /requester u-fin/);
    }
    // control: a different approver is allowed
    const other = decideCapability(fin, "money.approve_refund", { requestedByUserId: "u-desk" });
    assert.equal(other.allowed, true);
    if (other.allowed) assert.equal(other.via, "primary-role");
    // no requestedByUserId = plain capability-holding question, unchanged
    assert.equal(decideCapability(fin, "money.approve_refund").allowed, true);
    // the live gate (canApproveRefunds) has no request context and still lets a finance officer approve in general
    assert.equal(canApproveRefunds(fin), true);
  });

  it("SoD applies to every way of holding the approval: primary role, approved additional role, and tenant ownership", () => {
    const viaExtra = decideCapability(
      staff(R.NURSE, { userId: "u-fin-extra", additionalRoles: [R.FINANCE_OFFICER] }),
      "money.approve_refund",
      { requestedByUserId: "u-fin-extra" },
    );
    assert.equal(viaExtra.allowed, false);
    if (!viaExtra.allowed) assert.equal(viaExtra.code, "separation-of-duties");
    const viaOwner = decideCapability(staff(R.NURSE, { userId: "u-owner", isTenantOwner: true }), "money.approve_refund", {
      requestedByUserId: "u-owner",
    });
    assert.equal(viaOwner.allowed, false);
    if (!viaOwner.allowed) assert.equal(viaOwner.code, "separation-of-duties");
  });

  it("uses actorUserId when supplied and fails closed when the acting user cannot be established", () => {
    const actor = staff(R.GROUP_ADMIN, { userId: "u-actor" });
    const self = decideCapability(actor, "money.approve_refund", { actorUserId: "u-actor", requestedByUserId: "u-actor" });
    assert.equal(self.allowed, false);
    if (!self.allowed) assert.equal(self.code, "separation-of-duties");
    const distinct = decideCapability(actor, "money.approve_refund", { actorUserId: "u-other", requestedByUserId: "u-actor" });
    assert.equal(distinct.allowed, true, "a distinct approver id supplied by the caller is accepted");
    const noActor = decideCapability({ role: R.FINANCE_OFFICER }, "money.approve_refund", { requestedByUserId: "u-desk" });
    assert.equal(noActor.allowed, false, "requester known but actor unknown -> fail closed");
    if (!noActor.allowed) assert.equal(noActor.code, "separation-of-duties");
  });

  it("only maker-checker capabilities evaluate requestedByUserId; the other money capability is unaffected", () => {
    const desk = staff(R.RECEPTIONIST, { userId: "u-desk", additionalRoles: [R.FINANCE_OFFICER] });
    const refundDecision = decideCapability(desk, "money.approve_refund", { requestedByUserId: "u-desk" });
    assert.equal(refundDecision.allowed, false);
    if (!refundDecision.allowed) assert.equal(refundDecision.code, "separation-of-duties");
    const handleMoney = decideCapability(desk, "money.handle_patient_money", { requestedByUserId: "u-desk" });
    assert.equal(handleMoney.allowed, true, "taking patient money is not an approval; no NOT_SELF there");
    for (const id of CAPABILITY_IDS) {
      const d = decideCapability(staff(CAPABILITY_MATRIX[id].primaryRoles[0]!, { userId: "u-x" }), id, { requestedByUserId: "u-x" });
      assert.equal(d.allowed, id !== "money.approve_refund", `${id}: maker-checker blocked only the approval capability`);
    }
  });
});

describe("D-53 live capability helpers keep their pre-D-53 decisions (parity oracle)", () => {
  it("the four GM-16 primary-role-only helpers and the matrix agree for every role; additional roles never matter", () => {
    const checks: Array<[CapabilityId, (role: UserRole) => boolean]> = [
      ["invoice.generate", (role) => allowed(() => assertCanGenerateInvoice(role))],
      ["operation.admin_edit_completed", (role) => canAdminEditCompletedOperation(role)],
      ["employee.manage", (role) => roleCanManageEmployees(role)],
      ["employee.archive", (role) => roleCanArchiveEmployees(role)],
    ];
    for (const primary of ALL_ROLES) {
      for (const extra of [null, ...ALL_ROLES]) {
        const u = pair(primary, extra);
        for (const [id] of checks) {
          // the only allowed->denied change is an explicitly denied platform role held alongside the primary role
          const expected = !isExplicitlyDenied(CAPABILITY_MATRIX[id], [primary, extra]) && OLD_ROLES[id].has(primary);
          assert.equal(decideCapability(u, id).allowed, expected, `${id}: matrix primary=${primary} additional=${extra}`);
        }
      }
      for (const [id, helper] of checks) {
        assert.equal(helper(primary), OLD_ROLES[id].has(primary), `${id}: helper primary=${primary}`);
      }
    }
  });

  it("org.clinical_delete, money.handle_patient_money, money.approve_refund and self-registration keep the effective-roles (+owner) decisions", () => {
    for (const primary of ALL_ROLES) {
      for (const extra of [null, ...ALL_ROLES]) {
        const u = pair(primary, extra);
        const extraHit = (id: CapabilityId) => extra !== null && OLD_ROLES[id].has(extra);
        const denied = (id: CapabilityId) => isExplicitlyDenied(CAPABILITY_MATRIX[id], [primary, extra]);
        const roleHit = (id: CapabilityId) => OLD_ROLES[id].has(primary) || extraHit(id);
        const label = `primary=${primary} additional=${extra}`;

        const deleteExpected = !denied("org.clinical_delete") && roleHit("org.clinical_delete");
        assert.equal(allowed(() => assertOrgClinicalDeleteRole(u, "appointments")), deleteExpected, "org.clinical_delete " + label);
        assert.equal(allowed(() => assertOrgClinicalDeleteRole(u, "encounters")), deleteExpected, "org.clinical_delete(encounters) " + label);
        assert.equal(selfRegistrationRoleDefault(u), !denied("patients.self_registration.manage") && roleHit("patients.self_registration.manage"), "self-registration " + label);

        for (const owner of [false, true]) {
          const v = pair(primary, extra, owner);
          for (const id of ["money.handle_patient_money", "money.approve_refund"] as const) {
            const expected = !denied(id) && (owner || roleHit(id));
            const actual = id === "money.handle_patient_money" ? canHandlePatientMoney(v) : canApproveRefunds(v);
            assert.equal(actual, expected, `${id} owner=${owner} ${label}`);
          }
        }
      }
    }
  });

  it("group_admin.create keeps the actor rule: primary or approved-additional GROUP_ADMIN only", () => {
    for (const primary of ALL_ROLES) {
      for (const extra of [null, ...ALL_ROLES]) {
        const actor = pair(primary, extra);
        const expected = !isExplicitlyDenied(CAPABILITY_MATRIX["group_admin.create"], [primary, extra]) &&
          (OLD_ROLES["group_admin.create"].has(primary) || (extra !== null && OLD_ROLES["group_admin.create"].has(extra)));
        assert.equal(allowed(() => assertCanCreateGroupAdminRole(R.GROUP_ADMIN, actor)), expected, `create primary=${primary} additional=${extra}`);
        assert.equal(allowed(() => assertCanAssignGroupAdminRole(R.NURSE, R.GROUP_ADMIN, actor)), expected, `promote primary=${primary} additional=${extra}`);
      }
    }
    // controls unchanged from before the matrix
    assert.equal(allowed(() => assertCanCreateGroupAdminRole(R.GROUP_ADMIN)), false, "no actor -> refused");
    assert.equal(allowed(() => assertCanCreateGroupAdminRole(R.NURSE)), true, "creating a non-group-admin role needs no actor");
    assert.equal(allowed(() => assertCanAssignGroupAdminRole(R.NURSE, R.GROUP_ADMIN)), false, "no actor -> refused");
    assert.equal(allowed(() => assertCanAssignGroupAdminRole(R.NURSE, R.GROUP_ADMIN, staff(R.NURSE))), false);
    assert.equal(allowed(() => assertCanAssignGroupAdminRole(R.GROUP_ADMIN, R.GROUP_ADMIN, undefined)), true, "keeping GROUP_ADMIN unchanged");
    assert.equal(allowed(() => assertCanAssignGroupAdminRole(R.GROUP_ADMIN, R.NURSE, undefined)), true, "demotion needs no actor");
    // additional GROUP_ADMIN is explicitly approved: the owner-physician flow relies on it
    assert.equal(allowed(() => assertCanCreateGroupAdminRole(R.GROUP_ADMIN, staff(R.PHYSICIAN, { additionalRoles: [R.GROUP_ADMIN] }))), true);
  });

  it("tenant-bound admin gates (integration clients, audit verification, inbound replay) keep tenantId && effective admin role", () => {
    const integ = new IntegrationClientService(null as never);
    const audit = new AuditIntegrityService(null as never);
    const dlq = new InboundDeadLetterService(null as never, null as never);
    const gates: Array<[CapabilityId, (u: JwtUser) => boolean]> = [
      ["integration_clients.admin", (u) => allowed(() => integ.assertAdminManage(u))],
      ["audit_integrity.verify", (u) => allowed(() => audit.assertAdmin(u))],
      ["inbound_events.replay", (u) => allowed(() => dlq.assertAdmin(u))],
    ];
    for (const primary of ALL_ROLES) {
      for (const extra of [null, ...ALL_ROLES]) {
        for (const tenantId of [null, "t1"]) {
          const u = staff(primary, { tenantId, additionalRoles: extra === null ? [] : [extra] });
          for (const [id, gate] of gates) {
            const roleHit = OLD_ROLES[id].has(primary) || (extra !== null && OLD_ROLES[id].has(extra));
            const expected = tenantId !== null && roleHit && !isExplicitlyDenied(CAPABILITY_MATRIX[id], [primary, extra]);
            assert.equal(gate(u), expected, `${id} tenant=${tenantId} primary=${primary} additional=${extra}`);
          }
        }
      }
    }
    // controls: tenantless admin refused; additional CLINIC_ADMIN approved for the tenant-bound admin capabilities
    assert.equal(allowed(() => audit.assertAdmin(staff(R.GROUP_ADMIN, { tenantId: null }))), false);
    assert.equal(allowed(() => integ.assertAdminManage(staff(R.GROUP_ADMIN, { tenantId: null }))), false);
    assert.equal(allowed(() => dlq.assertAdmin(staff(R.GROUP_ADMIN, { tenantId: null }))), false);
    const nurseWithClinicAdmin = staff(R.NURSE, { additionalRoles: [R.CLINIC_ADMIN] });
    assert.equal(allowed(() => audit.assertAdmin(nurseWithClinicAdmin)), true);
    assert.equal(allowed(() => integ.assertAdminManage(nurseWithClinicAdmin)), true);
    assert.equal(allowed(() => dlq.assertAdmin(nurseWithClinicAdmin)), true);
  });
});
