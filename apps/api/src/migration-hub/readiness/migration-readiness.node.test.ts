import assert from "node:assert/strict";
import { test } from "node:test";
import { computeMigrationReadiness } from "./migration-readiness.core";

test("scores high when authorized, lawful export, production connector, small volume", () => {
  const r = computeMigrationReadiness({
    compatibilityScore: 25,
    estimatedRecordCount: 1000,
    connectorMaturity: "PRODUCTION",
    authorizedAccessConfirmed: true,
    hasLawfulExportPath: true,
  });
  assert.equal(r.score, 100);
  assert.deepEqual(r.blockers, []);
});

test("caps score and blocks without authorization", () => {
  const r = computeMigrationReadiness({
    compatibilityScore: 25,
    estimatedRecordCount: 1000,
    connectorMaturity: "PRODUCTION",
    authorizedAccessConfirmed: false,
    hasLawfulExportPath: true,
  });
  assert.ok(r.score <= 40);
  assert.ok(r.blockers.includes("authorization_required"));
});

test("UNTESTED connector adds blocker and zero connector points", () => {
  const r = computeMigrationReadiness({
    compatibilityScore: 10,
    estimatedRecordCount: 100,
    connectorMaturity: "UNTESTED",
    authorizedAccessConfirmed: true,
    hasLawfulExportPath: true,
  });
  assert.equal(r.components.connector, 0);
  assert.ok(r.blockers.includes("connector_untested"));
});
