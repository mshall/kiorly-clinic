import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import nodeTest from "node:test";
import type { ClinicSources } from "./clinic-snapshot";

// The engine is a private package: without it (CI, forks) these cases are skipped, not failed.
const installed = existsSync(new URL("../../../node_modules/@kiorly/health-twin/package.json", import.meta.url));
const { clinicSnapshot } = installed ? await import("./clinic-snapshot") : ({} as typeof import("./clinic-snapshot"));
const test = (name: string, fn: () => void) => nodeTest(name, { skip: !installed }, fn);

const base: ClinicSources = {
  tenantId: "t1",
  patientId: "p1",
  patient: { firstNameEn: "Test", lastNameEn: "Patient", firstNameAr: "مريض", lastNameAr: "تجريبي", mrn: "SYN-1", gender: "female" },
  summary: {
    allergies: [{ code: "PENICILLIN" }],
    activeProblems: [{ id: "a1", labelEn: "Hypertension", labelAr: "ارتفاع ضغط الدم", icd10Code: "I10", createdAt: "2026-01-05T00:00:00Z" }],
    currentMedications: [{ drugName: "Drug A", dosage: "5 mg", frequency: "daily", encounterId: "e1", asOf: "2026-02-01T00:00:00Z" }],
    lastVitals: { at: "2026-02-01T00:00:00Z", heartRate: 72, bpSystolic: 120, bpDiastolic: null },
  },
  timeline: [
    { type: "VISIT", at: "2026-02-01T00:00:00Z", encounterId: "e1" },
    { type: "INVOICE", at: "2026-02-01T00:00:00Z" },
    { type: "MESSAGE", at: "2026-02-01T00:00:00Z" },
  ],
  locale: "en",
  now: "2026-03-01T00:00:00Z",
};

test("maps authorized records without inventing anatomy, ranges or normality", () => {
  const s = clinicSnapshot(base);
  assert.deepEqual(s.links, []);
  assert.equal(s.findings[0].anatomy, undefined);
  assert.equal(s.findings[0].status, "attention");
  assert.deepEqual(s.observations.map((o) => o.label), ["Heart rate", "Drug A"]);
  assert.ok(s.observations.every((o) => !o.referenceRange));
  assert.deepEqual(s.timeline.map((e) => e.kind), ["visit"]);
  assert.ok([...s.observations, ...s.findings, ...s.timeline].every((r) => r.tenantId === "t1" && r.patientId === "p1"));
  assert.equal(s.capabilities.labs, "unavailable");
});

test("a failed source is an error, not an empty record", () => {
  const s = clinicSnapshot({ ...base, summary: undefined, timeline: [] });
  assert.equal(s.capabilities.conditions, "error");
  assert.equal(s.capabilities.allergies, "error");
  assert.equal(s.capabilities.timeline, "empty");
});

test("Arabic names and labels", () => {
  const s = clinicSnapshot({ ...base, locale: "ar" });
  assert.equal(s.header?.displayName, "مريض تجريبي");
  assert.equal(s.findings[0].title, "ارتفاع ضغط الدم");
});
