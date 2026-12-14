import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPortabilityManifest } from "./export-manifest.core";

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
});

test("rejects empty entities", () => {
  assert.throws(() => buildPortabilityManifest({ tenantId: "t1", format: "CSV_ZIP", entities: [] }));
});
