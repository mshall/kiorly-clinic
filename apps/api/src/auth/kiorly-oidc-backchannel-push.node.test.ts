/**
 * S22 — OIDC back-channel logout, subject-wide branches (`sub` / `subjectDeleted`) must also drop
 * the user's Web Push subscriptions, atomically with the session revocation, and keep returning
 * only the UserSession count. A `sid`-only logout must NOT delete push subscriptions (no
 * session↔endpoint relation: the user's other live devices keep their subscriptions).
 *
 * Unit test with a fake Prisma (no database needed).
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { randomUUID } from "node:crypto";
import type { PrismaService } from "../prisma/prisma.service";
import { MarketplaceOidcService } from "./kiorly-oidc.service";
import type { MarketplaceOidcPort } from "./kiorly-oidc.port";

const ISSUER = "http://localhost:4400";
const CLIENT = "kiorly-clinic";
const BACKCHANNEL = "http://schemas.openid.net/event/backchannel-logout";
const SUBJECT_DELETED = "https://schemas.kiorly.com/event/subject.deleted";

type Call = { op: string; args?: unknown; inTransaction: boolean };

class FakeFailure extends Error {}

function fakePrisma(opts: {
  link?: { userId: string; tenantId: string | null } | null;
  revoked?: number;
  deleted?: number;
  failOn?: "revoke" | "delete";
} = {}) {
  const calls: Call[] = [];
  let inTransaction = false;

  // Prisma operations are lazy promises: nothing runs until awaited or handed to `$transaction`.
  const lazy = (op: string, args: unknown, result: unknown, failure?: Error) => ({
    then(resolve: (value: unknown) => void, reject: (reason: unknown) => void) {
      calls.push({ op, args, inTransaction });
      if (failure) reject(failure);
      else resolve(result);
    },
  });

  const auditEvents: Array<{ userId: string; action: string }> = [];

  const prisma = {
    kiorlyLogoutTokenSeen: {
      create: async (args: unknown) => {
        calls.push({ op: "kiorlyLogoutTokenSeen.create", args, inTransaction: false });
        return {};
      },
      deleteMany: async (args: unknown) => {
        calls.push({ op: "kiorlyLogoutTokenSeen.deleteMany", args, inTransaction: false });
        return { count: 0 };
      },
    },
    kiorlyIdentityLink: {
      findUnique: async (args: unknown) => {
        calls.push({ op: "kiorlyIdentityLink.findUnique", args, inTransaction: false });
        const link = opts.link === undefined ? { userId: "user-1", tenantId: "tenant-1" } : opts.link;
        return link ? { userId: link.userId, user: { tenantId: link.tenantId } } : null;
      },
      delete: async (args: unknown) => {
        calls.push({ op: "kiorlyIdentityLink.delete", args, inTransaction: false });
        return {};
      },
    },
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
          { count: opts.deleted ?? 5 },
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

  const audit = {
    recordEvent: async (e: { actorId?: string; action: string }) => {
      auditEvents.push({ userId: e.actorId ?? "", action: e.action });
    },
  };

  return { prisma: prisma as unknown as PrismaService, audit: audit as never, calls, auditEvents };
}

describe("S22 OIDC subject-wide back-channel logout removes push subscriptions", () => {
  let privateKey: CryptoKey;
  let port: MarketplaceOidcPort;

  before(async () => {
    const kp = await generateKeyPair("RS256");
    privateKey = kp.privateKey as CryptoKey;
    const jwk = { ...(await exportJWK(kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
    port = {
      issuer: ISSUER,
      clientId: CLIENT,
      authorizationUrl: () => {
        throw new Error("unused");
      },
      exchange: async () => {
        throw new Error("unused");
      },
      logoutKeys: () => createLocalJWKSet({ keys: [jwk] }),
    };
  });

  async function logoutToken(claims: Record<string, unknown>) {
    return new SignJWT({ events: { [BACKCHANNEL]: {} }, ...claims })
      .setProtectedHeader({ alg: "RS256", typ: "logout+jwt", kid: "k1" })
      .setIssuer(ISSUER)
      .setAudience(CLIENT)
      .setIssuedAt()
      .setExpirationTime("2m")
      .setJti(randomUUID())
      .sign(privateKey);
  }

  function serviceFor(prisma: PrismaService, audit: never) {
    const svc = new MarketplaceOidcService(prisma, {} as never, audit, { isEnabledForUser: async () => true } as never);
    svc.setPortForTests(port);
    return svc;
  }

  it("sub-only: revokes sessions + deletes that user's push subscriptions in one transaction; returns the session count", async () => {
    const { prisma, audit, calls } = fakePrisma({ link: { userId: "user-1", tenantId: "tenant-1" }, revoked: 3, deleted: 9 });
    const svc = serviceFor(prisma, audit);

    const r = await svc.backchannelLogout(await logoutToken({ sub: "kx-sub-all" }));

    assert.deepEqual(r, { revoked: 3 }, "returns the UserSession count, not the PushSubscription count");
    const txIndex = calls.findIndex((c) => c.op === "$transaction");
    assert.ok(txIndex >= 0, "subject-wide logout must batch the two writes in $transaction");
    const lookupIndex = calls.findIndex((c) => c.op === "kiorlyIdentityLink.findUnique");
    assert.ok(lookupIndex >= 0 && lookupIndex < txIndex, "the link lookup precedes the transaction");
    const writes = calls.filter((c) => c.op === "userSession.updateMany" || c.op === "pushSubscription.deleteMany");
    assert.deepEqual(
      writes.map((c) => c.op),
      ["userSession.updateMany", "pushSubscription.deleteMany"],
    );
    assert.ok(writes.every((c) => c.inTransaction), "both writes must execute inside the $transaction batch");

    const revoke = writes.find((c) => c.op === "userSession.updateMany")!;
    const revokeArgs = revoke.args as { where: { userId: string; revokedAt: null }; data: { revokedAt: Date } };
    assert.equal(revokeArgs.where.userId, "user-1");
    assert.equal(revokeArgs.where.revokedAt, null);
    assert.ok(revokeArgs.data.revokedAt instanceof Date);

    const cleanup = writes.find((c) => c.op === "pushSubscription.deleteMany")!;
    assert.deepEqual(cleanup.args, { where: { userId: "user-1" } }, "deletes only the revoked user's subscriptions");
    assert.equal(calls.some((c) => c.op === "kiorlyIdentityLink.delete"), false, "sub-only logout keeps the link");
  });

  it("subjectDeleted: also deletes the user's push subscriptions, removes the link and audits the deletion", async () => {
    const { prisma, audit, calls, auditEvents } = fakePrisma({ link: { userId: "user-1", tenantId: "tenant-1" }, revoked: 1, deleted: 4 });
    const svc = serviceFor(prisma, audit);

    const r = await svc.backchannelLogout(await logoutToken({ sub: "kx-sub-del", events: { [BACKCHANNEL]: {}, [SUBJECT_DELETED]: {} } }));

    assert.deepEqual(r, { revoked: 1 });
    const writes = calls.filter((c) => c.op === "userSession.updateMany" || c.op === "pushSubscription.deleteMany");
    assert.deepEqual(writes.map((c) => c.op), ["userSession.updateMany", "pushSubscription.deleteMany"]);
    assert.ok(writes.every((c) => c.inTransaction));
    assert.deepEqual(writes.find((c) => c.op === "pushSubscription.deleteMany")!.args, { where: { userId: "user-1" } });
    assert.equal(calls.some((c) => c.op === "kiorlyIdentityLink.delete"), true, "subjectDeleted still removes the link");
    assert.equal(calls.find((c) => c.op === "kiorlyIdentityLink.delete")!.inTransaction, false, "link delete keeps its existing post-revoke position");
    assert.deepEqual(auditEvents, [{ userId: "user-1", action: "KIORLY_IDENTITY_SUBJECT_DELETED" }]);
  });

  it("sid-only: revokes just that session and never deletes push subscriptions", async () => {
    const { prisma, audit, calls } = fakePrisma({ revoked: 1 });
    const svc = serviceFor(prisma, audit);

    const r = await svc.backchannelLogout(await logoutToken({ sid: "sid-1", sub: "kx-sub-1" }));

    assert.deepEqual(r, { revoked: 1 });
    assert.equal(calls.some((c) => c.op === "pushSubscription.deleteMany"), false, "single-session logout must keep the other devices' subscriptions");
    assert.equal(calls.some((c) => c.op === "$transaction"), false, "sid branch stays a single updateMany");
    const revoke = calls.find((c) => c.op === "userSession.updateMany")!;
    assert.equal((revoke.args as { where: { kiorlySid: string } }).where.kiorlySid, "sid-1");
    assert.equal(calls.some((c) => c.op === "kiorlyIdentityLink.findUnique"), false);
  });

  it("sid + subjectDeleted: subjectDeleted wins, so push subscriptions are deleted", async () => {
    const { prisma, audit, calls } = fakePrisma({ link: { userId: "user-1", tenantId: "tenant-1" }, revoked: 2 });
    const svc = serviceFor(prisma, audit);

    const r = await svc.backchannelLogout(
      await logoutToken({ sid: "sid-1", sub: "kx-sub-del", events: { [BACKCHANNEL]: {}, [SUBJECT_DELETED]: {} } }),
    );

    assert.deepEqual(r, { revoked: 2 });
    assert.equal(calls.some((c) => c.op === "pushSubscription.deleteMany"), true);
    assert.deepEqual(calls.find((c) => c.op === "pushSubscription.deleteMany")!.args, { where: { userId: "user-1" } });
  });

  it("unlinked subject: no sessions and no push subscriptions are touched", async () => {
    const { prisma, audit, calls } = fakePrisma({ link: null });
    const svc = serviceFor(prisma, audit);

    const r = await svc.backchannelLogout(await logoutToken({ sub: "kx-sub-unlinked" }));

    assert.deepEqual(r, { revoked: 0 });
    assert.equal(calls.some((c) => c.op === "pushSubscription.deleteMany"), false);
    assert.equal(calls.some((c) => c.op === "userSession.updateMany"), false);
  });

  it("propagates a failed push cleanup instead of reporting success", async () => {
    const { prisma, audit } = fakePrisma({ link: { userId: "user-1", tenantId: "tenant-1" }, failOn: "delete" });
    const svc = serviceFor(prisma, audit);

    const tok = await logoutToken({ sub: "kx-sub-all" });
    await assert.rejects(() => svc.backchannelLogout(tok), /push cleanup failed/);
  });
});
