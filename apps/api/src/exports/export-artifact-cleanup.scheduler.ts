import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ExportArtifactCleanupService } from "./export-artifact-cleanup.service";

const HOUR_MS = 60 * 60 * 1000;

/**
 * S22 EX-09 — hourly sweep of expired READY export artifacts (SC-05 tenant/patient exports and admin
 * org backups). Inert in tests (NODE_ENV === "test"), like the licence-expiry scheduler; the first sweep
 * runs shortly after boot so artifacts that expired while the process was down are reclaimed promptly.
 */
@Injectable()
export class ExportArtifactCleanupScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(ExportArtifactCleanupScheduler.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private startupTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly cleanup: ExportArtifactCleanupService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    this.timer = setInterval(() => void this.runSafe(), HOUR_MS);
    this.timer.unref?.();
    this.startupTimer = setTimeout(() => void this.runSafe(), 60_000);
    this.startupTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.startupTimer) clearTimeout(this.startupTimer);
    this.timer = null;
    this.startupTimer = null;
  }

  async runSafe(): Promise<void> {
    try {
      const result = await this.cleanup.run();
      if (result.failed > 0 || result.skipped > 0 || result.auditFailures > 0) {
        this.log.warn(
          `EX-09 export artifact cleanup finished with issues: cleaned=${result.cleaned} failed=${result.failed} ` +
            `skipped=${result.skipped} auditFailures=${result.auditFailures}`,
        );
      }
    } catch (e) {
      this.log.warn(e instanceof Error ? e.message : String(e));
    }
  }
}
