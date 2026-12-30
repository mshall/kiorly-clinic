import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseDesignatedEnv, checkDesignatedTarget, ConfigError } from "./designated-env.mjs";
import { evaluatePass, MAX_EVIDENCE_BYTES } from "./s04-pass-record.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const NOW = Date.parse("2026-12-31T12:00:00Z");
// injected, synthetic placeholders: the real designated-TEST values wait on REG-AHC2-DESIGNATED-TEST-ENV
const CFG = { name: "designated-test-x", host: "tst.example-test.invalid", functionName: "fn-designated-test-seed", maxEvidenceAgeMs: 3_600_000 };
const designated = () => parseDesignatedEnv(CFG);
const ev = (o = {}) => ({
  schema: "s04-pass-evidence/1", label: "TEST_VERIFIED", environmentClass: "TEST", environmentName: CFG.name, host: CFG.host, functionName: CFG.functionName,
  measuredAt: "2026-12-31T11:30:00Z", measuredBy: "founder-paste", applicantStatus: "VERIFIED", applicantReviewQueueStatus: 403,
  summary: { approvedCount: 1, checklistKeys: ["identity", "syndicate_card"], reviewerMfaEnabled: true }, ...o,
});
const run = (e, d = designated()) => evaluatePass({ designated: d, evidence: e, now: NOW });

// ---- designated-env config: injected, no defaults ----------------------------------------------------------------
test("config: all of name, host, functionName, maxEvidenceAgeMs are required; there is no default", () => {
  for (const k of Object.keys(CFG)) { const c = { ...CFG }; delete c[k]; assert.throws(() => parseDesignatedEnv(c), ConfigError, k); }
  assert.throws(() => parseDesignatedEnv(undefined), ConfigError);
  assert.throws(() => parseDesignatedEnv({}), ConfigError);
});
test("config: refuses pilot, production-class, http, userinfo, wildcard and Demo-labelled environments", () => {
  const bad = ["clinics.test.kiorly.com", "api.clinics.test.kiorly.com", "prod.example.com", "live-api.example.com", "pilot.example.com", "kiorly.com", "www.kiorly.com", "https://tst.example-test.invalid", "user@tst.example-test.invalid", "*.example.com", "a b.example.com", ""];
  for (const host of bad) assert.throws(() => parseDesignatedEnv({ ...CFG, host }), ConfigError, host);
  for (const name of ["demo", "Demo-stack", "supplementary-demo", "prod", "live-clinic"]) assert.throws(() => parseDesignatedEnv({ ...CFG, name }), ConfigError, name);
  assert.throws(() => parseDesignatedEnv({ ...CFG, supplementaryDemo: true }), ConfigError);
});
test("config: function name is exact (no wildcard, no spaces) and the age cap is bounded to 24 h", () => {
  for (const functionName of ["fn-*", "fn seed", "", "x".repeat(200), "../fn"]) assert.throws(() => parseDesignatedEnv({ ...CFG, functionName }), ConfigError, functionName);
  for (const maxEvidenceAgeMs of [0, -1, 86_400_001, "1", NaN]) assert.throws(() => parseDesignatedEnv({ ...CFG, maxEvidenceAgeMs }), ConfigError, String(maxEvidenceAgeMs));
});
test("target check: host and function must equal the injected pair; anything else is refused", () => {
  const d = designated();
  assert.deepEqual(checkDesignatedTarget(d, { host: CFG.host, functionName: CFG.functionName }).failed, []);
  assert.deepEqual(checkDesignatedTarget(d, { host: "https://" + CFG.host + "/api" , functionName: CFG.functionName }).failed, []);
  assert.deepEqual(checkDesignatedTarget(d, { host: "other.example-test.invalid", functionName: CFG.functionName }).failed, ["HOST"]);
  assert.deepEqual(checkDesignatedTarget(d, { host: CFG.host, functionName: "fn-other" }).failed, ["FUNCTION"]);
  assert.deepEqual(checkDesignatedTarget(d, { host: "clinics.test.kiorly.com", functionName: "fn-other" }).failed.sort(), ["FUNCTION", "HOST"]);
  assert.deepEqual(checkDesignatedTarget(d, {}).failed.sort(), ["FUNCTION", "HOST"]);
});

