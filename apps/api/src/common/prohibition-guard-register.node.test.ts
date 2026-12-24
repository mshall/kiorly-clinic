/* G01 governance: the prohibition guard register (launch-gates/traceability/prohibition-guard-register.json) is only useful if it stays true.
   This test verifies every enforcement it names: the file exists, the marker text is still in it, a "test" enforcement sits in a file that a CI path actually runs,
   and the strength label is honest (GUARDED needs a CI-wired test, POLICY_ONLY must not claim a test). Deleting a guard, renaming its test or hollowing it out
   fails here on any code PR, even when the guard's own workflow is path-triggered. A self-test proves the verifier rejects a mutated register.
   The register lists generic rule classes only; ledger row ids and titles are private and never appear here. It never marks a gate or a ledger row. */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

type Enforcement = { type: "test" | "ci" | "code" | "script" | "policy"; path: string; marker: string; ciWiring: string };
type Guard = { id: string; rule: string; strength: string; enforcement: Enforcement[]; gaps?: string; attestation?: string; lane?: string };
type Register = { schemaVersion: number; kind: string; guards: Guard[] };

const root = join(__dirname, "..", "..", "..", "..");
const registerPath = "launch-gates/traceability/prohibition-guard-register.json";
const STRENGTHS = ["GUARDED", "GUARDED_LOCAL", "PARTIAL", "POLICY_ONLY", "OTHER_LANE"];
const WIRINGS = ["PR", "PATH_TRIGGERED", "LOCAL_OR_UNKNOWN", "n/a"];
const WIRED = ["PR", "PATH_TRIGGERED"];
/** Files a test enforcement may live in, so a "test" is really a test that a runner discovers. */
const TEST_FILE = /(\.node\.test\.ts|\.integration\.test\.ts|\.test\.mjs|\.test\.ts)$/;
/** Row ids and titles are private: a register that carries a ledger row id (S99-R999 shape) fails. */
const ROW_ID = /\bS\d{2}-R\d{3}\b/;

export function verifyRegister(reg: Register, read: (p: string) => string | null): string[] {
  const errs: string[] = [];
  if (reg.kind !== "prohibition-guard-register" || reg.schemaVersion !== 1) errs.push("wrong kind or schemaVersion");
  const ids = new Set<string>();
  for (const g of reg.guards) {
    if (ids.has(g.id)) errs.push(`${g.id}: duplicate id`);
    ids.add(g.id);
    if (!STRENGTHS.includes(g.strength)) errs.push(`${g.id}: unknown strength ${g.strength}`);
    if (ROW_ID.test(JSON.stringify(g))) errs.push(`${g.id}: carries a private ledger row id`);
    for (const e of g.enforcement) {
      if (!WIRINGS.includes(e.ciWiring)) errs.push(`${g.id}: bad ciWiring ${e.ciWiring}`);
      const src = read(e.path);
      if (src === null) { errs.push(`${g.id}: ${e.path} does not exist`); continue; }
      if (!e.marker || !src.includes(e.marker)) errs.push(`${g.id}: marker "${e.marker}" not found in ${e.path}`);
      if (e.type === "test" && !TEST_FILE.test(e.path)) errs.push(`${g.id}: ${e.path} is not a test file a runner discovers`);
    }
    const tests = g.enforcement.filter((e) => e.type === "test");
    if (g.strength === "GUARDED" && !tests.some((e) => WIRED.includes(e.ciWiring))) errs.push(`${g.id}: GUARDED needs a CI-wired test`);
    if (g.strength === "GUARDED_LOCAL" && tests.length === 0) errs.push(`${g.id}: GUARDED_LOCAL needs a test`);
    if (g.strength === "PARTIAL" && (!g.gaps || g.enforcement.length === 0)) errs.push(`${g.id}: PARTIAL needs an enforcement and a stated gap`);
    if (g.strength === "POLICY_ONLY" && (tests.length > 0 || g.attestation !== "COORDINATOR_DECISION")) errs.push(`${g.id}: POLICY_ONLY must claim no test and defer to the coordinator`);
    if (g.strength === "OTHER_LANE" && !g.lane) errs.push(`${g.id}: OTHER_LANE needs a lane`);
  }
  return errs;
}

const readFromRepo = (p: string): string | null => (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : null);
const register = JSON.parse(readFileSync(join(root, registerPath), "utf8")) as Register;

describe("prohibition guard register stays true", () => {
  it("every enforcement exists, still contains its marker, and every strength label is honest", () => {
    assert.deepEqual(verifyRegister(register, readFromRepo), []);
  });

  it("the register covers the required rule classes", () => {
    const all = register.guards.map((g) => g.id);
    assert.ok(all.length >= 20);
    const strong = register.guards.filter((g) => g.strength === "GUARDED").length;
    assert.ok(strong >= 12, `expected at least 12 GUARDED classes, found ${strong}`);
    assert.ok(register.guards.some((g) => g.strength === "POLICY_ONLY"), "policy-only classes must stay visible, never hidden");
  });

  it("the verifier rejects a mutated register (missing file, removed marker, dishonest strength, row id leak)", () => {
    const base = JSON.parse(JSON.stringify(register)) as Register;
    const g = base.guards.find((x) => x.id === "PG-07")!;
    const missing = verifyRegister(base, (p) => (p === g.enforcement[0].path ? null : readFromRepo(p)));
    assert.ok(missing.some((e) => /does not exist/.test(e)));
    const hollow = verifyRegister(base, (p) => { const s = readFromRepo(p); return p === g.enforcement[0].path && s ? s.replaceAll(g.enforcement[0].marker, "x") : s; });
    assert.ok(hollow.some((e) => /not found/.test(e)));
    const lied = JSON.parse(JSON.stringify(base)) as Register;
    lied.guards.find((x) => x.id === "PG-14")!.strength = "GUARDED";
    assert.ok(verifyRegister(lied, readFromRepo).some((e) => /GUARDED needs a CI-wired test/.test(e)));
    const wired = JSON.parse(JSON.stringify(base)) as Register;
    wired.guards.find((x) => x.id === "PG-13")!.strength = "GUARDED";
    assert.ok(verifyRegister(wired, readFromRepo).some((e) => /GUARDED needs a CI-wired test/.test(e)), "a local-only test cannot make a class GUARDED");
    const leak = JSON.parse(JSON.stringify(base)) as Register;
    leak.guards[0].rule += " S99-R999";
    assert.ok(verifyRegister(leak, readFromRepo).some((e) => /private ledger row id/.test(e)));
  });
});
