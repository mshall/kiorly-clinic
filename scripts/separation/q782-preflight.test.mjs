import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, statSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import {
  main,
  parseArgs,
  CFG_QUERY,
  Q782_ENV_KEYS,
  Q782_CHECK_IDS,
  normalizeCodeSha256,
} from "../business-only/s04-reviewer/q782-preflight.mjs";
import { checkFunctionEnvironment, DEFAULT_OPERATION, DEMO_HANDLER, DEMO_HOST } from "../business-only/s04-reviewer/s04-founder-session-preflight.mjs";

const SCRIPT = realpathSync(join(dirname(fileURLToPath(import.meta.url)), "../business-only/s04-reviewer/q782-preflight.mjs"));
const FN = "kiorly-clinics-management-demo-DbSeedFnAbC123-XyZ789";
const ACCT = "111111111111";
const SHA_HEX = "0123456789abcdef".repeat(4);
const SHA_B64 = Buffer.from(SHA_HEX, "hex").toString("base64");
const EXPECTED_ARTIFACT = "expected-artifact-1";

const CANARIES = [
  "CANARY_DB_PASSWORD_9f8e7d",
  "CANARY_DB_NAME_VALUE",
  "CANARY_JWT_SECRET_VALUE",
  "CANARY_OPS_EXTRA_VALUE",
  "CANARY_AUDIT_FIELD_VALUE",
  "CANARY_BODY_EXTRA_VALUE",
];

const ALLOWED_REPORT_KEYS = new Set([
  "ok", "mode", "codeSha256", "checks", "envKeys", "counts", "status", "principalScopedSession",
  "id", "pass", "key", "otherEnvKeyCount", "pendingTotal", "pendingSynthetic",
  "reviewerPresent", "reviewerActive", "reviewerMfaEnabled", "applicantFixturePresent", "applicantStatus",
]);
const ALLOWED_REPORT_STRINGS = new Set([
  "collect", "stdin", "PENDING", "UNVERIFIED", "VERIFIED", "REJECTED", "EXPIRED", "ABSENT", "OTHER", "UNKNOWN",
  ...Q782_CHECK_IDS, ...Q782_ENV_KEYS,
]);
const HEX64 = /^[0-9a-f]{64}$/;
const OK_LINE = "Q782 PREFLIGHT OK (redacted: booleans, hashes, counts and key names only)";
const STOP_LINE = "Q782 PREFLIGHT STOP (refused; do not proceed with fixture or journey steps)";

function fullEnv(overrides = {}) {
  return {
    SEED_HANDLER_PROTOCOL: "2",
    SEED_TARGET_ENV: "demo",
    KIORLY_ENV: "test",
    ENV_TAG: "demo",
    DEMO_SEED_ALLOWED: "true",
    SEED_ALLOWED_OPERATIONS: `fixture.other-op,${DEFAULT_OPERATION},fixture.direct-site-synth,CANARY_OPS_EXTRA_VALUE`,
    SEED_EXPECTED_DB_NAME: "CANARY_DB_NAME_VALUE",
    SEED_ARTIFACT_VERSION: EXPECTED_ARTIFACT,
    DATABASE_URL: "postgres://user:CANARY_DB_PASSWORD_9f8e7d@dbhost:5432/x",
    JWT_SIGNING_SECRET: "CANARY_JWT_SECRET_VALUE",
    ...overrides,
  };
}

function fullLambdaCfg(envOverrides = {}) {
  return {
    CodeSha256: SHA_B64,
    Handler: DEMO_HANDLER,
    Version: "$LATEST",
    State: "Active",
    LastUpdateStatus: "Successful",
    PackageType: "Image",
    Environment: { Variables: fullEnv(envOverrides) },
  };
}

