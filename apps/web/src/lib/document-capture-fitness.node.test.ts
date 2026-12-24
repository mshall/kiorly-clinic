/**
 * Architecture fitness (W359 / DC-11): no NEW document camera, scanner, picker or canvas image encoder outside the shared
 * Document Capture SDK. The rule, its allowlist (owner and expiry on every row) and its fixture tests live in `scripts/ci/`;
 * this test runs it on the real tree on every web unit run, so it is part of the existing CI test gate (no new check name).
 * Rules and how other repos adopt it: `_docs/document-capture/FITNESS_RULE.md`.
 */
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, it } from "node:test";

const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));
type Engine = { main: (argv: string[], now?: Date) => number };

describe("document capture fitness rule", () => {
  it("finds no unauthorised document capture implementation, stale or expired allowlist entry", async () => {
    const engine = (await import(pathToFileURL(`${repoRoot}scripts/ci/document-capture-fitness.mjs`).href)) as Engine;
    const out: string[] = [];
    const log = console.log, err = console.error;
    console.log = (...a: unknown[]) => { out.push(a.join(" ")); };
    console.error = (...a: unknown[]) => { out.push(a.join(" ")); };
    let status: number;
    try { status = engine.main(["--repo", repoRoot]); } finally { console.log = log; console.error = err; }
    assert.equal(status, 0, out.join("\n"));
    assert.ok(out.some((l) => l.includes("document-capture-fitness: ok")));
  });
});
