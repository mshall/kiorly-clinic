/**
 * KCV-201 — refresh-token rotation must keep the Kiorly Passport `sid` binding (`kiorlySid`) on the
 * rotated UserSession row. Back-channel logout revokes by `userSession.updateMany({ where: { kiorlySid: sid } })`,
 * so a rotation that drops the field silently detaches the new session from the logout token.
 *
 * Unit test with an in-memory fake Prisma: the rotation path (`findFirst` on the refresh hash,
 * `$transaction` with a conditional `updateMany` revoke + `create`) and the sid-based back-channel
 * revoke both run against the same row store, so the end-to-end binding is observable.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PrismaService } from "../prisma/prisma.service";
import { AuthSessionService } from "./auth-session.service";
import { createHash } from "node:crypto";

type Row = {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  userAgent: string | null;
  ipHash: string | null;
  kiorlySid: string | null;
  createdAt: Date;
  lastSeenAt: Date;
};

function fakePrisma() {
  const rows: Row[] = [];
  let seq = 0;
  const userSession = {
    create: async (args: { data: Partial<Row> & { userId: string; refreshTokenHash: string; expiresAt: Date } }) => {
      seq += 1;
      const now = new Date();
      const row: Row = {
        id: `session-${seq}`,
        userId: args.data.userId,
        refreshTokenHash: args.data.refreshTokenHash,
        expiresAt: args.data.expiresAt,
        revokedAt: null,
        userAgent: args.data.userAgent ?? null,
        ipHash: args.data.ipHash ?? null,
        kiorlySid: args.data.kiorlySid ?? null,
        createdAt: now,
        lastSeenAt: now,
      };
      rows.push(row);
      return row;
    },
    findFirst: async (args: {
      where: {
        refreshTokenHash?: string;
        revokedAt?: null;
        expiresAt?: { gt: Date };
      };
    }) => {
      const w = args.where;
      return (
        rows.find(
          (r) =>
            (w.refreshTokenHash === undefined || r.refreshTokenHash === w.refreshTokenHash) &&
            (w.revokedAt === undefined || r.revokedAt === w.revokedAt) &&
            (w.expiresAt === undefined || r.expiresAt > w.expiresAt.gt),
        ) ?? null
      );
    },
    updateMany: async (args: { where: { id?: string; kiorlySid?: string; revokedAt?: null }; data: { revokedAt: Date } }) => {
      const w = args.where;
      let count = 0;
      for (const r of rows) {
        if (
          (w.id === undefined || r.id === w.id) &&
          (w.kiorlySid === undefined || r.kiorlySid === w.kiorlySid) &&
          (w.revokedAt === undefined || r.revokedAt === w.revokedAt)
        ) {
          r.revokedAt = args.data.revokedAt;
          count += 1;
        }
      }
      return { count };
    },
    update: async (args: { where: { id: string }; data: Partial<Row> }) => {
      const row = rows.find((r) => r.id === args.where.id);
      if (!row) throw new Error("row not found");
      Object.assign(row, args.data);
      return row;
    },
  };
  const prisma = {
    userSession,
    $transaction: async (fn: (tx: { userSession: typeof userSession }) => unknown) => fn({ userSession }),
  };
  return { prisma: prisma as unknown as PrismaService, rows };
}

describe("KCV-201 rotateRefresh keeps the kiorlySid binding", () => {
  it("copies kiorlySid (and session metadata) to the rotated row; a sid back-channel revoke then kills it", async () => {
    const { prisma, rows } = fakePrisma();
    const sessions = new AuthSessionService(prisma);

    const first = await sessions.createSession("user-1", { userAgent: "UA/1", ipHash: "ip-hash-1" });
    // Kiorly OIDC login binds the Passport sid after issuing the session (kiorly-oidc.service.ts finishLogin).
    const original = rows.find((r) => r.id === first.sessionId)!;
    await prisma.userSession.update({ where: { id: original.id }, data: { kiorlySid: "sid-1" } });

    const rotated = await sessions.rotateRefresh(first.refreshToken);

    assert.notEqual(rotated.sessionId, first.sessionId, "rotation must mint a new session row");
    assert.equal(original.revokedAt instanceof Date, true, "the old row is revoked");
    const next = rows.find((r) => r.id === rotated.sessionId)!;
    assert.equal(next.kiorlySid, "sid-1", "the rotated row must keep the Passport sid binding");
    assert.equal(next.userAgent, "UA/1", "session metadata survives rotation");
    assert.equal(next.ipHash, "ip-hash-1", "session metadata survives rotation");
    assert.equal(rows.length, 2);

    // MarketplaceOidcService.backchannelLogout: userSession.updateMany({ where: { kiorlySid: sid, revokedAt: null }, data: { revokedAt } })
    const revokedAt = new Date();
    const revoked = await prisma.userSession.updateMany({ where: { kiorlySid: "sid-1", revokedAt: null }, data: { revokedAt } });
    assert.equal(revoked.count, 1, "sid-based back-channel logout must match the rotated row");
    assert.equal(next.revokedAt, revokedAt);
    await assert.rejects(() => sessions.rotateRefresh(rotated.refreshToken), (e: { status?: number }) => e.status === 401);

    // A logout for a different sid must not touch this user's rotated session.
    const other = await sessions.createSession("user-2");
    const otherRow = rows.find((r) => r.id === other.sessionId)!;
    await prisma.userSession.update({ where: { id: otherRow.id }, data: { kiorlySid: "sid-1" } });
    const second = await sessions.rotateRefresh(other.refreshToken);
    const secondNext = rows.find((r) => r.id === second.sessionId)!;
    const unrelated = await prisma.userSession.updateMany({ where: { kiorlySid: "sid-other", revokedAt: null }, data: { revokedAt: new Date() } });
    assert.equal(unrelated.count, 0, "an unrelated sid revokes nothing");
    assert.equal(secondNext.revokedAt, null);
    assert.equal(secondNext.kiorlySid, "sid-1");
  });

  it("a session without a sid binding stays unbound after rotation (no invented sid)", async () => {
    const { prisma, rows } = fakePrisma();
    const sessions = new AuthSessionService(prisma);

    const first = await sessions.createSession("user-3");
    const rotated = await sessions.rotateRefresh(first.refreshToken);

    const next = rows.find((r) => r.id === rotated.sessionId)!;
    assert.equal(next.kiorlySid, null, "password-login sessions have no sid and rotation must not invent one");
    assert.equal(
      (await prisma.userSession.updateMany({ where: { kiorlySid: "sid-any", revokedAt: null }, data: { revokedAt: new Date() } })).count,
      0,
    );
  });

  it("the new refresh token hash is stored and the old hash is only on the revoked row", async () => {
    const { prisma, rows } = fakePrisma();
    const sessions = new AuthSessionService(prisma);

    const first = await sessions.createSession("user-4");
    const rotated = await sessions.rotateRefresh(first.refreshToken);
    const oldHash = createHash("sha256").update(first.refreshToken).digest("hex");
    const newHash = createHash("sha256").update(rotated.refreshToken).digest("hex");

    assert.equal(rows.find((r) => r.id === first.sessionId)!.refreshTokenHash, oldHash);
    assert.equal(rows.find((r) => r.id === rotated.sessionId)!.refreshTokenHash, newHash);
  });
});
