import { AsyncLocalStorage } from "node:async_hooks";
import { HttpException, Injectable, Logger, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { decideCapability } from "../auth/authorization-matrix";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaService } from "../prisma/prisma.service";

/**
 * E46 (Phase 0 engine integration): dead-letter state and org-scoped replay for the Clinic's inbound event flow.
 *
 * The inbound flow (`LabResultsService.handleInbound`, Kiorly lab events) dedupes with a claim row (`LabInboundEvent`, unique per
 * tenant + event key) written BEFORE the effect. If the effect then throws unexpectedly, the claim stays and a redelivery is answered
 * `duplicate: true`: the event is silently lost. This service records such a claimed-then-failed event as FAILED (and DEAD after
 * `MAX_ATTEMPTS`), keeps its envelope, and lets an organisation administrator replay it.
 *
 * Behaviour contract:
 *  - OFF by default (`INBOUND_DLQ_ENABLED` unset): `capture` is a pass-through, the endpoints answer 404, nothing is written. Responses to
 *    Kiorly are identical in both modes (the original error is always rethrown, a redelivery is still answered as a duplicate).
 *  - Client errors (4xx HttpException) are never captured: they are deterministic rejections, not lost work.
 *  - Replay is explicit, org-scoped (tenant from the caller's token), restricted to organisation administrators and audited.
 */
export const INBOUND_DLQ_MAX_ATTEMPTS = 5;
const MAX_ENVELOPE_BYTES = 256 * 1024;
const MAX_ERROR_CHARS = 500;

export type InboundState = "PROCESSED" | "FAILED" | "DEAD";
type Claim = { tenantId: string; eventKey: string };
type Ctx = { claims: Claim[]; priorAttempts: number };
const als = new AsyncLocalStorage<Ctx>();

export const inboundDlqEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => env.INBOUND_DLQ_ENABLED === "true";

/** Only unexpected failures are dead-letter candidates; a 4xx HttpException is a rejection of the event itself. */
export function isDeadLetterCandidate(err: unknown): boolean {
  if (err instanceof HttpException) return err.getStatus() >= 500;
  return true;
}

export function nextInboundState(attemptsAfter: number, max = INBOUND_DLQ_MAX_ATTEMPTS): InboundState {
  return attemptsAfter >= max ? "DEAD" : "FAILED";
}

/** Called by the existing dedupe: remember which claim rows this delivery created, so a later failure can be attached to them. */
export function noteInboundClaim(tenantId: string, eventKey: string): void {
  als.getStore()?.claims.push({ tenantId, eventKey });
}

export function safeErrorText(err: unknown): string {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  return raw.replace(/\s+/g, " ").slice(0, MAX_ERROR_CHARS); // message only, never the stack, never the payload
}

@Injectable()
export class InboundDeadLetterService {
  private readonly log = new Logger(InboundDeadLetterService.name);
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /** Wraps one inbound delivery. Off: calls `fn` untouched. On: failures after a claim are recorded; the original error is rethrown unchanged. */
  async capture<T>(envelope: unknown, fn: () => Promise<T>, priorAttempts = 0): Promise<T> {
    if (!inboundDlqEnabled() || als.getStore()) return fn(); // nested (a replay running the normal handler): the outer capture owns the claims and the attempt count
    const ctx: Ctx = { claims: [], priorAttempts };
    return als.run(ctx, async () => {
      try {
        return await fn();
      } catch (err) {
        if (isDeadLetterCandidate(err) && ctx.claims.length) await this.recordFailure(ctx, envelope, err).catch((e) => this.log.warn(`dead-letter write failed: ${safeErrorText(e)}`));
        throw err;
      }
    });
  }

  private async recordFailure(ctx: Ctx, envelope: unknown, err: unknown) {
    const json = JSON.stringify(envelope ?? null);
    const stored = json.length <= MAX_ENVELOPE_BYTES ? (JSON.parse(json) as Prisma.InputJsonValue) : ({ truncated: true, bytes: json.length } as Prisma.InputJsonValue);
    const attempts = ctx.priorAttempts + 1;
    for (const c of ctx.claims) {
      await this.prisma.labInboundEvent.updateMany({
        where: { tenantId: c.tenantId, eventKey: c.eventKey },
        data: { state: nextInboundState(attempts), attempts, lastError: safeErrorText(err), lastFailedAt: new Date(), envelope: stored },
      });
    }
  }

  assertAdmin(user: JwtUser): string {
    // D-53: `inbound_events.replay` row of the authoritative capability matrix.
    if (!user.tenantId || !decideCapability(user, "inbound_events.replay").allowed) throw new UnauthorizedException("Only organization administrators can manage inbound events");
    return user.tenantId;
  }

