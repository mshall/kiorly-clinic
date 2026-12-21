/**
 * E02 Authorization parity (Phase 0 engine integration): the Clinic's live role decisions are compared with the E02 engine contract
 * (`@kiorly/engines` policy, the shared package itself since 2 Dec 2026; previously a vendored copy, SHA-256 pinned and
 * compared with the sibling checkout when present). The live role model is NOT replaced.
 *
 * For each capability the Clinic gates by role, a golden table says which of the 13 roles may do it. The table is loaded into the engine as ALLOW
 * policies and four things are asserted over EVERY role of the Prisma enum, with and without the tenant-owner flag and as an additional role:
 *   1. the live predicate = the golden table = the engine decision (parity);
 *   2. default deny: roles outside the table are denied by the engine ("no policy matched") and by the Clinic;
 *   3. a new UserRole added to the schema fails this suite until it is placed in the golden table (new roles are never silently granted);
 *   4. cross-tenant and tenant-less (platform) principals are denied, as the engine does before reading any policy.
 * Maker-checker (engine condition NOT_SELF) is checked against the real refund approval flow on Postgres.
 *
 * GM-16 (additionalRoles): four capabilities are pinned as PRIMARY-ROLE-ONLY — `invoice.generate`,
 * `operation.admin_edit_completed`, `employee.manage` and `employee.archive`. Their live predicates receive only
 * `viewer.role`, so an additional role never grants them even though the engine's role-set decision would.
 * That divergence is intentional here: the tests pin the current Clinic contract; they do not change it.
 * Round-57: the live HR service path (HrService.assertCanManageEmployees, clinic scope helpers) now also
 * enforces primary-role + explicit per-user grants only — see gm16-additional-roles-contract.node.test.ts.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { AuditIntegrityService } from "../audit/audit-integrity.service";
import type { JwtUser } from "../auth/jwt-user";
import { roleRequiresMfaEnrollment } from "../auth/privileged-mfa";
import { canApproveRefunds, canHandlePatientMoney } from "../billing/patient-money";
import { PatientMoneyService } from "../billing/patient-money.service";
import { SplitPaymentService } from "../billing/split-payment.service";
import { InboundDeadLetterService } from "../clinical/inbound-dead-letter.service";
import { IntegrationClientService } from "../integrations/integration-client.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { assertCanCreateGroupAdminRole } from "./group-admin-role-policy";
import { assertCanGenerateInvoice } from "./invoice-generate-roles";
import { canAdminEditCompletedOperation } from "./operation-admin-roles";
import { assertOrgClinicalDeleteRole } from "./org-clinical-delete-roles";
import { roleCanArchiveEmployees, roleCanManageEmployees } from "./employee-manage-roles";
import { policy as policyEngine } from "@kiorly/engines";
import { selfRegistrationRoleDefault } from "../patient-identity/self-registration-access.contract";
const { decide } = policyEngine;
type Policy = Parameters<typeof policyEngine.decide>[0][number];

// retired: const CONTRACT_SHA256 = "eb57f54a39c5cf64394f89f66d224795923287a60cef919fde84d2dffadee5ec";
const R = UserRole;
const ALL_ROLES = Object.values(UserRole) as UserRole[];
/** Every role the schema had when this table was written. A role not listed here must be added (and thought about) before the suite passes. */
const KNOWN_ROLES: UserRole[] = [R.PLATFORM_SUPER_ADMIN, R.GROUP_ADMIN, R.GROUP_SUPERVISOR, R.BRANCH_MANAGER, R.PHYSICIAN, R.NURSE, R.RECEPTIONIST, R.CALL_CENTER, R.HR_OFFICER, R.FINANCE_OFFICER, R.CLINIC_ADMIN, R.CLINIC_ASSISTANT, R.SALES_REP];

const principal = (role: UserRole, o: Partial<JwtUser> = {}): JwtUser => ({ userId: "u-" + role, tenantId: "t1", email: role + "@x.test", role, additionalRoles: [], ...o });
const ok = (f: () => unknown) => { try { f(); return true; } catch (e) { if (e instanceof Error && /Forbidden|Unauthorized|BadRequest|Only|permission/i.test(e.constructor.name + e.message)) return false; throw e; } };

