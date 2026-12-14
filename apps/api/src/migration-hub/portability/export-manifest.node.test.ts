import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPortabilityManifest,
  validatePortabilityManifestCompleteness,
} from "./export-manifest.core";

test("builds marketplace-independent export manifest without PHI payload", () => {
  const m = buildPortabilityManifest({
    tenantId: "t1",
    format: "JSON",
    entities: [{ entity: "patients", recordCount: 12, checksum: "abc" }],
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  assert.equal(m.version, "1.0");
  assert.equal(m.marketplaceIndependent, true);
  assert.equal(m.entities[0].recordCount, 12);
  assert.ok(m.notes.some((n) => n.toLowerCase().includes("no phi")));
  assert.ok(m.notes.some((n) => n.toLowerCase().includes("checksum")));
});

test("rejects empty entities", () => {
  assert.throws(() => buildPortabilityManifest({ tenantId: "t1", format: "CSV_ZIP", entities: [] }));
});

test("completeness: entities required, checksums optional", () => {
  const noChecksum = buildPortabilityManifest({
    tenantId: "t1",
    format: "JSON",
    entities: [
      { entity: "patients", recordCount: 2 },
      { entity: "appointments", recordCount: 0 },
    ],
  });
  const r = validatePortabilityManifestCompleteness(noChecksum);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.checksumCoverage, "none");
});

test("completeness: full checksum coverage when all entities have sha256", () => {
  const hex = "a".repeat(64);
  const m = buildPortabilityManifest({
    tenantId: "t1",
    format: "CSV_ZIP",
    entities: [
      { entity: "patients", recordCount: 1, checksum: hex },
      { entity: "staff", recordCount: 3, checksum: "b".repeat(64) },
    ],
  });
  const r = validatePortabilityManifestCompleteness(m);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.checksumCoverage, "full");
});

test("completeness: partial checksum coverage", () => {
  const m = buildPortabilityManifest({
    tenantId: "t1",
    format: "JSON",
    entities: [
      { entity: "patients", recordCount: 1, checksum: "c".repeat(64) },
      { entity: "appointments", recordCount: 2 },
    ],
  });
  const r = validatePortabilityManifestCompleteness(m);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.checksumCoverage, "partial");
});

test("completeness: rejects invalid checksum shape", () => {
  const m = buildPortabilityManifest({
    tenantId: "t1",
    format: "JSON",
    entities: [{ entity: "patients", recordCount: 1, checksum: "not-a-sha" }],
  });
  const r = validatePortabilityManifestCompleteness(m);
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.reasons.some((x) => x.startsWith("invalid_checksum")));
});

test("completeness: rejects scope mismatch", () => {
  const m = buildPortabilityManifest({
    tenantId: "t1",
    format: "JSON",
    entities: [{ entity: "patients", recordCount: 1 }],
  });
  m.scope.entities = ["patients", "ghost"];
  const r = validatePortabilityManifestCompleteness(m);
  assert.equal(r.ok, false);
});
