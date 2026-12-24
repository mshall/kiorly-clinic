import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { OutboxDeliveryService } from "./outbox-delivery.service";
import {
  HELD_UNTIL_MARKETPLACE_CONFIGURED_PREFIX,
  heldUntilMarketplaceConfigured,
  isDispatchableOutboxTarget,
  marketplaceOutboxConfigured,
  OUTBOX_STATUS,
} from "./outbox-event-types";
import {
  OutboxBreaker,
  outboxIsParked,
  outboxMetrics,
  outboxOrderKey,
  outboxPastHorizon,
  outboxResilienceConfig,
  outboxRetryDelayMs,
  runBounded,
  type OutboxResilienceConfig,
} from "./outbox-resilience";
import { notifyOnCall } from "../observability/notify-on-call";
import { outboxPendingLagExceedsAlert } from "./outbox-lag";
import { shareStillConsented } from "../compliance/consent-share-guard.service";

const BATCH_SIZE = 50;
const OUTBOX_CLAIM_LEASE_MS = 120_000;

/** Rows that wait while the Kiorly target is not configured (G-XP-03): excluded from the scan and the lag alert, so they never take batch slots. */
function heldWhere(): Record<string, unknown> {
  return marketplaceOutboxConfigured() ? {} : { NOT: { target: "KIORLY", type: { startsWith: HELD_UNTIL_MARKETPLACE_CONFIGURED_PREFIX } } };
}

export type DeadLetterFilter = { tenantId?: string; types?: string[]; from?: Date; to?: Date };
export type DeadLetterReport = { total: number; groups: Array<{ type: string; target: string; count: number; oldestCreatedAt: string; newestCreatedAt: string }> };

@Injectable()
export class OutboxDispatcherService {
  private readonly log = new Logger(OutboxDispatcherService.name);
  lagAlertActive = false;
  parkedAlertActive = false;
  private deadSinceAlert = 0;
  /** Test seams (fake clock, deterministic jitter). Production uses the system clock and Math.random. */
  clock: () => number = () => Date.now();
  random: () => number = () => Math.random();
  readonly cfg: OutboxResilienceConfig = outboxResilienceConfig();
  readonly breaker = new OutboxBreaker(this.cfg);

  constructor(
    private readonly prisma: PrismaService,
    private readonly delivery: OutboxDeliveryService,
  ) {}

  async processBatch(limit = BATCH_SIZE): Promise<{ processed: number; sent: number; failed: number }> {
    const now = new Date(this.clock());
    const rows = await this.prisma.outboxEvent.findMany({
      where: {
        status: { in: [OUTBOX_STATUS.PENDING, OUTBOX_STATUS.FAILED] },
        nextAttemptAt: { lte: now },
        OR: [{ target: "KIORLY" }, { target: { startsWith: "TENANT_WEBHOOK:" } }],
        ...heldWhere(),
      },
      orderBy: [{ aggregateType: "asc" }, { aggregateId: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      take: limit,
    });

    // F-03: group by aggregate key (oldest first). Keys run in parallel up to OUTBOX_RECOVERY_CONCURRENCY; the events of one key are strictly sequential,
    // and a key stops at its first failure so a later event never overtakes an earlier one.
    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      if (!isDispatchableOutboxTarget(row.target)) continue;
      const k = outboxOrderKey(row);
      const g = groups.get(k);
      if (g) g.push(row);
      else groups.set(k, [row]);
    }
    for (const g of groups.values()) g.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1));

    let sent = 0;
    let failed = 0;
    await runBounded([...groups.values()], this.cfg.concurrency, async (group) => {
      const head = group[0];
      if (!(await this.isKeyHead(head))) {
        outboxMetrics.skippedByOrder += 1; // an older event of this key is still waiting (backoff, lease or parked): the whole key waits
        return;
      }
      for (const row of group) {
        if (!this.breaker.allow(row.target, this.clock())) {
          outboxMetrics.skippedByBreaker += 1; // downstream is known down: leave the row untouched, no attempt consumed
          return;
        }
        let result: "sent" | "failed" | "skipped" = "skipped";
        try {
          result = await this.deliverOne(row);
        } finally {
          if (result === "skipped") this.breaker.release(row.target); // no outcome recorded (claim lost, held, consent-cancelled or thrown): free the half-open probe
        }
        if (result === "sent") sent += 1;
        else {
          if (result === "failed") failed += 1;
          return;
        }
      }
    });

