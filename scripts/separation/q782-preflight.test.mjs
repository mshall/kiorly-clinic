import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, statSync, realpathSync, rmSync, existsSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync, spawn } from "node:child_process";

import {
  main,
  parseArgs,
  CFG_QUERY,
  Q782_ENV_KEYS,
  Q782_CHECK_IDS,
  normalizeCodeSha256,
} from "../business-only/s04-reviewer/q782-preflight.mjs";
import { checkFunctionEnvironment, DEFAULT_OPERATION, DEMO_HANDLER, DEMO_HOST } from "../business-only/s04-reviewer/s04-founder-session-preflight.mjs";
import { preflight as donorPreflightFn } from "../seed-invoke.mjs";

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

const STACK_ENV_KEYS_FOR_TEST = [
  "DB_SECRET_ARN",
  "SECRETS_MANAGER_VPCE_HOST",
  "KMS_VPCE_HOST",
  "PRISMA_SEED_ENSURE_DEMO_PASSWORDS",
  "SEED_HANDLER_PROTOCOL",
  "SEED_TARGET_ENV",
  "SEED_EXPECTED_DB_NAME",
  "SEED_ARTIFACT_VERSION",
  "SEED_ALLOWED_OPERATIONS",
  "DEMO_SEED_ALLOWED",
  "KIORLY_ENV",
];

function fullEnv(overrides = {}) {
  return {
    DB_SECRET_ARN: "arn:aws:secretsmanager:eu-central-1:000000000000:secret:CANARY_DB_PASSWORD_9f8e7d",
    SECRETS_MANAGER_VPCE_HOST: "CANARY_JWT_SECRET_VALUE.vpce.internal",
    KMS_VPCE_HOST: "vpce-kms.test.example",
    PRISMA_SEED_ENSURE_DEMO_PASSWORDS: "false",
    SEED_HANDLER_PROTOCOL: "2",
    SEED_TARGET_ENV: "demo",
    SEED_EXPECTED_DB_NAME: "CANARY_DB_NAME_VALUE",
    SEED_ARTIFACT_VERSION: EXPECTED_ARTIFACT,
    SEED_ALLOWED_OPERATIONS: `fixture.other-op,${DEFAULT_OPERATION},fixture.direct-site-synth,CANARY_OPS_EXTRA_VALUE`,
    DEMO_SEED_ALLOWED: "true",
    KIORLY_ENV: "demo",
    ...overrides,
  };
}

function fullLambdaCfg(envOverrides = {}) {
  return {
    CodeSha256: SHA_B64,
    Version: "$LATEST",
    State: "Active",
    LastUpdateStatus: "Successful",
    PackageType: "Image",
    ImageConfigResponse: { ImageConfig: { Command: ["demo-seed-v2.handler"] } },
    Environment: { Variables: fullEnv(envOverrides) },
  };
}

