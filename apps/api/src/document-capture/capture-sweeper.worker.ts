import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { DocumentCaptureService } from "./document-capture.service";

const TICK_MS = 15 * 60 * 1000;

/** Lifecycle sweep: abandoned open uploads and captures past their retention date. Same scheduler guard as the storage worker (off in tests and when schedulers are disabled). */
@Injectable()
export class CaptureSweeperWorker implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(CaptureSweeperWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  constructor(private readonly svc: DocumentCaptureService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === "test" || process.env.KIORLY_DISABLE_SCHEDULERS === "1") return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const r = await this.svc.sweep();
      if (r.expired || r.retained) this.log.log(`capture sweep expired=${r.expired} retention=${r.retained}`);
    } catch (e) {
      this.log.warn(`capture_sweep_tick ${e instanceof Error ? e.message : "error"}`);
    } finally {
      this.running = false;
    }
  }
}