    await this.evaluateLagAlert();
    await this.evaluateParkedAlert();
    if (this.deadSinceAlert > 0) {
      // one alert per batch, not one per event (a horizon sweep can kill many rows at once)
      notifyOnCall("OUTBOX_PENDING_LAG", { kind: "dead", dead: this.deadSinceAlert, message: "Outbox events moved to DEAD (non-retryable or retry horizon reached)" });
      this.deadSinceAlert = 0;
    }
    return { processed: rows.length, sent, failed };
  }

  /** True when `row` is the oldest unsent (PENDING or FAILED) event of its aggregate key. DEAD, SENT and CANCELLED rows never block. */
  private async isKeyHead(row: { id: string; tenantId: string; aggregateType: string; aggregateId: string; target: string }): Promise<boolean> {
    const head = await this.prisma.outboxEvent.findFirst({
      where: {
        tenantId: row.tenantId,
        aggregateType: row.aggregateType,
        aggregateId: row.aggregateId,
        target: row.target,
        status: { in: [OUTBOX_STATUS.PENDING, OUTBOX_STATUS.FAILED] },
        ...heldWhere(),
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    return !head || head.id === row.id;
  }

  /** Dead-letter report (read only): DEAD rows grouped by type and target, with age bounds. Counts only, no payloads. */
  async deadLetterReport(filter: DeadLetterFilter = {}): Promise<DeadLetterReport> {
    const where = this.deadWhere(filter);
    // tenant-scope: system operator dead-letter report; tenantId is an optional filter, counts only, no payloads
    const rows = await this.prisma.outboxEvent.findMany({ where, select: { type: true, target: true, createdAt: true, attempts: true }, orderBy: { createdAt: "asc" }, take: 100_000 });
    const byKey = new Map<string, { type: string; target: string; count: number; oldest: Date; newest: Date }>();
    for (const r of rows) {
      const k = `${r.type}|${r.target.startsWith("TENANT_WEBHOOK:") ? "TENANT_WEBHOOK" : r.target}`;
      const e = byKey.get(k);
      if (e) { e.count += 1; if (r.createdAt > e.newest) e.newest = r.createdAt; }
      else byKey.set(k, { type: r.type, target: r.target.startsWith("TENANT_WEBHOOK:") ? "TENANT_WEBHOOK" : r.target, count: 1, oldest: r.createdAt, newest: r.createdAt });
    }
    return {
      total: rows.length,
      groups: [...byKey.values()].map((g) => ({ type: g.type, target: g.target, count: g.count, oldestCreatedAt: g.oldest.toISOString(), newestCreatedAt: g.newest.toISOString() })),
    };
  }

  /**
   * Replay DEAD rows (bulk, bounded by `limit`, default 500). Rows go back to PENDING with a fresh retry horizon; delivery is NOT done inline: the scheduler
   * sends them in per-key order with bounded concurrency behind the breaker. Receivers dedupe on X-Kiorly-Event-Id (the row id), so a replay of an event
   * that did arrive is safe. Consent-cancelled rows are not DEAD and are never replayed; held identity events stay held.
   */
  async replayDead(filter: DeadLetterFilter & { limit?: number; dryRun?: boolean } = {}): Promise<{ matched: number; replayed: number; dryRun: boolean }> {
    const limit = Math.min(Math.max(1, filter.limit ?? 500), 5_000);
    // tenant-scope: system operator replay selection; tenantId is an optional filter, the command is an operator tool, not a request path
    const rows = await this.prisma.outboxEvent.findMany({ where: this.deadWhere(filter), orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: limit, select: { id: true } });
    if (filter.dryRun) return { matched: rows.length, replayed: 0, dryRun: true };
    if (rows.length === 0) return { matched: 0, replayed: 0, dryRun: false };
    const now = new Date(this.clock());
    // tenant-scope: system operator replay; rows were selected by deadWhere(filter) (optional tenant filter) and are matched by id
    const res = await this.prisma.outboxEvent.updateMany({
      where: { id: { in: rows.map((r) => r.id) }, status: OUTBOX_STATUS.DEAD },
      data: { status: OUTBOX_STATUS.PENDING, attempts: 0, nextAttemptAt: now, horizonStartedAt: now },
    });
    return { matched: rows.length, replayed: res.count, dryRun: false };
  }

  private deadWhere(filter: DeadLetterFilter): Record<string, unknown> {
    return {
      status: OUTBOX_STATUS.DEAD,
      ...(filter.tenantId ? { tenantId: filter.tenantId } : {}),
      ...(filter.types?.length ? { type: { in: filter.types } } : {}),
      ...(filter.from || filter.to ? { createdAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lte: filter.to } : {}) } } : {}),
      ...heldWhere(),
    };
  }

  async retryEvent(eventId: string): Promise<{ ok: boolean }> {
    const row = await this.prisma.outboxEvent.findUnique({ where: { id: eventId } });
    if (!row) return { ok: false };
    // G-P0-02: a share cancelled because consent was revoked is terminal; replay would send revoked data
    if (row.status === OUTBOX_STATUS.CANCELLED) return { ok: false };
    // G-XP-03: a held identity event stays PENDING until the Kiorly target is configured (a manual retry must not mark it SENT unsent)
    if (heldUntilMarketplaceConfigured(row) && !marketplaceOutboxConfigured()) return { ok: false };
    await this.prisma.outboxEvent.update({
      where: { id: eventId },
      data: {
        status: OUTBOX_STATUS.PENDING,
        nextAttemptAt: new Date(this.clock()),
        ...(row.status === OUTBOX_STATUS.DEAD ? { attempts: 0, horizonStartedAt: new Date(this.clock()) } : {}),
      },
    });
    const fresh = await this.prisma.outboxEvent.findUniqueOrThrow({ where: { id: eventId } });
    await this.deliverOne(fresh);
    return { ok: true };
  }

  async oldestPendingCreatedAt(): Promise<Date | null> {
    const row = await this.prisma.outboxEvent.findFirst({
      // only rows the dispatcher would actually send: INTERNAL topics (front desk, billing) are never dispatched, so they are never "lag"
      where: { status: OUTBOX_STATUS.PENDING, OR: [{ target: "KIORLY" }, { target: { startsWith: "TENANT_WEBHOOK:" } }], ...heldWhere() },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    });
    return row?.createdAt ?? null;
  }

  private async deliverOne(row: {
    id: string;
    tenantId: string;
    type: string;
    aggregateType: string;
    aggregateId: string;
    target: string;
    createdAt: Date;
    payload: unknown;
    attempts: number;
    status: string;
    horizonStartedAt?: Date | null;
  }): Promise<"sent" | "failed" | "skipped"> {
    // E39-G1: the claim used to set PENDING on a PENDING row, so every parallel dispatcher "won" it and delivered the same event (up to 4x in the test). It is now a
    // lease: only the dispatcher that moves a due nextAttemptAt forward wins; a crash simply lets the lease expire and the event is retried. No new status value.
    // OUTBOX_CLAIM_LEASE=off restores the old behaviour.
    if (heldUntilMarketplaceConfigured(row) && !marketplaceOutboxConfigured()) return "skipped"; // G-XP-03: waits, untouched
    const leaseOff = (process.env.OUTBOX_CLAIM_LEASE ?? "").trim().toLowerCase() === "off";
    const claim = await this.prisma.outboxEvent.updateMany({
      where: {
        id: row.id,
        status: { in: [OUTBOX_STATUS.PENDING, OUTBOX_STATUS.FAILED] },
        ...(leaseOff ? {} : { nextAttemptAt: { lte: new Date(this.clock()) } }),
      },
      data: leaseOff ? { status: OUTBOX_STATUS.PENDING } : { status: OUTBOX_STATUS.PENDING, nextAttemptAt: new Date(this.clock() + OUTBOX_CLAIM_LEASE_MS) },
    });
    if (claim.count === 0) return "skipped";

    // G-P0-02 guard 2: a governed share is sent only while the patient's grant for its scope is still active (revocation is immediate)
    if (!(await shareStillConsented(this.prisma, row))) {
      await this.prisma.outboxEvent.update({ where: { id: row.id }, data: { status: OUTBOX_STATUS.CANCELLED } });
      this.log.log(`Outbox CANCELLED ${row.id} ${row.type}: consent no longer active`);
      return "skipped";
    }

    const result = await this.delivery.deliver(row);
    if (result.ok) {
      await this.prisma.outboxEvent.update({
        where: { id: row.id },
        data: { status: OUTBOX_STATUS.SENT, sentAt: new Date(this.clock()), attempts: row.attempts + 1 },
      });
      this.breaker.success(row.target);
      outboxMetrics.sent += 1;
      return "sent";
    }

    // F-03: DEAD only for a non-retryable failure or once the event is older than the horizon (default 72 h). Before that a retryable failure stays FAILED:
    // fast jittered backoff for the first attempts, then "parked" (slower cadence). A retryable failure also feeds the per-target breaker.
    const nowMs = this.clock();
    const attempts = row.attempts + 1;
    const dead = !result.retryable || outboxPastHorizon(row, nowMs, this.cfg);
    if (result.retryable && this.breaker.failure(row.target, nowMs)) {
      outboxMetrics.breakerOpened += 1;
      this.log.error(`Outbox breaker open for ${row.target.startsWith("TENANT_WEBHOOK:") ? "TENANT_WEBHOOK" : row.target}: downstream failing, retries paused`);
    }
    await this.prisma.outboxEvent.update({
      where: { id: row.id },
      data: {
        status: dead ? OUTBOX_STATUS.DEAD : OUTBOX_STATUS.FAILED,
        attempts,
        nextAttemptAt: dead ? row.createdAt : new Date(nowMs + outboxRetryDelayMs(attempts, this.cfg, this.random)),
      },
    });
    if (dead) {
      outboxMetrics.dead += 1;
      this.log.warn(`Outbox DEAD ${row.id} ${row.type}: ${result.message}`);
      this.deadSinceAlert += 1;
    } else if (outboxIsParked(attempts, this.cfg) && !outboxIsParked(row.attempts, this.cfg)) {
      outboxMetrics.parked += 1;
    } else {
      outboxMetrics.retried += 1;
    }
    return "failed";
  }

  /** Alert hook: fires once when parked events appear (a downstream outage longer than the fast retry phase), clears when none are left. */
  private async evaluateParkedAlert(): Promise<void> {
    // tenant-scope: system outbox is a cross-tenant platform worker; parked-event alert counts all dispatchable rows
    const parked = await this.prisma.outboxEvent.count({
      where: { status: OUTBOX_STATUS.FAILED, attempts: { gte: this.cfg.maxFastAttempts }, OR: [{ target: "KIORLY" }, { target: { startsWith: "TENANT_WEBHOOK:" } }] },
    });
    if (parked > 0 && !this.parkedAlertActive) {
      this.log.error(`Outbox parked: ${parked} event(s) past the fast retry phase, still retrying until the horizon`);
      notifyOnCall("OUTBOX_PENDING_LAG", { kind: "parked", parked, message: "Outbox events parked: downstream outage longer than the fast retry phase" });
      this.parkedAlertActive = true;
    }
    if (parked === 0) this.parkedAlertActive = false;
  }

  private async evaluateLagAlert(): Promise<void> {
    const oldest = await this.oldestPendingCreatedAt();
    const lagging = outboxPendingLagExceedsAlert(oldest);
    if (lagging && !this.lagAlertActive) {
      this.log.error(`Outbox lag alert: oldest PENDING > 2 minutes (${oldest?.toISOString()})`);
      notifyOnCall("OUTBOX_PENDING_LAG", {
        oldestPendingAt: oldest?.toISOString(),
        message: "Outbox PENDING lag exceeded threshold",
      });
      this.lagAlertActive = true;
    }
    if (!lagging) this.lagAlertActive = false;
  }
}