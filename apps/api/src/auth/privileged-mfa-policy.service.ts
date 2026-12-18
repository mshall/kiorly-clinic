import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  isProductionLikeDeploy,
  privilegedMfaDisableAttemptInProduction,
  privilegedMfaExplicitOffInProduction,
  privilegedMfaGraceDays,
  privilegedMfaMode,
  privilegedMfaSmokeEmails,
} from "./privileged-mfa-enforcement";

/**
 * Startup observability for the SC-04 rollout switches. Reads the environment once at boot and
 * never mutates it:
 *  - legacy `PRIVILEGED_MFA_ENFORCE=false` in production-like: IGNORED (enforcement stays on) and
 *    audited as `PRIVILEGED_MFA_DISABLE_IGNORED`.
 *  - explicit `PRIVILEGED_MFA_ENFORCE=off` in production-like (founder-only): honoured, warned and
 *    audited as `PRIVILEGED_MFA_DISABLED_EXPLICIT`.
 */
@Injectable()
export class PrivilegedMfaPolicyService implements OnModuleInit {
  private readonly log = new Logger(PrivilegedMfaPolicyService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    const mode = privilegedMfaMode();
    if (privilegedMfaDisableAttemptInProduction()) {
      this.log.warn(
        "PRIVILEGED_MFA_ENFORCE=false (legacy boolean) is ignored in production-like deploys; privileged MFA remains required (mode=on). Use the explicit founder-only `off` token if enforcement must be disabled. Writing audit record.",
      );
      await this.writeStartupAudit("PRIVILEGED_MFA_DISABLE_IGNORED", {
        env: isProductionLikeDeploy() ? "production" : "non-production",
        deployTarget: process.env.KIORLY_DEPLOY_TARGET ?? null,
        mode,
        note: "PRIVILEGED_MFA_ENFORCE=false was set but MFA enforcement remains active; only explicit `off` disables it",
      });
      return;
    }

    if (privilegedMfaExplicitOffInProduction()) {
      this.log.warn(
        "PRIVILEGED_MFA_ENFORCE=off — privileged MFA enforcement is DISABLED in a production-like deploy by an explicit founder-only switch. Per-account enrollment grace, smoke allowlist and MFA_SETUP_REQUIRED checks are inactive. Writing audit record.",
      );
      await this.writeStartupAudit("PRIVILEGED_MFA_DISABLED_EXPLICIT", {
        env: "production",
        deployTarget: process.env.KIORLY_DEPLOY_TARGET ?? null,
        mode,
        note: "PRIVILEGED_MFA_ENFORCE=off was set explicitly (founder-only decision); privileged MFA enforcement is inactive",
      });
      return;
    }

    this.log.log(
      `Privileged MFA policy mode=${mode} graceDays=${privilegedMfaGraceDays()} smokeAllowlistEntries=${privilegedMfaSmokeEmails().length} productionLike=${isProductionLikeDeploy()}`,
    );
  }

  private async writeStartupAudit(action: string, metadata: Record<string, unknown>): Promise<void> {
    try {
      const tenant = await this.prisma.tenant.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
      if (!tenant) return;
      await this.prisma.auditLog.create({
        data: {
          tenantId: tenant.id,
          clinicId: null,
          actorId: null,
          action,
          resource: "platform.security",
          metadata: metadata as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      this.log.error(`Failed to audit privileged MFA policy: ${err instanceof Error ? err.message : err}`);
    }
  }
}
