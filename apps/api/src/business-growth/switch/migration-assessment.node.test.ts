import assert from "node:assert/strict";
import { test } from "node:test";
import { assessMigration, canMarkMigrationSuccessful } from "./migration-assessment.core";
import { getConnector, listConnectors } from "./connector-registry.core";

test("standard free-eligible assessment for small CSV export clinic", () => {
  const r = assessMigration({
    existingSoftware: "Legacy desktop",
    deploymentType: "DESKTOP",
    databaseTechnology: "Access",
    exportAvailable: true,
    estimatedRecordCount: 1200,
    branchCount: 1,
    activeUsers: 4,
    criticalWorkflows: 3,
    hasOfficialApi: false,
    proprietaryLocked: false,
    authorizedAccessConfirmed: true,
  });
  assert.equal(r.complexity, "STANDARD");
  assert.equal(r.freeStandardEligible, true);
  assert.deepEqual(r.estimatedBusinessDays, { min: 2, max: 7 });
});

test("blocks without authorization or lawful export", () => {
  const r = assessMigration({
    existingSoftware: "Closed HIS",
    deploymentType: "ON_PREM",
    databaseTechnology: "UNKNOWN",
    exportAvailable: false,
    estimatedRecordCount: 100000,
    branchCount: 8,
    activeUsers: 80,
    criticalWorkflows: 12,
    hasOfficialApi: false,
    proprietaryLocked: true,
    authorizedAccessConfirmed: false,
  });
  assert.equal(r.complexity, "BLOCKED");
  assert.ok(r.blockers.includes("provider_authorization_required"));
});

test("cannot mark successful with critical failures", () => {
  const r = canMarkMigrationSuccessful({
    stage: "CUTOVER",
    criticalValidationFailures: 2,
    providerAccepted: true,
    validationEvidencePresent: true,
    authorizedAccessRecordPresent: true,
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "critical_data_integrity_failures");
});

test("zero counters without validation evidence are not success", () => {
  const r = canMarkMigrationSuccessful({
    stage: "CUTOVER",
    criticalValidationFailures: 0,
    providerAccepted: true,
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "validation_evidence_missing");
});

test("connector registry lists CSV and refuses claiming proprietary as available", () => {
  assert.ok(listConnectors({ sourceKind: "CSV" }).some((c) => c.id === "csv-utf8"));
  assert.equal(getConnector("proprietary-assess")?.status, "UNSUPPORTED");
});