// ---- PASS recording ----------------------------------------------------------------------------------------------
test("PASS only when every precondition holds on measured TEST_VERIFIED evidence from the designated environment", () => {
  const r = run(ev());
  assert.equal(r.status, "PASS"); assert.deepEqual(r.reasons, []);
  assert.equal(r.evidenceLabel, "TEST_VERIFIED"); assert.equal(r.measuredBy, "founder-paste"); assert.equal(r.environmentName, CFG.name);
});
test("Demo evidence never counts, whatever else it says (REG-DEMO-NOT-TEST)", () => {
  for (const o of [{ environmentClass: "DEMO" }, { environmentClass: "demo" }, { label: "DEMO_VERIFIED" }, { label: "SUPPLEMENTARY" }, { environmentName: "demo" }, { environmentName: "kiorly-demo-stack" }, { host: "d1ah2uwlpk1js0.cloudfront.net" }]) {
    const r = run(ev(o)); assert.equal(r.status, "PARTIAL", JSON.stringify(o)); assert.ok(r.reasons.length > 0);
  }
});
test("evidence from another host, function or environment name than the injected designated one does not count", () => {
  for (const o of [{ host: "other.example-test.invalid" }, { functionName: "fn-other" }, { environmentName: "designated-test-y" }, { host: "clinics.test.kiorly.com" }]) assert.equal(run(ev(o)).status, "PARTIAL", JSON.stringify(o));
});
test("missing or stale evidence fails closed (stays PARTIAL, never PASS)", () => {
  for (const k of ["label", "environmentClass", "environmentName", "host", "functionName", "measuredAt", "measuredBy", "applicantStatus", "applicantReviewQueueStatus", "summary"]) { const e = ev(); delete e[k]; assert.equal(run(e).status, "PARTIAL", k); }
  assert.equal(run(undefined).status, "PARTIAL"); assert.equal(run(null).status, "PARTIAL"); assert.equal(run("PASS").status, "PARTIAL"); assert.equal(run([]).status, "PARTIAL");
  assert.equal(run(ev({ measuredAt: "2026-12-31T10:59:59Z" })).status, "PARTIAL", "older than the 1 h cap");
  assert.equal(run(ev({ measuredAt: "2026-12-31T11:00:00Z" })).status, "PASS", "exactly at the cap");
  assert.equal(run(ev({ measuredAt: "2026-12-31T12:30:00Z" })).status, "PARTIAL", "from the future");
  assert.equal(run(ev({ measuredAt: "not a date" })).status, "PARTIAL");
});
test("status must be VERIFIED; PENDING is PARTIAL (not FAIL); queue must be 403 for the applicant", () => {
  for (const s of ["PENDING", "REJECTED", "ABSENT", "verified", undefined]) assert.equal(run(ev({ applicantStatus: s })).status, "PARTIAL", String(s));
  for (const q of [200, 401, 404, "403", undefined]) assert.equal(run(ev({ applicantReviewQueueStatus: q })).status, "PARTIAL", String(q));
});
test("pasted summary: exactly one approval, non-empty checklist, reviewer MFA true", () => {
  const s = (o) => ({ approvedCount: 1, checklistKeys: ["identity"], reviewerMfaEnabled: true, ...o });
  for (const bad of [{ approvedCount: 0 }, { approvedCount: 2 }, { approvedCount: "1" }, { checklistKeys: [] }, { checklistKeys: "identity" }, { checklistKeys: ["id entity"] }, { checklistKeys: Array(40).fill("k") }, { reviewerMfaEnabled: false }, { reviewerMfaEnabled: "true" }]) assert.equal(run(ev({ summary: s(bad) })).status, "PARTIAL", JSON.stringify(bad));
});
test("evidence is a strict allow-list: unknown keys, secret-like names anywhere, and oversize input are refused", () => {
  for (const o of [{ extra: 1 }, { password: "x" }, { summary: { approvedCount: 1, checklistKeys: ["a"], reviewerMfaEnabled: true, token: "x" } }, { summary: { approvedCount: 1, checklistKeys: ["a"], reviewerMfaEnabled: true, applicantEmail: "a@b.c" } }]) assert.equal(run(ev(o)).status, "PARTIAL", JSON.stringify(o));
  assert.equal(run(ev({ measuredBy: "x".repeat(MAX_EVIDENCE_BYTES) })).status, "PARTIAL");
  assert.equal(run(ev({ measuredBy: "someone-else" })).status, "PARTIAL");
});
test("result never echoes an evidence value that is not allow-listed", () => {
  const r = run(ev({ password: "Sup3rSecretValue!!" }));
  assert.ok(!JSON.stringify(r).includes("Sup3rSecretValue"));
});

// ---- CLI ---------------------------------------------------------------------------------------------------------
const cli = (args) => spawnSync(process.execPath, [join(HERE, "s04-pass-record.mjs"), ...args], { encoding: "utf8" });
test("CLI: writes the record only on PASS; exit 0 PASS, 3 not PASS, 2 usage; a missing --designated-config is a usage error", () => {
  const dir = mkdtempSync(join(tmpdir(), "s04pr-"));
  try {
    const cfg = join(dir, "cfg.json"), good = join(dir, "good.json"), bad = join(dir, "bad.json"), out = join(dir, "rec.json");
    writeFileSync(cfg, JSON.stringify(CFG)); writeFileSync(good, JSON.stringify(ev({ measuredAt: new Date(Date.now() - 60_000).toISOString() }))); writeFileSync(bad, JSON.stringify(ev({ environmentClass: "DEMO", measuredAt: new Date().toISOString() })));
    let r = cli(["--designated-config", cfg, "--evidence", good, "--out", out]);
    assert.equal(r.status, 0, r.stdout + r.stderr); assert.equal(JSON.parse(readFileSync(out, "utf8")).status, "PASS");
    rmSync(out);
    r = cli(["--designated-config", cfg, "--evidence", bad, "--out", out]);
    assert.equal(r.status, 3, r.stdout + r.stderr); assert.equal(existsSync(out), false, "no record on a non-PASS");
    assert.equal(cli(["--evidence", good]).status, 2);
    assert.equal(cli(["--designated-config", cfg]).status, 2);
    assert.equal(cli(["--designated-config", join(dir, "missing.json"), "--evidence", good]).status, 2);
    assert.equal(cli(["--designated-config", cfg, "--evidence", good, "--password", "x"]).status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
