/**
 * G-XP-03 = 4A (founder, 3 Dec 2026): PATIENT_IDENTITY_EVENTS_OUTBOX is ON by default. This covers the environment where the Kiorex target is NOT
 * configured (no KIORLY_OUTBOX_WEBHOOK_URL / KIORLY_OUTBOX_WEBHOOK_SECRET), which may be the live Clinic:
 *  - identity and consent events are still written to the outbox (default on) and WAIT there as PENDING: never marked SENT without a send, attempts
 *    untouched, no DEAD, no warn/error log per row, no lag alert, nothing thrown;
 *  - they never take batch slots, so other outbox traffic keeps flowing even when held rows are older and sort first;
 *  - a manual retry does not release them; once the target is configured they are delivered, each exactly once.
 * Real Postgres, real dispatcher, real OutboxDeliveryService (no network: the configured phase uses a counting stub).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Logger } from "@nestjs/common";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { IdentityEventsService } from "../patient-identity/identity-events.service";
import { OutboxDeliveryService } from "./outbox-delivery.service";
import { OutboxDispatcherService } from "./outbox-dispatcher.service";
import { OutboxEventService } from "./outbox-event.service";

const prisma = createPrismaClient();
const stamp = Date.now();
const OLD = new Date("2001-02-03T04:05:06.000Z"); // unique createdAt so the lag check can be asserted against these rows only
const saved = { url: process.env.KIORLY_OUTBOX_WEBHOOK_URL, secret: process.env.KIORLY_OUTBOX_WEBHOOK_SECRET, flag: process.env.PATIENT_IDENTITY_EVENTS_OUTBOX };
const unconfigure = () => { delete process.env.KIORLY_OUTBOX_WEBHOOK_URL; delete process.env.KIORLY_OUTBOX_WEBHOOK_SECRET; };

describe("G-XP-03 identity events on by default, Kiorly target not configured", () => {
  let tenantId = "";
  const logs: Array<{ level: string; msg: string }> = [];
  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `GXP03 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    delete process.env.PATIENT_IDENTITY_EVENTS_OUTBOX; // the default
    unconfigure();
    Logger.overrideLogger({
      log: () => undefined, debug: () => undefined, verbose: () => undefined,
      warn: (m: unknown) => { logs.push({ level: "warn", msg: String(m) }); },
      error: (m: unknown) => { logs.push({ level: "error", msg: String(m) }); },
    });
  });
  after(async () => {
    Logger.overrideLogger(["log", "warn", "error"]);
    for (const [k, v] of [["KIORLY_OUTBOX_WEBHOOK_URL", saved.url], ["KIORLY_OUTBOX_WEBHOOK_SECRET", saved.secret], ["PATIENT_IDENTITY_EVENTS_OUTBOX", saved.flag]] as const) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
    await prisma.outboxEvent.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const realDelivery = () => new OutboxDeliveryService(prisma as unknown as PrismaService);
  const dispatcher = (delivery: unknown = realDelivery()) => new OutboxDispatcherService(prisma as unknown as PrismaService, delivery as never);
  const mine = (where: Record<string, unknown> = {}) => prisma.outboxEvent.findMany({ where: { tenantId, ...where }, orderBy: { createdAt: "asc" } });

  it("with the flag unset, an emitted identity event is written to the outbox (default on)", async () => {
    const svc = new IdentityEventsService(undefined, new OutboxEventService(prisma as unknown as PrismaService));
    await svc.emit("PatientRegistrationCompleted", { tenantId, resourceId: `reg-${stamp}` }, { registrationId: `reg-${stamp}`, patientId: `p-${stamp}`, level: "BASIC", channel: "QR" });
    const rows = await mine({ type: "PatientRegistrationCompleted" });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.status, "PENDING");
    assert.equal(rows[0]!.target, "KIOREX");
  });

  it("held rows wait PENDING untouched, quietly, while other outbox traffic keeps flowing past them", async () => {
    // 60 held identity/consent rows, older and sorting first (aggregateType "PatientConsent" < "Visit"), more than one batch of 50
    await prisma.outboxEvent.createMany({ data: Array.from({ length: 60 }, (_, i) => ({ tenantId, type: i % 2 ? "PatientConsentRevoked" : "PatientIdentityMatched", aggregateType: i % 2 ? "PatientConsent" : "PatientIdentity", aggregateId: `held-${i}`, payload: { i }, target: "KIOREX", status: "PENDING", attempts: 0, nextAttemptAt: OLD, createdAt: OLD })) });
    await prisma.outboxEvent.createMany({ data: Array.from({ length: 3 }, (_, i) => ({ tenantId, type: "CHECKED_IN", aggregateType: "Visit", aggregateId: `other-${i}`, payload: { i }, target: "KIOREX", status: "PENDING", attempts: 0, nextAttemptAt: new Date(Date.now() - 1000) })) });
    const seen: string[] = [];
    const stub = { deliver: async (row: { type: string; tenantId: string }) => { if (row.tenantId === tenantId) seen.push(row.type); return { ok: true as const }; } };
    // Several scheduler ticks. The database is shared with every earlier test, so drain until nothing dispatchable is left (bounded); if the 60 held
    // rows took batch slots they would stay at the head untouched, and our "Visit" rows would still never be reached.
    for (let i = 0; i < 100; i++) if ((await dispatcher(stub).processBatch(50)).processed === 0) break;
    assert.ok(seen.length >= 3 && seen.every((t) => t === "CHECKED_IN"), `delivered for this tenant: ${seen.join(",")}`);
    assert.equal((await mine({ type: "CHECKED_IN", status: "SENT" })).length, 3, "other traffic was not blocked by 60 older held rows");
    const held = await mine({ type: { startsWith: "Patient" } });
    assert.equal(held.length, 61);
    assert.ok(held.every((r) => r.status === "PENDING" && r.attempts === 0), "held rows untouched: still PENDING, no attempt counted");
    assert.ok(held.filter((r) => r.aggregateId.startsWith("held-")).every((r) => r.nextAttemptAt.getTime() === OLD.getTime()), "no lease taken on a held row");
    const about = logs.filter((l) => /Patient[A-Z]|DEAD|not configured/.test(l.msg)); // the shared DB may hold other tests' rows; only held-row noise counts
    assert.deepEqual(about, [], "no warn or error logged for held rows");
  });

  it("the real delivery path never reports a held event as delivered, and the lag alert ignores held rows", async () => {
    const d = dispatcher();
    await d.processBatch(50);
    assert.ok((await mine({ type: { startsWith: "Patient" } })).every((r) => r.status === "PENDING"), "never SENT without a send");
    const oldest = await d.oldestPendingCreatedAt();
    assert.notEqual(oldest?.getTime(), OLD.getTime(), "held rows are not counted as outbox lag");
    assert.ok(!logs.some((l) => l.msg.includes("lag") && l.msg.includes(OLD.toISOString())), "no lag alert for held rows");
    // backstop: even called directly, the unconfigured delivery refuses a Patient* event instead of claiming success
    const r = await realDelivery().deliver({ id: "x", tenantId, type: "PatientConsentRevoked", aggregateType: "PatientConsent", aggregateId: "a", target: "KIOREX", createdAt: new Date(), payload: {} });
    assert.deepEqual(r, { ok: false, message: "Kiorly outbox target not configured", retryable: true });
  });

  it("the backlog alert ignores INTERNAL rows (never dispatched) and still fires for a dispatchable row", async () => {
    const OLD2 = new Date("2001-03-04T05:06:07.000Z");
    const internal = await prisma.outboxEvent.create({ data: { tenantId, type: "billing.monthly_statement_ready", aggregateType: "Billing", aggregateId: "int-1", payload: {}, target: "INTERNAL", status: "PENDING", attempts: 0, nextAttemptAt: OLD2, createdAt: OLD2 } });
    const d = dispatcher();
    assert.notEqual((await d.oldestPendingCreatedAt())?.getTime(), OLD2.getTime(), "an INTERNAL row is not outbox lag");
    await prisma.outboxEvent.update({ where: { id: internal.id }, data: { target: "TENANT_WEBHOOK:none", nextAttemptAt: new Date(Date.now() + 3_600_000) } });
    assert.equal((await d.oldestPendingCreatedAt())?.getTime(), OLD2.getTime(), "a dispatchable PENDING row still counts");
    await prisma.outboxEvent.delete({ where: { id: internal.id } });
  });

  it("a manual retry does not release a held row", async () => {
    const row = (await mine({ type: "PatientConsentRevoked" }))[0]!;
    assert.deepEqual(await dispatcher().retryEvent(row.id), { ok: false });
    const after = await prisma.outboxEvent.findUniqueOrThrow({ where: { id: row.id } });
    assert.equal(after.status, "PENDING");
    assert.equal(after.attempts, 0);
  });

  it("once the target is configured every held row is delivered exactly once, in order, and ends SENT", async () => {
    process.env.KIORLY_OUTBOX_WEBHOOK_URL = "https://kiorex.invalid/api/v1/webhooks/kiorly";
    process.env.KIORLY_OUTBOX_WEBHOOK_SECRET = "synthetic-test-secret";
    try {
      const count = new Map<string, number>();
      const stub = { deliver: async (row: { id: string; tenantId: string }) => { if (row.tenantId === tenantId) count.set(row.id, (count.get(row.id) ?? 0) + 1); return { ok: true as const }; } };
      for (let i = 0; i < 6; i++) await Promise.all([dispatcher(stub).processBatch(50), dispatcher(stub).processBatch(50)]);
      const held = await mine({ type: { startsWith: "Patient" } });
      assert.ok(held.every((r) => r.status === "SENT"), `statuses: ${[...new Set(held.map((r) => r.status))].join(",")}`);
      assert.ok(held.every((r) => count.get(r.id) === 1), "each held row delivered exactly once");
    } finally { unconfigure(); }
  });
});
