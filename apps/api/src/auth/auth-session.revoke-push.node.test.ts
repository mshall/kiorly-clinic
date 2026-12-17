/**
 * S22 — global session revocation must also drop the user's Web Push subscriptions.
 * Unit test with a fake Prisma: the two writes are issued as one `$transaction` batch and the
 * returned count stays the UserSession count (the controller's `revoked` contract).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PrismaService } from "../prisma/prisma.service";
import { AuthSessionService } from "./auth-session.service";

type Call = { op: string; args?: unknown; inTransaction: boolean };

class FakeFailure extends Error {}

function fakePrisma(opts: { revoked?: number; deleted?: number; failOn?: "revoke" | "delete" } = {}) {
  const calls: Call[] = [];
  let inTransaction = false;

  // Prisma operations are lazy promises: nothing runs until awaited or handed to `$transaction`.
  // Mirror that so the test proves neither write executes outside the transaction batch.
  const lazy = (op: string, args: unknown, result: unknown, failure?: Error) => ({
    then(resolve: (value: unknown) => void, reject: (reason: unknown) => void) {
      calls.push({ op, args, inTransaction });
      if (failure) reject(failure);
      else resolve(result);
    },
  });

  const prisma = {
    userSession: {
      updateMany: (args: unknown) =>
        lazy(
          "userSession.updateMany",
          args,
          { count: opts.revoked ?? 2 },
          opts.failOn === "revoke" ? new FakeFailure("session revoke failed") : undefined,
        ),
    },
    pushSubscription: {
      deleteMany: (args: unknown) =>
        lazy(
          "pushSubscription.deleteMany",
          args,
          { count: opts.deleted ?? 7 },
          opts.failOn === "delete" ? new FakeFailure("push cleanup failed") : undefined,
        ),
    },
    $transaction: async (ops: Array<PromiseLike<unknown>>) => {
      calls.push({ op: "$transaction", inTransaction: true });
      inTransaction = true;
      try {
        return await Promise.all(ops);
      } finally {
        inTransaction = false;
      }
    },
  };

  return { prisma: prisma as unknown as PrismaService, calls };
}

describe("S22 revokeAllSessions removes push subscriptions", () => {
  it("revokes sessions and deletes the user's push subscriptions in one transaction", async () => {
    const { prisma, calls } = fakePrisma({ revoked: 2, deleted: 5 });
    const sessions = new AuthSessionService(prisma);

    const revoked = await sessions.revokeAllSessions("user-1");

    assert.equal(revoked, 2, "returns the UserSession count, not the PushSubscription count");
    assert.deepEqual(
      calls.map((c) => c.op),
      ["$transaction", "userSession.updateMany", "pushSubscription.deleteMany"],
    );
    assert.ok(
      calls.slice(1).every((c) => c.inTransaction),
      "both writes must execute inside the $transaction batch",
    );

    const revoke = calls.find((c) => c.op === "userSession.updateMany")!;
    const revokeArgs = revoke.args as { where: { userId: string; revokedAt: null }; data: { revokedAt: Date } };
    assert.equal(revokeArgs.where.userId, "user-1");
    assert.equal(revokeArgs.where.revokedAt, null);
    assert.ok(revokeArgs.data.revokedAt instanceof Date);

    const cleanup = calls.find((c) => c.op === "pushSubscription.deleteMany")!;
    assert.deepEqual(cleanup.args, { where: { userId: "user-1" } }, "deletes only the revoked user's subscriptions");
  });

  it("propagates a failed push cleanup instead of reporting success", async () => {
    const { prisma } = fakePrisma({ failOn: "delete" });
    const sessions = new AuthSessionService(prisma);

    await assert.rejects(() => sessions.revokeAllSessions("user-1"), /push cleanup failed/);
  });

  it("single-session revoke leaves push subscriptions alone (no endpoint/session mapping)", async () => {
    const calls: Call[] = [];
    const prisma = {
      userSession: {
        findFirst: async (args: unknown) => {
          calls.push({ op: "userSession.findFirst", args, inTransaction: false });
          return { id: "session-1", userId: "user-1" };
        },
        update: async (args: unknown) => {
          calls.push({ op: "userSession.update", args, inTransaction: false });
          return {};
        },
      },
      pushSubscription: {
        deleteMany: async (args: unknown) => {
          calls.push({ op: "pushSubscription.deleteMany", args, inTransaction: false });
          return { count: 0 };
        },
      },
    } as unknown as PrismaService;
    const sessions = new AuthSessionService(prisma);

    await sessions.revokeSession("user-1", "session-1");

    assert.deepEqual(
      calls.map((c) => c.op),
      ["userSession.findFirst", "userSession.update"],
      "revoking one session must not wipe subscriptions used by the user's other live devices",
    );
  });
});
