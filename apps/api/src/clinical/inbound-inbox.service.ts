import { HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { inboxRunner } from "@kiorly/engines";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaService } from "../prisma/prisma.service";
import { InboundDeadLetterService, releaseClaimsOnFailure, safeErrorText } from "./inbound-dead-letter.service";

/**
 * G-P1-05: the Clinic's inbound event inbox on the shared @kiorly/engines InboxRunner (ADR-103 pattern), OFF by default (INBOUND_INBOX_RUNNER=true).
 *
 * The lab event handlers are idempotent by their own natural keys (report id + version, alert id + level, ...) and run their own transactions,
 * so the runner's `run` mode is used: durable dedupe per (consumer, eventId), retry with backoff, DEAD after the limit, and operator replay
 * through the registered consumer. A handler that claimed its natural-key row and then failed releases that claim, so the retry re-applies
 * the event instead of being answered "duplicate" (the loss E46 was built against).
 * Responses to the sender: applied/duplicate as today; a transient failure answers 503 (the sender retries); a dead-lettered event answers 200
 * { deadLettered: true } (the sender stops; an operator replays here). A 4xx rejection is passed through and recorded nowhere.
 * Replay: organisation administrators only, scoped to the caller's organisation, audited before and after.
 */
export const LAB_EVENTS_CONSUMER = "lab-events";
export const inboxRunnerEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => env.INBOUND_INBOX_RUNNER === "true";

type Rec = inboxRunner.InboxRecord;
const toRec = (r: { tenantId: string; consumer: string; eventId: string; eventType: string; state: string; attempts: number; nextAttemptAt: Date; lastError: string | null; payload: unknown }): Rec => ({
  orgId: r.tenantId, consumer: r.consumer, eventId: r.eventId, eventType: r.eventType, state: r.state as Rec["state"], attempts: r.attempts, nextAttemptAt: r.nextAttemptAt, lastError: r.lastError, payload: r.payload,
});

/** The engine's InboxStore port over `InboundInboxRecord`. */
export class PrismaInboundInboxStore implements inboxRunner.InboxStore<Prisma.TransactionClient> {
  constructor(private readonly prisma: PrismaService) {}

  async find(_orgId: string, consumer: string, eventId: string): Promise<Rec | null> {
    const r = await this.prisma.inboundInboxRecord.findUnique({ where: { consumer_eventId: { consumer, eventId } } });
    return r ? toRec(r) : null;
  }

  async save(rec: Rec): Promise<void> {
    const payload = rec.state === "PROCESSED" ? Prisma.DbNull : ((rec.payload ?? null) as Prisma.InputJsonValue);
    const data = { state: rec.state, attempts: rec.attempts, nextAttemptAt: rec.nextAttemptAt, lastError: rec.lastError?.slice(0, 500) ?? null, payload };
    await this.prisma.inboundInboxRecord.upsert({
      where: { consumer_eventId: { consumer: rec.consumer, eventId: rec.eventId } },
      create: { tenantId: rec.orgId, consumer: rec.consumer, eventId: rec.eventId, eventType: rec.eventType, ...data },
      update: data,
    });
  }

  async applyOnce(e: inboxRunner.InboxEventIn, prev: Rec | null, attempts: number, handler: (tx: Prisma.TransactionClient) => Promise<unknown>) {
    return this.prisma.$transaction(async (tx) => {
      if (prev) {
        const moved = await tx.inboundInboxRecord.updateMany({ where: { consumer: e.consumer, eventId: e.eventId, state: "FAILED", attempts: prev.attempts }, data: { state: "PROCESSED", attempts, lastError: null, payload: Prisma.DbNull } });
        if (moved.count !== 1) return { status: "DUPLICATE" as const };
      } else {
        await tx.inboundInboxRecord.create({ data: { tenantId: e.orgId, consumer: e.consumer, eventId: e.eventId, eventType: e.eventType, state: "PROCESSED", attempts } });
      }
      return { status: "APPLIED" as const, result: await handler(tx) };
    });
  }

  async resetDead(orgId: string, consumer: string, eventIds: string[]): Promise<number> {
    const r = await this.prisma.inboundInboxRecord.updateMany({ where: { tenantId: orgId, consumer, eventId: { in: eventIds }, state: "DEAD" }, data: { state: "FAILED", attempts: 0, nextAttemptAt: new Date() } });
    return r.count;
  }

  isDuplicateError(err: unknown): boolean {
    return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
  }
}

/** A stable event id: the sender's eventId when present, otherwise type + a hash of the data (the same redelivery hashes the same). */
export function inboundEventId(body: { type: string; eventId?: string; data: Record<string, unknown> }): string {
  if (typeof body.eventId === "string" && body.eventId.trim()) return body.eventId.trim().slice(0, 200);
  return `${body.type}:${createHash("sha256").update(JSON.stringify(body.data ?? {})).digest("hex").slice(0, 32)}`;
}

