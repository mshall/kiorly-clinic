import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { JwtUser } from "../auth/jwt-user";
import { resolvePoolMax } from "../prisma/create-prisma-client";
import { PrismaService } from "../prisma/prisma.service";

/** How long a duplicate waits for the first request with the same key before it is told to retry (503). Far above a normal create. */
const KEY_LOCK_WAIT_MS = 20_000;
const KEY_LOCK_TX_TIMEOUT_MS = 60_000;

/**
 * The key lock holds ONE pooled connection for the whole operation while the work inside uses others. To make pool starvation impossible, at most half of the pool
 * (minimum one) is ever held by key locks in this process; further syncs wait in memory (no connection) for a slot.
 */
function keyLockSlots(): number {
  let limit = NaN;
  try { limit = Number(new URL(process.env.DATABASE_URL ?? "").searchParams.get("connection_limit")); } catch { /* no usable URL: default pool size */ }
  return Math.max(1, Math.floor(resolvePoolMax(limit) / 2));
}
/** Key locks held by the current async call chain: a nested `withKeyLock` for the same key (sync -> run) joins the held lock instead of waiting for itself on a second connection. */
const heldKeyLocks = new AsyncLocalStorage<ReadonlySet<string>>();
class Semaphore {
  private free: number;
  private readonly waiters: Array<() => void> = [];
  constructor(slots: number) { this.free = slots; }
  async acquire(): Promise<void> {
    if (this.free > 0) { this.free -= 1; return; }
    await new Promise<void>((resolve) => this.waiters.push(resolve));
  }
  release(): void {
    const next = this.waiters.shift();
    if (next) next(); else this.free += 1;
  }
}

/** A client key is trimmed and bounded; an empty key means "no idempotency". */
export const normalizeIdempotencyKey = (raw?: string | null): string | undefined => {
  const k = raw?.trim().slice(0, 200);
  return k ? k : undefined;
};

/**
 * Idempotent POST /patients (offline drafts replay): the same Idempotency-Key from the same staff member in the same organisation creates ONE patient and returns
 * the same patient again. The key is namespaced per tenant and user (a key can never probe another user's), only its hash and the patient id are stored, never the body.
 */
@Injectable()
export class PatientCreateIdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  private hash(tenantId: string, user: JwtUser, key: string): string {
    return createHash("sha256").update(`${tenantId}|${user.userId}|${key}`).digest("hex");
  }

  private static slots?: Semaphore;

  /**
   * Runs `fn` as the ONLY in-flight operation for this (tenant, user, key), on every API instance: a transaction-scoped Postgres advisory lock keyed by the key hash.
   * A parallel duplicate waits here, then runs after the first one has committed its patient AND its key row, so its replay lookup always sees the first result
   * (before this, the duplicate's possible-match search could see the first request's new patient while the key row was not yet visible, and answered NEEDS_REVIEW).
   * The lock is released on commit, rollback or connection loss, so a crashed first request never blocks the key. Different keys never wait for each other.
   * Re-entrant for the same call chain and key (W238: `run` takes this lock itself and `OfflineDraftsService.sync` already holds it around `run`): the nested call just runs,
   * so one request never holds two connections for one key and never deadlocks on itself.
   */
  async withKeyLock<T>(tenantId: string, user: JwtUser, key: string, fn: () => Promise<T>): Promise<T> {
    const lockName = `patient-create-idempotency:${this.hash(tenantId, user, key)}`;
    const held = heldKeyLocks.getStore();
    if (held?.has(lockName)) return fn();
    const sem = (PatientCreateIdempotencyService.slots ??= new Semaphore(keyLockSlots()));
    await sem.acquire();
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${KEY_LOCK_WAIT_MS}ms'`);
          try {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockName}, 0))`;
          } catch (e) {
            if (JSON.stringify(e).includes("55P03") || /lock timeout/i.test(String((e as Error)?.message))) {
              throw new ServiceUnavailableException({ code: "PATIENT_SYNC_IN_PROGRESS", message: "Another request with this idempotency key is still running; retry shortly." });
            }
            throw e;
          }
          return heldKeyLocks.run(new Set([...(held ?? []), lockName]), fn);
        },
        { timeout: KEY_LOCK_TX_TIMEOUT_MS, maxWait: KEY_LOCK_WAIT_MS },
      );
    } finally {
      sem.release();
    }
  }

  async find(tenantId: string, user: JwtUser, key: string): Promise<string | null> {
    const row = await this.prisma.patientCreateIdempotency.findUnique({ where: { tenantId_keyHash: { tenantId, keyHash: this.hash(tenantId, user, key) } }, select: { patientId: true } });
    return row?.patientId ?? null;
  }

  /**
   * `create` runs at most once per key. A parallel duplicate whose create fails (phone already used by the first request's patient) is answered with the first request's patient.
   * `load` returns the patient view by id (the stored one), so a replay answers exactly like the first call.
   * W238: the whole find -> create -> key-row sequence runs under `withKeyLock`, so a parallel duplicate (same tenant, user, key) waits and then replays the first result;
   * it can no longer create a second patient or fail on the first request's phone before that request's key row is visible.
   */
  async run<T extends { id: string }>(tenantId: string, user: JwtUser, key: string, create: () => Promise<T>, load: (patientId: string) => Promise<T>): Promise<{ patient: T; replayed: boolean }> {
    return this.withKeyLock(tenantId, user, key, () => this.runLocked(tenantId, user, key, create, load));
  }

  private async runLocked<T extends { id: string }>(tenantId: string, user: JwtUser, key: string, create: () => Promise<T>, load: (patientId: string) => Promise<T>): Promise<{ patient: T; replayed: boolean }> {
    const prior = await this.find(tenantId, user, key);
    if (prior) return { patient: await load(prior), replayed: true };
    let patient: T;
    try {
      patient = await create();
    } catch (e) {
      throw e;
    }
    try {
      await this.prisma.patientCreateIdempotency.create({ data: { tenantId, userId: user.userId, keyHash: this.hash(tenantId, user, key), patientId: patient.id } });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
    return { patient, replayed: false };
  }
}
