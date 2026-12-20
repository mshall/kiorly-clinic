import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { IdentityEventsService, identityOutboxEnabled } from "./identity-events.service";

const dir = join(process.cwd(), "openapi", "events");
const load = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));

describe("identity events on the outbox", () => {
  it("is on by default (G-XP-03 = 4A) and only an explicit off disables it", () => {
    assert.equal(identityOutboxEnabled({}), true);
    assert.equal(identityOutboxEnabled({ PATIENT_IDENTITY_EVENTS_OUTBOX: "on" }), true);
    assert.equal(identityOutboxEnabled({ PATIENT_IDENTITY_EVENTS_OUTBOX: " OFF " }), false);
    assert.equal(identityOutboxEnabled({ PATIENT_IDENTITY_EVENTS_OUTBOX: "" }), true);
  });

  it("enqueues a contract-valid, PII-free envelope and still writes the audit copy", async () => {
    process.env.PATIENT_IDENTITY_EVENTS_OUTBOX = "on";
    try {
      const enq: Array<Record<string, any>> = [];
      const audits: Array<Record<string, any>> = [];
      const svc = new IdentityEventsService({ recordEvent: async (a: any) => { audits.push(a); } } as any, { enqueueEvent: async (i: any) => { enq.push(i); return "ob1"; } } as any);
      await svc.emit("PatientRegistrationCompleted", { tenantId: "t1", resourceId: "reg1", clinicId: "c1" }, { registrationId: "reg1", patientId: "p1", level: "BASIC", channel: "QR" });
      assert.equal(enq.length, 1);
      assert.equal(enq[0].type, "PatientRegistrationCompleted");
      assert.equal(enq[0].aggregateType, "PatientRegistration");
      const ajv = new Ajv2020({ strict: false, allErrors: true });
      addFormats(ajv);
      ajv.addSchema(load("envelope"));
      const validate = ajv.compile(load("PatientRegistrationCompleted"));
      const env = { eventId: "e1", type: enq[0].type, aggregateType: "PatientRegistration", aggregateId: enq[0].aggregateId, target: "KIORLY", occurredAt: new Date().toISOString(), data: { ...enq[0].payload, aggregateType: "PatientRegistration", aggregateId: enq[0].aggregateId } };
      assert.ok(validate(env), JSON.stringify(validate.errors));
      assert.equal(audits[0].metadata.outboxEventId, "ob1");
    } finally {
      delete process.env.PATIENT_IDENTITY_EVENTS_OUTBOX;
    }
  });

  it("a failing outbox never breaks the caller and the audit copy is kept", async () => {
    process.env.PATIENT_IDENTITY_EVENTS_OUTBOX = "on";
    try {
      const audits: unknown[] = [];
      const svc = new IdentityEventsService({ recordEvent: async (a: any) => { audits.push(a); } } as any, { enqueueEvent: async () => { throw new Error("db down"); } } as any);
      await svc.emit("PatientRegistrationFailed", { tenantId: "t1", resourceId: "reg1" }, { registrationId: "reg1", reasonCode: "REJECTED" });
      assert.equal(audits.length, 1);
    } finally {
      delete process.env.PATIENT_IDENTITY_EVENTS_OUTBOX;
    }
  });
});
