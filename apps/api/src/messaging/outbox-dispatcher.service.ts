import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { OutboxDeliveryService } from "./outbox-delivery.service";
import {
  HELD_UNTIL_MARKETPLACE_CONFIGURED_PREFIX,
  heldUntilMarketplaceConfigured,
  isDispatchableOutboxTarget,
  marketplaceOutboxConfigured,
  OUTBOX_DISPATCH_MAX_ATTEMPTS,
  OUTBOX_STATUS,
} from "./outbox-event-types";
import { notifyOnCall } from "../observability/notify-on-call";
import { outboxPendingLagExceedsAlert } from "./outbox-lag";
import { shareStillConsented } from "../compliance/consent-share-guard.service";

const BATCH_SIZE = 50;
const OUTBOX_CLAIM_LEASE_MS = 120_000;

/** Rows that wait while the Kiorly target is not configured (G-XP-03): excluded from the scan and the lag alert, so they never take batch slots. */
function heldWhere(): Record<string, unknown> {
  return marketplaceOutboxConfigured() ? {} : { NOT: { target: "KIORLY", type: { startsWith: HELD_UNTIL_MARKETPLACE_CONFIGURED_PREFIX } } };
}

function backoffMs(attempts: number): number {
  return Math.min(300_000, 1_000 * 2 ** Math.max(0, attempts));
}

@Injectable()
export class OutboxDispatcherService {
  private readonly log = new Logger(OutboxDispatcherService.name);
  lagAlertActive = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly delivery: OutboxDeliveryService,
  ) {}

  async processBatch(limit = BATCH_SIZE): Promise<{ processed: number; sent: number; failed: number }> {
    const now = new Date();
    const rows = await this.prisma.outboxEvent.findMany({
      where: {
        status: { in: [OUTBOX_STATUS.PENDING, OUTBOX_STATUS.FAILED] },
        nextAttemptAt: { lte: now },
        OR: [{ target: "KIORLY" }, { target: { startsWith: "TENANT_WEBHOOK:" } }],
        ...heldWhere(),
      },
      orderBy: [{ aggregateType: "asc" }, { aggregateId: "asc" }, { createdAt: "asc" }],
      take: limit,
    });

    let sent = 0;
    let failed = 0;
    for (const row of rows) {
      if (!isDispatchableOutboxTarget(row.target)) continue;
      const result = await this.deliverOne(row);
      if (result === "sent") sent += 1;
      if (result === "failed") failed += 1;
    }

    await this.evaluateLagAlert();
    return { processed: rows.length, sent, failed };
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
        nextAttemptAt: new Date(),
        ...(row.status === OUTBOX_STATUS.DEAD ? { attempts: 0 } : {}),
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
        ...(leaseOff ? {} : { nextAttemptAt: { lte: new Date() } }),
      },
      data: leaseOff ? { status: OUTBOX_STATUS.PENDING } : { status: OUTBOX_STATUS.PENDING, nextAttemptAt: new Date(Date.now() + OUTBOX_CLAIM_LEASE_MS) },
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
        data: { status: OUTBOX_STATUS.SENT, sentAt: new Date(), attempts: row.attempts + 1 },
      });
      return "sent";
    }

    const attempts = row.attempts + 1;
    const dead = !result.retryable || attempts >= OUTBOX_DISPATCH_MAX_ATTEMPTS;
    await this.prisma.outboxEvent.update({
      where: { id: row.id },
      data: {
        status: dead ? OUTBOX_STATUS.DEAD : OUTBOX_STATUS.FAILED,
        attempts,
        nextAttemptAt: dead ? row.createdAt : new Date(Date.now() + backoffMs(attempts)),
      },
    });
    if (dead) {
      this.log.warn(`Outbox DEAD ${row.id} ${row.type}: ${result.message}`);
    }
    return "failed";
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