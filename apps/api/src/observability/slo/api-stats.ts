import { requestStats } from "@kiorex/engines";

/**
 * E50: process-local request statistics (count, 5xx, 4xx, latency samples) per route class, per minute, kept for one hour. It measures what THIS process saw since
 * it started; it is NOT fleet-wide availability (that needs the load balancer or a synthetic monitor). Same pattern as Kiorly Lab ADR-085.
 * The bucketing and route classes are the shared engines-package requestStats (no repeated engine code); this wrapper keeps the Clinic's interface.
 */
export type Bucket = requestStats.Bucket;

export class ApiStats {
  private inner = new requestStats.ApiStats();

  static routeClass(method: string, path: string): string {
    return requestStats.ApiStats.routeClass(method, path);
  }
  get startedAt(): number { return this.inner.startedAt; }
  record(method: string, path: string, status: number, ms: number, now = Date.now()): void { this.inner.record(method, path, status, ms, now); }
  /** Request counts for routes matching `match` in the last `windowMin` minutes. `good` = not answered with a 5xx. */
  availabilityCounts(match: (k: string) => boolean, windowMin: number, now = Date.now()): { good: number; total: number } {
    return requestStats.availabilityCounts(this.inner, windowMin, now, match);
  }
  /** Share of retained latency samples at or under `thresholdMs` (sampled: the first 500 requests of a route per minute). */
  latencyCounts(match: (k: string) => boolean, thresholdMs: number, windowMin: number, now = Date.now()): { good: number; total: number } {
    return this.inner.latencyCounts(match, thresholdMs, windowMin, now);
  }
  routeCount(): number { return this.inner.routeKeys().length; }
  reset(): void { this.inner = new requestStats.ApiStats(); }
}
export const apiStats = new ApiStats();
