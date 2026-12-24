/**
 * F-03 (V20.2 s05): long-outage resilience for hub-bound outbox events. Pure helpers plus a small in-process breaker and counters; no I/O.
 *
 * Before: 8 attempts with backoff min(300 s, 2^n s) marked an event DEAD after about 4 minutes of downstream outage.
 * Now: a retryable failure keeps the event FAILED until it is older than a documented horizon (default 72 h). After OUTBOX_DISPATCH_MAX_ATTEMPTS fast
 * attempts the event is "parked" (still FAILED, slower jittered cadence, reported separately). Only a non-retryable failure or the horizon makes it DEAD.
 *
 * Environment (all optional, bounded):
 *   OUTBOX_DEAD_AFTER_MS         horizon before DEAD, default 72 h, clamped to 5 min .. 30 days
 *   OUTBOX_BACKOFF_CAP_MS        cap of the fast-phase backoff, default 300 s
 *   OUTBOX_PARKED_RETRY_MS       parked-phase base cadence, default 600 s
 *   OUTBOX_RECOVERY_CONCURRENCY  aggregate keys delivered in parallel (events of one key are always sequential), default 4, 1..16
 *   OUTBOX_BREAKER_THRESHOLD     consecutive retryable failures per target before the breaker opens, default 5
 *   OUTBOX_BREAKER_COOLDOWN_MS   how long the breaker stays open before ONE probe is allowed, default 30 s
 */
import { OUTBOX_DISPATCH_MAX_ATTEMPTS } from "./outbox-event-types";

export type OutboxResilienceConfig = {
  deadAfterMs: number;
  backoffCapMs: number;
  parkedRetryMs: number;
  concurrency: number;
  breakerThreshold: number;
  breakerCooldownMs: number;
  maxFastAttempts: number;
};

const num = (v: string | undefined, d: number, min: number, max: number): number => {
  const n = Number(v);
  return Number.isFinite(n) && v?.trim() ? Math.min(max, Math.max(min, Math.floor(n))) : d;
};

export const OUTBOX_DEFAULT_DEAD_AFTER_MS = 72 * 60 * 60 * 1000;

export function outboxResilienceConfig(env: NodeJS.ProcessEnv = process.env): OutboxResilienceConfig {
  return {
    deadAfterMs: num(env.OUTBOX_DEAD_AFTER_MS, OUTBOX_DEFAULT_DEAD_AFTER_MS, 5 * 60_000, 30 * 24 * 3_600_000),
    backoffCapMs: num(env.OUTBOX_BACKOFF_CAP_MS, 300_000, 1_000, 3_600_000),
    parkedRetryMs: num(env.OUTBOX_PARKED_RETRY_MS, 600_000, 1_000, 3_600_000),
    concurrency: num(env.OUTBOX_RECOVERY_CONCURRENCY, 4, 1, 16),
    breakerThreshold: num(env.OUTBOX_BREAKER_THRESHOLD, 5, 1, 1000),
    breakerCooldownMs: num(env.OUTBOX_BREAKER_COOLDOWN_MS, 30_000, 100, 3_600_000),
    maxFastAttempts: OUTBOX_DISPATCH_MAX_ATTEMPTS,
  };
}

/** Equal jitter: half fixed, half random, so a delay is never 0 and a herd of events spreads over [base/2, base]. `random` returns [0,1). */
export function outboxRetryDelayMs(attempts: number, cfg: OutboxResilienceConfig, random: () => number = Math.random): number {
  const parked = attempts >= cfg.maxFastAttempts;
  const base = parked ? cfg.parkedRetryMs : Math.min(cfg.backoffCapMs, 1_000 * 2 ** Math.max(0, attempts));
  return Math.floor(base / 2 + random() * (base / 2));
}

export function outboxIsParked(attempts: number, cfg: OutboxResilienceConfig): boolean {
  return attempts >= cfg.maxFastAttempts;
}

/** The horizon runs from the replay anchor when an operator replayed a DEAD row, else from creation. */
export function outboxPastHorizon(row: { createdAt: Date; horizonStartedAt?: Date | null }, nowMs: number, cfg: OutboxResilienceConfig): boolean {
  const anchor = (row.horizonStartedAt ?? row.createdAt).getTime();
  return nowMs - anchor >= cfg.deadAfterMs;
}

/** Aggregate key: events of one key (same tenant, aggregate and target) are delivered strictly oldest first. */
export function outboxOrderKey(r: { tenantId: string; aggregateType: string; aggregateId: string; target: string }): string {
  return JSON.stringify([r.tenantId, r.aggregateType, r.aggregateId, r.target]);
}

/** Per-target breaker. Open after N consecutive retryable failures; after the cooldown ONE probe is let through (half-open); success closes it. */
export class OutboxBreaker {
  private readonly state = new Map<string, { fails: number; openUntil: number; probing: boolean }>();
  constructor(private readonly cfg: OutboxResilienceConfig) {}

  /** true when a delivery to `target` may start now. Half-open lets exactly one probe through until its outcome is recorded. */
  allow(target: string, nowMs: number): boolean {
    const s = this.state.get(target);
    if (!s || s.fails < this.cfg.breakerThreshold) return true;
    if (nowMs < s.openUntil) return false;
    if (s.probing) return false;
    s.probing = true;
    return true;
  }

  /** a probe or delivery ended without an outcome (skipped): let the next one probe */
  release(target: string): void {
    const s = this.state.get(target);
    if (s) s.probing = false;
  }

  success(target: string): void {
    this.state.delete(target);
  }

  /** returns true only when this failure moved the breaker from closed to open (re-opens after a failed probe are not reported again) */
  failure(target: string, nowMs: number): boolean {
    const s = this.state.get(target) ?? { fails: 0, openUntil: 0, probing: false };
    s.fails += 1;
    s.probing = false;
    const opened = s.fails === this.cfg.breakerThreshold;
    if (s.fails >= this.cfg.breakerThreshold) s.openUntil = nowMs + this.cfg.breakerCooldownMs;
    this.state.set(target, s);
    return opened;
  }

  isOpen(target: string, nowMs: number): boolean {
    const s = this.state.get(target);
    return Boolean(s && s.fails >= this.cfg.breakerThreshold && (nowMs < s.openUntil || s.probing));
  }

  openTargets(): string[] {
    return [...this.state.entries()].filter(([, s]) => s.fails >= this.cfg.breakerThreshold).map(([t]) => t);
  }
}

/** Process-local counters for dashboards and tests; the durable truth is the table (see AdminOutboxService.summary and the dead-letter report). */
export const outboxMetrics = {
  sent: 0,
  retried: 0,
  parked: 0,
  dead: 0,
  breakerOpened: 0,
  skippedByBreaker: 0,
  skippedByOrder: 0,
  reset(): void {
    this.sent = this.retried = this.parked = this.dead = this.breakerOpened = this.skippedByBreaker = this.skippedByOrder = 0;
  },
  snapshot() {
    const { sent, retried, parked, dead, breakerOpened, skippedByBreaker, skippedByOrder } = this;
    return { sent, retried, parked, dead, breakerOpened, skippedByBreaker, skippedByOrder };
  },
};

/** Bounded-concurrency map: at most `limit` workers, tasks started in input order. */
export async function runBounded<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker));
}
