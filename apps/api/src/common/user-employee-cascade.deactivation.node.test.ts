/**
 * S22 — deactivating a user account must also revoke their live sessions and remove their Web Push
 * subscriptions inside the same transaction. Auth guards already deny the next request, but a live
 * UserSession still permits refresh-token use and live PushSubscription rows keep delivering push
 * payloads to the deactivated user's browsers.
 *
 * Archiving (soft-delete) a user is held to the same rule: archived rows must not keep live
 * sessions or push subscriptions, and pre-existing archived rows are re-swept idempotently.
 *
 * Fake transaction client (no DB): applies the same where/data semantics the production code relies on.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { EmployeeRecordStatus, UserRole } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import {
  deactivateUserAccount,
  deactivateUserForEmployee,
  deleteUserLinkedToEmployee,
  softDeleteLinkedEmployee,
  softDeleteTenantUser,
  softDeleteUserLinkedToEmployee,
} from "./user-employee-cascade";

type SessionRow = { id: string; userId: string; revokedAt: Date | null };
type PushRow = { id: string; userId: string };
type UserRow = {
  id: string;
  tenantId: string;
  role: UserRole;
  deactivatedAt: Date | null;
  deletedAt: Date | null;
};
type EmployeeRow = {
  id: string;
  tenantId: string;
  userId: string | null;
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
      findUnique: async ({ where }: { where: { id: string } }) => {
        calls.push("user.findUnique");
        return state.user.id === where.id ? state.user : null;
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
      findFirst: async ({ where }: { where: { id?: string; tenantId: string; userId?: string } }) => {
        calls.push("employee.findFirst");
        const e = state.employee;
        if (!e || e.tenantId !== where.tenantId) return null;
        if (where.id !== undefined && e.id !== where.id) return null;
        if (where.userId !== undefined && e.userId !== where.userId) return null;
        return e;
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

function seeded(): { user: UserRow; sessions: SessionRow[]; push: PushRow[]; employee: EmployeeRow } {
  return {
    user: { id: "user-1", tenantId, role: UserRole.RECEPTIONIST, deactivatedAt: null, deletedAt: null } as UserRow,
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

test("softDeleteUserLinkedToEmployee archives, revokes live sessions, deletes push subscriptions, and re-sweeps idempotently", async () => {
  const state = seeded();
  const f = fakeTx(state);
  const before = Date.now();

  await softDeleteUserLinkedToEmployee(f.tx, tenantId, "user-1", "actor-1");
  const after = Date.now();

  assert.ok(state.user.deletedAt instanceof Date, "user is archived");
  assert.ok(state.user.deletedAt!.getTime() >= before && state.user.deletedAt!.getTime() <= after, "deletedAt is a current timestamp");
  assert.equal(state.user.deactivatedAt, null, "archive clears deactivatedAt");
  const live = state.sessions.find((s) => s.id === "s-live")!;
  assert.ok(live.revokedAt instanceof Date, "live session revoked");
  assert.ok(live.revokedAt!.getTime() >= before && live.revokedAt!.getTime() <= after, "revokedAt is a current timestamp");
  assert.equal(state.sessions.find((s) => s.id === "s-old")!.revokedAt!.toISOString(), "2026-01-01T00:00:00.000Z", "already revoked session untouched");
  assert.equal(state.sessions.find((s) => s.id === "s-other")!.revokedAt, null, "another user's session untouched");
  assert.deepEqual(state.push, [{ id: "p-other", userId: "user-2" }], "only the archived user's push subscriptions are removed");
  assert.deepEqual(f.sessionUpdates[0]?.where, { userId: "user-1", revokedAt: null });
  assert.deepEqual(f.pushDeletes[0]?.where, { userId: "user-1" });
  assert.ok(f.calls.indexOf("user.update") < f.calls.indexOf("userSession.updateMany"), "archive and revoke stay in order in the same tx");
  assert.ok(f.calls.indexOf("userSession.updateMany") < f.calls.indexOf("pushSubscription.deleteMany"));

  // A second call finds the archived row and must not throw, re-archive, or re-revoke already
  // revoked sessions. Residual-state sweep is idempotent.
  const archivedAt = state.user.deletedAt;
  const revokedAt = live.revokedAt;
  await softDeleteUserLinkedToEmployee(f.tx, tenantId, "user-1", "actor-1");

  assert.equal(state.user.deletedAt, archivedAt, "deletedAt is not rewritten");
  assert.equal(live.revokedAt, revokedAt, "already revoked session keeps its original revokedAt");
  assert.equal(state.sessions.find((s) => s.id === "s-other")!.revokedAt, null, "another user's session still untouched");
  assert.deepEqual(state.push, [{ id: "p-other", userId: "user-2" }]);
  assert.equal(f.calls.filter((c) => c === "user.update").length, 1, "archived row is not updated again");
  assert.equal(f.calls.filter((c) => c === "user.findUnique").length, 1, "archived early-return path skips the deletable assertion");
});

test("softDeleteUserLinkedToEmployee sweeps residual credentials for a pre-existing archived user without throwing", async () => {
  const state = seeded();
  const archivedAt = new Date("2026-10-01T00:00:00Z");
  state.user.deletedAt = archivedAt;
  const f = fakeTx(state);

  // actorUserId === userId would fail the self-delete assertion if the archived early return did
  // not skip it. The call must not throw and must still revoke the lingering credentials.
  await softDeleteUserLinkedToEmployee(f.tx, tenantId, "user-1", "user-1");

  assert.equal(state.user.deletedAt, archivedAt, "pre-existing deletedAt preserved");
  assert.equal(state.sessions.find((s) => s.id === "s-live")!.revokedAt instanceof Date, true, "residual live session revoked");
  assert.equal(state.sessions.find((s) => s.id === "s-old")!.revokedAt!.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(state.sessions.find((s) => s.id === "s-other")!.revokedAt, null);
  assert.deepEqual(state.push, [{ id: "p-other", userId: "user-2" }], "residual push subscriptions removed");
  assert.equal(f.calls.includes("user.update"), false, "already archived row is not rewritten");
  assert.equal(f.calls.includes("user.findUnique"), false, "already archived row is not re-asserted");
  assert.deepEqual(f.sessionUpdates[0]?.where, { userId: "user-1", revokedAt: null });
  assert.deepEqual(f.pushDeletes[0]?.where, { userId: "user-1" });
});

test("softDeleteUserLinkedToEmployee ignores a missing or cross-tenant user without touching credentials", async () => {
  const state = seeded();
  const f = fakeTx(state);

  await softDeleteUserLinkedToEmployee(f.tx, "tenant-other", "user-1", "actor-1");
  await softDeleteUserLinkedToEmployee(f.tx, tenantId, "user-missing", "actor-1");

  assert.equal(f.calls.includes("user.update"), false);
  assert.equal(f.calls.includes("userSession.updateMany"), false);
  assert.equal(f.calls.includes("pushSubscription.deleteMany"), false);
  assert.equal(state.user.deletedAt, null);
  assert.equal(state.sessions[0]!.revokedAt, null);
  assert.equal(state.push.length, 2);
});

test("softDeleteTenantUser revokes the user's live sessions and deletes push subscriptions when archiving", async () => {
  const state = seeded();
  state.user.deactivatedAt = new Date("2026-11-01T00:00:00Z");
  const f = fakeTx(state);
  const before = Date.now();

  await softDeleteTenantUser(f.tx, tenantId, "user-1", "actor-1");
  const after = Date.now();

  assert.ok(state.user.deletedAt instanceof Date, "user is archived");
  assert.ok(state.user.deletedAt!.getTime() >= before && state.user.deletedAt!.getTime() <= after, "deletedAt is a current timestamp");
  assert.equal(state.user.deactivatedAt, null, "archive clears deactivatedAt");
  assert.ok(state.employee.deletedAt instanceof Date, "linked employee is archived too");
  assert.equal(state.employee?.recordStatus, EmployeeRecordStatus.INACTIVE, "active employee is deactivated");
  const live = state.sessions.find((s) => s.id === "s-live")!;
  assert.ok(live.revokedAt instanceof Date, "live session revoked");
  assert.ok(live.revokedAt!.getTime() >= before && live.revokedAt!.getTime() <= after, "revokedAt is a current timestamp");
  assert.equal(state.sessions.find((s) => s.id === "s-old")!.revokedAt!.toISOString(), "2026-01-01T00:00:00.000Z", "already revoked session untouched");
  assert.equal(state.sessions.find((s) => s.id === "s-other")!.revokedAt, null, "another user's session untouched");
  assert.deepEqual(state.push, [{ id: "p-other", userId: "user-2" }], "only the archived user's push subscriptions are removed");
  assert.deepEqual(f.sessionUpdates[0]?.where, { userId: "user-1", revokedAt: null });
  assert.deepEqual(f.pushDeletes[0]?.where, { userId: "user-1" });
  assert.ok(f.calls.indexOf("user.update") < f.calls.indexOf("userSession.updateMany"));
  assert.ok(f.calls.indexOf("userSession.updateMany") < f.calls.indexOf("pushSubscription.deleteMany"));
});

test("softDeleteTenantUser still rejects an already-archived user before sweeping credentials", async () => {
  const state = seeded();
  state.user.deletedAt = new Date("2026-10-01T00:00:00Z");
  const f = fakeTx(state);

  await assert.rejects(() => softDeleteTenantUser(f.tx, tenantId, "user-1", "actor-1"), /already archived/);
  assert.equal(f.calls.includes("userSession.updateMany"), false);
  assert.equal(f.calls.includes("pushSubscription.deleteMany"), false);
  assert.equal(state.sessions[0]!.revokedAt, null);
  assert.equal(state.push.length, 2);
});

test("softDeleteLinkedEmployee revokes the linked user's live sessions and deletes their push subscriptions", async () => {
  const state = seeded();
  const f = fakeTx(state);
  const before = Date.now();

  await softDeleteLinkedEmployee(f.tx, tenantId, "emp-1", "actor-1");
  const after = Date.now();

  assert.ok(state.employee.deletedAt instanceof Date, "employee is archived");
  assert.equal(state.employee?.recordStatus, EmployeeRecordStatus.INACTIVE, "active employee is deactivated");
  assert.ok(state.user.deletedAt instanceof Date, "linked user is archived");
  assert.equal(state.user.deactivatedAt, null, "archive clears deactivatedAt");
  const live = state.sessions.find((s) => s.id === "s-live")!;
  assert.ok(live.revokedAt instanceof Date, "live session revoked");
  assert.ok(live.revokedAt!.getTime() >= before && live.revokedAt!.getTime() <= after, "revokedAt is a current timestamp");
  assert.equal(state.sessions.find((s) => s.id === "s-old")!.revokedAt!.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(state.sessions.find((s) => s.id === "s-other")!.revokedAt, null);
  assert.deepEqual(state.push, [{ id: "p-other", userId: "user-2" }], "only the linked user's push subscriptions are removed");
  assert.deepEqual(f.sessionUpdates[0]?.where, { userId: "user-1", revokedAt: null });
  assert.deepEqual(f.pushDeletes[0]?.where, { userId: "user-1" });
});

test("softDeleteLinkedEmployee still works for an employee with no linked user", async () => {
  const state = seeded();
  state.employee!.userId = null;
  const f = fakeTx(state);

  await softDeleteLinkedEmployee(f.tx, tenantId, "emp-1", "actor-1");

  assert.ok(state.employee.deletedAt instanceof Date, "employee is archived");
  assert.equal(f.calls.includes("userSession.updateMany"), false);
  assert.equal(f.calls.includes("pushSubscription.deleteMany"), false);
  assert.equal(state.user.deletedAt, null);
  assert.equal(state.sessions[0]!.revokedAt, null);
  assert.equal(state.push.length, 2);
});

test("deprecated deleteUserLinkedToEmployee alias revokes sessions and deletes push subscriptions", async () => {
  const state = seeded();
  const f = fakeTx(state);

  await deleteUserLinkedToEmployee(f.tx, tenantId, "user-1", "actor-1");

  assert.ok(state.user.deletedAt instanceof Date, "user is archived");
  assert.equal(state.sessions.find((s) => s.id === "s-live")!.revokedAt instanceof Date, true, "live session revoked");
  assert.equal(state.sessions.find((s) => s.id === "s-other")!.revokedAt, null);
  assert.deepEqual(state.push, [{ id: "p-other", userId: "user-2" }]);
});
