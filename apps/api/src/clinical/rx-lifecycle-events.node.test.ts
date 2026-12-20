import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { isRxCancelReasonCode, prescriptionCancelledData, prescriptionSupersededData, rxPrescriptionId, enqueueRxLifecycleEvent, RX_CANCEL_REASON_CODES } from "./rx-lifecycle-events";
import { OUTBOX_EVENT } from "../messaging/outbox-event-types";

const dir = join(process.cwd(), "openapi", "events");
const load = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(load("envelope"));
const cancelled = ajv.compile(load("PrescriptionCancelled"));
const superseded = ajv.compile(load("PrescriptionSuperseded"));
const env = (type: string, id: string, data: Record<string, unknown>) => ({ eventId: "e1", type, aggregateType: "Prescription", aggregateId: id, target: "KIORLY", occurredAt: new Date().toISOString(), data: { ...data, aggregateType: "Prescription", aggregateId: id } });
const DIGEST = "a".repeat(64);
const at = new Date("2026-11-30T10:00:00Z");

describe("ERX P2-6 lifecycle events (contracts 1.16.0)", () => {
  it("registers the two event types with the contract names", () => {
    assert.equal(OUTBOX_EVENT.PRESCRIPTION_CANCELLED, "PrescriptionCancelled");
    assert.equal(OUTBOX_EVENT.PRESCRIPTION_SUPERSEDED, "PrescriptionSuperseded");
  });
  it("prescription ids follow PrescriptionIssued: v1 is the encounter id, later versions carry :vN", () => {
    assert.equal(rxPrescriptionId("enc1", 1), "enc1");
    assert.equal(rxPrescriptionId("enc1", 3), "enc1:v3");
  });
  it("PrescriptionCancelled validates for every reason code and carries no free text, name or drug", () => {
    for (const reasonCode of RX_CANCEL_REASON_CODES) {
      const d = prescriptionCancelledData({ encounterId: "enc1", version: 2, clinicId: "cl1", patientRef: "pat1", digestSha256: DIGEST, reasonCode, cancelledAt: at, cancelledById: "u1" });
      assert.ok(cancelled(env("PrescriptionCancelled", "enc1:v2", d)), JSON.stringify(cancelled.errors));
      assert.equal(d.prescriptionId, "enc1:v2");
      assert.deepEqual(Object.keys(d).sort(), ["cancelledAt", "cancelledBy", "clinicId", "digestSha256", "encounterId", "patientRef", "prescriptionId", "reasonCode", "version"]);
    }
  });
  it("a malformed digest is dropped, never sent", () => {
    const d = prescriptionCancelledData({ encounterId: "enc1", version: 1, clinicId: "cl1", patientRef: "pat1", digestSha256: "nothex", reasonCode: "OTHER", cancelledAt: at, cancelledById: "u1" });
    assert.equal("digestSha256" in d, false);
    assert.ok(cancelled(env("PrescriptionCancelled", "enc1", d)));
  });
  it("PrescriptionSuperseded names the old and the new version and validates", () => {
    const d = prescriptionSupersededData({ encounterId: "enc1", version: 1, clinicId: "cl1", patientRef: "pat1", digestSha256: DIGEST, reasonCode: "AMENDED", supersededAt: at });
    assert.ok(superseded(env("PrescriptionSuperseded", "enc1", d)), JSON.stringify(superseded.errors));
    assert.equal(d.prescriptionId, "enc1");
    assert.equal(d.supersededBy, "enc1:v2");
    assert.equal(d.supersededByVersion, 2);
    assert.deepEqual(Object.keys(d).sort(), ["clinicId", "digestSha256", "encounterId", "patientRef", "prescriptionId", "reasonCode", "supersededAt", "supersededBy", "supersededByVersion", "version"]);
  });
  it("reason codes are a closed list", () => {
    assert.equal(isRxCancelReasonCode("SAFETY"), true);
    for (const bad of ["safety", "Patient wrote down a long note", "", undefined, null, 3]) assert.equal(isRxCancelReasonCode(bad), false);
  });
  it("sample patients and prescriptions that never left the Clinic write nothing; a repeat writes nothing", async () => {
    const rows: Record<string, unknown>[] = [];
    let leftClinic = false;
    const tx = {
      outboxEvent: {
        findFirst: async (a: { where: Record<string, unknown> }) => (a.where.OR ? (leftClinic ? { id: "x" } : null) : rows.find((r) => r.type === a.where.type && r.aggregateId === a.where.aggregateId) ?? null),
        create: async (a: { data: Record<string, unknown> }) => { rows.push(a.data); return { id: `row${rows.length}` }; },
      },
    } as never;
    const base = { tenantId: "t1", encounterId: "enc1", kind: "CANCELLED" as const, prescriptionId: "enc1", data: { prescriptionId: "enc1" } };
    assert.equal(await enqueueRxLifecycleEvent(tx, { ...base, patientIsSample: false }), null, "never left the Clinic");
    leftClinic = true;
    assert.equal(await enqueueRxLifecycleEvent(tx, { ...base, patientIsSample: true }), null, "sample patient");
    assert.equal(await enqueueRxLifecycleEvent(tx, { ...base, patientIsSample: false }), "row1");
    assert.equal(await enqueueRxLifecycleEvent(tx, { ...base, patientIsSample: false }), null, "idempotent");
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.type, "PrescriptionCancelled");
    assert.equal(rows[0]!.target, "KIORLY");
    assert.equal((rows[0]!.payload as Record<string, unknown>).aggregateType, "Prescription");
  });
});
