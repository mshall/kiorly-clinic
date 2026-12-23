/**
 * Proof of the held-lock test helper (apps/api/test/helpers/held-lock.ts) against real Postgres: a documented-correct locked path blocks until release, and a
 * path that does NOT take the lock is reported as not serialised (the helper must never let a non-serialising call pass as "blocked").
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { FrontDeskFlowService } from "../front-desk/front-desk-flow.service";
import { holdLock } from "../../test/helpers/held-lock";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;

describe("held-lock helper", () => {
  let tenantId = "", clinicId = "";
  before(async () => {
    await prisma.$connect();
    const c = await prisma.clinic.findFirstOrThrow({ select: { id: true, tenantId: true } });
    tenantId = c.tenantId;
    clinicId = c.id;
  });
  after(async () => { await prisma.$disconnect(); });

  // Documented path: FrontDeskFlowService.nextQueueTicket takes `queue-ticket:<tenant>:<clinic>` (E14-G1) before reading the max ticket. Read-only, so safe on any DB.
  it("an advisory-locked path blocks until release, then continues; order is reported", async () => {
    const flow = new FrontDeskFlowService(svc);
    const held = await holdLock({ advisory: `queue-ticket:${tenantId}:${clinicId}` });
    try {
      const call = await held.startBlocked("ticket", () => prisma.$transaction((tx) => flow.nextQueueTicket(tx, tenantId, clinicId)));
      held.order.push("effect under lock");
      const out = await held.release(call);
      assert.equal(typeof out.value, "number");
      assert.deepEqual(out.order, ["lock held", "ticket started", "ticket blocked", "effect under lock", "released", "ticket done"]);
    } catch (e) {
      await held.abort();
      throw e;
    }
  });

  it("a row lock (FOR UPDATE) is held and a contending FOR UPDATE blocks until release", async () => {
    const held = await holdLock({ row: { table: "Clinic", id: clinicId } });
    try {
      const call = await held.startBlocked("row-contender", () => prisma.$transaction(async (tx) => (await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Clinic" WHERE id = ${clinicId} FOR UPDATE`).length));
      const out = await held.release(call);
      assert.equal(out.value, 1);
      assert.deepEqual(out.order, ["lock held", "row-contender started", "row-contender blocked", "released", "row-contender done"]);
    } catch (e) {
      await held.abort();
      throw e;
    }
  });

  it("a call that does not serialise on the lock is refused, not reported as blocked", async () => {
    const held = await holdLock({ advisory: `held-lock-unrelated:${Date.now()}` });
    try {
      await assert.rejects(held.startBlocked("unlocked", async () => 1), /finished without blocking|completed while the lock was held/);
    } finally {
      await held.abort();
    }
  });
});
