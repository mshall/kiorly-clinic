/**
 * contracts 1.64.0 clinic.vertical_events (launch-locked, OFF until VE-WC), real Postgres: with the switch OFF nothing is queued for Kiorly; with it ON the
 * Clinic queues the five vertical events it owns for Nurse and physiotherapy organisations, each valid against the pinned contract (envelope as delivered),
 * with the right product and no answers, scores or contact data; a general clinic never emits them.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { validateEvent } from "@kiorly/contracts";
import { PlanKey } from "@prisma/client";
import { buildKit, buildWorld, cleanup, snapshotFor, type World } from "../home-visits/hv-test-kit";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { emitVerticalEvent, VERTICAL_EVENT, type VerticalEventType } from "./vertical-events";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const SAMPLE: Record<VerticalEventType, Record<string, unknown>> = {
  VerticalBookingHeld: { holdId: "h-1", serviceRef: "svc", startsAt: "2027-01-01T08:00:00.000Z", endsAt: "2027-01-01T08:30:00.000Z", holdExpiresAt: "2027-01-01T07:10:00.000Z", channel: "KIORLY_APP" },
  VerticalBookingHoldResolved: { holdId: "h-1", outcome: "CONFIRMED", bookingRef: "appt-1", resolvedAt: "2027-01-01T07:05:00.000Z" },
  FormSubmitted: { submissionId: "s-1", templateRef: "frm_1", templateVersion: 1, kind: "INTAKE", channel: "KIOSK", patientRef: "p-1", answersSha256: "a".repeat(64), submittedAt: "2027-01-01T07:05:00.000Z" },
  InsuranceClaimStateChanged: { claimId: "pa-1", payerRef: "payer-1", payerMode: "MANUAL", stage: "PREAUTHORISATION", status: "SUBMITTED", amountMinor: 50000, currency: "EGP", patientRef: "p-1", changedAt: "2027-01-01T07:05:00.000Z" },
  AssessmentScored: { recordId: "r-1", instrumentRef: "NORTON", instrumentVersion: 1, completedBy: "CLINICIAN", patientRef: "p-1", scoredAt: "2027-01-01T07:05:00.000Z" },
};

describe("clinic.vertical_events: one launch-locked switch for the five vertical events of Nurse and physiotherapy organisations", () => {
  let nurse: World, physio: World, general: World;
  let on: Awaited<ReturnType<typeof buildKit>>["flags"], offFlags: Awaited<ReturnType<typeof buildKit>>["flags"];
  const outbox = new OutboxEventService(p);
  before(async () => {
    await prisma.$connect();
    nurse = await buildWorld(prisma, `${suffix}vn`, { edition: "NURSE", kind: "AGENCY", plan: PlanKey.NURSE_AGENCY });
    physio = await buildWorld(prisma, `${suffix}vp`);
    general = await buildWorld(prisma, `${suffix}vg`, { plan: PlanKey.ENTERPRISE });
    await prisma.tenantEntitlementOverride.create({ data: { tenantId: physio.tenantId, key: "pack_physio", valueJson: true, reason: "test", createdBy: physio.admin.row.id } });
    on = (await buildKit(prisma, snapshotFor({ gates: { "clinic.vertical_events": true } }))).flags;
    offFlags = (await buildKit(prisma, snapshotFor({ off: ["clinic.vertical_events"] }))).flags;
  });
  after(async () => {
    for (const w of [nurse, physio, general]) await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });
  const queued = (tenantId: string) => prisma.outboxEvent.findMany({ where: { tenantId, type: { in: Object.values(VERTICAL_EVENT) } }, orderBy: { createdAt: "asc" } });

  it("OFF: nothing is queued for any organisation", async () => {
    for (const w of [nurse, physio, general]) {
      for (const [type, data] of Object.entries(SAMPLE)) assert.equal(await emitVerticalEvent({ prisma: p, flags: offFlags, outbox }, { tenantId: w.tenantId, type: type as VerticalEventType, aggregateId: `x-${type}`, data }), false);
      assert.equal((await queued(w.tenantId)).length, 0);
    }
    assert.equal(await emitVerticalEvent({ prisma: p, outbox }, { tenantId: nurse.tenantId, type: "AssessmentScored", aggregateId: "x", data: SAMPLE.AssessmentScored }), false, "no flag service: fail closed");
    const unmanaged = (await buildKit(prisma, null)).flags; // no Kiorly snapshot: the catalogue default of a launch-locked flag
    assert.equal(await emitVerticalEvent({ prisma: p, flags: unmanaged, outbox }, { tenantId: nurse.tenantId, type: "AssessmentScored", aggregateId: "x", data: SAMPLE.AssessmentScored }), false, "launch-locked default is OFF");
    const gateMissing = (await buildKit(prisma, snapshotFor({ gates: { "clinic.vertical_events": false } }))).flags;
    assert.equal(await emitVerticalEvent({ prisma: p, flags: gateMissing, outbox }, { tenantId: nurse.tenantId, type: "AssessmentScored", aggregateId: "x", data: SAMPLE.AssessmentScored }), false, "VE-WC not recorded: OFF");
    assert.equal((await queued(nurse.tenantId)).length, 0);
  });

  it("ON: Nurse and physiotherapy organisations queue all five, valid as delivered, with their product; a general clinic queues none", async () => {
    for (const [w, product] of [[nurse, "NURSE"], [physio, "PHYSIO"]] as const) {
      for (const [type, data] of Object.entries(SAMPLE)) assert.equal(await emitVerticalEvent({ prisma: p, flags: on, outbox }, { tenantId: w.tenantId, type: type as VerticalEventType, aggregateId: `x-${type}`, data }), true, `${product} ${type}`);
      const rows = await queued(w.tenantId);
      assert.equal(rows.length, 5);
      for (const r of rows) {
        const env = { eventId: r.id, type: r.type, aggregateType: r.aggregateType, aggregateId: r.aggregateId, target: r.target, occurredAt: r.createdAt.toISOString(), data: r.payload };
        const v = validateEvent(r.type, env);
        assert.ok(v.valid, `${r.type}: ${v.valid ? "" : v.errors.join("; ")}`);
        assert.equal((r.payload as { product: string }).product, product);
        assert.equal((r.payload as { orgRef: string }).orgRef, w.tenantId);
        assert.equal(r.target, "KIORLY");
        assert.doesNotMatch(JSON.stringify(r.payload), /answers"|"score"|phone|email|firstName/);
      }
    }
    for (const [type, data] of Object.entries(SAMPLE)) assert.equal(await emitVerticalEvent({ prisma: p, flags: on, outbox }, { tenantId: general.tenantId, type: type as VerticalEventType, aggregateId: `x-${type}`, data }), false);
    assert.equal((await queued(general.tenantId)).length, 0);
  });

  it("a payload that does not match the contract is refused, never queued", async () => {
    await assert.rejects(() => emitVerticalEvent({ prisma: p, flags: on, outbox }, { tenantId: nurse.tenantId, type: "AssessmentScored", aggregateId: "bad", data: { recordId: "r" } }), /does not match the contract/);
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId: nurse.tenantId, aggregateId: "bad" } }), 0);
  });
});
