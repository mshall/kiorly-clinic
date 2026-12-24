import { HttpException, HttpStatus, Logger } from "@nestjs/common";
import { PgRateLimiter } from "../common/pg-rate-limit";
import { consumeRateLimit } from "../common/rate-limit";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * E12 export budgets (W340). A FHIR bundle is one whole patient record, so the export is rate limited per user and per organisation with the shared
 * Postgres limiter (`PgRateLimiter`, one budget across API instances; falls back to the per-instance window when the table is unavailable).
 * The numbers are generous for clinical use (a clinician exporting patient after patient) and tight for bulk scraping.
 */
export const FHIR_EXPORT_LIMITS = {
  user: { limit: 30, windowMs: 60_000 },
  tenant: { limit: 300, windowMs: 3_600_000 },
} as const;

type Budget = { limit: number; windowMs: number };

export class FhirExportThrottle {
  private readonly log = new Logger("fhir-export-throttle");
  private readonly shared?: PgRateLimiter;
  constructor(prisma?: Pick<PrismaService, "$queryRawUnsafe" | "$executeRawUnsafe">) {
    if (prisma) this.shared = new PgRateLimiter(prisma as never);
  }

  private async hit(key: string, b: Budget): Promise<{ ok: boolean; retryAfterSec: number }> {
    if (this.shared) {
      try {
        return await this.shared.hit(key, b.limit, b.windowMs);
      } catch (e) {
        this.log.warn(`shared limiter unavailable, using the per-instance window: ${(e as Error).message}`);
      }
    }
    const r = consumeRateLimit(key, b.limit, b.windowMs);
    return r.ok ? { ok: true, retryAfterSec: 0 } : { ok: false, retryAfterSec: r.retryAfterSec };
  }

  /** Throws 429 (with retryAfterSec) when the user or the organisation is over budget. Called only after the permission checks passed. */
  async admit(tenantId: string, userId: string): Promise<void> {
    for (const [key, b] of [[`fhir:user:${tenantId}:${userId}`, FHIR_EXPORT_LIMITS.user], [`fhir:tenant:${tenantId}`, FHIR_EXPORT_LIMITS.tenant]] as [string, Budget][]) {
      const r = await this.hit(key, b);
      if (!r.ok) throw new HttpException({ message: "Too many FHIR exports; try again later", code: "RATE_LIMITED", retryAfterSec: r.retryAfterSec }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