type Cap = {
  id: string;
  allowed: UserRole[];
  live: (p: JwtUser) => boolean;
  ownerAllowed?: boolean;
  /** GM-16: evaluated against the primary role only (callers pass `viewer.role`; additionalRoles are ignored). */
  primaryRoleOnly?: boolean;
  note?: string;
};
const integ = new IntegrationClientService(null as never);
const audit = new AuditIntegrityService(null as never);
const dlq = new InboundDeadLetterService(null as never, null as never);
const CAPS: Cap[] = [
  { id: "invoice.generate", allowed: [R.GROUP_ADMIN, R.GROUP_SUPERVISOR, R.BRANCH_MANAGER, R.CLINIC_ADMIN, R.CLINIC_ASSISTANT, R.RECEPTIONIST, R.CALL_CENTER, R.PHYSICIAN, R.FINANCE_OFFICER], live: (p) => ok(() => assertCanGenerateInvoice(p.role)), primaryRoleOnly: true, note: "keyed on the primary role only" },
  { id: "operation.admin_edit_completed", allowed: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER], live: (p) => canAdminEditCompletedOperation(p.role), primaryRoleOnly: true, note: "primary role only" },
  { id: "employee.manage", allowed: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.HR_OFFICER, R.BRANCH_MANAGER], live: (p) => roleCanManageEmployees(p.role), primaryRoleOnly: true, note: "primary role only" },
  { id: "employee.archive", allowed: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER, R.HR_OFFICER], live: (p) => roleCanArchiveEmployees(p.role), primaryRoleOnly: true, note: "primary role only" },
  { id: "org.clinical_delete", allowed: [R.GROUP_ADMIN, R.GROUP_SUPERVISOR, R.CALL_CENTER], live: (p) => ok(() => assertOrgClinicalDeleteRole(p, "appointments")) },
  { id: "money.handle_patient_money", allowed: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.FINANCE_OFFICER, R.BRANCH_MANAGER, R.RECEPTIONIST, R.CLINIC_ASSISTANT], live: canHandlePatientMoney, ownerAllowed: true },
  { id: "patients.self_registration.manage (G-XP-04 role default; admins revoke per user or role tabs)", allowed: [R.GROUP_ADMIN, R.GROUP_SUPERVISOR, R.CLINIC_ADMIN, R.CLINIC_ASSISTANT, R.BRANCH_MANAGER, R.CALL_CENTER, R.RECEPTIONIST], live: selfRegistrationRoleDefault },
  { id: "money.approve_refund", allowed: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.FINANCE_OFFICER, R.BRANCH_MANAGER], live: canApproveRefunds, ownerAllowed: true },
  { id: "group_admin.create", allowed: [R.GROUP_ADMIN], live: (p) => ok(() => assertCanCreateGroupAdminRole(R.GROUP_ADMIN, p)) },
  { id: "integration_clients.admin", allowed: [R.GROUP_ADMIN, R.CLINIC_ADMIN], live: (p) => ok(() => integ.assertAdminManage(p)) },
  { id: "audit_integrity.verify (E48)", allowed: [R.GROUP_ADMIN, R.CLINIC_ADMIN], live: (p) => ok(() => audit.assertAdmin(p)) },
  { id: "inbound_events.replay (E46)", allowed: [R.GROUP_ADMIN, R.CLINIC_ADMIN], live: (p) => ok(() => dlq.assertAdmin(p)) },
];

const policiesFor = (c: Cap): Policy[] => [{ id: c.id, effect: "ALLOW", roles: c.allowed.map(String), actions: [c.id], resourceTypes: ["*"], conditions: ["SAME_TENANT"] }];
const engine = (c: Cap, roles: string[], tenant = "t1", resTenant = "t1") => decide(policiesFor(c), { id: "u", tenantId: tenant, roles, attrs: {} }, c.id, { type: "any", tenantId: resTenant });
/** GM-16: the complete list of capabilities that deliberately ignore `additionalRoles`. */
const PRIMARY_ROLE_ONLY_CAPS = ["invoice.generate", "operation.admin_edit_completed", "employee.manage", "employee.archive"];