@Injectable()
export class InboundInboxService {
  private readonly log = new Logger(InboundInboxService.name);
  readonly runner: inboxRunner.InboxRunner<Prisma.TransactionClient>;

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {
    const maxAttempts = Math.max(1, Number(process.env.INBOUND_INBOX_MAX_ATTEMPTS ?? 5) || 5);
    this.runner = new inboxRunner.InboxRunner(new PrismaInboundInboxStore(prisma), {
      retry: { maxAttempts, baseMs: 1_000, capMs: 300_000, random: Math.random },
      // a 4xx answer is the sender's problem (unknown order, invalid payload): passed through, never retried here
      permanent: (err) => err instanceof HttpException && err.getStatus() < 500,
      onDead: async (e, info) => {
        await this.audit.recordEvent({ tenantId: e.orgId, actorId: null, clinicId: null, action: "INBOUND_EVENT_DEAD_LETTERED", resource: "InboundInboxRecord", resourceId: e.eventId, metadata: { consumer: e.consumer, eventType: e.eventType, attempts: info.attempts } }).catch(() => undefined);
      },
    });
  }

  /** Register how a dead-lettered event of `consumer` is re-applied by an operator replay. */
  register(consumer: string, effect: (orgId: string, payload: unknown) => Promise<unknown>) { this.runner.register(consumer, effect); }

  /**
   * One delivery through the runner. `orgId` null (the order could not be placed) => the handler runs as before and answers its own 4xx.
   */
  async handle<T extends { applied: boolean; duplicate?: boolean; type: string }>(consumer: string, orgId: string | null, body: { type: string; eventId?: string; data: Record<string, unknown> }, effect: () => Promise<T>): Promise<T | { applied: false; deadLettered: true; type: string }> {
    if (!orgId) return effect();
    const r = await this.runner.run({ orgId, consumer, eventId: inboundEventId(body), eventType: body.type, payload: body }, () => releaseClaimsOnFailure(this.prisma, effect));
    if (r.outcome === "APPLIED") return r.value as T;
    if (r.outcome === "DUPLICATE_IGNORED") return (r.value as T | undefined) ?? ({ applied: false, duplicate: true, type: body.type } as T);
    if (r.outcome === "DEAD_LETTERED") return { applied: false, deadLettered: true, type: body.type };
    throw new ServiceUnavailableException({ message: "The event could not be applied now; it will be accepted on a later delivery", errorCode: "INBOUND_RETRY_SCHEDULED", retryAfterMs: r.retryAfterMs ?? 0 });
  }

  async list(user: JwtUser, dlq: InboundDeadLetterService, state?: string, limit = 50) {
    const tenantId = dlq.assertAdmin(user);
    const where = { tenantId, state: state && ["FAILED", "DEAD", "PROCESSED"].includes(state) ? state : { in: ["FAILED", "DEAD"] } };
    const items = await this.prisma.inboundInboxRecord.findMany({ where, orderBy: { updatedAt: "desc" }, take: Math.min(Math.max(limit, 1), 200), select: { id: true, consumer: true, eventId: true, eventType: true, state: true, attempts: true, lastError: true, nextAttemptAt: true, updatedAt: true } });
    return { items };
  }

  /** Scoped, audited replay of one DEAD (or FAILED) event of the caller's organisation through its registered consumer. */
  async replay(user: JwtUser, dlq: InboundDeadLetterService, id: string) {
    const tenantId = dlq.assertAdmin(user);
    const row = await this.prisma.inboundInboxRecord.findFirst({ where: { id, tenantId, state: { in: ["FAILED", "DEAD"] } } });
    if (!row) throw new NotFoundException("No failed inbound event with that id");
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "INBOUND_EVENT_REPLAY_REQUESTED", resource: "InboundInboxRecord", resourceId: row.id, metadata: { consumer: row.consumer, eventId: row.eventId, eventType: row.eventType, previousState: row.state, attempts: row.attempts } });
    if (row.state === "FAILED") await this.prisma.inboundInboxRecord.updateMany({ where: { id: row.id, tenantId, state: "FAILED" }, data: { state: "DEAD" } }); // replayAndApply resets DEAD rows only
    let result: { reset: number; results: Array<{ eventId: string; outcome: string }> };
    try {
      result = await this.runner.replayAndApply(tenantId, row.consumer, [row.eventId]);
    } catch (e) {
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "INBOUND_EVENT_REPLAY_FAILED", resource: "InboundInboxRecord", resourceId: row.id, metadata: { error: safeErrorText(e) } });
      throw e;
    }
    const outcome = result.results[0]?.outcome ?? "NOT_REPLAYED";
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: outcome === "APPLIED" ? "INBOUND_EVENT_REPLAYED" : "INBOUND_EVENT_REPLAY_FAILED", resource: "InboundInboxRecord", resourceId: row.id, metadata: { consumer: row.consumer, eventId: row.eventId, outcome } });
    this.log.log(`inbound replay ${row.consumer}/${row.eventId} by ${user.userId}: ${outcome}`);
    return { eventId: row.eventId, outcome };
  }
}