function projectLikeAwsQuery(full) {
  const v = full.Environment?.Variables ?? {};
  return {
    codeSha256: full.CodeSha256 ?? null,
    version: full.Version ?? null,
    state: full.State ?? null,
    lastUpdateStatus: full.LastUpdateStatus ?? null,
    packageType: full.PackageType ?? null,
    cmd: full.ImageConfigResponse?.ImageConfig?.Command ?? null,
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
  const invokeCalls = [];
  const payloads = [];
  const modes = [];
  const exec = (args) => {
    calls.push(args.slice());
    const sub = `${args[0]} ${args[1]}`;
    if (sub === "sts get-caller-identity") {
      if (args.includes("Account")) return { status: 0, stdout: (opts.stsAccount ?? ACCT) + "\n" };
      return { status: 0, stdout: (opts.stsArn ?? `arn:aws:sts::${ACCT}:assumed-role/kiorly-test-e2e-seed/kx-e2e-test123`) + "\n" };
    }
    if (sub === "lambda get-function-configuration") {
      const qVal = args[args.indexOf("--query") + 1];
      if (qVal === "CodeSha256") {
        if (opts.postCodeShaExit) return { status: opts.postCodeShaExit, stdout: "" };
        return { status: 0, stdout: (opts.postCodeSha256 ?? fullLambdaCfg().CodeSha256) + "\n" };
      }
      if (opts.cfgExit) return { status: opts.cfgExit, stdout: "" };
      if (opts.cfgStdoutRaw !== undefined) return { status: 0, stdout: opts.cfgStdoutRaw };
      const full = fullLambdaCfg(opts.envOverrides ?? {});
      if (opts.cfgMutate) opts.cfgMutate(full);
      const projected = projectLikeAwsQuery(full);
      if (opts.projMutate) opts.projMutate(projected);
      return { status: 0, stdout: JSON.stringify(projected) };
    }
    if (sub === "lambda invoke") {
      invokeCalls.push(args.slice());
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
      const meta = { StatusCode: 200, LogResult: Buffer.from(rawLog, "utf8").toString("base64") };
      if (opts.metaMutate) opts.metaMutate(meta);
      return { status: 0, stdout: JSON.stringify(meta) };
    }
    throw new Error("unexpected fake aws command");
  };
  return { calls, invokeCalls, payloads, modes, exec };
}

async function runMain(args, deps = {}, stdinText = "") {
  const out = [];
  const err = [];
  const code = await main(args, { out: (s) => out.push(s), err: (s) => err.push(s) }, { ...deps, stdinText: deps.stdinText ?? stdinText });
  return { code, stdout: out.join("\n"), stderr: err.join("\n"), lines: out, errLines: err };
}

function baseArgs(extra = []) {
  return ["--collect", "--function-name", FN, "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT, ...extra];
}

function stdinArgs(extra = []) {
  return ["--stdin", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT, ...extra];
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

test("1. CFG_QUERY projects ImageConfig command and key names only, never Handler or raw Environment.Variables", () => {
  assert.equal(
    CFG_QUERY,
    "{codeSha256:CodeSha256,version:Version,state:State,lastUpdateStatus:LastUpdateStatus,packageType:PackageType," +
      "cmd:ImageConfigResponse.ImageConfig.Command," +
      "envKeyNames:keys(Environment.Variables)," +
      "cfg:{protocol:Environment.Variables.SEED_HANDLER_PROTOCOL,targetEnv:Environment.Variables.SEED_TARGET_ENV," +
      "kiorlyEnv:Environment.Variables.KIORLY_ENV,envTag:Environment.Variables.ENV_TAG," +
      "demoAllowed:Environment.Variables.DEMO_SEED_ALLOWED,allowedOps:Environment.Variables.SEED_ALLOWED_OPERATIONS," +
      "dbName:Environment.Variables.SEED_EXPECTED_DB_NAME,artifactVersion:Environment.Variables.SEED_ARTIFACT_VERSION}}",
  );
  assert.equal(CFG_QUERY.split("Environment.Variables").length - 1, 9);
  assert.ok(!CFG_QUERY.includes("Handler"), "CFG_QUERY must not read Handler field (Docker image function uses ImageConfig.Command)");
  assert.ok(CFG_QUERY.includes("cmd:ImageConfigResponse.ImageConfig.Command"));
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

test("3. usage and refusal inputs exit 2 with fixed code lines, zero stdout, zero value echo, zero AWS calls", async () => {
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
    const r = await runMain(argv, { exec: () => { execCount++; return { status: 0, stdout: "{}" }; } });
    assert.equal(r.code, 2, `expected exit 2 (len ${argv.length})`);
    assert.equal(r.stdout, "");
    assert.ok(r.errLines.length === 1 && /^Q782_(USAGE_ERROR|INPUT_INVALID)$/.test(r.errLines[0]), r.stderr);
    assert.ok(!r.stderr.includes("hunter2") && !r.stderr.includes("CANARY") && !r.stderr.includes("DbSeedFn"));
    assert.equal(execCount, 0);
  }
});

test("4. happy collect on DockerImageFunction shape (no Handler field): exit 0, exact OK line, modes, cleanup and INVOKE_PRECONDITIONS pass", async () => {
  const root = mkdtempSync(join(tmpdir(), "q782-test-root-"));
  try {
    const rawFull = fullLambdaCfg();
    assert.ok(!("Handler" in rawFull), "fixture models real image function without Handler field");
    const fake = makeFakeAws();
    const r = await runMain(baseArgs(["--json", "--expected-account-id", ACCT, "--profile", "founder-sso"]), { exec: fake.exec, tmpRoot: root });
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.equal(r.stderr, "");
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.ok, true);
    assert.equal(rep.codeSha256, SHA_HEX);
    assert.equal(rep.counts.otherEnvKeyCount, 4);
    assert.equal(rep.status.applicantStatus, "PENDING");
    assertSafeReport(rep);
    assert.ok(rep.checks.every((c) => c.pass === true));
    assert.ok(rep.checks.some((c) => c.id === "INVOKE_PRECONDITIONS" && c.pass === true));
    assert.equal(fake.invokeCalls.length, 1);

    const fake2 = makeFakeAws();
    const t = await runMain(baseArgs(["--expected-account-id", ACCT]), { exec: fake2.exec, tmpRoot: root });
    assert.equal(t.code, 0, t.stdout);
    assert.equal(t.lines.at(-1), OK_LINE);
    assert.ok(t.lines.includes("PASS ACCOUNT_MATCH"));
    assert.ok(t.lines.includes("PASS INVOKE_PRECONDITIONS"));
    assert.ok(t.lines.includes("HASH CodeSha256 " + SHA_HEX));
    assert.ok(!t.stdout.includes("CANARY"));
    assert.equal(readdirSync(root).length, 0);

    assert.ok(fake.modes.length === 1);
    assert.deepEqual({ file: fake.modes[0].file, dir: fake.modes[0].dir }, { file: 0o600, dir: 0o700 });
    assert.equal(fake.payloads[0].operation, DEFAULT_OPERATION);
    assert.equal(fake.payloads[0].args.action, "status");
    assert.equal(fake.payloads[0].dryRun, false);

    for (const c of fake.calls) {
      assert.ok(!c.includes("list-functions"));
      if (c[0] === "lambda") assert.ok(c.includes(FN));
      if (c[1] === "get-function-configuration") { const qv = c[c.indexOf("--query") + 1]; assert.ok(qv === CFG_QUERY || qv === "CodeSha256", `unexpected config query: ${qv}`); }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("5. direct reuse of checkFunctionEnvironment and donor preflight: exact 7 ids, no detail fields", async () => {
  const src = readFileSync(join(dirname(SCRIPT), "q782-preflight.mjs"), "utf8");
  assert.ok(src.includes('from "./s04-founder-session-preflight.mjs"'));
  assert.ok(src.includes('from "../../seed-invoke.mjs"'));
  assert.ok(src.includes("preflight as donorPreflight") && src.includes("donorPreflight(vars, DEFAULT_OPERATION, metaObj.cmd)"), "wrapper must call donor preflight(fnEnv, operation, command)");

  for (const envOverrides of [{}, { SEED_TARGET_ENV: "production" }, { SEED_ALLOWED_OPERATIONS: "fixture.*" }]) {
    const fake = makeFakeAws({ envOverrides });
    const r = await runMain(baseArgs(["--json"]), { exec: fake.exec });
    const rep = JSON.parse(r.stdout);
    const donor = checkFunctionEnvironment(fullEnv(envOverrides), DEFAULT_OPERATION);
    const got = rep.checks.slice(6, 13);
    assert.deepEqual(got, donor.map((d) => ({ id: d.id, pass: Boolean(d.ok) })));
    for (const c of rep.checks) assert.ok(!("detail" in c));
    assertSafeReport(rep);
    assert.ok(!r.stdout.includes("CANARY"));
  }
});

test("6. CodeSha mismatch and non-hex CodeSha: STOP lines and exit 1, invalid raw string never emitted", async () => {
  const otherSha = "f".repeat(64);
  const fake1 = makeFakeAws({ cfgMutate: (f) => { f.CodeSha256 = Buffer.from(otherSha, "hex").toString("base64"); } });
  const r1 = await runMain(baseArgs(), { exec: fake1.exec });
  assert.equal(r1.code, 1);
  assert.ok(r1.lines.includes("STOP CODE_SHA_MATCH"));
  assert.ok(r1.lines.includes("PASS CODE_SHA_FORMAT"));
  assert.equal(r1.lines.at(-1), STOP_LINE);
  assert.ok(!r1.stdout.includes(SHA_HEX), "expected sha never printed");
  assert.equal(fake1.invokeCalls.length, 0, "no invoke on CodeSha mismatch");

  const fake2 = makeFakeAws({ cfgMutate: (f) => { f.CodeSha256 = "CANARY_BAD_SHA_INPUT"; } });
  const r2 = await runMain(baseArgs(["--json"]), { exec: fake2.exec });
  assert.equal(r2.code, 1);
  const rep2 = JSON.parse(r2.stdout);
  assert.equal(rep2.codeSha256, null);
  assertSafeReport(rep2, ["CANARY_BAD_SHA_INPUT"]);
  assert.equal(rep2.checks.find((c) => c.id === "CODE_SHA_FORMAT").pass, false);
  assert.equal(fake2.invokeCalls.length, 0);

  const fake3 = makeFakeAws({ cfgExit: 254 });
  const r3 = await runMain(baseArgs(), { exec: fake3.exec });
  assert.equal(r3.code, 1);
  assert.ok(r3.lines.includes("STOP CONFIG_READ"));
  assert.equal(r3.lines.at(-1), STOP_LINE);
  assert.equal(fake3.invokeCalls.length, 0);
});

test("7. HANDLER checks ImageConfig.Command exact array and per-env negatives plus per-key presence emit STOP/FAIL KEY lines", async () => {
  const fakeH = makeFakeAws({ cfgMutate: (f) => { f.ImageConfigResponse.ImageConfig.Command = ["CANARY_WRONG_HANDLER.handler"]; } });
  const rh = await runMain(baseArgs(), { exec: fakeH.exec });
  assert.equal(rh.code, 1);
  assert.ok(rh.lines.includes("STOP HANDLER"));
  assert.ok(!rh.stdout.includes("CANARY_WRONG_HANDLER"));
  assert.equal(fakeH.invokeCalls.length, 0, "non-strict command must never be invoked");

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
    const exec = (args) => {
      if (args[1] === "get-function-configuration") {
        const res = fakeExec.exec(args);
        const obj = JSON.parse(res.stdout);
        obj.cfg[field] = val;
        return { status: 0, stdout: JSON.stringify(obj) };
      }
      return fakeExec.exec(args);
    };
    const r = await runMain(baseArgs(["--json"]), { exec });
    assert.equal(r.code, 1, `expected fail for ${id}`);
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.checks.find((c) => c.id === id).pass, false, `check ${id} should fail`);
    assertSafeReport(rep, [val]);
    const t = await runMain(baseArgs(), { exec });
    assert.ok(t.lines.includes(`STOP ${id}`), `missing STOP ${id}`);
  }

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
  const rk = await runMain(baseArgs(), { exec: execMissingKey });
  assert.equal(rk.code, 1);
  assert.ok(rk.lines.includes("FAIL KEY SEED_ALLOWED_OPERATIONS"));
  assert.ok(rk.lines.includes("STOP ENV_KEYS"));
});

test("8. host isolation: pilot/untrusted host STOPs and NEVER invokes Lambda", async () => {
  for (const h of ["clinics.test.kiorly.com", "https://user:CANARY_URL_PASS_X@example.com/x", "http://d1ah2uwlpk1js0.cloudfront.net"]) {
    const fake = makeFakeAws();
    const r = await runMain(baseArgs(["--host", h]), { exec: fake.exec });
    assert.equal(r.code, 1);
    assert.ok(r.lines.includes("STOP HOST_ISOLATION"));
    assert.equal(fake.invokeCalls.length, 0, "Lambda invoke must not be called for refused host");
    assert.ok(!r.stdout.includes("CANARY") && !r.stdout.includes(h));
  }
  const rDef = await runMain(baseArgs(), { exec: makeFakeAws().exec });
  assert.equal(rDef.code, 0);
  assert.ok(rDef.lines.includes("PASS HOST_ISOLATION"));
  assert.equal(DEMO_HOST, "d1ah2uwlpk1js0.cloudfront.net");
});

test("9. CANDIDATE_VERSION and ACCOUNT_MATCH mismatches never print compared strings and skip invoke", async () => {
  const f1 = makeFakeAws();
  const r1 = await runMain(["--collect", "--function-name", FN, "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", "CANARY_OTHER_ARTIFACT_42"], { exec: f1.exec });
  assert.equal(r1.code, 1);
  assert.ok(r1.lines.includes("STOP CANDIDATE_VERSION"));
  assert.ok(!r1.stdout.includes("CANARY_OTHER_ARTIFACT_42") && !r1.stdout.includes(EXPECTED_ARTIFACT));
  assert.equal(f1.invokeCalls.length, 0);

  const f2 = makeFakeAws({ stsAccount: ACCT });
  const r2 = await runMain(baseArgs(["--expected-account-id", "222222222222"]), { exec: f2.exec });
  assert.equal(r2.code, 1);
  assert.ok(r2.lines.includes("STOP ACCOUNT_MATCH"));
  assert.ok(!r2.stdout.includes(ACCT) && !r2.stdout.includes("222222222222"));
  assert.equal(f2.invokeCalls.length, 0, "account mismatch must skip invoke when --expected-account-id given");
});

test("10. STATUS_READ failures after invoke (CLI error, FunctionError, ok!=true, missing/bad log status JSON) fail closed without leaks", async () => {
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
    const r = await runMain(baseArgs(["--json"]), { exec: fake.exec });
    assert.equal(r.code, 1, JSON.stringify(v));
    assert.equal(fake.invokeCalls.length, 1, "happy preconditions allow exactly one status invoke attempt");
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.checks.find((c) => c.id === "STATUS_READ").pass, false);
    assert.equal(rep.status.applicantStatus, "UNKNOWN");
    assertSafeReport(rep, ["CANARY_FAIL_CODE_X", "CANARY_NOT_JSON_OUT", "CANARY_BROKEN_JSON"]);
    const t = await runMain(baseArgs(), { exec: makeFakeAws(v).exec });
    assert.ok(t.lines.includes("STOP STATUS_READ"));
    assert.equal(t.lines.at(-1), STOP_LINE);
  }
});

test("11. fixture availability and applicant status rules with fixed-enum vocabulary only", async () => {
  const cases = [
    [makeStatus({ applicantStatus: "ABSENT" }), "FIXTURE_AVAILABLE", "ABSENT", false],
    [makeStatus({ applicantStatus: "VERIFIED" }), "APPLICANT_STATUS", "VERIFIED", false],
    [makeStatus({ applicantStatus: "CANARY_WEIRD_STATUS_X" }), "APPLICANT_STATUS", "OTHER", false],
    [makeStatus({ pendingTotal: "CANARY_NON_INT_COUNT", pendingSynthetic: -5 }), null, "PENDING", true],
  ];
  for (const [st, expectedFailId, expectedEnum, expectedOk] of cases) {
    const r = await runMain(stdinArgs(["--json"]), { stdinText: JSON.stringify({ meta: projectLikeAwsQuery(fullLambdaCfg()), status: st }) });
    assert.equal(r.code, expectedOk ? 0 : 1, `case ${expectedFailId || "counts-only"} code`);
    const rep = JSON.parse(r.stdout);
    assertSafeReport(rep, ["CANARY_WEIRD_STATUS_X", "CANARY_NON_INT_COUNT"]);
    assert.equal(rep.status.applicantStatus, expectedEnum);
    if (expectedFailId) assert.equal(rep.checks.find((c) => c.id === expectedFailId).pass, false);
    if (st.applicantStatus === "ABSENT") assert.equal(rep.checks.find((c) => c.id === "APPLICANT_STATUS").pass, false);
    if (st.applicantStatus === "CANARY_WEIRD_STATUS_X") assert.equal(rep.checks.find((c) => c.id === "FIXTURE_AVAILABLE").pass, false);
    if (st.pendingTotal === "CANARY_NON_INT_COUNT") {
      assert.equal(rep.counts.pendingTotal, null);
      assert.equal(rep.counts.pendingSynthetic, null);
      assert.equal(rep.ok, true);
    }
  }
});

test("12. temp dirs removed even when exec throws mid-invoke, error text never leaks, no listeners leaked", async () => {
  const root = mkdtempSync(join(tmpdir(), "q782-throw-root-"));
  const beforeInt = process.listenerCount("SIGINT");
  const beforeTerm = process.listenerCount("SIGTERM");
  try {
    const fake = makeFakeAws({ throwOnInvoke: true });
    const r = await runMain(baseArgs(), { exec: fake.exec, tmpRoot: root });
    assert.equal(r.code, 2);
    assert.equal(r.stdout, "");
    assert.deepEqual(r.errLines, ["Q782_INTERNAL_ERROR"]);
    assert.ok(!r.stderr.includes("CANARY_THROWN"));
    assert.equal(readdirSync(root).length, 0, "temp dir must be removed in finally after throw");
    const okR = await runMain(baseArgs(), { exec: makeFakeAws().exec, tmpRoot: root });
    assert.equal(okR.code, 0);
    assert.equal(readdirSync(root).length, 0);
    assert.equal(process.listenerCount("SIGINT"), beforeInt);
    assert.equal(process.listenerCount("SIGTERM"), beforeTerm);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("13. principalScopedSession informational and reviewer absence before ensure informational (no preflight deadlock)", async () => {
  const arn = "arn:aws:sts::999999999999:assumed-role/some-founder-sso-role/FounderCANARYSession";
  const fake = makeFakeAws({ stsArn: arn });
  const r = await runMain(baseArgs(["--json"]), { exec: fake.exec });
  assert.equal(r.code, 0);
  const rep = JSON.parse(r.stdout);
  assert.equal(rep.principalScopedSession, false);
  assert.ok(!r.stdout.includes("FounderCANARYSession") && !r.stdout.includes("999999999999"));

  const st = makeStatus({ reviewerExists: false, reviewerActive: false, reviewerMfaEnabled: false });
  const r2 = await runMain(stdinArgs(["--json"]), { stdinText: JSON.stringify({ meta: projectLikeAwsQuery(fullLambdaCfg()), status: st }) });
  assert.equal(r2.code, 0);
  const rep2 = JSON.parse(r2.stdout);
  assert.equal(rep2.status.reviewerPresent, false);
  assert.equal(rep2.status.applicantFixturePresent, true);
  assert.equal(rep2.checks.find((c) => c.id === "FIXTURE_AVAILABLE").pass, true);
  assertSafeReport(rep2);
});

test("14. real CLI subprocess --stdin happy, malformed JSON, secret flag and pilot function never echo canaries", () => {
  const happy = JSON.stringify({ meta: projectLikeAwsQuery(fullLambdaCfg()), status: makeStatus() });
  const r1 = spawnSync(process.execPath, [SCRIPT, "--stdin", "--json", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT], {
    input: happy, encoding: "utf8", timeout: 30_000,
  });
  assert.equal(r1.status, 0, r1.stderr);
  assertSafeReport(JSON.parse(r1.stdout));
  assert.ok(!r1.stdout.includes("CANARY"));

  const r2 = spawnSync(process.execPath, [SCRIPT, "--stdin", "--json", "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", EXPECTED_ARTIFACT], {
    input: '{"meta": CANARY_BROKEN_STDIN_JSON', encoding: "utf8", timeout: 30_000,
  });
  assert.equal(r2.status, 2);
  assert.equal(r2.stdout, "");
  assert.equal(r2.stderr.trim(), "Q782_INPUT_INVALID");
  assert.ok(!r2.stderr.includes("CANARY"));

  const r3 = spawnSync(process.execPath, [SCRIPT, ...baseArgs(), "--password", "hunter2CANARYX"], {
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

test("15. B1 comprehensive: ZERO Lambda invokes across 16 distinct precondition failures (contract gate before any payload sent)", async () => {
  const variants = [
    ["non-strict image command index.handler", (f) => { f.ImageConfigResponse.ImageConfig.Command = ["index.handler"]; }, null],
    ["pilot image command seed-v2.handler", (f) => { f.ImageConfigResponse.ImageConfig.Command = ["seed-v2.handler"]; }, null],
    ["extra command arg after handler", (f) => { f.ImageConfigResponse.ImageConfig.Command = ["demo-seed-v2.handler", "extra-arg"]; }, null],
    ["protocol not 2", (f) => { f.Environment.Variables.SEED_HANDLER_PROTOCOL = "1"; }, null],
    ["operation not in SEED_ALLOWED_OPERATIONS", (f) => { f.Environment.Variables.SEED_ALLOWED_OPERATIONS = "demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.direct-site-synth"; }, null],
    ["wildcard-only SEED_ALLOWED_OPERATIONS", (f) => { f.Environment.Variables.SEED_ALLOWED_OPERATIONS = "fixture.*"; }, null],
    ["production SEED_TARGET_ENV", (f) => { f.Environment.Variables.SEED_TARGET_ENV = "production"; }, null],
    ["production KIORLY_ENV tag", (f) => { f.Environment.Variables.KIORLY_ENV = "prod"; }, null],
    ["DEMO_SEED_ALLOWED false", (f) => { f.Environment.Variables.DEMO_SEED_ALLOWED = "false"; }, null],
    ["missing SEED_EXPECTED_DB_NAME", (f) => { f.Environment.Variables.SEED_EXPECTED_DB_NAME = ""; }, null],
    ["artifactVersion local placeholder", (f) => { f.Environment.Variables.SEED_ARTIFACT_VERSION = "local"; }, null],
    ["CodeSha mismatch vs deploy record", (f) => { f.CodeSha256 = Buffer.from("b".repeat(64), "hex").toString("base64"); }, null],
    ["candidate artifact version mismatch", (f) => { void f; }, "artifact"],
    ["account mismatch when --expected-account-id given", (f) => { void f; }, "account"],
    ["missing expected env key name", (f) => { void f; }, "missing-key"],
    ["pilot host string override", (f) => { void f; }, "pilot-host"],
  ];
  assert.equal(variants.length, 16);
  for (const [label, mutate, mode] of variants) {
    const fake = makeFakeAws();
    const exec = (args) => {
      if (args[0] === "sts" && args.includes("Account") && mode === "account") return { status: 0, stdout: "333333333333\n" };
      const r = fake.exec(args);
      if (args[1] === "get-function-configuration") {
        const full = fullLambdaCfg();
        mutate(full);
        const proj = projectLikeAwsQuery(full);
        if (mode === "missing-key") proj.envKeyNames = proj.envKeyNames.filter((k) => k !== "SEED_ALLOWED_OPERATIONS");
        return { status: 0, stdout: JSON.stringify(proj) };
      }
      return r;
    };
    const args = mode === "artifact"
      ? ["--collect", "--function-name", FN, "--expected-code-sha256", SHA_HEX, "--expected-artifact-version", "wrong-expected-artifact-xyz"]
      : mode === "account"
        ? baseArgs(["--expected-account-id", ACCT])
        : mode === "pilot-host"
          ? baseArgs(["--host", "clinics.test.kiorly.com"])
          : baseArgs();
    const r = await runMain(args, { exec });
    assert.equal(r.code, 1, `${label}: expected exit 1 STOP, got ${r.code}`);
    assert.equal(fake.invokeCalls.length, 0, `${label}: B1 VIOLATION — lambda invoke was called ${fake.invokeCalls.length} time(s) despite failed precondition!`);
    assert.ok(r.lines.includes("STOP INVOKE_PRECONDITIONS"), `${label}: expected STOP INVOKE_PRECONDITIONS line`);
    assert.ok(!r.stdout.includes("CANARY"), `${label}: canary leaked in stdout`);
  }
});

test("16. donor preflight(fnEnv, operation, command) agreement: wrapper invokes ONLY when donor preflight and env checks both pass", async () => {
  for (const envOverrides of [{}, { SEED_ALLOWED_OPERATIONS: "demo.seed" }, { SEED_ARTIFACT_VERSION: "unversioned" }, { SEED_HANDLER_PROTOCOL: "1" }]) {
    const full = fullLambdaCfg(envOverrides);
    const vars = {};
    for (const k of Q782_ENV_KEYS) vars[k] = full.Environment.Variables[k];
    let donorOk = true;
    try { donorPreflightFn(vars, DEFAULT_OPERATION, full.ImageConfigResponse.ImageConfig.Command); } catch { donorOk = false; }
    const envOk = checkFunctionEnvironment(vars, DEFAULT_OPERATION).every((r) => r.ok);
    const expectedInvoke = donorOk && envOk;
    const fake = makeFakeAws({ envOverrides });
    await runMain(baseArgs(), { exec: fake.exec });
    assert.equal(fake.invokeCalls.length > 0, expectedInvoke, `invoke decision mismatch (${JSON.stringify(envOverrides)})`);
    if (fake.invokeCalls.length > 0) assert.ok(donorOk, "never invoke when donor preflight would throw");
  }
});

async function runSignalCleanupCase(sig) {
  const root = mkdtempSync(join(tmpdir(), `q782-sig-${sig}-`));
  let child = null;
  try {
    const binDir = join(root, "bin");
    const fsMod = await import("node:fs");
    fsMod.mkdirSync(binDir, { mode: 0o700 });
    const projJson = JSON.stringify(projectLikeAwsQuery(fullLambdaCfg()));
    const awsPath = join(binDir, "aws");
    const stub = [
      `#!${process.execPath}`,
      "import fs from 'node:fs';",
      "const a = process.argv.slice(2);",
      `fs.appendFileSync(${JSON.stringify(join(root, "aws-pids.txt"))}, String(process.pid) + '\\n');`,
      "if (a.includes('get-caller-identity')) {",
      "  process.stdout.write(a.includes('Account') ? '111111111111\\n' : 'arn:aws:sts::111111111111:assumed-role/kiorly-test-e2e-seed/kx-e2e-x\\n');",
      "} else if (a.includes('get-function-configuration')) {",
      `  process.stdout.write(${JSON.stringify(projJson)});`,
      "} else if (a.includes('invoke')) {",
      `  fs.writeFileSync(${JSON.stringify(join(root, "invoke-started"))}, '1');`,
      "  setTimeout(() => {}, 20000);",
      "} else { process.exit(0); }",
      "",
    ].join("\n");
    writeFileSync(awsPath, stub, { mode: 0o755 });
    chmodSync(awsPath, 0o755);

    const childProc = spawn(process.execPath, [SCRIPT, ...baseArgs()], {
      env: { PATH: binDir, TMPDIR: root, HOME: root },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child = childProc;
    let stdout = "";
    let stderr = "";
    childProc.stdout.setEncoding("utf8");
    childProc.stderr.setEncoding("utf8");
    childProc.stdout.on("data", (d) => { stdout += d; });
    childProc.stderr.on("data", (d) => { stderr += d; });

    const exited = new Promise((resolve) => childProc.once("exit", (code, signal) => resolve({ code, signal })));
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      if (existsSync(join(root, "invoke-started"))) {
        const dirs = readdirSync(root).filter((n) => n.startsWith("q782-preflight-"));
        if (dirs.length === 1) break;
      }
      if (childProc.exitCode !== null) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.ok(existsSync(join(root, "invoke-started")), "invoke must have started before signal");
    assert.ok(readdirSync(root).some((n) => n.startsWith("q782-preflight-")), "temp dir must exist while invoke running");

    childProc.kill(sig);
    const result = await Promise.race([
      exited,
      new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), 5000)),
    ]);
    if (result.timeout) childProc.kill("SIGKILL");
    assert.ok(!result.timeout, `process did not exit within 5s of ${sig}`);

    const expectedCode = sig === "SIGINT" ? 130 : 143;
    assert.equal(result.code, expectedCode, `expected exit ${expectedCode}, got code=${result.code} signal=${result.signal}`);
    assert.equal(result.signal, null);
    assert.ok(!readdirSync(root).some((n) => n.startsWith("q782-preflight-")), `0700 temp dir left behind after ${sig}`);
    assert.ok(!stdout.includes("CANARY") && !stderr.includes("CANARY"), "canary leaked during signal exit");
    return { code: result.code, stderrTrim: stderr.trim() };
  } finally {
    if (child && child.exitCode === null && !child.signalCode) {
      try { child.kill("SIGKILL"); } catch {}
    }
    const pidFile = join(root, "aws-pids.txt");
    if (existsSync(pidFile)) {
      for (const line of readFileSync(pidFile, "utf8").split("\n")) {
        const pid = Number(line.trim());
        if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
          try { process.kill(pid, "SIGKILL"); } catch {}
        }
      }
    }
    await new Promise((r) => setTimeout(r, 50));
    rmSync(root, { recursive: true, force: true });
  }
}

test("17. SIGINT during running lambda invoke cleans 0700 temp dir immediately and exits 130 with fixed stderr code", async () => {
  const r = await runSignalCleanupCase("SIGINT");
  assert.equal(r.code, 130);
});

test("18. SIGTERM during running lambda invoke cleans 0700 temp dir immediately and exits 143 with fixed stderr code", async () => {
  const r = await runSignalCleanupCase("SIGTERM");
  assert.equal(r.code, 143);
});


test("19. B3 stack-derived key set: no ENV_TAG happy passes with 7 envKeys, optional ENV_TAG prod-class refused without invoke", async () => {
  assert.deepEqual(Object.keys(fullEnv()), STACK_ENV_KEYS_FOR_TEST, "fixture keys must be exactly CDK stack env keys");
  assert.equal(Q782_ENV_KEYS.length, 7);
  assert.ok(!Q782_ENV_KEYS.includes("ENV_TAG"));

  // no ENV_TAG at all (the real CDK Demo function shape)
  const f0 = makeFakeAws();
  const r0 = await runMain(baseArgs(), { exec: f0.exec });
  assert.equal(r0.code, 0, r0.stdout);
  const j0 = JSON.parse((await runMain(baseArgs(["--json"]), { exec: makeFakeAws().exec })).stdout);
  assert.equal(j0.envKeys.length, 7);
  assert.ok(j0.envKeys.every((k) => k.pass));
  assert.equal(j0.counts.otherEnvKeyCount, 4);
  assert.ok(!r0.stdout.includes("FAIL KEY ENV_TAG"));
  assert.ok(!r0.lines.some((l) => l.includes("KEY ENV_TAG")));

  // ENV_TAG present and non-production -> all pass, envKeys still 7, otherEnvKeyCount still 4
  const r1 = await runMain(baseArgs(), { exec: makeFakeAws({ envOverrides: { ENV_TAG: "demo" } }).exec });
  assert.equal(r1.code, 0, r1.stdout);
  const j1 = JSON.parse((await runMain(baseArgs(["--json"]), { exec: makeFakeAws({ envOverrides: { ENV_TAG: "demo" } }).exec })).stdout);
  assert.equal(j1.envKeys.length, 7);
  assert.equal(j1.counts.otherEnvKeyCount, 4);

  // ENV_TAG present and production-class -> ENV_NOT_PRODUCTION_CLASS STOP, ENV_KEYS still pass, ZERO invokes
  const f3 = makeFakeAws({ envOverrides: { ENV_TAG: "production" } });
  const r3 = await runMain(baseArgs(), { exec: f3.exec });
  assert.equal(r3.code, 1);
  assert.ok(r3.lines.includes("STOP ENV_NOT_PRODUCTION_CLASS"));
  assert.ok(r3.lines.includes("PASS ENV_KEYS"));
  assert.ok(r3.lines.includes("STOP INVOKE_PRECONDITIONS"));
  assert.equal(f3.invokeCalls.length, 0);
  assertSafeReport(JSON.parse((await runMain(baseArgs(["--json"]), { exec: makeFakeAws({ envOverrides: { ENV_TAG: "production" } }).exec })).stdout));
});

test("20. CODE_SHA_UNCHANGED detects post-invoke function code drift and post-read failure (fail closed, hash only)", async () => {
  const otherShaHex = "c".repeat(64);
  const f1 = makeFakeAws({ postCodeSha256: Buffer.from(otherShaHex, "hex").toString("base64") });
  const r1 = await runMain(baseArgs(), { exec: f1.exec });
  assert.equal(r1.code, 1);
  assert.ok(r1.lines.includes("PASS STATUS_READ"));
  assert.ok(r1.lines.includes("STOP CODE_SHA_UNCHANGED"));
  assert.equal(r1.lines.at(-1), STOP_LINE);
  const j1 = JSON.parse((await runMain(baseArgs(["--json"]), { exec: makeFakeAws({ postCodeSha256: Buffer.from(otherShaHex, "hex").toString("base64") }).exec })).stdout);
  assertSafeReport(j1);

  const f2 = makeFakeAws({ postCodeShaExit: 254 });
  const r2 = await runMain(baseArgs(), { exec: f2.exec });
  assert.equal(r2.code, 1);
  assert.ok(r2.lines.includes("STOP CODE_SHA_UNCHANGED"));

  const f3 = makeFakeAws();
  const r3 = await runMain(baseArgs(), { exec: f3.exec });
  assert.equal(r3.code, 0);
  assert.ok(r3.lines.includes("PASS CODE_SHA_UNCHANGED"));
  // narrow query on second config read (never raw Environment.Variables)
  const qVals = f3.calls.filter((c) => c[1] === "get-function-configuration").map((c) => c[c.indexOf("--query") + 1]);
  assert.ok(qVals.includes("CodeSha256") && qVals.includes(CFG_QUERY));
});
