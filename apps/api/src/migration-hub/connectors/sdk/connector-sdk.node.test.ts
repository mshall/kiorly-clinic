import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MH_CONNECTOR_SDK_CONTRACT_VERSION,
  buildExtractManifest,
  checksumRowsSha256,
  validateExtractManifest,
} from "./connector-sdk.core";

test("checksum is stable for sorted keys", () => {
  const a = checksumRowsSha256([{ b: "2", a: "1" }]);
  const b = checksumRowsSha256([{ a: "1", b: "2" }]);
  assert.equal(a, b);
  assert.match(a, /^[a-f0-9]{64}$/);
});

test("validateExtractManifest rejects bad checksum", () => {
  const m = buildExtractManifest({
    adapterId: "mh-csv-utf8",
    entity: "patients",
    rows: [{ external_id: "x" }],
    sourceKind: "CSV",
  });
  assert.equal(validateExtractManifest(m).ok, true);
  assert.equal(m.contractVersion, MH_CONNECTOR_SDK_CONTRACT_VERSION);
  const bad = { ...m, checksumSha256: "short" };
  const r = validateExtractManifest(bad);
  assert.equal(r.ok, false);
});
