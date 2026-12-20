/**
 * E39/E46 outbox delivery (Phase 0 estimate-engine test pass): two dispatchers running at the same moment (scheduler overlap, two API instances) must not
 * deliver the same event twice. Real Postgres, real OutboxDispatcherService, a counting delivery stub (no network). 30 pending events, 4 parallel batches:
 * every event is delivered exactly once and ends SENT; a failed delivery is retried later, not immediately by a second runner.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { OutboxDispatcherService } from "./outbox-dispatcher.service";

const prisma = createPrismaClient();
const stamp = Date.now();

describe("E39 outbox claim: one delivery per event", () => {
  let tenantId = "";
  const delivered = new Map<string, number>();
  const delivery = { deliver: async (row: { id: string; aggregateId: string }) => { await new Promise((r) => setTimeout(r, 5)); delivered.set(row.id, (delivered.get(row.id) ?? 0) + 1); return { ok: !row.aggregateId.startsWith("fail"), retryable: true, message: "stub" }; } };
  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `E39 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
  });
  after(async () => { await prisma.outboxEvent.deleteMany({ where: { tenantId } }).catch(() => undefined); await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined); await prisma.$disconnect(); });

  const seed = async (n: number, prefix: string) => {
    await prisma.outboxEvent.createMany({ data: Array.from({ length: n }, (_, i) => ({ tenantId, type: "APPOINTMENT_CONFIRMED", aggregateType: "Appointment", aggregateId: `${prefix}-${i}`, payload: { a: i }, target: "KIORLY", status: "PENDING", attempts: 0, nextAttemptAt: new Date(Date.now() - 1000) })) });
    return (await prisma.outboxEvent.findMany({ where: { tenantId, aggregateId: { startsWith: prefix } } })).map((r) => r.id);
  };
  const dispatcher = () => new OutboxDispatcherService(prisma as unknown as PrismaService, delivery as never);

  it("4 parallel dispatchers deliver each of 30 events exactly once", async () => {
    const ids = await seed(30, "ok");
    // Drain with repeated parallel batches: processBatch is global (take N across all tenants), so one round
    // under a busy CI suite can claim other tests' PENDING rows and leave ours undelivered (flake: total 10 of 30).
    for (let round = 0; round < 40; round += 1) {
      const left = await prisma.outboxEvent.count({ where: { id: { in: ids }, status: "PENDING" } });
      if (left === 0) break;
      await Promise.all(Array.from({ length: 4 }, () => dispatcher().processBatch(50)));
    }
    const counts = ids.map((id) => delivered.get(id) ?? 0);
    assert.ok(counts.every((c) => c === 1), `deliveries per event: ${[...new Set(counts)].join(",")} (max ${Math.max(...counts)}, total ${counts.reduce((a, b) => a + b, 0)})`);
    assert.equal(await prisma.outboxEvent.count({ where: { id: { in: ids }, status: "SENT" } }), 30);
  });

  it("a failed delivery is not retried straight away by a second runner (backoff holds)", async () => {
    const ids = await seed(5, "fail");
    await Promise.all([dispatcher().processBatch(50), dispatcher().processBatch(50)]);
    const again = await dispatcher().processBatch(50);
    const counts = ids.map((id) => delivered.get(id) ?? 0);
    assert.ok(counts.every((c) => c === 1), `deliveries per failing event: ${counts.join(",")}`);
    assert.equal(again.processed >= 0, true);
    assert.equal(await prisma.outboxEvent.count({ where: { id: { in: ids }, status: "FAILED" } }), 5);
  });
});
