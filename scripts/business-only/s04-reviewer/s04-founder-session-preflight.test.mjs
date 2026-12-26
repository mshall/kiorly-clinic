import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs, classifyHost, checkFunctionEnvironment, preflight, main, UsageError, DEMO_HOST, DEMO_HANDLER } from "./s04-founder-session-preflight.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHA = "e171c1bd5314639114e05706f2e0a6716334ea4babd8ee8b471541849b6b0dee";
const FN = "kiorly-clinics-management-demo-DbSeedFnAbC123-XyZ789";
const GOOD_ENV = { SEED_HANDLER_PROTOCOL: "2", SEED_TARGET_ENV: "demo", KIORLY_ENV: "demo", DEMO_SEED_ALLOWED: "true", SEED_ALLOWED_OPERATIONS: "demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer", SEED_EXPECTED_DB_NAME: "clinic_demo", SEED_ARTIFACT_VERSION: "abc123def456" };
const base = (over = {}) => ({ host: [], "test-host": [], "founder-session-id": "FOUNDER-MFA-SESSION-1", "function-name": FN, "expected-code-sha256": SHA, "observed-code-sha256": SHA, "config-file": "cfg.json", ...over });
const run = (args, env = GOOD_ENV) => preflight(args, () => env);
const ids = (r) => r.failed;

test("all preconditions hold -> ok, defaults to the Demo host", () => {
  const r = run(base());
  assert.equal(r.ok, true, JSON.stringify(r.failed));
  assert.ok(r.results.some((x) => x.id === "HOST" && x.detail.includes(DEMO_HOST)));
});

test("refuses without an explicit --founder-session-id (or a malformed one)", () => {
  const a = base(); delete a["founder-session-id"];
  assert.deepEqual(ids(run(a)), ["FOUNDER_SESSION_ID"]);
  for (const bad of ["1", "FOUNDER-MFA-SESSION-", "founder-mfa-session-1", "FOUNDER-MFA-SESSION-1; rm"]) assert.deepEqual(ids(run(base({ "founder-session-id": bad }))), ["FOUNDER_SESSION_ID"]);
  assert.equal(main(["--function-name", FN], { out() {}, err() {} }), 3);
});

test("CodeSha256 mismatch, missing or malformed is refused; case-insensitive match passes", () => {
  assert.ok(ids(run(base({ "observed-code-sha256": "0".repeat(64) }))).includes("CODE_SHA_MATCH"));
  assert.ok(ids(run(base({ "observed-code-sha256": "abc" }))).includes("CODE_SHA_FORMAT"));
  const a = base(); delete a["expected-code-sha256"];
  assert.ok(ids(run(a)).includes("CODE_SHA_FORMAT"));
  assert.equal(run(base({ "observed-code-sha256": SHA.toUpperCase() })).ok, true);
});

test("handler name, when given, must be demo-seed-v2.handler", () => {
  assert.equal(run(base({ "observed-handler": DEMO_HANDLER })).ok, true);
  assert.deepEqual(ids(run(base({ "observed-handler": "demo-seed.handler" }))), ["HANDLER"]);
});

test("function name must be exactly the Demo seed function (pilot/other refused)", () => {
  for (const n of ["kiorly-clinics-management-pilot-DbSeedFnAbC123-XyZ789", "kiorly-clinics-management-demo-DbSeedFn", `${FN}-extra!`, "", "kiorly-clinics-management-test-DbSeedFnAbC-Xyz"]) assert.deepEqual(ids(run(base({ "function-name": n }))), ["DEMO_FUNCTION_NAME"], n);
});

test("hosts: Demo allowed; pilot, production-class, kiorly.com, http, userinfo, unknown and TEST-without-flag refused", () => {
  assert.equal(classifyHost(`https://${DEMO_HOST}/api/v1/health/ready`).kind, "demo");
  const refused = ["https://clinics.test.kiorly.com", "clinics.test.kiorly.com", "api.clinics.test.kiorly.com", "kiorly.com", "www.kiorly.com", "app.kiorly.com", "prod.test.kiorly.com", "live-api.example.com", "pilot.example.com", "http://" + DEMO_HOST, `https://user:pw@${DEMO_HOST}`, "example.com", "other.cloudfront.net", "x.test.kiorly.com", "", `${DEMO_HOST}/../x y`];
  for (const h of refused) assert.equal(classifyHost(h).kind, "refused", h);
  assert.deepEqual(ids(run(base({ host: ["https://clinics.test.kiorly.com"] }))), ["HOST"]);
});

test("--test-host: only *.test.kiorly.com, never the pilot or production-class; always reported", () => {
  assert.equal(classifyHost("sites.test.kiorly.com", { allowTest: true }).kind, "test");
  for (const h of ["clinics.test.kiorly.com", "prod.test.kiorly.com", "kiorly.com", "example.com"]) assert.equal(classifyHost(h, { allowTest: true }).kind === "test", false, h);
  assert.equal(run(base({ "test-host": ["sites.test.kiorly.com"] })).ok, true);
  assert.deepEqual(ids(run(base({ "test-host": ["clinics.test.kiorly.com"] }))), ["TEST_HOST"]);
});

