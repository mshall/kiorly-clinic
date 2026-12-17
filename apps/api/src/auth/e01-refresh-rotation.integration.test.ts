/**
 * E01 Identity and authentication (Phase 0 estimate-engine test pass): refresh-token rotation under replay and parallel use, real Postgres, real
 * AuthSessionService. A refresh token is single-use: of N parallel uses exactly one succeeds and leaves exactly one live session; a replay of an
 * already rotated token is refused; revoking all sessions kills every token; one user's token never rotates another user's session.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { AuthSessionService } from "./auth-session.service";

const prisma = createPrismaClient();
const sessions = new AuthSessionService(prisma as unknown as PrismaService);
const stamp = Date.now();

describe("E01 refresh token rotation is single-use", () => {
  let tenantId = "", userA = "", userB = "";
  const live = (userId: string) => prisma.userSession.count({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() } } });
  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `E01 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const mk = (n: string) => prisma.user.create({ data: { tenantId, email: `e01.${n}.${stamp}@example.com`, passwordHash: "x", displayName: n, role: UserRole.RECEPTIONIST } }).then((u) => u.id);
    userA = await mk("a"); userB = await mk("b");
  });
  after(async () => { await prisma.userSession.deleteMany({ where: { userId: { in: [userA, userB] } } }).catch(() => undefined); await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined); await prisma.$disconnect(); });

  it("24 parallel uses of one refresh token: exactly one succeeds and exactly one session stays live", async () => {
    const { refreshToken } = await sessions.createSession(userA);
    const r = await Promise.allSettled(Array.from({ length: 24 }, () => sessions.rotateRefresh(refreshToken)));
    const ok = r.filter((x) => x.status === "fulfilled").length;
    assert.equal(ok, 1, `${ok} parallel rotations succeeded`);
    for (const x of r) if (x.status === "rejected") assert.equal((x.reason as { status?: number }).status, 401);
    assert.equal(await live(userA), 1, "more than one live session after parallel rotation");
  });

  it("a replay of a rotated token is refused and the new token still works once", async () => {
    const first = await sessions.createSession(userB);
    const next = await sessions.rotateRefresh(first.refreshToken);
    await assert.rejects(() => sessions.rotateRefresh(first.refreshToken), (e: { status?: number }) => e.status === 401);
    const again = await sessions.rotateRefresh(next.refreshToken);
    assert.equal(again.userId, userB);
    await assert.rejects(() => sessions.rotateRefresh(next.refreshToken), (e: { status?: number }) => e.status === 401);
  });

  it("revoking all sessions kills every token; another user's sessions are untouched", async () => {
    const a = await sessions.createSession(userA), b = await sessions.createSession(userB);
    await sessions.revokeAllSessions(userA);
    await assert.rejects(() => sessions.rotateRefresh(a.refreshToken), (e: { status?: number }) => e.status === 401);
    assert.equal((await sessions.rotateRefresh(b.refreshToken)).userId, userB);
  });

  it("S22: revoking all sessions also removes that user's push subscriptions; another user's stay", async () => {
    await prisma.pushSubscription.createMany({
      data: [
        { tenantId, userId: userA, endpoint: `https://push.example.invalid/s22/a1/${stamp}`, p256dh: "BSyntheticS22A1", auth: "syntheticAuthS22A1" },
        { tenantId, userId: userA, endpoint: `https://push.example.invalid/s22/a2/${stamp}`, p256dh: "BSyntheticS22A2", auth: "syntheticAuthS22A2" },
        { tenantId, userId: userB, endpoint: `https://push.example.invalid/s22/b1/${stamp}`, p256dh: "BSyntheticS22B1", auth: "syntheticAuthS22B1" },
      ],
    });
    await sessions.createSession(userA);
    const revoked = await sessions.revokeAllSessions(userA);
    assert.ok(revoked >= 1, "revokeAllSessions still reports the number of revoked sessions");
    assert.equal(await prisma.pushSubscription.count({ where: { userId: userA } }), 0, "revoked user's push subscriptions must be gone");
    assert.equal(await prisma.pushSubscription.count({ where: { userId: userB } }), 1, "another user's push subscription must be untouched");
  });
});
