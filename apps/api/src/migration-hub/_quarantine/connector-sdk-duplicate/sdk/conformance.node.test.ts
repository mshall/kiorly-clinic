/**
 * Conformance kit: every registered extract adapter must expose capabilities
 * and succeed extractSnapshot against fixtures under _quarantine/connector-sdk-duplicate/fixtures/.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { MH_REGISTERED_EXTRACT_ADAPTERS } from "./adapter-registry.core";
import {
  MH_CONNECTOR_SDK_CONTRACT_VERSION,
  validateExtractManifest,
  type MhConnectorAdapter,
} from "./connector-sdk.core";

const REQUIRED_CAPS = ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "ESTIMATE"] as const;

function fixturesDir(): string {
  return join(__dirname, "..", "fixtures");
}

function fixturePayload(adapter: MhConnectorAdapter): string | Uint8Array {
  const dir = fixturesDir();
  switch (adapter.sourceKind) {
    case "CSV":
      return readFileSync(join(dir, "csv-utf8.patients.csv"), "utf8");
    case "JSON":
      return readFileSync(join(dir, "json-records.patients.json"), "utf8");
    case "XLSX":
      return new Uint8Array(readFileSync(join(dir, "xlsx-basic.patients.xlsx")));
    default:
      throw new Error(`no_fixture_for:${adapter.id}`);
  }
}

for (const adapter of MH_REGISTERED_EXTRACT_ADAPTERS) {
  test(`conformance ${adapter.id}: capabilities + health + assess`, () => {
    const caps = adapter.capabilities();
    for (const c of REQUIRED_CAPS) {
      assert.ok(caps.includes(c), `${adapter.id} missing ${c}`);
    }
    const health = adapter.health();
    assert.equal(health.ok, true);
    assert.equal(health.adapterId, adapter.id);
    assert.equal(health.contractVersion, MH_CONNECTOR_SDK_CONTRACT_VERSION);

    const blocked = adapter.assess({
      authorizedAccessConfirmed: false,
      hasLawfulExportPath: false,
      sourceKind: adapter.sourceKind,
    });
    assert.equal(blocked.feasible, false);

    const ok = adapter.assess({
      authorizedAccessConfirmed: true,
      hasLawfulExportPath: true,
      sourceKind: adapter.sourceKind,
    });
    assert.equal(ok.feasible, true);
    assert.equal(ok.readiness, "EXTRACTION_READY");
  });

  test(`conformance ${adapter.id}: extractSnapshot on fixture + manifest`, () => {
    const payload = fixturePayload(adapter);
    const snap = adapter.extractSnapshot({
      entity: "patients",
      payload,
      extractedAt: "2026-12-14T00:00:00.000Z",
    });
    assert.ok(snap.rows.length >= 1, `${adapter.id} expected rows`);
    assert.equal(snap.manifest.adapterId, adapter.id);
    assert.equal(snap.manifest.recordCount, snap.rows.length);
    assert.equal(snap.manifest.sourceKind, adapter.sourceKind);
    assert.match(snap.manifest.checksumSha256, /^[a-f0-9]{64}$/);
    assert.equal(validateExtractManifest(snap.manifest).ok, true);
    assert.equal(adapter.validateManifest(snap.manifest).ok, true);

    // No invented clinical keys in fixture extract.
    for (const row of snap.rows) {
      for (const key of Object.keys(row)) {
        assert.ok(
          !/diagnos|rx|lab|medication|icd|procedure/i.test(key),
          `${adapter.id} unexpected clinical key ${key}`,
        );
      }
    }

    const schema = adapter.discoverSchema({ payload });
    assert.equal(schema.rowCount, snap.rows.length);
    assert.ok(schema.columns.length >= 1);

    const estimate = adapter.estimate({ payload });
    assert.equal(estimate.estimatedRecords, snap.rows.length);
  });

  test(`conformance ${adapter.id}: synthetic extractSnapshot without payload`, () => {
    const snap = adapter.extractSnapshot({ extractedAt: "1970-01-01T00:00:00.000Z" });
    assert.ok(snap.rows.length >= 1);
    assert.equal(snap.manifest.checksumSha256.length, 64);
  });
}

test("registry lists csv, xlsx, and json adapters", () => {
  const ids = new Set(MH_REGISTERED_EXTRACT_ADAPTERS.map((a) => a.id));
  assert.ok(ids.has("mh-csv-utf8"));
  assert.ok(ids.has("mh-xlsx-basic"));
  assert.ok(ids.has("mh-json-records"));
  assert.equal(MH_REGISTERED_EXTRACT_ADAPTERS.length, 3);
});
