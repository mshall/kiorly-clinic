import { Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";

const REFRESH_TTL_MS = 30 * 86_400_000;

export type SessionMeta = { userAgent?: string; ipHash?: string };

@Injectable()
export class AuthSessionService {
  constructor(private readonly prisma: PrismaService) {}

  private hashRefreshToken(raw: string): string {
    return createHash("sha256").update(raw).digest("hex");
  }

  async createSession(userId: string, meta: SessionMeta = {}): Promise<{ sessionId: string; refreshToken: string }> {
    const refreshToken = randomBytes(32).toString("base64url");
    const refreshTokenHash = this.hashRefreshToken(refreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
    const row = await this.prisma.userSession.create({
      data: {
        userId,
        refreshTokenHash,
        expiresAt,
        userAgent: meta.userAgent?.slice(0, 512) ?? null,
        ipHash: meta.ipHash ?? null,
      },
    });
    return { sessionId: row.id, refreshToken };
  }

  async rotateRefresh(refreshToken: string): Promise<{ sessionId: string; refreshToken: string; userId: string }> {
    const hash = this.hashRefreshToken(refreshToken);
    const existing = await this.prisma.userSession.findFirst({
      where: {
        refreshTokenHash: hash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!existing) throw new UnauthorizedException("Invalid or expired session");

    const newRefresh = randomBytes(32).toString("base64url");
    const newHash = this.hashRefreshToken(newRefresh);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

    const created = await this.prisma.$transaction(async (tx) => {
      // E01-G1: a refresh token is single-use. The revoke is conditional, so of several parallel uses of one token only the one that flips revokedAt wins;
      // the others get 401 and create no session (before, every parallel use passed the lookup and each minted a new live session).
      const flipped = await tx.userSession.updateMany({ where: { id: existing.id, revokedAt: null }, data: { revokedAt: new Date() } });
      if (flipped.count !== 1) throw new UnauthorizedException("Invalid or expired session");
      return tx.userSession.create({
        data: {
          userId: existing.userId,
          refreshTokenHash: newHash,
          expiresAt,
          userAgent: existing.userAgent,
          ipHash: existing.ipHash,
          // KCV-201: keep the Kiorly Passport `sid` binding on the rotated row, so back-channel logout
          // (`userSession.updateMany({ where: { kiorlySid: sid } })`) still revokes the session after a refresh.
          kiorlySid: existing.kiorlySid,
        },
      });
    });

    return { sessionId: created.id, refreshToken: newRefresh, userId: existing.userId };
  }

  async assertSessionActive(sessionId: string, userId: string): Promise<void> {
    const row = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!row) throw new UnauthorizedException("Session expired");
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { lastSeenAt: new Date() },
    });
  }

  async listSessions(userId: string, currentSessionId?: string) {
    const rows = await this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastSeenAt: "desc" },
    });
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      lastSeenAt: r.lastSeenAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
      userAgent: r.userAgent,
      current: currentSessionId === r.id,
    }));
  }

  /**
   * Revoke one session. Deliberately leaves PushSubscription rows alone: a subscription is keyed by
   * (userId, browser endpoint) and carries no session id, so a single-session revoke cannot tell
   * which device's endpoint belonged to that session. Deleting all of the user's subscriptions here
   * would silence push on devices whose sessions are still live. A client that is giving up its own
   * subscription can still remove that one endpoint via DELETE /push/subscriptions?endpoint=...
   */
  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const row = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId, revokedAt: null },
    });
    if (!row) return;
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Sign the user out everywhere. Also deletes every Web Push subscription of the user in the same
   * transaction (S22): push subscriptions are not scoped to a session, so after a global revocation
   * none of them can belong to a live session, and leaving them would keep delivering notification
   * payloads to signed-out browsers. Atomic so a failure can never leave revoked sessions with live
   * push subscriptions (or delete subscriptions while sessions stay live).
   * Returns the number of UserSession rows revoked (the push rows are not counted).
   */
  async revokeAllSessions(userId: string): Promise<number> {
    const [result] = await this.prisma.$transaction([
      this.prisma.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.pushSubscription.deleteMany({ where: { userId } }),
    ]);
    return result.count;
  }
}