describe("E02 authorization parity: Clinic roles vs the engine contract", () => {
  it("runs against the shared @kiorly/engines package itself (the vendored copy and its hash pin were retired: no repeated engine code)", () => {
    assert.match(require("@kiorly/engines/package.json").version, /^(0\.(9|[1-9][0-9])|[1-9][0-9]*)\./);
  });

  it("every role in the schema is in the golden table (a new role must be decided on purpose)", () => {
    assert.deepEqual([...ALL_ROLES].sort(), [...KNOWN_ROLES].sort());
  });

  for (const cap of CAPS.filter((c) => c.allowed.length)) {
    describe(cap.id + (cap.note ? " (" + cap.note + ")" : ""), () => {
      for (const role of ALL_ROLES) {
        const want = cap.allowed.includes(role);
        it(role + " -> " + (want ? "ALLOW" : "DENY") + " (live = golden = engine)", () => {
          assert.equal(cap.live(principal(role)), want, "Clinic");
          const d = engine(cap, [role]);
          assert.equal(d.allowed, want, "engine: " + d.reason);
          if (!want) assert.match(d.reason, /default deny/);
        });
      }
      it("an additional role grants what the engine grants for the same role set; the owner flag only where the Clinic defines it", () => {
        const extra = cap.allowed[0]!;
        const viaAdditional = principal(R.NURSE, { additionalRoles: [extra] });
        const live = cap.live(viaAdditional);
        const eng = engine(cap, [R.NURSE, extra]).allowed;
        if (cap.primaryRoleOnly) assert.equal(live, false, "pinned divergence: this predicate ignores additional roles");
        else assert.equal(live, eng, cap.id + ": additional role");
        const owner = cap.live(principal(R.NURSE, { isTenantOwner: true }));
        assert.equal(owner, Boolean(cap.ownerAllowed), cap.id + ": tenant-owner flag effect is pinned per capability");
      });
      it("unknown roles and empty role sets are denied by the engine, and a cross-tenant subject is denied before any policy is read", () => {
        assert.equal(engine(cap, ["SOMETHING_NEW"]).allowed, false);
        assert.equal(engine(cap, []).allowed, false);
        assert.match(engine(cap, [cap.allowed[0]!], "t2", "t1").reason, /cross-tenant/);
      });
    });
  }

  describe("GM-16 additionalRoles contract (pinned)", () => {
    it("exactly four capabilities are primary-role-only: invoice.generate, operation.admin_edit_completed, employee.manage, employee.archive", () => {
      assert.deepEqual(
        CAPS.filter((c) => c.primaryRoleOnly).map((c) => c.id).sort(),
        [...PRIMARY_ROLE_ONLY_CAPS].sort(),
      );
      assert.deepEqual(
        CAPS.filter((c) => c.primaryRoleOnly).map((c) => c.id).sort(),
        ["employee.archive", "employee.manage", "invoice.generate", "operation.admin_edit_completed"],
      );
    });

    for (const cap of CAPS) {
      it(
        cap.id +
          ": " +
          (cap.primaryRoleOnly
            ? "an additional role NEVER changes the decision (primary role only)"
            : "an additional role grants the capability (effective roles = engine)") +
          " for every primary + additional role pair",
        () => {
          for (const primary of ALL_ROLES) {
            for (const extra of ALL_ROLES) {
              if (extra === primary) continue;
              const viaAdditional = principal(primary, { additionalRoles: [extra] });
              const live = cap.live(viaAdditional);
              const label = cap.id + ": primary=" + primary + " additional=" + extra;
              if (cap.primaryRoleOnly) {
                // Only the primary role matters: adding an allowed role as an additional role leaves the answer as it was.
                assert.equal(live, cap.allowed.includes(primary), label);
                if (cap.allowed.includes(extra) && !cap.allowed.includes(primary)) {
                  // Document the intentional Clinic-vs-engine divergence: the engine WOULD grant on the additional role.
                  assert.equal(engine(cap, [primary, extra]).allowed, true, label + " (engine grants on the additional role)");
                }
              } else {
                assert.equal(live, engine(cap, [primary, extra]).allowed, label);
                if (cap.allowed.includes(extra)) assert.equal(live, true, label + " (additional role must grant)");
              }
            }
          }
        },
      );
    }

    it("pins the four primary-role-only examples: NURSE + an allowed additional role is denied, the allowed role alone is granted", () => {
      const examples: Array<[string, UserRole]> = [
        ["invoice.generate", R.GROUP_ADMIN],
        ["operation.admin_edit_completed", R.GROUP_ADMIN],
        ["employee.manage", R.HR_OFFICER],
        ["employee.archive", R.HR_OFFICER],
      ];
      for (const [id, extra] of examples) {
        const cap = CAPS.find((c) => c.id === id)!;
        assert.equal(cap.primaryRoleOnly, true, id);
        assert.equal(cap.live(principal(extra)), true, id + ": allowed primary role");
        assert.equal(cap.live(principal(R.NURSE, { additionalRoles: [extra] })), false, id + ": additional role does not grant");
      }
    });
  });

  it("privileged-MFA enrolment is required for exactly these roles (pinned; every other role signs in without it)", () => {
    const required = ALL_ROLES.filter((r) => roleRequiresMfaEnrollment(r)).sort();
    assert.deepEqual(required, [R.BRANCH_MANAGER, R.CLINIC_ADMIN, R.FINANCE_OFFICER, R.GROUP_ADMIN, R.GROUP_SUPERVISOR, R.PLATFORM_SUPER_ADMIN].sort());
  });
});

