import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { UserRole } from "@prisma/client";
import { PlanUpgradeRequiredException } from "./plan-upgrade-required.exception";
import { InvitationsService } from "../users/invitations/invitations.service";

const read = (p: string) => readFileSync(join(__dirname, p), "utf8");
const invitationsSrc = read("../users/invitations/invitations.service.ts");
const clinicsSrc = read("../clinics/clinics.service.ts");
const entitlementsSrc = read("entitlements.service.ts");
const lockSrc = read("../common/tenant-quota-lock.ts");

describe("plan quota checks are atomic (S01 residual: branches, assistant seats, clinicians)", () => {
  it("shares one tenant quota advisory lock across Free Forever and the plan limits", () => {
    assert.match(lockSrc, /pg_advisory_xact_lock/);
    assert.match(lockSrc, /free-forever:\$\{tenantId\}/);
    assert.match(invitationsSrc, /lockTenantQuota\(tx, tenantId\)/);
    assert.match(clinicsSrc, /lockTenantQuota\(tx, tenantId\)/);
  });

  it("counts both seat pools through the supplied transaction client, not the pool's read connection", async () => {
    const svc = new InvitationsService(
      {} as never,
      { getLimit: async () => 1 } as never,
      {} as never,
      {} as never,
      {} as never,
    );
    let readThroughTx = 0;
    const db = {
      invitation: {
        findMany: async () => {
          readThroughTx += 1;
          return [];
        },
      },
      user: {
        findMany: async () => {
          readThroughTx += 1;
          return [{ role: UserRole.CLINIC_ASSISTANT, additionalRoles: [], isTenantOwner: false }];
        },
      },
    };
    await assert.rejects(
      () => svc.assertSeatAvailable("t1", [UserRole.CLINIC_ASSISTANT], undefined, db as never),
      PlanUpgradeRequiredException,
    );
    assert.equal(readThroughTx, 2, "both seat-pool reads used the supplied transaction client");
  });

  it("invitation create, resend and accept each check the seat pool inside the write transaction", () => {
    const checks = invitationsSrc.match(/this\.assertSeatAvailable\([^\n]*\btx\)/g) ?? [];
    assert.equal(checks.length, 3, "create, resend and accept");
    assert.doesNotMatch(invitationsSrc, /await this\.assertSeatAvailable\(tenantId, roles\);/);
    assert.doesNotMatch(invitationsSrc, /await this\.assertSeatAvailable\(inv\.tenantId, inv\.roles, inv\.id\);/);
  });

  it("creating a clinic enforces max_branches inside the locked transaction", () => {
    assert.match(clinicsSrc, /tx\.clinic\.count\(\{ where: \{ tenantId \} \}\)/);
    assert.match(clinicsSrc, /assertWithinLimit\(tenantId, "max_branches", clinicCount \+ 1\)/);
  });

  it("assigning a physician re-checks the clinician seat under the same lock for the new and stub paths", () => {
    assert.match(
      entitlementsSrc,
      /assertCanAddClinician\(tenantId: string, physicianUserId: string, db: PrismaService \| Prisma\.TransactionClient = this\.prisma\)/,
    );
    assert.match(
      entitlementsSrc,
      /countTenantClinicians\(tenantId: string, db: PrismaService \| Prisma\.TransactionClient = this\.prisma\)/,
    );
    const calls = clinicsSrc.match(/this\.entitlements\.assertCanAddClinician\(tenantId, physician\.id, tx\)/g) ?? [];
    assert.equal(calls.length, 2, "stub link and new employee");
  });
});
