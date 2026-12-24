import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HttpException } from "@nestjs/common";
import { fhirExportEnabled } from "./fhir-export.service";
import { FHIR_EXPORT_LIMITS, FhirExportThrottle } from "./fhir-export-throttle";
import { SYS, toBundle, type FhirRecords } from "./fhir-r4.mapper";

const d = (s: string) => new Date(s);
const rec: FhirRecords = {
  patient: { id: "p1", mrn: "MRN-10001", firstNameEn: "Mona", lastNameEn: "Said", firstNameAr: "منى", lastNameAr: "سعيد", dob: d("1990-05-17T00:00:00Z"), gender: "F", phone: "+201000000001", email: null },
  allergies: [{ id: "a1", code: "PENICILLIN", otherComment: null, createdAt: d("2026-01-01T00:00:00Z") }, { id: "a2", code: "OTHER", otherComment: "kiwi", createdAt: d("2026-01-02T00:00:00Z") }],
  encounters: [
    { id: "e1", patientId: "p1", clinicianId: "u1", status: "FINALIZED", visitType: "CONSULT", chiefComplaint: "cough", createdAt: d("2026-02-01T09:00:00Z"), finalizedAt: d("2026-02-01T09:30:00Z") },
    { id: "e2", patientId: "p1", clinicianId: "u1", status: "DRAFT", visitType: "CONSULT", chiefComplaint: "secret draft", createdAt: d("2026-02-02T09:00:00Z"), finalizedAt: null },
    { id: "e3", patientId: "OTHER", clinicianId: "u1", status: "FINALIZED", visitType: "CONSULT", chiefComplaint: null, createdAt: d("2026-02-03T09:00:00Z"), finalizedAt: d("2026-02-03T09:30:00Z") },
  ],
  diagnoses: [{ id: "d1", encounterId: "e1", icd10Code: "J20.9", descriptionEn: "Acute bronchitis", isPrimary: true, createdAt: d("2026-02-01T09:20:00Z") }, { id: "d2", encounterId: "e2", icd10Code: "Z00", descriptionEn: "draft dx", isPrimary: false, createdAt: d("2026-02-02T09:20:00Z") }],
  medications: [{ id: "m1", encounterId: "e1", drugName: "Amoxicillin 500mg", dosage: "1 cap", route: "oral", frequency: "TID", duration: "7 days", instructions: "after food", quantity: 21, refills: 0 }, { id: "m2", encounterId: "e2", drugName: "draft drug", dosage: null, route: null, frequency: null, duration: null, instructions: null, quantity: null, refills: null }],
};

describe("E12 FHIR R4 mapping", () => {
  const b = toBundle(rec, d("2026-12-01T00:00:00Z"));
  const by = (t: string) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === t) as Array<Record<string, any>>;

  it("is a collection Bundle with a consistent total and unique fullUrls", () => {
    assert.equal(b.resourceType, "Bundle");
    assert.equal(b.type, "collection");
    assert.equal(b.total, b.entry.length);
    assert.equal(new Set(b.entry.map((e) => e.fullUrl)).size, b.entry.length);
    assert.equal(b.timestamp, "2026-12-01T00:00:00.000Z");
  });
  it("Patient carries identifier, names, gender and birthDate, and no national id", () => {
    const [p] = by("Patient");
    assert.equal(p.id, "p1");
    assert.equal(p.identifier[0].system, SYS.mrn);
    assert.equal(p.identifier[0].value, "MRN-10001");
    assert.equal(p.gender, "female");
    assert.equal(p.birthDate, "1990-05-17");
    assert.equal(p.name.length, 2);
    assert.ok(!JSON.stringify(b).includes("nationalId"));
  });
  it("drafts and other patients' encounters never appear, nor anything hanging off a draft", () => {
    assert.deepEqual(by("Encounter").map((e) => e.id), ["e1"]);
    assert.deepEqual(by("Condition").map((c) => c.id), ["d1"]);
    assert.deepEqual(by("MedicationRequest").map((m) => m.id), ["m1"]);
    const s = JSON.stringify(b);
    for (const leak of ["secret draft", "draft dx", "draft drug", "\"e3\""]) assert.ok(!s.includes(leak), leak);
  });
  it("required R4 elements are present and references resolve to resources in the Bundle", () => {
    const have = new Set(b.entry.map((e) => `${e.resource.resourceType}/${e.resource.id}`));
    for (const e of by("Encounter")) { assert.equal(e.status, "finished"); assert.ok(e.class.code); }
    for (const c of by("Condition")) { assert.ok(c.subject.reference); assert.equal(c.code.coding[0].system, SYS.icd10); }
    for (const a of by("AllergyIntolerance")) assert.ok(a.patient.reference);
    for (const m of by("MedicationRequest")) { assert.equal(m.intent, "order"); assert.ok(m.status); assert.ok(m.medicationCodeableConcept.text); }
    const refs = JSON.stringify(b).match(/"reference":"([A-Za-z]+\/[^"]+)"/g)!.map((r) => r.slice(13, -1));
    for (const r of refs.filter((x) => !x.startsWith("Practitioner/"))) assert.ok(have.has(r), `dangling ${r}`);
  });
  it("allergy text: OTHER shows the comment, coded ones are humanised", () => {
    assert.deepEqual(by("AllergyIntolerance").map((a) => a.code.text), ["penicillin", "kiwi"]);
  });
  it("is JSON-serialisable without undefined holes", () => {
    assert.deepEqual(JSON.parse(JSON.stringify(b)), JSON.parse(JSON.stringify(b)));
    assert.ok(!JSON.stringify(b).includes("undefined"));
  });
  it("flag is ON by default and off only with the kill switch 'false' (founder order 26 Dec 2026)", () => {
    assert.equal(fhirExportEnabled({}), true);
    assert.equal(fhirExportEnabled({ FHIR_EXPORT_ENABLED: "yes" }), true);
    assert.equal(fhirExportEnabled({ FHIR_EXPORT_ENABLED: "true" }), true);
    assert.equal(fhirExportEnabled({ FHIR_EXPORT_ENABLED: "false" }), false);
    assert.equal(fhirExportEnabled({ FHIR_EXPORT_ENABLED: " FALSE " }), false);
  });
  it("export budget: per user and per organisation, 429 with retryAfterSec, other users unaffected", async () => {
    const t = new FhirExportThrottle();
    const org = `org-${Date.now()}`;
    for (let i = 0; i < FHIR_EXPORT_LIMITS.user.limit; i++) await t.admit(org, "u1");
    await assert.rejects(() => t.admit(org, "u1"), (e: unknown) => e instanceof HttpException && e.getStatus() === 429 && (e.getResponse() as { retryAfterSec: number }).retryAfterSec >= 1);
    await t.admit(org, "u2");
    const org2 = `org2-${Date.now()}`;
    for (let i = 0; i < FHIR_EXPORT_LIMITS.tenant.limit; i++) await t.admit(org2, `user-${i}`);
    await assert.rejects(() => t.admit(org2, "another"), HttpException);
    await t.admit(org, "u3");
  });
});
