/**
 * S22 — deactivating a user account must also revoke their live sessions and remove their Web Push
 * subscriptions inside the same transaction. Auth guards already deny the next request, but a live
 * UserSession still permits refresh-token use and live PushSubscription rows keep delivering push
 * payloads to the deactivated user's browsers.
 *
 * Fake transaction client (no DB): applies the same where/data semantics the production code relies on.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { EmployeeRecordStatus } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { deactivateUserAccount, deactivateUserForEmployee } from "./user-employee-cascade";

type SessionRow = { id: string; userId: string; revokedAt: Date | null };
type PushRow = { id: string; userId: string };
type UserRow = { id: string; tenantId: string; deactivatedAt: Date | null; deletedAt: Date | null };
type EmployeeRow = {
  id: string;
  tenantId: string;
  userId: string;
  deletedAt: Date | null;
  recordStatus: EmployeeRecordStatus;
  hireDate: Date;
};

function fakeTx(state: { user: UserRow; sessions: SessionRow[]; push: PushRow[]; employee?: EmployeeRow }) {
  const calls: string[] = [];
  const updates: Array<{ where: unknown; data: unknown }> = [];
  const sessionUpdates: Array<{ where: unknown; data: unknown }> = [];
  const pushDeletes: Array<{ where: unknown }> = [];

  const tx = {
    user: {
      findFirst: async ({ where }: { where: { id: string; tenantId: string } }) => {
        calls.push("user.findFirst");
        return state.user.id === where.id && state.user.tenantId === where.tenantId ? state.user : null;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<UserRow> }) => {
        calls.push("user.update");
        updates.push({ where, data });
        if (state.user.id === where.id) Object.assign(state.user, data);
        return state.user;
      },
    },
    userSession: {
      updateMany: async ({ where, data }: { where: { userId: string; revokedAt: null }; data: { revokedAt: Date } }) => {
        calls.push("userSession.updateMany");
        sessionUpdates.push({ where, data });
        let count = 0;
        for (const s of state.sessions) {
          if (s.userId === where.userId && s.revokedAt === where.revokedAt) {
            s.revokedAt = data.revokedAt;
            count += 1;
          }
        }
        return { count };
      },
    },
    pushSubscription: {
      deleteMany: async ({ where }: { where: { userId: string } }) => {
        calls.push("pushSubscription.deleteMany");
        pushDeletes.push({ where });
        const before = state.push.length;
        state.push = state.push.filter((p) => p.userId !== where.userId);
        return { count: before - state.push.length };
      },
    },
    employee: {
      findFirst: async ({ where }: { where: { tenantId: string; userId: string } }) => {
        calls.push("employee.findFirst");
        const e = state.employee;
        return e && e.tenantId === where.tenantId && e.userId === where.userId ? e : null;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        calls.push("employee.findUnique");
        return state.employee?.id === where.id ? state.employee : null;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<EmployeeRow> }) => {
        calls.push("employee.update");
        if (state.employee?.id === where.id) Object.assign(state.employee, data);
        return state.employee;
      },
    },
    employeeEmploymentPeriod: {
      findFirst: async () => null,
      create: async () => ({}),
      update: async () => ({}),
    },
  };

  return { tx: tx as unknown as Prisma.TransactionClient, calls, updates, sessionUpdates, pushDeletes };
}

const tenantId = "tenant-1";

function seeded() {
  return {
    user: { id: "user-1", tenantId, deactivatedAt: null, deletedAt: null } as UserRow,
    sessions: [
      { id: "s-live", userId: "user-1", revokedAt: null },
      { id: "s-old", userId: "user-1", revokedAt: new Date("2026-01-01T00:00:00Z") },
      { id: "s-other", userId: "user-2", revokedAt: null },
    ],
    push: [
      { id: "p-1", userId: "user-1" },
      { id: "p-other", userId: "user-2" },
    ],
    employee: {
      id: "emp-1",
      tenantId,
      userId: "user-1",
      deletedAt: null,
      recordStatus: EmployeeRecordStatus.ACTIVE,
      hireDate: new Date("2024-01-01T00:00:00Z"),
    },
  };
}

const resignationDate = new Date("2026-12-01T00:00:00Z");

test("deactivateUserAccount revokes only the user's live sessions and deletes their push subscriptions", async () => {
  const state = seeded();
  const f = fakeTx(state);
  const before = Date.now();

  await deactivateUserAccount(f.tx, tenantId, "user-1", resignationDate);
  const after = Date.now();

  assert.ok(state.user.deactivatedAt, "user is marked deactivated");
  assert.ok(state.employee, "employee fixture still present");
  assert.equal(state.employee.recordStatus, EmployeeRecordStatus.INACTIVE, "employee record is deactivated");
  assert.equal(state.sessions.find((s) => s.id === "s-live")!.revokedAt instanceof Date, true, "live session revoked");
  const revokedAtMs = state.sessions.find((s) => s.id === "s-live")!.revokedAt!.getTime();
  assert.ok(revokedAtMs >= before && revokedAtMs <= after, "revokedAt is a current timestamp");
  assert.equal(state.sessions.find((s) => s.id === "s-old")!.revokedAt!.toISOString(), "2026-01-01T00:00:00.000Z", "already revoked session untouched");
  assert.equal(state.sessions.find((s) => s.id === "s-other")!.revokedAt, null, "another user's session untouched");
  assert.deepEqual(state.push, [{ id: "p-other", userId: "user-2" }], "only the deactivated user's push subscriptions are removed");

  assert.deepEqual(f.sessionUpdates[0]?.where, { userId: "user-1", revokedAt: null });
  assert.deepEqual(f.pushDeletes[0]?.where, { userId: "user-1" });
  assert.ok(f.calls.indexOf("user.update") < f.calls.indexOf("userSession.updateMany"));
  assert.ok(f.calls.indexOf("userSession.updateMany") < f.calls.indexOf("pushSubscription.deleteMany"));
});

test("deactivateUserForEmployee revokes sessions and deletes push subscriptions even when already deactivated", async () => {
  const state = seeded();
  state.user.deactivatedAt = new Date("2026-11-01T00:00:00Z");
  const f = fakeTx(state);

  await deactivateUserForEmployee(f.tx, tenantId, "user-1", resignationDate);

  assert.equal(state.user.deactivatedAt!.toISOString(), "2026-11-01T00:00:00.000Z", "existing deactivatedAt not overwritten");
  assert.equal(state.sessions.find((s) => s.id === "s-live")!.revokedAt instanceof Date, true, "residual live session revoked");
  assert.equal(state.sessions.find((s) => s.id === "s-other")!.revokedAt, null, "another user's session untouched");
  assert.deepEqual(state.push, [{ id: "p-other", userId: "user-2" }], "residual push subscriptions removed");
  assert.equal(state.employee.recordStatus, EmployeeRecordStatus.INACTIVE);
  assert.equal(f.calls.includes("user.update"), false, "already deactivated user row is not rewritten");
  assert.deepEqual(f.sessionUpdates[0]?.where, { userId: "user-1", revokedAt: null });
  assert.deepEqual(f.pushDeletes[0]?.where, { userId: "user-1" });
});

test("deactivateUserForEmployee skips a user outside the tenant or already archived", async () => {
  const state = seeded();
  state.user.deletedAt = new Date("2026-10-01T00:00:00Z");
  const f = fakeTx(state);

  await deactivateUserForEmployee(f.tx, tenantId, "user-1", resignationDate);

  assert.equal(f.calls.includes("userSession.updateMany"), false);
  assert.equal(f.calls.includes("pushSubscription.deleteMany"), false);
  assert.equal(state.sessions[0]!.revokedAt, null);
  assert.equal(state.push.length, 2);
});

test("deactivateUserAccount rejects an already deactivated user before revoking anything", async () => {
  const state = seeded();
  state.user.deactivatedAt = new Date("2026-11-01T00:00:00Z");
  const f = fakeTx(state);

  await assert.rejects(() => deactivateUserAccount(f.tx, tenantId, "user-1", resignationDate), /already deactivated/);
  assert.equal(f.calls.includes("user.update"), false);
  assert.equal(f.calls.includes("userSession.updateMany"), false);
  assert.equal(f.calls.includes("pushSubscription.deleteMany"), false);
  assert.equal(state.sessions[0]!.revokedAt, null);
  assert.equal(state.push.length, 2);
});