test("function environment: protocol, operation (exact), tags, Demo switch, identity, version", () => {
  assert.equal(checkFunctionEnvironment(GOOD_ENV, "fixture.kx-s04-reviewer").every((r) => r.ok), true);
  const failing = (over) => checkFunctionEnvironment({ ...GOOD_ENV, ...over }, "fixture.kx-s04-reviewer").filter((r) => !r.ok).map((r) => r.id);
  assert.deepEqual(failing({ SEED_HANDLER_PROTOCOL: "1" }), ["PROTOCOL_2"]);
  assert.deepEqual(failing({ SEED_ALLOWED_OPERATIONS: "demo.seed,fixture.*" }), ["OPERATION_ALLOWED"]); // wildcard is not enough
  assert.deepEqual(failing({ SEED_ALLOWED_OPERATIONS: "demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org" }), ["OPERATION_ALLOWED"]); // the deployed W620 image state
  for (const e of ["production", "prod", "prd", "live", "pilot", "prod-eu"]) assert.ok(failing({ SEED_TARGET_ENV: e }).includes("ENV_NOT_PRODUCTION_CLASS"), e);
  assert.ok(failing({ KIORLY_ENV: "production" }).includes("ENV_NOT_PRODUCTION_CLASS"));
  assert.ok(failing({ ENV_TAG: "live" }).includes("ENV_NOT_PRODUCTION_CLASS"));
  assert.deepEqual(failing({ DEMO_SEED_ALLOWED: "false" }), ["DEMO_SEED_ALLOWED"]);
  assert.deepEqual(failing({ SEED_EXPECTED_DB_NAME: "" }), ["DB_IDENTITY"]);
  assert.deepEqual(failing({ SEED_ARTIFACT_VERSION: "unversioned" }), ["ARTIFACT_VERSION"]);
  assert.ok(checkFunctionEnvironment(undefined, "x").some((r) => !r.ok));
});

test("missing or unreadable config file is refused", () => {
  const a = base(); delete a["config-file"];
  assert.deepEqual(ids(run(a)), ["CONFIG_FILE"]);
  assert.deepEqual(ids(preflight(base(), () => { throw new Error("nope"); })), ["CONFIG_FILE"]);
});

test("argv: unknown options and anything secret-like are refused by name; repeatable hosts", () => {
  for (const bad of ["--password", "--reviewer-password", "--totp", "--mfa-code", "--secret", "--token", "--access-key", "--bogus"]) assert.throws(() => parseArgs([bad, "x"]), UsageError, bad);
  assert.throws(() => parseArgs(["positional"]), UsageError);
  assert.throws(() => parseArgs(["--host"]), UsageError);
  assert.deepEqual(parseArgs(["--host", "a", "--host=b", "--json"]).host, ["a", "b"]);
  assert.equal(main(["--password", "hunter2hunter2hunter2"], { out() {}, err() {} }), 2);
});

test("output never contains config values beyond identity fields (no secret leakage)", () => {
  const out = [];
  const env = { ...GOOD_ENV, DB_SECRET_ARN: "arn:aws:secretsmanager:eu-central-1:123456789012:secret:SUPERSECRET-abc", REVIEWER_PASSWORD: "hunter2hunter2hunter2" };
  const r = preflight(base(), () => env);
  out.push(JSON.stringify(r));
  const txt = out.join("\n");
  for (const leak of ["SUPERSECRET", "hunter2", "123456789012"]) assert.ok(!txt.includes(leak), leak);
});

test("CLI end to end: offline, exit codes 0 / 3 / 2, and no AWS or network use in the source", () => {
  const dir = mkdtempSync(join(tmpdir(), "s04pf-"));
  try {
    const cfg = join(dir, "cfg.json"); writeFileSync(cfg, JSON.stringify(GOOD_ENV));
    const script = join(HERE, "s04-founder-session-preflight.mjs");
    const common = ["--function-name", FN, "--expected-code-sha256", SHA, "--observed-code-sha256", SHA, "--config-file", cfg];
    const ok = spawnSync("node", [script, "--founder-session-id", "FOUNDER-MFA-SESSION-1", ...common], { encoding: "utf8", env: { PATH: process.env.PATH } });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /PREFLIGHT OK/);
    const no = spawnSync("node", [script, ...common], { encoding: "utf8", env: { PATH: process.env.PATH } });
    assert.equal(no.status, 3); assert.match(no.stdout, /FOUNDER_SESSION_ID/);
    const bad = spawnSync("node", [script, "--password", "x"], { encoding: "utf8", env: { PATH: process.env.PATH } });
    assert.equal(bad.status, 2);
    const src = readFileSync(script, "utf8");
    for (const banned of ["child_process", "@aws-sdk", "fetch(", "node:http", "node:https", "node:net", "spawn", "exec("]) assert.ok(!src.includes(banned), `source must not contain ${banned}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
