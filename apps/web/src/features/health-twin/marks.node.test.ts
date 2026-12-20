import assert from "node:assert/strict";
import { test } from "node:test";
import type { PatientHealthSnapshot } from "@kiorly/health-twin/contracts";
import { applyMarks, clinicalMarks, marksFor, viewMode, type TwinMarks } from "./marks";

const response: TwinMarks = {
  tenantId: "t1",
  patientId: "p1",
  asOf: "2026-03-01T00:00:00Z",
  canConfirm: true,
  marks: [
    { confirmationId: "c1", recordType: "active-problem", recordId: "a1", sourceSystem: "Kiorly Clinic", effectiveAt: "2026-01-05T00:00:00Z", recordedAt: "2026-01-05T00:00:00Z", title: "Synthetic problem", status: "attention", anatomy: [{ anatomyId: "organ.liver", confirmedBy: "clinician" }] },
    { recordType: "dental-chart-tooth", recordId: "d1", sourceSystem: "Kiorly Clinic", effectiveAt: "2026-02-01T00:00:00Z", recordedAt: "2026-02-01T00:00:00Z", title: "Tooth 36: CARIES", status: "not_assessed", anatomy: [{ system: "FDI", code: "36", confirmedBy: "source-code" }] },
  ],
};
const empty = { tenantId: "t1", patientId: "p1", findings: [], links: [] } as unknown as PatientHealthSnapshot;
const known = new Set(["organ.liver"]);

test("a response for another patient or organization is dropped", () => {
  assert.equal(marksFor(response, "t1", "p1"), response);
  assert.equal(marksFor(response, "t1", "p2"), undefined);
  assert.equal(marksFor(response, "t2", "p1"), undefined);
});

test("only authorized structures the model has are painted, and the mode says so", () => {
  assert.equal(viewMode(empty), "reference");
  const painted = applyMarks(empty, response.marks, known, "en");
  assert.deepEqual(painted.links.map((l) => [l.anatomyId, l.sourceRecordId, l.mapping.method]), [["organ.liver", "a1", "clinician"]]);
  assert.equal(viewMode(painted), "record");
  assert.equal(viewMode(applyMarks(empty, response.marks, new Set(), "en")), "reference");
  assert.equal(empty.findings.length, 0, "the input snapshot is not changed");
});

test("coded teeth reach specialty modules with their code", () => {
  const c = clinicalMarks(response, "en");
  assert.deepEqual(c.records[1].anatomy, [{ system: "FDI", code: "36", confirmedBy: "source-code" }]);
  assert.ok(c.records.every((r) => r.tenantId === "t1" && r.patientId === "p1"));
});
