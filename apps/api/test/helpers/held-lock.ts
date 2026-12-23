/**
 * Deterministic concurrency helper for integration tests (AH-V10a follow-up).
 *
 * A race such as "the clock was read before the lock" cannot be reproduced by firing N parallel calls and hoping for the unlucky interleaving. This helper
 * makes the interleaving explicit: a SECOND database connection takes the lock the code under test serialises on (a `pg_advisory_xact_lock` key or a row
 * `FOR UPDATE`), the test starts the concurrent call, the helper PROVES it is blocked on that lock (via `pg_blocking_pids`, not a sleep), the test may then do
 * effects under the lock (the "overtaking" writer), and release lets the blocked call continue. The returned `order` is the sequence of marks and effects.
 *
 *   const held = await holdLock({ advisory: `plan-price:${segment}` });        // or { row: { table: "Encounter", id } }
 *   const call = await held.startBlocked("A", () => svc.publish(...));          // throws if A finishes or never blocks
 *   await held.run(async (tx) => { await tx.planPrice.create(...); }, "B wrote"); // effect that overtakes A, under the lock
 *   const { value, order } = await held.release(call);                          // order: ["A started", "A blocked", "B wrote", "released", "A done"]
 *
 * Rules: use ONLY on a private test database; never loosen the assertions of the test that uses it; close with `release` (or `abort`) in all paths.
 */
import type { Prisma } from "@prisma/client";
import { createPrismaClient } from "../../src/prisma/create-prisma-client";

export type LockSpec = { advisory: string } | { row: { table: string; id: string } };
export type BlockedCall<T> = { name: string; promise: Promise<T> };

const TX_TIMEOUT_MS = 60_000;
const BLOCK_WAIT_MS = 10_000;

export interface HeldLock {
  /** Marks and effects in the order they happened. */
  readonly order: string[];
  /** Pid of the holder backend (the second connection). */
  readonly holderPid: number;
  /** Start `fn` (it must contend for this lock), wait until it is provably blocked on the holder, and return its handle. Throws if it settles first. */
  startBlocked<T>(name: string, fn: () => Promise<T>): Promise<BlockedCall<T>>;
  /** Run an effect on the holder connection, i.e. while the lock is held and the call is blocked. */
  run<T>(effect: (tx: Prisma.TransactionClient) => Promise<T>, mark?: string): Promise<T>;
  /** Commit the holder, let the blocked call finish, and return its value with the ordering of effects. */
  release<T>(call: BlockedCall<T>): Promise<{ value: T; order: string[] }>;
  /** Roll the holder back (cleanup in a failing test); blocked calls are not awaited. */
  abort(): Promise<void>;
}

async function settledWithin(p: Promise<unknown>, ms: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const state = await Promise.race([
    p.then(() => "settled", () => "settled"),
    new Promise<string>((r) => { timer = setTimeout(() => r("pending"), ms); }),
  ]);
  if (timer) clearTimeout(timer);
  return state === "settled";
}

export async function holdLock(spec: LockSpec): Promise<HeldLock> {
  const holderClient = createPrismaClient();
  const order: string[] = [];
  let txRef!: Prisma.TransactionClient;
  let pid = 0;
  let commit!: () => void;
  let rollback!: (e: Error) => void;
  const finished = new Promise<void>((res, rej) => { commit = res; rollback = rej; });
  let txDone: Promise<unknown> = Promise.resolve();
  const ready = new Promise<void>((res, rej) => {
    txDone = holderClient
      .$transaction(
        async (tx) => {
          txRef = tx;
          if ("advisory" in spec) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${spec.advisory}))`;
          else {
            if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(spec.row.table)) throw new Error("held-lock: table must be a plain identifier");
            const rows = await tx.$queryRawUnsafe<{ id: string }[]>(`SELECT id FROM "${spec.row.table}" WHERE id = $1 FOR UPDATE`, spec.row.id);
            if (rows.length !== 1) throw new Error(`held-lock: row ${spec.row.table}/${spec.row.id} not found`);
          }
          pid = Number((await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`)[0]!.pid);
          order.push("lock held");
          res();
          await finished;
        },
        { timeout: TX_TIMEOUT_MS, maxWait: BLOCK_WAIT_MS },
      )
      .catch((e) => { rej(e); });
  });
  try {
    await ready;
  } catch (e) {
    await holderClient.$disconnect().catch(() => undefined);
    throw e;
  }
  const probe = createPrismaClient(); // observer connection: neither the holder nor the pool of the code under test
  const closeAll = async () => {
    await txDone.catch(() => undefined);
    await Promise.all([holderClient.$disconnect(), probe.$disconnect()]).catch(() => undefined);
  };

  const blockedOnHolder = async () => {
    const r = await probe.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM pg_stat_activity WHERE ${pid}::int = ANY(pg_blocking_pids(pid))`;
    return Number(r[0]!.n) > 0;
  };

  const held: HeldLock = {
    order,
    get holderPid() { return pid; },
    async startBlocked(name, fn) {
      order.push(`${name} started`);
      const promise = fn();
      promise.catch(() => undefined); // surfaced through release; avoid an unhandled rejection while the test is still arranging effects
      const deadline = Date.now() + BLOCK_WAIT_MS;
      for (;;) {
        if (await blockedOnHolder()) break;
        if (await settledWithin(promise, 0)) throw new Error(`held-lock: "${name}" finished without blocking on the lock: it does not serialise on it`);
        if (Date.now() > deadline) throw new Error(`held-lock: "${name}" never blocked on the held lock within ${BLOCK_WAIT_MS} ms`);
        await new Promise((r) => setTimeout(r, 10));
      }
      if (await settledWithin(promise, 25)) throw new Error(`held-lock: "${name}" completed while the lock was held`);
      order.push(`${name} blocked`);
      return { name, promise };
    },
    async run(effect, mark) {
      const v = await effect(txRef);
      if (mark) order.push(mark);
      return v;
    },
    async release(call) {
      order.push("released");
      commit();
      try {
        const value = await call.promise;
        order.push(`${call.name} done`);
        return { value, order: [...order] };
      } finally {
        await closeAll();
      }
    },
    async abort() {
      rollback(new Error("held-lock: aborted"));
      await finished.catch(() => undefined);
      await closeAll();
    },
  };
  return held;
}