  async list(user: JwtUser, state?: string, limit = 50) {
    const tenantId = this.assertAdmin(user);
    const where: Prisma.LabInboundEventWhereInput = { tenantId, state: state && ["FAILED", "DEAD", "PROCESSED"].includes(state) ? state : { in: ["FAILED", "DEAD"] } };
    const rows = await this.prisma.labInboundEvent.findMany({ where, orderBy: { receivedAt: "desc" }, take: Math.min(Math.max(limit, 1), 200), select: { id: true, eventKey: true, type: true, state: true, attempts: true, lastError: true, lastFailedAt: true, receivedAt: true, replayedAt: true, replayedBy: true } });
    return { items: rows, counts: await this.counts(tenantId) };
  }

  private async counts(tenantId: string) {
    const g = await this.prisma.labInboundEvent.groupBy({ by: ["state"], where: { tenantId }, _count: { _all: true } });
    return Object.fromEntries(g.map((x) => [x.state, x._count._all]));
  }

  /**
   * Replays one FAILED/DEAD event of the caller's organisation through the normal inbound handler. The row is claimed atomically
   * (deleteMany with the state in the filter), so two operators cannot replay it twice; if the handler fails again the row is put back
   * with attempts + 1 (DEAD after the limit).
   */
  async replay(user: JwtUser, id: string, handle: (envelope: unknown) => Promise<unknown>) {
    const tenantId = this.assertAdmin(user);
    if (!inboundDlqEnabled()) throw new NotFoundException();
    const row = await this.prisma.labInboundEvent.findFirst({ where: { id, tenantId, state: { in: ["FAILED", "DEAD"] } } });
    if (!row || row.envelope === null) throw new NotFoundException("No failed inbound event with that id");
    const env = row.envelope as { truncated?: boolean };
    if (env.truncated) throw new NotFoundException("The event was too large to keep; ask the sender to resend it");
    const claimed = await this.prisma.labInboundEvent.deleteMany({ where: { id, tenantId, state: { in: ["FAILED", "DEAD"] } } });
    if (claimed.count !== 1) throw new NotFoundException("No failed inbound event with that id");
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "INBOUND_EVENT_REPLAY_REQUESTED", resource: "LabInboundEvent", resourceId: id, metadata: { eventKey: row.eventKey, type: row.type, previousState: row.state, attempts: row.attempts } });
    try {
      const result = await this.capture(row.envelope, () => handle(row.envelope), row.attempts);
      await this.prisma.labInboundEvent.updateMany({ where: { tenantId, eventKey: row.eventKey }, data: { replayedAt: new Date(), replayedBy: user.userId, attempts: row.attempts + 1, envelope: Prisma.DbNull } });
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "INBOUND_EVENT_REPLAYED", resource: "LabInboundEvent", resourceId: id, metadata: { eventKey: row.eventKey, outcome: "APPLIED_OR_DUPLICATE", result: result as never } });
      return { replayed: true, eventKey: row.eventKey, result };
    } catch (err) {
      // the handler may have failed before it claimed anything (nothing to update): put the dead-letter row back so the event is never lost
      const exists = await this.prisma.labInboundEvent.findFirst({ where: { tenantId, eventKey: row.eventKey }, select: { id: true } });
      const attempts = row.attempts + 1;
      if (!exists) {
        await this.prisma.labInboundEvent.create({ data: { id: row.id, tenantId, eventKey: row.eventKey, type: row.type, receivedAt: row.receivedAt, state: nextInboundState(attempts), attempts, lastError: safeErrorText(err), lastFailedAt: new Date(), envelope: row.envelope as Prisma.InputJsonValue } });
      }
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "INBOUND_EVENT_REPLAY_FAILED", resource: "LabInboundEvent", resourceId: id, metadata: { eventKey: row.eventKey, error: safeErrorText(err) } });
      throw err;
    }
  }
}

/**
 * G-P1-05 (inbox runner mode): run `fn` while recording the natural-key claim rows it writes; if it throws, those claims are deleted so the
 * runner's retry (or an operator replay) re-applies the event instead of being answered "duplicate". The error is rethrown unchanged.
 */
export async function releaseClaimsOnFailure<T>(prisma: Pick<PrismaService, "labInboundEvent">, fn: () => Promise<T>): Promise<T> {
  const ctx: Ctx = { claims: [], priorAttempts: 0 };
  return als.run(ctx, async () => {
    try {
      return await fn();
    } catch (err) {
      for (const c of ctx.claims) await prisma.labInboundEvent.deleteMany({ where: { tenantId: c.tenantId, eventKey: c.eventKey } }).catch(() => undefined);
      throw err;
    }
  });
}
