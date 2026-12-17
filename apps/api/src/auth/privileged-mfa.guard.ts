import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { JwtUser } from "./jwt-user";
import { principalRequiresMfaEnrollment } from "./privileged-mfa";
import {
  isPrivilegedMfaExemptPath,
  isPrivilegedMfaSmokeExempt,
  mfaGraceExpired,
  privilegedMfaGraceDays,
  privilegedMfaMode,
  type PrivilegedMfaMode,
} from "./privileged-mfa-enforcement";

export type PrivilegedMfaRequest = {
  user?: JwtUser;
  path?: string;
  url?: string;
  route?: { path?: string };
  originalUrl?: string;
};

/** Audit actions written by privileged-MFA rollout (best-effort; they never block the request path). */
export const PRIVILEGED_MFA_AUDIT = {
  graceStarted: "auth.mfa_grace_started",
  graceExpiredBlocked: "auth.mfa_grace_expired_blocked",
  smokeExemptionUsed: "auth.mfa_smoke_exemption_used",
} as const;

const MFA_SETUP_REQUIRED_PAYLOAD = {
  message: "Multi-factor authentication must be enabled for this role before using billing or the application",
  errorCode: "MFA_SETUP_REQUIRED",
  graceExpired: true,
} as const;

const auditLogger = new Logger("PrivilegedMfaAudit");

/** Suppress repeated expiry-blocked audit rows from a polling client (one per user per window per process). */
const EXPIRY_BLOCK_AUDIT_INTERVAL_MS = 6 * 60 * 60 * 1000;
const expiryBlockAuditedAt = new Map<string, number>();

/** Test helper: clear the in-process expiry-block audit throttle. */
export function resetPrivilegedMfaAuditThrottleForTests(): void {
  expiryBlockAuditedAt.clear();
}

function shouldAuditExpiryBlock(userId: string, nowMs: number): boolean {
  const last = expiryBlockAuditedAt.get(userId);
  if (last !== undefined && nowMs - last < EXPIRY_BLOCK_AUDIT_INTERVAL_MS) return false;
  expiryBlockAuditedAt.set(userId, nowMs);
  // Keep the map bounded in long-lived processes.
  if (expiryBlockAuditedAt.size > 10_000) {
    for (const [key, at] of expiryBlockAuditedAt) {
      if (nowMs - at >= EXPIRY_BLOCK_AUDIT_INTERVAL_MS) expiryBlockAuditedAt.delete(key);
    }
  }
  return true;
}

type AuditEntry = {
  tenantId: string | null;
  actorId: string;
  action: string;
  metadata: Record<string, unknown>;
};

