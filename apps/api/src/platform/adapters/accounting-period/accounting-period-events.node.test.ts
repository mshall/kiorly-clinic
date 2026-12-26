import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { ACCOUNTING_PERIOD_EVENT_TYPES } from "@kiorly/contracts";
import {
  PERIOD_EVENT_TYPES,
  adjustmentPostedData,
  closeApprovedData,
  closeRequestedData,
  eventActorRole,
  guardDecisionAuditedData,
  readinessEvaluatedData,
  reopenApprovedData,
  reopenRequestedData,
  stateChangedData,
  type EventBase,
} from "./accounting-period-events";

const EVENTS_DIR = join(dirname(createRequire(join(process.cwd(), "package.json")).resolve("@kiorly/contracts/package.json")), "events");
const at = new Date("2027-02-10T10:00:00.000Z");
const base: EventBase = { tenantId: "t1", ledgerId: "c1", periodKind: "MONTH", periodId: "p1", actorRole: "FINANCE_MANAGER", actorRef: "u1" };

describe("accounting period outbox events (contracts 2.24.0 names and data shapes)", () => {
  it("uses exactly the eight contracts event names", () => {
    assert.deepEqual(Object.values(PERIOD_EVENT_TYPES).sort(), [...ACCOUNTING_PERIOD_EVENT_TYPES].sort());
  });

  const samples: Record<string, Record<string, unknown>> = {
    [PERIOD_EVENT_TYPES.state_changed]: stateChangedData(base, { periodId: "p1", fromState: "OPEN", toState: "SOFT_CLOSED", transitionEvent: "SOFT_CLOSE", version: 2, reopenCount: 0, changedAt: at }),
    [PERIOD_EVENT_TYPES.close_requested]: closeRequestedData(base, { periodId: "p1", closeRunId: "r1", readinessFingerprint: "f".repeat(64), canFinalise: false, blockerCount: 3, exceptionCount: 0, requestedAt: at }),
    [PERIOD_EVENT_TYPES.close_approved]: closeApprovedData(base, { periodId: "p1", closeRunId: "r1", resultingState: "HARD_CLOSED", fingerprint: "f".repeat(64), totalsByCurrency: [{ currency: "EGP", netMinor: 100 }], exceptionCount: 0, reopenCount: 0, approvedAt: at }),
    [PERIOD_EVENT_TYPES.reopen_requested]: reopenRequestedData(base, { periodId: "p1", reopenRequestId: "q1", reasonCode: "LATE_ENTRY", scopeKind: "ENTRY_REFS", windowStart: at, windowEnd: new Date(at.getTime() + 3600_000), requestedAt: at }),
    [PERIOD_EVENT_TYPES.reopen_approved]: reopenApprovedData(base, { periodId: "p1", reopenRequestId: "q1", approvalCount: 1, windowStart: at, windowEnd: new Date(at.getTime() + 3600_000), approvedAt: at }),
    [PERIOD_EVENT_TYPES.readiness_evaluated]: readinessEvaluatedData(base, { periodId: "p1", closeRunId: "r1", inputFingerprint: "f".repeat(64), canFinalise: false, checks: [{ checkId: "UNRESOLVED_REFUNDS", severity: "BLOCKER", material: true, count: 1 }], totalsByCurrency: [{ currency: "EGP", netMinor: 100 }], evaluatedAt: at }),
    [PERIOD_EVENT_TYPES.adjustment_posted]: adjustmentPostedData(base, { periodId: "p1", adjustmentId: "a1", adjustmentKind: "CORRECTION", originalPeriodId: "p0", postedPeriodId: "p1", currency: "EGP", signedMinor: -5000, postedAt: at }),
    [PERIOD_EVENT_TYPES.guard_decision_audited]: guardDecisionAuditedData(base, { periodId: "p1", mode: "SHADOW", decision: "WOULD_REFUSE", refusalCode: "POSTING_PERIOD_CLOSED", writeSite: "revenue.amend", count: 1, windowStart: at, windowEnd: at, occurredAt: at }),
  };

  for (const [type, data] of Object.entries(samples)) {
    it(`${type}: carries every required contracts field, envelope vocabulary, no patient or free-text data`, () => {
      const schema = JSON.parse(readFileSync(join(EVENTS_DIR, `${type}.schema.json`), "utf8")) as { properties: { data: { required: string[]; properties: Record<string, { additionalProperties?: boolean }> } } };
      const required = schema.properties.data.required;
      for (const k of required) assert.ok(k in data, `${type} missing required ${k}`);
      assert.equal(data.eventVersion, 1);
      assert.equal(data.tenantId, "t1");
      assert.equal(data.ledgerId, "c1");
      assert.equal(data.sourceProduct, "clinic");
      assert.equal(data.periodKind, "MONTH");
      assert.equal(data.actorRole, "FINANCE_MANAGER");
      assert.equal(data.actorRef, "u1");
      assert.ok(typeof data.correlationId === "string" && data.correlationId.length > 0);
      const keys = Object.keys(data);
      for (const forbidden of ["patientId", "entryId", "reasonText", "justification", "email", "actorName", "entryDetail", "lines"]) assert.ok(!keys.includes(forbidden), `${type} leaked ${forbidden}`);
      const allowed = new Set(Object.keys(schema.properties.data.properties));
      for (const k of keys) assert.ok(allowed.has(k), `${type} has unexpected field ${k}`);
    });
  }

  it("maps engine roles onto the closed event enum (no cashier role in events; accountant of record reports as ACCOUNTANT)", () => {
    assert.equal(eventActorRole("FINANCE_MANAGER"), "FINANCE_MANAGER");
    assert.equal(eventActorRole("ACCOUNTANT_OF_RECORD"), "ACCOUNTANT");
    assert.equal(eventActorRole("CASHIER"), "ADMIN");
    assert.equal(eventActorRole("SUPPORT"), "SUPPORT");
    assert.equal(eventActorRole("SYSTEM"), "SYSTEM");
    assert.ok(!("patientId" in samples[PERIOD_EVENT_TYPES.readiness_evaluated]!));
  });
});
