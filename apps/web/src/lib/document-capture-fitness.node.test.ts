/**
 * Architecture fitness (W359 / DC-11): no NEW document camera, scanner, picker or canvas image encoder outside the shared
 * Document Capture SDK. The rule, its allowlist (owner and expiry on every row) and its fixture tests live in `scripts/ci/`;
 * this test runs it on the real tree on every web unit run, so it is part of the existing CI test gate (no new check name).
 * Rules and how other repos adopt it: `_docs/document-capture/FITNESS_RULE.md`.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { describe, it } from "node:test";

const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));

describe("document capture fitness rule", () => {
  it("finds no unauthorised document capture implementation, stale or expired allowlist entry", () => {
    const r = spawnSync(process.execPath, [join(repoRoot, "scripts/ci/document-capture-fitness.mjs"), "--repo", repoRoot], { encoding: "utf8" });
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /document-capture-fitness: ok/);
  });
});