async function writeMfaAudit(prisma: PrismaService, entry: AuditEntry): Promise<void> {
  if (!entry.tenantId) return;
  try {
    await prisma.auditLog.create({
      data: {
        tenantId: entry.tenantId,
        clinicId: null,
        actorId: entry.actorId,
        action: entry.action,
        resource: "Auth",
        resourceId: entry.actorId,
        metadata: entry.metadata as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    // Audit is best-effort: a failed audit row must never lock an admin out or crash the request.
    auditLogger.warn(`Privileged MFA audit write failed (${entry.action}): ${err instanceof Error ? err.message : String(err)}`);
  }
}

function rawRequestPath(req: PrivilegedMfaRequest): string {
  return (req.originalUrl ?? req.path ?? req.url ?? req.route?.path ?? "").split("?")[0] ?? "";
}

/**
 * Records `User.mfaGraceStartedAt = now` exactly once for this account (idempotent conditional
 * update). Returns the effective start, or `null` when the account no longer exists.
 */
async function ensureGraceStartedAt(
  prisma: PrismaService,
  user: JwtUser,
  row: { mfaGraceStartedAt: Date | null; tenantId: string | null },
  now: Date,
  mode: PrivilegedMfaMode,
  graceDays: number,
  path: string,
): Promise<Date | null> {
  if (row.mfaGraceStartedAt) return row.mfaGraceStartedAt;

  const metadata = (start: Date): Record<string, unknown> => ({
    mode,
    graceDays,
    graceStartedAt: start.toISOString(),
    path,
    outcome: "GRACE_STARTED",
  });

  const claimed = await prisma.user.updateMany({
    where: { id: user.userId, deletedAt: null, mfaGraceStartedAt: null },
    data: { mfaGraceStartedAt: now },
  });
  if (claimed.count > 0) {
    await writeMfaAudit(prisma, {
      tenantId: row.tenantId,
      actorId: user.userId,
      action: PRIVILEGED_MFA_AUDIT.graceStarted,
      metadata: metadata(now),
    });
    return now;
  }

  // Lost a race (or the row changed under us): read the recorded start written by the winner.
  const fresh = await prisma.user.findFirst({
    where: { id: user.userId, deletedAt: null },
    select: { mfaGraceStartedAt: true },
  });
  if (!fresh) return null;
  if (fresh.mfaGraceStartedAt) return fresh.mfaGraceStartedAt;

  // Still null: make one more best-effort attempt; fall back to `now` so the account is not locked
  // out without a recorded start (the conditional update is the source of truth, this is edge-only).
  const retry = await prisma.user.updateMany({
    where: { id: user.userId, deletedAt: null, mfaGraceStartedAt: null },
    data: { mfaGraceStartedAt: now },
  });
  if (retry.count > 0) {
    await writeMfaAudit(prisma, {
      tenantId: row.tenantId,
      actorId: user.userId,
      action: PRIVILEGED_MFA_AUDIT.graceStarted,
      metadata: metadata(now),
    });
    return now;
  }
  const retryFresh = await prisma.user.findFirst({
    where: { id: user.userId, deletedAt: null },
    select: { mfaGraceStartedAt: true },
  });
  return retryFresh?.mfaGraceStartedAt ?? now;
}

/**
 * Shared SC-04 privileged-MFA policy. Returns true when the request may proceed; throws
 * UnauthorizedException(MFA_SETUP_REQUIRED) when a privileged principal without MFA is past grace.
 *
 * Callers must run this AFTER authentication has populated `req.user` (the global
 * PrivilegedMfaInterceptor is the enforced entry point; APP_GUARD would run before route-level
 * JwtAuthGuard and see no user).
 *
 * Safe rollout (see privileged-mfa-enforcement.ts):
 *  - `off` skips everything; `on`/`grace` enforce.
 *  - Only the narrow enrollment/session paths (`/auth/mfa/*`, `/auth/me`, `/auth/otp*`) are exempt.
 *  - Privileged users without MFA get a per-account enrollment grace measured from
 *    `User.mfaGraceStartedAt`. The first affected request records the start (once), writes
 *    `auth.mfa_grace_started`, and is allowed. After `PRIVILEGED_MFA_GRACE_DAYS` (default 7) the
 *    request is blocked with `401 MFA_SETUP_REQUIRED` and `auth.mfa_grace_expired_blocked` is
 *    audited (throttled per user per process).
 *  - The dedicated synthetic smoke account may be allowlisted by exact email via
 *    `PRIVILEGED_MFA_SMOKE_EMAILS`; each use is audited (`auth.mfa_smoke_exemption_used`) and it
 *    never starts a grace window (the exemption is not role/domain-wide).
 */
export async function checkPrivilegedMfa(req: PrivilegedMfaRequest, prisma: PrismaService): Promise<boolean> {
  const user = req.user;
  if (!user?.userId) return true;

  const mode = privilegedMfaMode();
  if (mode === "off") return true;

  const rawPath = rawRequestPath(req);
  if (isPrivilegedMfaExemptPath(rawPath)) return true;

  const row = await prisma.user.findFirst({
    where: { id: user.userId, deletedAt: null },
    select: { mfaEnabled: true, isTenantOwner: true, mfaGraceStartedAt: true, tenantId: true },
  });
  if (!row) return true;
  if (row.mfaEnabled) return true;

  const requires =
    principalRequiresMfaEnrollment(user) || row.isTenantOwner || Boolean(user.isTenantOwner);
  if (!requires) return true;

  // Explicit synthetic-smoke allowlist: exact full-address match only (no domains/roles). Audited on use.
  if (isPrivilegedMfaSmokeExempt(user.email)) {
    await writeMfaAudit(prisma, {
      tenantId: row.tenantId,
      actorId: user.userId,
      action: PRIVILEGED_MFA_AUDIT.smokeExemptionUsed,
      metadata: {
        mode,
        path: rawPath,
        reason: "explicit_smoke_allowlist",
        outcome: "ALLOWED_SMOKE_EXEMPTION",
      },
    });
    return true;
  }

  const now = new Date();
  const graceDays = privilegedMfaGraceDays();
  const graceStartedAt = await ensureGraceStartedAt(prisma, user, row, now, mode, graceDays, rawPath);
  if (!graceStartedAt) return true; // account disappeared while evaluating

  if (!mfaGraceExpired(graceStartedAt, now, graceDays)) return true;

  if (shouldAuditExpiryBlock(user.userId, now.getTime())) {
    await writeMfaAudit(prisma, {
      tenantId: row.tenantId,
      actorId: user.userId,
      action: PRIVILEGED_MFA_AUDIT.graceExpiredBlocked,
      metadata: {
        mode,
        graceDays,
        graceStartedAt: graceStartedAt.toISOString(),
        graceExpiredAt: new Date(graceStartedAt.getTime() + graceDays * 86_400_000).toISOString(),
        path: rawPath,
        outcome: "BLOCKED_MFA_SETUP_REQUIRED",
      },
    });
  }

  throw new UnauthorizedException({ ...MFA_SETUP_REQUIRED_PAYLOAD });
}

/**
 * Legacy guard kept for back-compat and direct callers. Global enforcement moved to
 * PrivilegedMfaInterceptor: an APP_GUARD runs before route-level JwtAuthGuard, so `req.user` is
 * still undefined when it executes and the check silently passes.
 */
@Injectable()
export class PrivilegedMfaGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    return checkPrivilegedMfa(context.switchToHttp().getRequest<PrivilegedMfaRequest>(), this.prisma);
  }
}
