/**
 * GM-16 — additionalRoles and primary-role-only capability contract (S22 permission matrix).
 *
 * Pins the CURRENT contract without changing behaviour:
 *  - `hasRole` / `hasAnyRole*` (effective-roles.ts) honour primary + additionalRoles. The generic gates
 *    (patient money, refunds, org clinical delete, self-registration default, admin surfaces) do too.
 *  - Four capabilities are PRIMARY-ROLE-ONLY: `invoice.generate`, `operation.admin_edit_completed`,
 *    `employee.manage`, `employee.archive`. Their capability helpers take a single UserRole and services
 *    call them with `viewer.role`, so an additionalRoles entry never grants them at the helper level.
 *  - FINDING (pinned below, NOT fixed — policy question): in the live HR service the helper denies an
 *    additional role, but `assertCanManageEmployees` then falls back to the HR nav-tab mutation rule, which
 *    is evaluated with `hasAnyRoleInSet` over effective roles. So an additional role from
 *    EMPLOYEE_MANAGE_ROLES currently DOES pass `HrService.listUnlinkedUsers` / employee-management writes,
 *    and `viewerHasEmployeeManageAccessAtClinic` honours additionalRoles too, contrary to the documented
 *    primary-role-only contract. `employee.archive` (deleteEmployee) has no such fallback and stays
 *    primary-role-only (aside from explicit per-user clinic privilege grants, which are not additionalRoles).
 *  - A role change in the DB takes effect on the next request with the SAME JWT: `JwtStrategy.validate`
 *    re-reads the User row (role, additionalRoles, flags) on every request and ignores the token's role claim.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { OperationStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { JwtStrategy } from "../auth/jwt.strategy";
import { HrService } from "../hr/hr.service";
import { InvoicesService } from "../invoices/invoices.service";
import { OperationsService } from "../operations/operations.service";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import {
  viewerCanArchiveEmployees,
  viewerCanManageEmployees,
  viewerHasEmployeeManageAccessAtClinic,
} from "./employee-privilege-grants";
import {
  EMPLOYEE_ARCHIVE_ROLES,
  EMPLOYEE_MANAGE_ROLES,
  roleCanArchiveEmployees,
  roleCanManageEmployees,
} from "./employee-manage-roles";
import { hasRole } from "./effective-roles";
import { assertCanGenerateInvoice } from "./invoice-generate-roles";
import { canAdminEditCompletedOperation } from "./operation-admin-roles";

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

const isForbidden = (e: unknown): boolean => e instanceof ForbiddenException;

describe("GM-16 primary-role-only capability helpers ignore additionalRoles", () => {
  const PRIMARY_ONLY: Array<[string, (u: JwtUser) => boolean]> = [
    [
      "invoice.generate",
      (u) => {
        try {
          assertCanGenerateInvoice(u.role);
          return true;
        } catch (e) {
          if (isForbidden(e)) return false;
          throw e;
        }
      },
    ],
    ["operation.admin_edit_completed", (u) => canAdminEditCompletedOperation(u.role)],
    ["employee.manage", (u) => roleCanManageEmployees(u.role)],
    ["employee.archive", (u) => roleCanArchiveEmployees(u.role)],
  ];

  for (const [id, check] of PRIMARY_ONLY) {
    it(`${id}: every primary + additional role pair gives the same decision as the primary role alone`, () => {
      for (const primary of ALL_ROLES) {
        const baseline = check(staff(primary));
        for (const extra of ALL_ROLES) {
          if (extra === primary) continue;
          const viaAdditional = check(staff(primary, { additionalRoles: [extra] }));
          assert.equal(viaAdditional, baseline, `${id}: primary=${primary} additional=${extra}`);
        }
      }
    });
  }

  it("documents the four as a closed set: every helper takes only a UserRole, so extra roles cannot reach it", () => {
    // These are the four documented exceptions to the effective-roles model. If a fifth primary-only
    // helper appears, add it to this list (and to the E02 golden table) deliberately.
    assert.deepEqual(
      PRIMARY_ONLY.map(([id]) => id).sort(),
      ["employee.archive", "employee.manage", "invoice.generate", "operation.admin_edit_completed"],
    );
  });
});

describe("GM-16 primary-role-only capabilities through real service entry points", () => {
  it("invoice.generate: InvoicesService.list/create refuse NURSE + additional GROUP_ADMIN before touching the database", async () => {
    // {} can never satisfy a Prisma query; reaching the DB would throw a TypeError, not ForbiddenException.
    const invoices = new InvoicesService({} as never, {} as never);
    const viewer = staff(R.NURSE, { additionalRoles: [R.GROUP_ADMIN] });
    assert.doesNotThrow(() => assertCanGenerateInvoice(R.GROUP_ADMIN), "control: GROUP_ADMIN is an invoice role");
    await assert.rejects(
      invoices.list("t1", viewer, {}),
      (e: unknown) => e instanceof ForbiddenException && /generate invoices/.test((e as Error).message),
    );
    await assert.rejects(
      invoices.create("t1", {} as never, viewer),
      (e: unknown) => e instanceof ForbiddenException && /generate invoices/.test((e as Error).message),
    );
  });

  it("operation.admin_edit_completed: OperationsService.update refuses a completed operation for NURSE + additional GROUP_ADMIN", async () => {
    const prisma = {
      userMoneyVisibilityOverride: { findFirst: async () => null },
      operation: {
        findFirst: async () => ({
          id: "op-1",
          clinicId: "clinic-1",
          clinicianId: "doc-1",
          status: OperationStatus.COMPLETED,
        }),
      },
      clinicAdminScope: { findMany: async () => [] },
    };
    const operations = new OperationsService(prisma as never, null as never, null as never);
    const viewer = staff(R.NURSE, { additionalRoles: [R.GROUP_ADMIN] });
    assert.equal(canAdminEditCompletedOperation(R.GROUP_ADMIN), true, "control: GROUP_ADMIN may edit completed operations");
    await assert.rejects(
      operations.update("t1", "op-1", {} as never, viewer),
      (e: unknown) =>
        e instanceof ForbiddenException && /Only administrators can edit completed operations/.test((e as Error).message),
    );
  });

  it("employee.archive: deleteEmployee stays primary-role-only when the allowed role is only additional (no HR fallback)", async () => {
    const prisma = {
      userNavTabGrant: { findUnique: async () => null },
      userClinicEmployeePrivilegeGrant: { findMany: async () => [] },
      employee: { findFirst: async () => null },
      user: { findMany: async () => [] },
    };
    const nav = new NavTabAccessService(prisma as never, {} as never);
    const hr = new HrService(prisma as never, null as never, nav);

    for (const extra of EMPLOYEE_ARCHIVE_ROLES) {
      const viewer = staff(R.NURSE, { additionalRoles: [extra] });
      assert.equal(roleCanArchiveEmployees(viewer.role), false, "helper: primary NURSE cannot archive");
      await assert.rejects(
        hr.deleteEmployee("t1", "emp-1", viewer),
        (e: unknown) =>
          e instanceof ForbiddenException && /Only administrators can delete employees/.test((e as Error).message),
        `additional ${extra} must not grant employee.archive`,
      );
    }

    // Control: the same role as PRIMARY passes the guard, then stops at the fake DB (no employee row).
    for (const role of EMPLOYEE_ARCHIVE_ROLES) {
      await assert.rejects(hr.deleteEmployee("t1", "emp-1", staff(role)), NotFoundException, `${role} primary reaches the DB lookup`);
    }
  });
});

describe("GM-16 employee.manage — pinned divergence between the helper and the live HR fallback", () => {
  const extraViewer = staff(R.NURSE, {
    userId: "u-nurse-with-hr-extra",
    additionalRoles: [R.HR_OFFICER],
  });
  const prisma = {
    userNavTabGrant: { findUnique: async () => null },
    userClinicEmployeePrivilegeGrant: { findMany: async () => [] },
    employee: {
      findFirst: async (args: { where?: { userId?: string; id?: string } }) => {
        if (args?.where?.userId === extraViewer.userId) return { clinicId: "clinic-1" };
        return null;
      },
    },
    clinicAdminScope: { findFirst: async () => null, findMany: async () => [] },
    user: { findMany: async () => [] },
  };
  const nav = new NavTabAccessService(prisma as never, {} as never);
  const hr = new HrService(prisma as never, null as never, nav);

  it("the documented guard (viewerCanManageEmployees) denies an additional role — as the primary-role-only contract says", async () => {
    for (const extra of EMPLOYEE_MANAGE_ROLES) {
      const viewer = staff(R.NURSE, { userId: "u-nurse-" + extra, additionalRoles: [extra] });
      assert.equal(roleCanManageEmployees(R.NURSE), false);
      assert.equal(
        await viewerCanManageEmployees(prisma as never, "t1", viewer),
        false,
        `viewerCanManageEmployees: additional ${extra} is not a grant`,
      );
    }
    // Control: the allowed role as PRIMARY passes the helper.
    for (const role of EMPLOYEE_MANAGE_ROLES) {
      assert.equal(await viewerCanManageEmployees(prisma as never, "t1", staff(role)), true, `${role} primary`);
    }
  });

  it("FINDING (current behaviour, NOT fixed): listUnlinkedUsers / assertCanManageEmployees DO admit an additional role via the HR nav-tab fallback", async () => {
    // Documented contract: employee.manage is primary-role-only. Actual current service behaviour:
    // assertCanManageEmployees -> viewerCanManageEmployees false -> navTabAccess.assertMutateTab(viewer, "hr", HR_MUTATE_ROLES)
    // -> NavTabAccessService.canMutateTab -> hasAnyRoleInSet(user, HR_MUTATE_ROLES) which DOES include additionalRoles.
    // HR_MUTATE_ROLES === EMPLOYEE_MANAGE_ROLES (nav-tab-module-roles.ts). No user nav-tab grant is needed.
    for (const extra of EMPLOYEE_MANAGE_ROLES) {
      const viewer = staff(R.NURSE, { userId: "u-nurse-" + extra, additionalRoles: [extra] });
      assert.equal(hasRole(viewer, extra), true, "the additional role is held in the effective role set");
      const rows = await hr.listUnlinkedUsers("t1", viewer);
      assert.deepEqual(rows, [], `additional ${extra} passed the HR manage guard (pinned divergence)`);
    }

    // Control: the same NURSE without the additional role is refused with the documented message.
    await assert.rejects(
      hr.listUnlinkedUsers("t1", staff(R.NURSE)),
      (e: unknown) =>
        e instanceof ForbiddenException && /do not have permission to manage employees/.test((e as Error).message),
    );
    // Control: each allowed role as PRIMARY is admitted.
    for (const role of EMPLOYEE_MANAGE_ROLES) {
      assert.deepEqual(await hr.listUnlinkedUsers("t1", staff(role)), [], `${role} primary is admitted`);
    }
  });

  it("FINDING (current behaviour, NOT fixed): viewerHasEmployeeManageAccessAtClinic honours additionalRoles while viewerCanManageEmployees does not", async () => {
    assert.equal(hasRole(extraViewer, R.HR_OFFICER), true);
    assert.equal(await viewerCanManageEmployees(prisma as never, "t1", extraViewer), false);
    assert.equal(
      await viewerHasEmployeeManageAccessAtClinic(prisma as never, "t1", extraViewer, "clinic-1"),
      true,
      "hasRole(HR_OFFICER) grants clinic access to the linked employee's clinic",
    );
    assert.equal(
      await viewerHasEmployeeManageAccessAtClinic(prisma as never, "t1", staff(R.NURSE), "clinic-1"),
      false,
      "control: primary NURSE without an additional role has no clinic access",
    );
    // The archive-side helper remains primary-role-only + explicit grants only.
    assert.equal(await viewerCanArchiveEmployees(prisma as never, "t1", extraViewer), false);
  });
});

describe("GM-16 role change in the DB takes effect on the next request with the SAME JWT", () => {
  const JWT_SECRET = "gm16-role-change-test-secret-0123456789abcdef";
  const config = new ConfigService({ JWT_SECRET });
  const jwt = new JwtService({ secret: JWT_SECRET });
  type UserRow = {
    id: string;
    tenantId: string;
    email: string;
    role: UserRole;
    additionalRoles: UserRole[];
    isTenantOwner: boolean;
    deletedAt: Date | null;
    deactivatedAt: Date | null;
  };
  let row: UserRow;
  type Payload = { sub: string; tenantId: string | null; email: string; role: UserRole; sid?: string };
  // JwtStrategy.validate is what every web/API request hits through JwtAuthGuard. Only the DB read is faked;
  // the row is mutated between requests to emulate an admin role update without re-issuing the token.
  const prisma = {
    user: { findFirst: async () => row },
    userSession: { findFirst: async () => null },
  };
  const strategy = new JwtStrategy(prisma as never, config);

  it("ignores the token's role claim, re-reads role/additionalRoles each request, and feeds the refreshed principal to the gates", async () => {
    row = {
      id: "u-role-change",
      tenantId: "t1",
      email: "u@x.test",
      role: R.NURSE,
      additionalRoles: [],
      isTenantOwner: false,
      deletedAt: null,
      deactivatedAt: null,
    };
    // The JWT is signed ONCE with the old role claim and never re-issued.
    const token = jwt.sign({ sub: row.id, tenantId: row.tenantId, email: row.email, role: R.NURSE });
    const payload = jwt.verify<Payload>(token);
    assert.equal(payload.role, "NURSE");

    const before = await strategy.validate(payload);
    assert.equal(before.role, R.NURSE);
    assert.equal(canAdminEditCompletedOperation(before.role), false);
    assert.equal(roleCanManageEmployees(before.role), false);
    assert.equal(roleCanArchiveEmployees(before.role), false);

    // Upgrade in the DB: the SAME token now resolves to the new primary role on the very next call.
    row = { ...row, role: R.BRANCH_MANAGER };
    assert.equal(jwt.verify<Payload>(token).role, "NURSE", "the token still carries the old claim");
    const after = await strategy.validate(payload);
    assert.equal(after.role, R.BRANCH_MANAGER, "the next request reads the DB role");
    assert.equal(jwt.verify<Payload>(token).role, "NURSE", "no token was re-issued");
    assert.equal(canAdminEditCompletedOperation(after.role), true);
    assert.equal(roleCanManageEmployees(after.role), true);
    assert.equal(roleCanArchiveEmployees(after.role), true);

    // Additional role granted in the DB: effective-role helpers see it, primary-role-only helpers still do not.
    row = { ...row, role: R.NURSE, additionalRoles: [R.HR_OFFICER] };
    const withExtra = await strategy.validate(payload);
    assert.equal(withExtra.role, R.NURSE);
    assert.deepEqual(withExtra.additionalRoles, [R.HR_OFFICER]);
    assert.equal(hasRole(withExtra, R.HR_OFFICER), true);
    assert.equal(roleCanManageEmployees(withExtra.role), false);
    assert.equal(canAdminEditCompletedOperation(withExtra.role), false);

    // Additional role removed in the DB: gone on the next request, same token.
    row = { ...row, additionalRoles: [] };
    const removed = await strategy.validate(payload);
    assert.deepEqual(removed.additionalRoles, []);
    assert.equal(hasRole(removed, R.HR_OFFICER), false);
  });
});