function projectLikeAwsQuery(full) {
  const v = full.Environment?.Variables ?? {};
  return {
    codeSha256: full.CodeSha256 ?? null,
    handler: full.Handler ?? null,
    version: full.Version ?? null,
    state: full.State ?? null,
    lastUpdateStatus: full.LastUpdateStatus ?? null,
    packageType: full.PackageType ?? null,
    envKeyNames: full.Environment && full.Environment.Variables ? Object.keys(v) : null,
    cfg: {
      protocol: v.SEED_HANDLER_PROTOCOL ?? null,
      targetEnv: v.SEED_TARGET_ENV ?? null,
      kiorlyEnv: v.KIORLY_ENV ?? null,
      envTag: v.ENV_TAG ?? null,
      demoAllowed: v.DEMO_SEED_ALLOWED ?? null,
      allowedOps: v.SEED_ALLOWED_OPERATIONS ?? null,
      dbName: v.SEED_EXPECTED_DB_NAME ?? null,
      artifactVersion: v.SEED_ARTIFACT_VERSION ?? null,
    },
  };
}

function makeStatus(overrides = {}) {
  return {
    reviewerExists: true,
    reviewerActive: true,
    reviewerMfaEnabled: false,
    applicantStatus: "PENDING",
    pendingTotal: 4,
    pendingSynthetic: 2,
    audit: { actor: "CANARY_AUDIT_FIELD_VALUE", note: "CANARY_AUDIT_FIELD_VALUE" },
    ...overrides,
  };
}

