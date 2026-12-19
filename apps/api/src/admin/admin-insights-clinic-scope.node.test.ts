import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { AdminInsightsService } from "./admin-insights.service";

function user(role: UserRole, extra: Partial<JwtUser> = {}): JwtUser {
  return { userId: "u1", tenantId: "t1", email: "staff@example.test", role, ...extra };
}

/**
 * Fake Prisma for a clinic-scoped user with NO rows in ClinicAdminScope. Any query beyond
 * reading the scope table / reporting timezone throws, so a tenant-wide read would fail the test.
 */
function zeroScopePrisma() {
  const base: Record<string, unknown> = {
    clinicAdminScope: { findMany: async () => [] },
    clinic: { findFirst: async () => ({ id: "clinic-a", timezone: "UTC" }) },
  };
  return new Proxy(base, {
    get(target, prop) {
      if (prop in target) return target[prop as string];
      throw new Error(`unexpected tenant-wide DB access for an empty clinic scope: ${String(prop)}`);
    },
  });
}

describe("D-50 AdminInsightsService — empty staff clinic scope fails closed", () => {
  it("a clinic admin with no assigned clinics gets zeroed insight volumes, not tenant-wide totals", async () => {
    const svc = new AdminInsightsService(zeroScopePrisma() as never);
    const res = await svc.overview360("t1", user(UserRole.CLINIC_ADMIN), "2026-12-01", "2026-12-31");

    assert.deepEqual(res.volumes, {
      auditEvents: 0,
      openSupportTickets: 0,
      patientsCreated: 0,
      encountersCreated: 0,
      appointmentsCreated: 0,
      expensesCreated: 0,
    });
    assert.deepEqual(res.topActions, []);
    assert.deepEqual(res.topResources, []);
    assert.deepEqual(res.activitySeries, []);
  });

  it("a branch manager with no assigned clinics gets no staff rows, not the tenant's staff", async () => {
    const svc = new AdminInsightsService(zeroScopePrisma() as never);
    const res = await svc.staffPerformance("t1", user(UserRole.BRANCH_MANAGER), "2026-12-01", "2026-12-31");

    assert.deepEqual(res.staff, []);
    assert.equal(res.period.from, "2026-12-01T00:00:00.000Z");
    assert.equal(res.period.to, "2026-12-31T23:59:59.999Z");
  });

  it("a tenant-wide GROUP_ADMIN keeps the legitimate tenant-wide overview (scope table is not consulted)", async () => {
    let scopeTableQueried = false;
    const prisma = {
      clinicAdminScope: {
        findMany: async () => {
          scopeTableQueried = true;
          return [];
        },
      },
      auditLog: {
        count: async () => 7,
        groupBy: async (args: { by: string[] }) =>
          args.by.includes("action")
            ? [{ action: "CREATE_ENCOUNTER", _count: { _all: 10 } }]
            : [{ resource: "Encounter", _count: { _all: 9 } }],
      },
      supportTicket: { count: async () => 2 },
      patient: { count: async () => 3 },
      encounter: { count: async () => 4 },
      appointment: { count: async () => 5 },
      expense: { count: async () => 6 },
      $queryRaw: async () => [{ day: new Date("2026-12-02T00:00:00.000Z"), count: BigInt(3) }],
    };
    const svc = new AdminInsightsService(prisma as never);
    const res = await svc.overview360("t1", user(UserRole.GROUP_ADMIN), "2026-12-01", "2026-12-31");

    assert.equal(scopeTableQueried, false);
    assert.deepEqual(res.volumes, {
      auditEvents: 7,
      openSupportTickets: 2,
      patientsCreated: 3,
      encountersCreated: 4,
      appointmentsCreated: 5,
      expensesCreated: 6,
    });
    assert.deepEqual(res.topActions, [{ action: "CREATE_ENCOUNTER", count: 10 }]);
    assert.deepEqual(res.topResources, [{ resource: "Encounter", count: 9 }]);
    assert.deepEqual(res.activitySeries, [{ date: "2026-12-02", count: 3 }]);
  });
});