describe("E02 maker-checker (engine condition NOT_SELF) vs the real refund approval flow", () => {
  const prisma = createPrismaClient();
  const money = new PatientMoneyService(prisma as unknown as PrismaService);
  const stamp = Date.now();
  let tenantId = ""; let clinicId = ""; let patientId = "";
  let owner: JwtUser; let finA: JwtUser; let finB: JwtUser; let desk: JwtUser;
  const mk = async (role: UserRole, n: string) => { const u = await prisma.user.create({ data: { tenantId, email: "e02." + n + "." + stamp + "@example.com", passwordHash: "x", displayName: n, role } }); return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser; };

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: "E02 " + stamp, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "E02 Branch", nameAr: "فرع", country: base.country, city: base.city, addressEn: "S", addressAr: "ش", locationUrl: "https://maps.example/e02", timezone: base.timezone, phone: base.phone, email: "e02." + stamp + "@example.com", licenseNumber: "E02-" + stamp, defaultCurrency: base.defaultCurrency } })).id;
    owner = await mk(R.GROUP_ADMIN, "owner"); finA = await mk(R.FINANCE_OFFICER, "finA"); finB = await mk(R.FINANCE_OFFICER, "finB"); desk = await mk(R.RECEPTIONIST, "desk");
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: "E02-" + stamp, firstNameEn: "Maker", lastNameEn: "Checker", gender: "UNKNOWN", phone: "+201055502" + String(stamp).slice(-3) } })).id;
  });
  after(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("a requester cannot approve their own refund; a different approver can; a non-approver cannot (engine: NOT_SELF + role policy)", async () => {
    const pay = await new SplitPaymentService(prisma as unknown as PrismaService).record(tenantId, desk, { clinicId, patientId, target: { kind: "SERVICE", description: "E02 service" }, allocations: [{ method: "CASH", amount: 5000 }] });
    const rev = { paymentId: pay.paymentId };
    const pending = await money.createRefund(tenantId, desk, { paymentId: rev.paymentId, amount: 2000, reason: "E02 big refund" });
    assert.equal((pending as { status: string }).status, "PENDING_APPROVAL", "above the threshold a desk request waits");
    const id = (pending as { id: string }).id;
    const policy: Policy[] = [{ id: "approve", effect: "ALLOW", roles: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.FINANCE_OFFICER, R.BRANCH_MANAGER], actions: ["refund.approve"], resourceTypes: ["refund"], conditions: ["SAME_TENANT", "NOT_SELF"] }];
    const eng = (u: JwtUser) => decide(policy, { id: u.userId, tenantId, roles: [u.role], attrs: {} }, "refund.approve", { type: "refund", tenantId, ownerId: desk.userId }).allowed;
    assert.equal(eng(desk), false); assert.equal(eng(finA), true);
    await assert.rejects(money.decideRefund(tenantId, desk, id, "approve"), ForbiddenException, "a receptionist cannot approve");
    // a finance officer who is also the requester: engine NOT_SELF denies, the Clinic refuses the same way
    const own = await money.createRefund(tenantId, { ...finA, role: R.RECEPTIONIST, additionalRoles: [] }, { paymentId: rev.paymentId, amount: 1500, reason: "E02 own request" });
    const ownId = (own as { id: string }).id;
    const ownEng = decide(policy, { id: finA.userId, tenantId, roles: [R.FINANCE_OFFICER], attrs: {} }, "refund.approve", { type: "refund", tenantId, ownerId: finA.userId });
    assert.equal(ownEng.allowed, false);
    await assert.rejects(money.decideRefund(tenantId, finA, ownId, "approve"), /cannot approve your own refund/);
    assert.equal(eng(finB), true);
    const done = await money.decideRefund(tenantId, finB, id, "approve");
    assert.ok(done);
    await assert.rejects(money.decideRefund(tenantId, finB, id, "approve"), /not waiting for approval/);
  });
});
