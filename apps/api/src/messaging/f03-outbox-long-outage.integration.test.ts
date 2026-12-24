/**
 * F-03 (V20.2 s05): a hub outage of hours must not lose Business events. Real Postgres, real OutboxDispatcherService, a fake delivery stub and a FAKE CLOCK
 * (no sleeping): the dispatcher's `clock` is advanced in steps through a 6 hour outage, then the downstream returns.
 * Asserted: nothing is DEAD during the outage; events end SENT exactly once at an idempotent receiver, per-aggregate order is preserved, concurrency stays
 * bounded, the breaker keeps the attempt count far below one per event per tick, a poison event still reaches DEAD after the horizon, replay restarts the
 * horizon, and each rule has a negative test that fails if the rule is removed.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { OutboxDispatcherService } from "./outbox-dispatcher.service";
import { outboxMetrics } from "./outbox-resilience";

const prisma = createPrismaClient();
const stamp = Date.now();
const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 25, 0, 0, 0);

type Row = { id: string; aggregateId: string; createdAt: Date };

describe("F-03 outbox long-outage recovery (fake clock)", () => {
  let tenantId = "";
  let down = true;
  let poisonAggregate = "";
  const rawAttempts: string[] = [];
  const received = new Map<string, number>(); // idempotent receiver: event id -> times accepted
  const acceptedOrder: Array<{ id: string; aggregateId: string; createdAt: number }> = [];
  let live = 0;
  let peak = 0;
  const delivery = {
    deliver: async (row: Row) => {
      live += 1; peak = Math.max(peak, live);
      await new Promise((r) => setTimeout(r, 2));
      live -= 1;
      rawAttempts.push(row.id);
      if (row.aggregateId === poisonAggregate) return { ok: false as const, retryable: true, message: "HTTP 500 poison" };
      if (down) return { ok: false as const, retryable: true, message: "HTTP 503" };
      const first = !received.has(row.id);
      received.set(row.id, (received.get(row.id) ?? 0) + 1);
      if (first) acceptedOrder.push({ id: row.id, aggregateId: row.aggregateId, createdAt: row.createdAt.getTime() });
      return { ok: true as const };
    },
  };
  let now = T0;
  const make = () => {
    const d = new OutboxDispatcherService(prisma as unknown as PrismaService, delivery as never);
    d.clock = () => now;
    let seed = 7;
    d.random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; // deterministic jitter
    return d;
  };
  const tick = async (d: OutboxDispatcherService, stepMs: number, n: number) => { for (let i = 0; i < n; i += 1) { await d.processBatch(500); now += stepMs; } };
  const seed = async (prefix: string, keys: number, perKey: number) => {
    const data = [];
    for (let k = 0; k < keys; k += 1) for (let e = 0; e < perKey; e += 1) {
      data.push({ tenantId, type: "APPOINTMENT_CONFIRMED", aggregateType: "Appointment", aggregateId: `${prefix}-${k}`, payload: { k, e }, target: "KIORLY", status: "PENDING", attempts: 0, createdAt: new Date(T0 + (k * perKey + e) * 1000), nextAttemptAt: new Date(T0) });
    }
    await prisma.outboxEvent.createMany({ data });
    return (await prisma.outboxEvent.findMany({ where: { tenantId, aggregateId: { startsWith: prefix } }, select: { id: true } })).map((r) => r.id);
  };
  const states = async (ids: string[]) => {
    const rows = await prisma.outboxEvent.findMany({ where: { id: { in: ids } }, select: { status: true } });
    return rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
  };

  before(async () => {
    await prisma.$connect();
    tenantId = (await prisma.tenant.create({ data: { name: `F03 ${stamp}`, deploymentCell: "test" } })).id;
  });
  after(async () => { await prisma.outboxEvent.deleteMany({ where: { tenantId } }).catch(() => undefined); await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined); await prisma.$disconnect(); });
  beforeEach(async () => {
    // processBatch is global across tenants and the CI shard shares one database: push other tests' leftover due rows out of reach so the counts below are ours only
    await prisma.outboxEvent.updateMany({ where: { tenantId: { not: tenantId }, status: { in: ["PENDING", "FAILED"] }, nextAttemptAt: { lte: new Date(T0 + 400 * 24 * HOUR) } }, data: { nextAttemptAt: new Date(T0 + 4000 * 24 * HOUR) } });
    await prisma.outboxEvent.deleteMany({ where: { tenantId } }); rawAttempts.length = 0; received.clear(); acceptedOrder.length = 0; peak = 0; down = true; poisonAggregate = ""; now = T0; outboxMetrics.reset(); });

  it("6 h outage then recovery: nothing DEAD, every event delivered once, per-key order kept, concurrency bounded", async () => {
    const ids = await seed("o6", 12, 4); // 48 events across 12 aggregates
    const d = make();
    await tick(d, 30_000, 720); // 720 x 30 s = 6 h of outage
    // only the head of each aggregate key is ever attempted; the 36 followers wait untouched (PENDING, no attempt consumed)
    assert.deepEqual(await states(ids), { FAILED: 12, PENDING: 36 }, "no event is DEAD or SENT after 6 h of outage");
    const parked = await prisma.outboxEvent.count({ where: { id: { in: ids }, status: "FAILED", attempts: { gte: d.cfg.maxFastAttempts } } });
    assert.equal(parked, 12, "every key head is parked (past the fast phase), still retrying");
    assert.equal(await prisma.outboxEvent.count({ where: { id: { in: ids }, status: "PENDING", attempts: { gt: 0 } } }), 0);
    // breaker + backoff keep the attempt count far below one attempt per event per tick (48 x 720 = 34560)
    assert.ok(rawAttempts.length < 3000, `attempts during outage: ${rawAttempts.length}`);
    assert.equal(received.size, 0);

    down = false;
    await tick(d, 30_000, 120); // 1 h of recovery ticks
    assert.deepEqual(await states(ids), { SENT: 48 });
    assert.equal(received.size, 48);
    assert.ok([...received.values()].every((n) => n === 1), "each event accepted exactly once");
    for (const k of new Set(acceptedOrder.map((a) => a.aggregateId))) {
      const seq = acceptedOrder.filter((a) => a.aggregateId === k).map((a) => a.createdAt);
      assert.deepEqual(seq, [...seq].sort((a, b) => a - b), `order kept for ${k}`);
      assert.equal(seq.length, 4);
    }
    assert.ok(peak <= d.cfg.concurrency, `peak concurrent deliveries ${peak} <= ${d.cfg.concurrency}`);
    assert.ok(peak > 1, "recovery does use the allowed concurrency");
    assert.ok(outboxMetrics.snapshot().sent === 48 && outboxMetrics.snapshot().dead === 0);
  });

  it("breaker: with the hub down, 40 due keys cost a handful of attempts per tick, not 40; recovery then probes once and resumes without a herd", async () => {
    const ids = await seed("brk", 40, 1);
    const d = make();
    await d.processBatch(500);
    assert.ok(rawAttempts.length <= d.cfg.breakerThreshold + d.cfg.concurrency - 1, `attempts in one down tick: ${rawAttempts.length}`);
    assert.ok(outboxMetrics.snapshot().skippedByBreaker > 0 && outboxMetrics.snapshot().breakerOpened === 1);
    assert.ok(d.breaker.isOpen("KIORLY", now));
    const before = rawAttempts.length;
    now += 1_000; await d.processBatch(500); // still inside the cooldown
    assert.equal(rawAttempts.length, before, "no attempt while the breaker is open");
    down = false;
    now += 24 * 60_000;
    await tick(d, 30_000, 30);
    assert.deepEqual(await states(ids), { SENT: 40 });
    assert.ok(peak <= d.cfg.concurrency);
  });

  it("negative: with a 5 minute horizon (the old behaviour class) the same outage loses events, so the horizon assertion is real", async () => {
    const ids = await seed("neg", 3, 2);
    const d = make();
    d.cfg.deadAfterMs = 5 * 60_000;
    await tick(d, 30_000, 40);
    const st = await states(ids);
    assert.ok((st.DEAD ?? 0) > 0, `short horizon dead-letters during the outage: ${JSON.stringify(st)}`);
  });

  it("a poison event (always retryable-fails) still reaches DEAD after the horizon, and healthy keys are not held back", async () => {
    const [poison] = await seed("poison", 1, 1);
    poisonAggregate = "poison-0";
    const healthy = await seed("good", 2, 2);
    down = false;
    const d = make();
    await tick(d, 10 * 60_000, 6 * 6); // 6 h
    assert.equal((await prisma.outboxEvent.findUniqueOrThrow({ where: { id: poison } })).status, "FAILED", "not dead inside the horizon");
    assert.deepEqual(await states(healthy), { SENT: 4 });
    await tick(d, 10 * 60_000, 6 * 70); // past 72 h
    const row = await prisma.outboxEvent.findUniqueOrThrow({ where: { id: poison } });
    assert.equal(row.status, "DEAD");
    assert.ok(now - T0 >= 72 * HOUR);
    assert.ok(outboxMetrics.snapshot().dead >= 1);
  });

  it("a non-retryable failure is DEAD at once (unchanged)", async () => {
    const [id] = await seed("nr", 1, 1);
    const d = new OutboxDispatcherService(prisma as unknown as PrismaService, { deliver: async () => ({ ok: false, retryable: false, message: "HTTP 400" }) } as never);
    d.clock = () => now;
    await d.processBatch(50);
    assert.equal((await prisma.outboxEvent.findUniqueOrThrow({ where: { id } })).status, "DEAD");
  });

  it("per-key order: a later event never overtakes an older one that is waiting in backoff", async () => {
    const [older, newer] = await seed("ord", 1, 2).then((ids) => prisma.outboxEvent.findMany({ where: { id: { in: ids } }, orderBy: { createdAt: "asc" }, select: { id: true } }).then((r) => r.map((x) => x.id)));
    await prisma.outboxEvent.update({ where: { id: older }, data: { status: "FAILED", attempts: 3, nextAttemptAt: new Date(T0 + 10 * 60_000) } });
    down = false;
    const d = make();
    await d.processBatch(50);
    assert.equal(received.has(newer), false, "newer waits for the older event of its key");
    now = T0 + 11 * 60_000;
    await d.processBatch(50);
    assert.deepEqual(acceptedOrder.map((a) => a.id), [older, newer]);
  });

  it("negative: ordering check is what holds the newer event (fails if isKeyHead is bypassed)", async () => {
    const ids = await seed("ord2", 1, 2);
    const rows = await prisma.outboxEvent.findMany({ where: { id: { in: ids } }, orderBy: { createdAt: "asc" } });
    await prisma.outboxEvent.update({ where: { id: rows[0].id }, data: { status: "FAILED", attempts: 3, nextAttemptAt: new Date(T0 + 10 * 60_000) } });
    down = false;
    const d = make();
    (d as unknown as { isKeyHead: () => Promise<boolean> }).isKeyHead = async () => true; // simulate removal of the rule
    await d.processBatch(50);
    assert.equal(received.has(rows[1].id), true, "without the head check the newer event overtakes (this is what the rule prevents)");
  });

  it("replay: DEAD rows go back to PENDING with a fresh horizon, report counts them, delivery stays ordered and idempotent", async () => {
    const ids = await seed("rp", 2, 2);
    await prisma.outboxEvent.updateMany({ where: { id: { in: ids } }, data: { status: "DEAD", attempts: 8 } });
    const d = make();
    const rep = await d.deadLetterReport({ tenantId });
    assert.equal(rep.total, 4);
    assert.equal(rep.groups[0].type, "APPOINTMENT_CONFIRMED");
    assert.deepEqual(await d.replayDead({ tenantId, dryRun: true }), { matched: 4, replayed: 0, dryRun: true });
    assert.equal((await states(ids)).DEAD, 4, "dry run changes nothing");
    now = T0 + 100 * HOUR; // far past the original horizon
    assert.deepEqual(await d.replayDead({ tenantId, types: ["APPOINTMENT_CONFIRMED"] }), { matched: 4, replayed: 4, dryRun: false });
    down = true;
    await tick(d, 30_000, 20);
    assert.equal((await states(ids)).DEAD, undefined, "a replayed row does not die at once even though it is older than the horizon");
    down = false;
    await tick(d, 30_000, 80);
    assert.deepEqual(await states(ids), { SENT: 4 });
    assert.ok([...received.values()].every((n) => n === 1));
    assert.equal((await d.deadLetterReport({ tenantId })).total, 0);
  });
});
