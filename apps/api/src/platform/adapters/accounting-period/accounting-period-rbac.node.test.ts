import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { accountingPeriod } from "@kiorly/engines";
import {
  CLINIC_TO_PERIOD_ROLE,
  canApproveClose,
  canPrepareClose,
  canViewPeriods,
  mapClinicRoleToPeriodRole,
  periodActorForPrincipal,
  supportNeverWrites,
  systemPeriodActor,
} from "./accounting-period-rbac";

const EXPECTED: Record<UserRole, string> = {
  PLATFORM_SUPER_ADMIN: "SUPPORT",
  GROUP_ADMIN: "OWNER",
  GROUP_SUPERVISOR: "BRANCH_MANAGER",
  BRANCH_MANAGER: "BRANCH_MANAGER",
  PHYSICIAN: "CASHIER",
  NURSE: "CASHIER",
  RECEPTIONIST: "CASHIER",
  CALL_CENTER: "CASHIER",
  HR_OFFICER: "CASHIER",
  FINANCE_OFFICER: "FINANCE_MANAGER",
  CLINIC_ADMIN: "FINANCE_MANAGER",
  CLINIC_ASSISTANT: "CASHIER",
  SALES_REP: "SUPPORT",
};

describe("period engine RBAC mapping (one test per Clinic role)", () => {
  it("maps every declared UserRole exactly once (exhaustive mapping)", () => {
    assert.deepEqual(Object.keys(CLINIC_TO_PERIOD_ROLE).sort(), Object.values(UserRole).sort());
    assert.deepEqual(Object.keys(EXPECTED).sort(), Object.values(UserRole).sort());
  });

  for (const role of Object.values(UserRole)) {
    it(`maps ${role} -> ${EXPECTED[role]}`, () => {
      assert.equal(mapClinicRoleToPeriodRole(role), EXPECTED[role]);
      assert.ok(accountingPeriod.PERIOD_ROLES.includes(EXPECTED[role] as never));
    });
  }

  it("unknown, null and undefined roles map to no capability (fail closed) and act as the SUPPORT sentinel", () => {
    assert.equal(mapClinicRoleToPeriodRole("NOT_A_ROLE"), null);
    assert.equal(mapClinicRoleToPeriodRole(null), null);
    assert.equal(mapClinicRoleToPeriodRole(undefined), null);
    assert.equal(mapClinicRoleToPeriodRole(""), null);
    const actor = periodActorForPrincipal({ userId: "u1", role: "NOT_A_ROLE" });
    assert.deepEqual([actor.role, actor.known], ["SUPPORT", false]);
    assert.equal(canViewPeriods(actor.role), false);
    assert.equal(canPrepareClose(actor.role), false);
    assert.equal(canApproveClose(actor.role), false);
  });

  it("support never writes or approves and cannot view; cashier has no period capability", () => {
    for (const role of ["SUPPORT", "CASHIER"] as const) {
      assert.equal(canViewPeriods(role), false, `${role} view`);
      assert.equal(canPrepareClose(role), false, `${role} prepare`);
      assert.equal(canApproveClose(role), false, `${role} approve`);
    }
    assert.equal(supportNeverWrites("SUPPORT"), true);
    assert.equal(supportNeverWrites("FINANCE_MANAGER"), false);
  });

  it("engine capabilities per mapped Clinic role (finance prepares/approves, branch manager reads only)", () => {
    assert.equal(canPrepareClose("FINANCE_MANAGER"), true);
    assert.equal(canApproveClose("FINANCE_MANAGER"), true);
    assert.equal(canViewPeriods("OWNER"), true);
    assert.equal(canApproveClose("OWNER"), true);
    assert.equal(canPrepareClose("OWNER"), false);
    assert.equal(canViewPeriods("BRANCH_MANAGER"), true);
    assert.equal(canPrepareClose("BRANCH_MANAGER"), false);
    assert.equal(canApproveClose("BRANCH_MANAGER"), false);
  });

  it("additional roles take the highest capability; tenant owner is OWNER", () => {
    const a = periodActorForPrincipal({ userId: "u2", role: UserRole.FINANCE_OFFICER, additionalRoles: [UserRole.BRANCH_MANAGER] });
    assert.equal(a.role, "FINANCE_MANAGER");
    const owner = periodActorForPrincipal({ userId: "u3", role: UserRole.FINANCE_OFFICER, isTenantOwner: true });
    assert.equal(owner.role, "OWNER");
  });

  it("system jobs act as SYSTEM:<job>, never a null or blank actor", () => {
    assert.deepEqual(systemPeriodActor("daily-close"), { id: "SYSTEM:daily-close", role: "SYSTEM", known: true });
    assert.deepEqual(systemPeriodActor("SYSTEM:revenue-post"), { id: "SYSTEM:revenue-post", role: "SYSTEM", known: true });
    assert.throws(() => systemPeriodActor("   "), /SYSTEM_JOB_REQUIRED/);
    assert.throws(() => systemPeriodActor("SYSTEM:"), /SYSTEM_JOB_REQUIRED/);
  });
});