function makeFakeAws(opts = {}) {
  const calls = [];
  const payloads = [];
  const modes = [];
  const exec = (args) => {
    calls.push(args.slice());
    const sub = `${args[0]} ${args[1]}`;
    const pArgs = opts.profile ? ["--profile", opts.profile] : [];
    if (sub === "sts get-caller-identity") {
      if (args.includes("Account")) return { status: 0, stdout: (opts.stsAccount ?? ACCT) + "\n" };
      return { status: 0, stdout: (opts.stsArn ?? `arn:aws:sts::${ACCT}:assumed-role/kiorly-test-e2e-seed/kx-e2e-test123`) + "\n" };
    }
    if (sub === "lambda get-function-configuration") {
      assert.deepEqual(args.filter((a) => a.startsWith("--function-name") ? true : false), ["--function-name"]);
      if (opts.cfgExit) return { status: opts.cfgExit, stdout: "" };
      if (opts.cfgStdoutRaw !== undefined) return { status: 0, stdout: opts.cfgStdoutRaw };
      const full = fullLambdaCfg(opts.envOverrides ?? {});
      if (opts.cfgMutate) opts.cfgMutate(full);
      return { status: 0, stdout: JSON.stringify(projectLikeAwsQuery(full)) };
    }
    if (sub === "lambda invoke") {
      const pIdx = args.indexOf("--payload");
      const pf = args[pIdx + 1].replace(/^fileb?:\/\//, "");
      const outPath = args.find((a) => a.includes("q782-preflight-") && a.endsWith("out.json"));
      modes.push({ file: statSync(pf).mode & 0o777, dir: statSync(dirname(pf)).mode & 0o777, pf });
      payloads.push(JSON.parse(readFileSync(pf, "utf8")));
      if (opts.throwOnInvoke) throw new Error("CANARY_THROWN_ERROR_MESSAGE");
      if (opts.invokeExit) return { status: opts.invokeExit, stdout: "" };
      const body = opts.body !== undefined ? opts.body : { ok: true, plan: { steps: ["x"] }, steps: [{ name: "x", exit: 0 }], extra: "CANARY_BODY_EXTRA_VALUE" };
      writeFileSync(outPath, typeof body === "string" ? body : JSON.stringify(body));
      const st = opts.statusOverride !== undefined ? opts.statusOverride : makeStatus();
      const rawLog = opts.rawLog !== undefined ? opts.rawLog : `INFO other line\n2026-12-30T10:00:00Z\tINFO\tkx-s04-reviewer status: ${JSON.stringify(st)}\n`;
      const meta = { StatusCode: 200, LogResult: Buffer.from(rawLog, "utf8").toString("base64"), ...pArgs.length ? {} : {} };
      if (opts.metaMutate) opts.metaMutate(meta);
      return { status: 0, stdout: JSON.stringify(meta) };
    }
    throw new Error("unexpected fake aws command");
  };
  return { calls, payloads, modes, exec };
}

function runMain(args, deps = {}, stdinText = "") {
  const out = [];
  const err = [];
  const code = main(args, { out: (s) => out.push(s), err: (s) => err.push(s) }, { ...deps, stdinText: deps.stdinText ?? stdinText });
  return { code, stdout: out.join("\n"), stderr: err.join("\n"), lines: out, errLines: err };
}

function baseArgs(extra = []) {
  return ["--collect", "--function-name", FN, "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT, ...extra];
}

function assertSafeReport(report, extraCanaries = []) {
  const seenValues = [];
  function walk(node) {
    if (node === null || typeof node === "boolean") return;
    if (typeof node === "number") { assert.ok(Number.isInteger(node) && node >= 0); return; }
    if (typeof node === "string") {
      seenValues.push(node);
      assert.ok(ALLOWED_REPORT_STRINGS.has(node) || HEX64.test(node), `unexpected string value in report: ${node.slice(0, 24)}`);
      return;
    }
    if (Array.isArray(node)) { for (const x of node) walk(x); return; }
    assert.equal(typeof node, "object");
    for (const [k, v] of Object.entries(node)) {
      assert.ok(ALLOWED_REPORT_KEYS.has(k), `unexpected report key: ${k}`);
      walk(v);
    }
  }
  walk(report);
  const s = JSON.stringify(report);
  for (const c of CANARIES) assert.ok(!s.includes(c), `canary leaked in report: ${c}`);
  for (const c of extraCanaries) assert.ok(!seenValues.includes(c), `extra canary leaf present in report: ${String(c).slice(0, 24)}`);
  return seenValues;
}

test("1. CFG_QUERY projects only allowlisted fields and never raw Environment.Variables object", () => {
  assert.equal(
    CFG_QUERY,
    "{codeSha256:CodeSha256,handler:Handler,version:Version,state:State,lastUpdateStatus:LastUpdateStatus,packageType:PackageType," +
      "envKeyNames:keys(Environment.Variables)," +
      "cfg:{protocol:Environment.Variables.SEED_HANDLER_PROTOCOL,targetEnv:Environment.Variables.SEED_TARGET_ENV," +
      "kiorlyEnv:Environment.Variables.KIORLY_ENV,envTag:Environment.Variables.ENV_TAG," +
      "demoAllowed:Environment.Variables.DEMO_SEED_ALLOWED,allowedOps:Environment.Variables.SEED_ALLOWED_OPERATIONS," +
      "dbName:Environment.Variables.SEED_EXPECTED_DB_NAME,artifactVersion:Environment.Variables.SEED_ARTIFACT_VERSION}}",
  );
  assert.equal(CFG_QUERY.split("Environment.Variables").length - 1, 9);
  assert.ok(!CFG_QUERY.endsWith("Environment.Variables"));
});

test("2. parseArgs defaults and normalizeCodeSha256 base64/hex handling", () => {
  const o = parseArgs(baseArgs());
  assert.equal(o.applicantExpected, "PENDING");
  assert.equal(o.region, "eu-central-1");
  assert.equal(o.expectedCodeSha256, SHA_HEX);
  assert.equal(normalizeCodeSha256(SHA_B64), SHA_HEX);
  assert.equal(normalizeCodeSha256(SHA_HEX.toUpperCase()), SHA_HEX);
  assert.equal(normalizeCodeSha256("garbage"), null);
  assert.equal(normalizeCodeSha256(123), null);
});

test("3. usage and refusal inputs exit 2 with fixed code lines, zero stdout, zero value echo, zero AWS calls", () => {
  const cases = [
    [...baseArgs(), "--password", "hunter2CANARY"],
    [...baseArgs(), "--secret-arg", "abcCANARY"],
    ["--collect", "--stdin", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT],
    baseArgs().filter((x) => x !== "--expected-code-sha256" && x !== SHA_HEX),
    ["--collect", "--function-name", "kiorly-clinics-management-pilot-DbSeedFnAbC123-XyZ789", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT],
    ["--collect", "--function-name", FN, "--expected-code-sha256", "nothexCANARY", "--expected-artifact-version", EXPECTED_ARTIFACT],
    baseArgs(["--expected-applicant-status", "CANARY_STATUS_X"]),
    baseArgs(["--unknownflag", "valCANARY"]),
    baseArgs(["--json=1"]),
  ];
  for (const argv of cases) {
    let execCount = 0;
    const r = runMain(argv, { exec: () => { execCount++; return { status: 0, stdout: "{}" }; } });
    assert.equal(r.code, 2, `expected exit 2 for argv shape (len ${argv.length})`);
    assert.equal(r.stdout, "");
    assert.ok(r.errLines.length === 1 && /^Q782_(USAGE_ERROR|INPUT_INVALID)$/.test(r.errLines[0]), r.stderr);
    assert.ok(!r.stderr.includes("hunter2") && !r.stderr.includes("CANARY") && !r.stderr.includes("DbSeedFn"));
    assert.equal(execCount, 0);
  }
});

test("4. happy collect: exit 0, exact OK line, redaction and string-leaf invariants hold, permissions 0700/0600, temp cleaned", () => {
  const root = mkdtempSync(join(tmpdir(), "q782-test-root-"));
  try {
    const fake = makeFakeAws();
    const r = runMain(baseArgs(["--json", "--expected-account-id", ACCT, "--profile", "founder-sso"]), { exec: fake.exec, tmpRoot: root });
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.equal(r.stderr, "");
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.ok, true);
    assert.equal(rep.mode, "collect");
    assert.equal(rep.codeSha256, SHA_HEX);
    assert.equal(rep.counts.otherEnvKeyCount, 2);
    assert.equal(rep.counts.pendingTotal, 4);
    assert.equal(rep.counts.pendingSynthetic, 2);
    assert.equal(rep.status.applicantStatus, "PENDING");
    assert.equal(rep.principalScopedSession, true);
    assertSafeReport(rep);
    assert.ok(rep.checks.every((c) => c.pass === true));

    const fake2 = makeFakeAws();
    const t = runMain(baseArgs(["--expected-account-id", ACCT]), { exec: fake2.exec, tmpRoot: root });
    assert.equal(t.code, 0, t.stdout);
    assert.equal(t.lines.at(-1), OK_LINE);
    assert.ok(t.lines.includes("PASS ACCOUNT_MATCH"));
    assert.ok(!t.stdout.includes("CANARY"));
    assert.equal(readdirSync(root).length, 0, "temp dir left behind");

    // Every file in temp dir removed and permissions were 0600 file / 0700 dir
    assert.ok(fake.modes.length === 1);
    assert.deepEqual({ file: fake.modes[0].file, dir: fake.modes[0].dir }, { file: 0o600, dir: 0o700 });
    assert.equal(fake.payloads.length, 1);
    assert.equal(fake.payloads[0].operation, DEFAULT_OPERATION);
    assert.equal(fake.payloads[0].args.action, "status");
    assert.equal(fake.payloads[0].dryRun, false);
    assert.equal(fake.payloads[0].target.database, "CANARY_DB_NAME_VALUE"); // payload built from config in memory, deleted after invoke
    assert.equal(fake2.payloads[0].args.action, "status");

    // aws calls only ever target exact Demo function and never list-functions or write operations
    for (const c of fake.calls) {
      assert.ok(!c.includes("list-functions"));
      if (c[0] === "lambda") assert.ok(c.includes(FN));
      if (c[1] === "get-function-configuration") {
        assert.equal(c[c.indexOf("--query") + 1], CFG_QUERY);
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("5. direct reuse of checkFunctionEnvironment: exact 7 ids, no detail fields, matches donor results", () => {
  const src = readFileSync(join(dirname(SCRIPT), "q782-preflight.mjs"), "utf8");
  assert.ok(src.includes('from "./s04-founder-session-preflight.mjs"'));
  assert.ok(src.includes('from "../../seed-invoke.mjs"'));

  for (const envOverrides of [{}, { SEED_TARGET_ENV: "production" }, { SEED_ALLOWED_OPERATIONS: "fixture.*" }]) {
    const fake = makeFakeAws({ envOverrides });
    const r = runMain(baseArgs(["--json"]), { exec: fake.exec });
    const rep = JSON.parse(r.stdout);
    const vars = fullEnv(envOverrides);
    const donor = checkFunctionEnvironment(vars, DEFAULT_OPERATION);
    const got = rep.checks.slice(6, 13);
    assert.deepEqual(got, donor.map((d) => ({ id: d.id, pass: Boolean(d.ok) })));
    for (const c of rep.checks) assert.ok(!("detail" in c));
    assertSafeReport(rep);
    assert.ok(!r.stdout.includes("CANARY"));
  }
});

test("6. CodeSha mismatch and non-hex CodeSha: STOP lines and exit 1, invalid raw string never emitted", () => {
  const otherSha = "f".repeat(64);
  const fake1 = makeFakeAws({ cfgMutate: (f) => { f.CodeSha256 = Buffer.from(otherSha, "hex").toString("base64"); } });
  const r1 = runMain(baseArgs(), { exec: fake1.exec });
  assert.equal(r1.code, 1);
  assert.ok(r1.lines.includes("STOP CODE_SHA_MATCH"));
  assert.ok(r1.lines.includes("PASS CODE_SHA_FORMAT"));
  assert.equal(r1.lines.at(-1), STOP_LINE);
  assert.ok(!r1.stdout.includes(SHA_HEX), "expected sha must never be printed");
  const rep1 = JSON.parse(runMain(baseArgs(["--json"]), { exec: makeFakeAws({ cfgMutate: (f) => { f.CodeSha256 = Buffer.from(otherSha, "hex").toString("base64"); } }).exec }).stdout);
  assert.equal(rep1.codeSha256, otherSha, "observed hash is allowed in report");

  const fake2 = makeFakeAws({ cfgMutate: (f) => { f.CodeSha256 = "CANARY_BAD_SHA_INPUT"; } });
  const r2 = runMain(baseArgs(["--json"]), { exec: fake2.exec });
  assert.equal(r2.code, 1);
  const rep2 = JSON.parse(r2.stdout);
  assert.equal(rep2.codeSha256, null);
  assertSafeReport(rep2, ["CANARY_BAD_SHA_INPUT"]);
  assert.equal(rep2.checks.find((c) => c.id === "CODE_SHA_FORMAT").pass, false);
  assert.equal(rep2.checks.find((c) => c.id === "CODE_SHA_MATCH").pass, false);

  // config read failure -> STOP CONFIG_READ, all dependent checks fail closed, exit 1
  const fake3 = makeFakeAws({ cfgExit: 254 });
  const r3 = runMain(baseArgs(), { exec: fake3.exec });
  assert.equal(r3.code, 1);
  assert.ok(r3.lines.includes("STOP CONFIG_READ"));
  assert.equal(r3.lines.at(-1), STOP_LINE);
});

test("7. handler, per-env negatives and per-key presence booleans emit exact STOP/FAIL KEY lines", () => {
  const fakeH = makeFakeAws({ cfgMutate: (f) => { f.Handler = "CANARY_WRONG_HANDLER.handler"; } });
  const rh = runMain(baseArgs(), { exec: fakeH.exec });
  assert.equal(rh.code, 1);
  assert.ok(rh.lines.includes("STOP HANDLER"));
  assert.ok(!rh.stdout.includes("CANARY_WRONG_HANDLER"));

  const negCases = [
    ["protocol", "1", "PROTOCOL_2"],
    ["targetEnv", "production", "ENV_NOT_PRODUCTION_CLASS"],
    ["demoAllowed", "false", "DEMO_SEED_ALLOWED"],
    ["allowedOps", "fixture.other-only", "OPERATION_ALLOWED"],
    ["dbName", "", "DB_IDENTITY"],
    ["artifactVersion", "local", "ARTIFACT_VERSION"],
  ];
  for (const [field, val, id] of negCases) {
    const fakeExec = makeFakeAws();
    // use meta-level override via projected object:
    const exec = (args) => {
      if (args[1] === "get-function-configuration") {
        const res = fakeExec.exec(args);
        const obj = JSON.parse(res.stdout);
        obj.cfg[field] = val;
        return { status: 0, stdout: JSON.stringify(obj) };
      }
      return fakeExec.exec(args);
    };
    const r = runMain(baseArgs(["--json"]), { exec });
    assert.equal(r.code, 1, `expected fail for ${id}`);
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.checks.find((c) => c.id === id).pass, false, `check ${id} should fail`);
    assertSafeReport(rep, [val]);
    const t = runMain(baseArgs(), { exec });
    assert.ok(t.lines.includes(`STOP ${id}`), `missing STOP ${id}`);
  }

  // missing expected env key in key NAMES list -> FAIL KEY <name> and STOP ENV_KEYS
  const fakeKey = makeFakeAws();
  const execMissingKey = (args) => {
    const res = fakeKey.exec(args);
    if (args[1] === "get-function-configuration") {
      const obj = JSON.parse(res.stdout);
      obj.envKeyNames = obj.envKeyNames.filter((k) => k !== "SEED_ALLOWED_OPERATIONS");
      return { status: 0, stdout: JSON.stringify(obj) };
    }
    return res;
  };
  const rk = runMain(baseArgs(), { exec: execMissingKey });
  assert.equal(rk.code, 1);
  assert.ok(rk.lines.includes("FAIL KEY SEED_ALLOWED_OPERATIONS"));
  assert.ok(rk.lines.includes("STOP ENV_KEYS"));
});

test("8. host isolation: pilot/untrusted host STOPs and NEVER invokes Lambda", () => {
  for (const h of ["clinics.test.kiorly.com", "https://user:CANARY_URL_PASS_X@example.com/x", "http://d1ah2uwlpk1js0.cloudfront.net"]) {
    const fake = makeFakeAws();
    const r = runMain(baseArgs(["--host", h]), { exec: fake.exec });
    assert.equal(r.code, 1);
    assert.ok(r.lines.includes("STOP HOST_ISOLATION"));
    assert.ok(!r.lines.some((l) => l.startsWith("PASS STATUS_READ")), "status should not run for refused host");
    assert.equal(fake.payloads.length, 0, "Lambda invoke must not be called for refused host");
    assert.ok(!r.stdout.includes("CANARY") && !r.stdout.includes(h));
  }
  // default host omitted uses DEMO_HOST and passes
  const rDef = runMain(baseArgs(), { exec: makeFakeAws().exec });
  assert.equal(rDef.code, 0);
  assert.ok(rDef.lines.includes(`PASS HOST_ISOLATION`));
  assert.equal(DEMO_HOST, "d1ah2uwlpk1js0.cloudfront.net");
});

test("9. CANDIDATE_VERSION and ACCOUNT_MATCH mismatches never print either compared string", () => {
  const r1 = runMain(["--collect", "--function-name", FN, "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", "CANARY_OTHER_ARTIFACT_42"], { exec: makeFakeAws().exec });
  assert.equal(r1.code, 1);
  assert.ok(r1.lines.includes("STOP CANDIDATE_VERSION"));
  assert.ok(!r1.stdout.includes("CANARY_OTHER_ARTIFACT_42") && !r1.stdout.includes(EXPECTED_ARTIFACT));

  const r2 = runMain(baseArgs(["--expected-account-id", "222222222222"]), { exec: makeFakeAws({ stsAccount: ACCT }).exec });
  assert.equal(r2.code, 1);
  assert.ok(r2.lines.includes("STOP ACCOUNT_MATCH"));
  assert.ok(!r2.stdout.includes(ACCT) && !r2.stdout.includes("222222222222"));
});

test("10. STATUS_READ failures (CLI error, FunctionError, ok!=true, missing/bad log status JSON) fail closed without leaks", () => {
  const variants = [
    { invokeExit: 255 },
    { metaMutate: (m) => { m.FunctionError = "Unhandled"; } },
    { body: { ok: false, code: "CANARY_FAIL_CODE_X" } },
    { body: "CANARY_NOT_JSON_OUT" },
    { rawLog: "INFO startup\nkx-s04-reviewer other: 123\n" },
    { rawLog: "kx-s04-reviewer status: {CANARY_BROKEN_JSON\n" },
  ];
  for (const v of variants) {
    const fake = makeFakeAws(v);
    const r = runMain(baseArgs(["--json"]), { exec: fake.exec });
    assert.equal(r.code, 1, JSON.stringify(v));
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.checks.find((c) => c.id === "STATUS_READ").pass, false);
    assert.equal(rep.status.applicantStatus, "UNKNOWN");
    assertSafeReport(rep, ["CANARY_FAIL_CODE_X", "CANARY_NOT_JSON_OUT", "CANARY_BROKEN_JSON"]);
    const t = runMain(baseArgs(), { exec: makeFakeAws(v).exec });
    assert.ok(t.lines.includes("STOP STATUS_READ"));
    assert.equal(t.lines.at(-1), STOP_LINE);
  }
});

test("11. fixture availability and applicant status rules with fixed-enum vocabulary only", () => {
  const cases = [
    [makeStatus({ applicantStatus: "ABSENT" }), "FIXTURE_AVAILABLE", "ABSENT", false],
    [makeStatus({ applicantStatus: "VERIFIED" }), "APPLICANT_STATUS", "VERIFIED", false],
    [makeStatus({ applicantStatus: "CANARY_WEIRD_STATUS_X" }), "APPLICANT_STATUS", "OTHER", false],
    [makeStatus({ pendingTotal: "CANARY_NON_INT_COUNT", pendingSynthetic: -5 }), null, "PENDING", true],
  ];
  for (const [st, expectedFailId, expectedEnum, expectedOk] of cases) {
    const r = runMain(["--stdin", "--json", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT], { stdinText: JSON.stringify({ meta: projectLikeAwsQuery(fullLambdaCfg()), status: st }) });
    assert.equal(r.code, expectedOk ? 0 : 1, `case ${expectedFailId || "counts-only"} code`);
    const rep = JSON.parse(r.stdout);
    assertSafeReport(rep, ["CANARY_WEIRD_STATUS_X", "CANARY_NON_INT_COUNT"]);
    assert.equal(rep.status.applicantStatus, expectedEnum);
    if (expectedFailId) assert.equal(rep.checks.find((c) => c.id === expectedFailId).pass, false);
    if (st.applicantStatus === "ABSENT") assert.equal(rep.checks.find((c) => c.id === "APPLICANT_STATUS").pass, false);
    if (st.applicantStatus === "CANARY_WEIRD_STATUS_X") {
      assert.equal(rep.checks.find((c) => c.id === "FIXTURE_AVAILABLE").pass, false, "unknown status string not fixture-present");
    }
    if (st.pendingTotal === "CANARY_NON_INT_COUNT") {
      assert.equal(rep.counts.pendingTotal, null);
      assert.equal(rep.counts.pendingSynthetic, null);
      assert.equal(rep.ok, true, "non-integer optional count null is not itself a fail");
    }
  }
});

test("12. temp dirs removed even when exec throws mid-invoke, error text never leaks", () => {
  const root = mkdtempSync(join(tmpdir(), "q782-throw-root-"));
  try {
    const fake = makeFakeAws({ throwOnInvoke: true });
    const r = runMain(baseArgs(), { exec: fake.exec, tmpRoot: root });
    assert.equal(r.code, 2);
    assert.equal(r.stdout, "");
    assert.deepEqual(r.errLines, ["Q782_INTERNAL_ERROR"]);
    assert.ok(!r.stderr.includes("CANARY_THROWN"));
    assert.equal(readdirSync(root).length, 0, "temp dir must be removed in finally after throw");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("13. principalScopedSession boolean is informational (consolidated founder session not blocked) and ARN never printed", () => {
  const arn = "arn:aws:sts::999999999999:assumed-role/some-founder-sso-role/FounderCANARYSession";
  const fake = makeFakeAws({ stsArn: arn });
  const r = runMain(baseArgs(["--json"]), { exec: fake.exec });
  assert.equal(r.code, 0, "consolidated founder session is permitted by REG-Q782-PREFLIGHT");
  const rep = JSON.parse(r.stdout);
  assert.equal(rep.principalScopedSession, false);
  assert.ok(!r.stdout.includes("FounderCANARYSession") && !r.stdout.includes("999999999999"));

  const fake2 = makeFakeAws({ stsArn: `arn:aws:sts::${ACCT}:assumed-role/kiorly-test-e2e-seed/kx-e2e-abc` });
  const r2 = runMain(baseArgs(), { exec: fake2.exec });
  assert.ok(r2.lines.includes("BOOL principalScopedSession true"));
});

test("13b. reviewer account absence before ensure is informational boolean, not a fixture deadlock", () => {
  const st = makeStatus({ reviewerExists: false, reviewerActive: false, reviewerMfaEnabled: false });
  const r = runMain(["--stdin", "--json", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT], {
    stdinText: JSON.stringify({ meta: projectLikeAwsQuery(fullLambdaCfg()), status: st }),
  });
  assert.equal(r.code, 0);
  const rep = JSON.parse(r.stdout);
  assert.equal(rep.status.reviewerPresent, false);
  assert.equal(rep.status.applicantFixturePresent, true);
  assert.equal(rep.checks.find((c) => c.id === "FIXTURE_AVAILABLE").pass, true);
  assertSafeReport(rep);
});

test("14. real CLI subprocess --stdin happy, malformed JSON and secret flag never echo canaries", () => {
  const happy = JSON.stringify({ meta: projectLikeAwsQuery(fullLambdaCfg()), status: makeStatus() });
  const r1 = spawnSync(process.execPath, [SCRIPT, "--stdin", "--json", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT], {
    input: happy, encoding: "utf8", timeout: 30_000,
  });
  assert.equal(r1.status, 0, r1.stderr);
  assertSafeReport(JSON.parse(r1.stdout));
  assert.ok(!r1.stdout.includes("CANARY"));

  const badInput = '{"meta": CANARY_BROKEN_STDIN_JSON';
  const r2 = spawnSync(process.execPath, [SCRIPT, "--stdin", "--json", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT], {
    input: badInput, encoding: "utf8", timeout: 30_000,
  });
  assert.equal(r2.status, 2);
  assert.equal(r2.stdout, "");
  assert.equal(r2.stderr.trim(), "Q782_INPUT_INVALID");
  assert.ok(!r2.stderr.includes("CANARY"));

  const r3 = spawnSync(process.execPath, [SCRIPT, "--collect", "--function-name", FN, "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT, "--password", "hunter2CANARYX"], {
    encoding: "utf8", timeout: 30_000,
  });
  assert.equal(r3.status, 2);
  assert.equal(r3.stdout, "");
  assert.equal(r3.stderr.trim(), "Q782_USAGE_ERROR");
  assert.ok(!r3.stderr.includes("hunter2"));

  const r4 = spawnSync(process.execPath, [SCRIPT, "--collect", "--function-name", "kiorly-clinics-management-pilot-DbSeedFnAbC123-XyZ789", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT], {
    encoding: "utf8", timeout: 30_000,
  });
  assert.equal(r4.status, 2);
  assert.equal(r4.stderr.trim(), "Q782_USAGE_ERROR");
  assert.ok(!r4.stderr.includes("pilot"));
});

test("15. Q782_CHECK_IDS contains all emitted check ids and no dynamic string can enter checks", () => {
  const r = runMain(baseArgs(["--json"]), { exec: makeFakeAws().exec });
  const rep = JSON.parse(r.stdout);
  for (const c of rep.checks) assert.ok(Q782_CHECK_IDS.includes(c.id), `unexpected check id ${c.id}`);
});
