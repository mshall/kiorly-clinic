import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { buildLabSnapshotContent, digestOfLabContent, labOrderCancelledData, labOrderIssuedData, labOrderSupersededData } from "./lab-order-snapshot";

const dir = join(process.cwd(), "openapi", "events");
const load = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));
const example = (n: string) => JSON.parse(readFileSync(join(dir, "examples", `${n}.example.json`), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(load("envelope"));
const compiled = new Map<string, ReturnType<typeof ajv.compile>>();
const check = (n: string) => {
  if (!compiled.has(n)) compiled.set(n, ajv.compile(load(n)));
  return compiled.get(n)!;
};

const env = (type: string, data: Record<string, unknown>) => ({ eventId: "e1", type, aggregateType: "LabOrderDocument", aggregateId: "ord1", target: "KIORLY", occurredAt: new Date().toISOString(), data: { ...data, aggregateType: "LabOrderDocument", aggregateId: "ord1" } });

function snap(version: number, tests: Parameters<typeof buildLabSnapshotContent>[0]["tests"]) {
  const issuedAt = new Date("2026-11-30T10:00:00Z");
  const c = buildLabSnapshotContent(
    { orderId: "ord1", issuedAt, validUntil: new Date("2026-12-30T10:00:00Z"), priority: "URGENT", collectionType: "HOME", clinicalInfo: "Fasting 8h", preferredLab: { id: "lab1", name: "Lab" }, clinic: { id: "c1", nameEn: "Clinic", nameAr: "عيادة" }, patient: { ref: "p1", name: "P Q" }, prescriber: { userId: "u1", displayName: "Dr A", licenceNo: "L-1", licenceVerified: true, profession: "PHYSICIAN", specialty: "CARDIOLOGY" }, tests },
    version, version > 1 ? "abc" : null,
  );
  const { canonical, digest } = digestOfLabContent(c);
  return { canonicalJson: canonical, digestSha256: digest, version, issuedAt, validUntil: new Date("2026-12-30T10:00:00Z"), trustLevel: "PLATFORM_ATTESTED" };
}
const extra = { encounterId: "enc1", clinicId: "c1", patientRef: "p1", consentToken: "rsc_x" };

describe("L-P1-1 Clinic events validate against kiorly-contracts v1.17.0 (vendored)", () => {
  it("LabOrderIssued v1 with mapped and unmapped tests (unmapped is allowed: no loinc)", () => {
    const v = check("LabOrderIssued");
    const d = labOrderIssuedData(snap(1, [{ nameEn: "Glucose", loincNum: "2345-7", code: "GLU", specimenType: "Serum", fasting: true, unmapped: false }, { nameEn: "Some local test", unmapped: true }]), extra);
    assert.ok(v(env("LabOrderIssued", d)), JSON.stringify(v.errors));
    assert.equal(d.labOrderId, "ord1");
    assert.equal(d.trustLevel, "PLATFORM_ATTESTED");
    assert.equal((d.tests as unknown[]).length, 2);
  });
  it("LabOrderIssued v2 carries the :v2 id, and every field the contract requires", () => {
    const v = check("LabOrderIssued");
    const d = labOrderIssuedData(snap(2, [{ nameEn: "CBC", unmapped: true }]), extra);
    assert.ok(v(env("LabOrderIssued", d)), JSON.stringify(v.errors));
    assert.equal(d.labOrderId, "ord1:v2");
    assert.equal(d.version, 2);
  });
  it("LabOrderCancelled and LabOrderSuperseded", () => {
    const c = check("LabOrderCancelled");
    const cd = labOrderCancelledData({ orderId: "ord1", version: 2, clinicId: "c1", patientRef: "p1", reasonCode: "DUPLICATE", cancelledAt: new Date() });
    assert.ok(c(env("LabOrderCancelled", cd)), JSON.stringify(c.errors));
    const s = check("LabOrderSuperseded");
    const sd = labOrderSupersededData({ orderId: "ord1", version: 1, clinicId: "c1", patientRef: "p1", reasonCode: "TESTS_ADDED", supersededAt: new Date() });
    assert.ok(s(env("LabOrderSuperseded", sd)), JSON.stringify(s.errors));
    assert.equal(sd.supersededBy, "ord1:v2");
  });
  it("the contract rejects an order with no tests or an invalid priority (so the builders cannot drift silently)", () => {
    const v = check("LabOrderIssued");
    const d = labOrderIssuedData(snap(1, [{ nameEn: "Glucose", unmapped: true }]), extra);
    assert.equal(v(env("LabOrderIssued", { ...d, tests: [] })), false);
    assert.equal(v(env("LabOrderIssued", { ...d, priority: "ASAP" })), false);
  });
  it("the five inbound lab events: the contract's own examples validate against the vendored schemas", () => {
    for (const n of ["LabOrderStatusChanged", "LabResultReleased", "LabStructuredResultsShared", "LabCriticalEscalated", "LabReportRevoked"]) {
      const v = check(n);
      assert.ok(v(example(n)), `${n}: ${JSON.stringify(v.errors)}`);
    }
  });
  it("LabCriticalEscalated and LabReportRevoked carry no result values (contract forbids them)", () => {
    const crit = check("LabCriticalEscalated");
    assert.equal(crit({ ...example("LabCriticalEscalated"), data: { ...example("LabCriticalEscalated").data, values: [1] } }), false);
    const rev = check("LabReportRevoked");
    assert.equal(rev({ ...example("LabReportRevoked"), data: { ...example("LabReportRevoked").data, results: [] } }), false);
  });
});
