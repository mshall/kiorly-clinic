#!/usr/bin/env node
// Q-882 / Q-782: redacted read-only preflight wrapper for the S04 Demo reviewer check.
// Reuses s04-founder-session-preflight.mjs (checkFunctionEnvironment, classifyHost and constants, unchanged) and seed-invoke.mjs
// (preflight strict contract gate, buildPayload and strict handler rules, unchanged). Runs ONLY read-only Lambda config read and the
// `status` action (writes: false in run.mjs), and NEVER invokes Lambda unless every precondition below passes BEFORE the call.
// Raw environment variables NEVER leave the AWS CLI --query projection; raw responses, logs, stderr and error messages are NEVER printed.
// Output is strictly booleans, hashes, counts and fixed key/check vocabulary (procedure doc: _docs/separation/Q782_REDACTED_PREFLIGHT_PROCEDURE_2026-12-31.md).

import { mkdtempSync, writeFileSync, readFileSync, chmodSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  checkFunctionEnvironment,
  classifyHost,
  DEMO_HOST,
  DEMO_HANDLER,
  DEFAULT_OPERATION,
} from "./s04-founder-session-preflight.mjs";
import { buildPayload, preflight as donorPreflight } from "../../seed-invoke.mjs";

// Required key names set by CDK DbSeedFn (infra/src/kiorly-clinics-management-stack.ts:301-321). ENV_TAG is NOT set by CDK
// (it is a tofu-function tag) and is therefore OPTIONAL: never required for presence, still checked for prod-class when present.
export const Q782_ENV_KEYS = Object.freeze([
  "SEED_HANDLER_PROTOCOL",
  "SEED_TARGET_ENV",
  "KIORLY_ENV",
  "DEMO_SEED_ALLOWED",
  "SEED_ALLOWED_OPERATIONS",
  "SEED_EXPECTED_DB_NAME",
  "SEED_ARTIFACT_VERSION",
]);
const KNOWN_ENV_KEYS = new Set([...Q782_ENV_KEYS, "ENV_TAG"]);

const CFG_FIELDS = Object.freeze([
  ["protocol", "SEED_HANDLER_PROTOCOL"],
  ["targetEnv", "SEED_TARGET_ENV"],
  ["kiorlyEnv", "KIORLY_ENV"],
  ["envTag", "ENV_TAG"],
  ["demoAllowed", "DEMO_SEED_ALLOWED"],
  ["allowedOps", "SEED_ALLOWED_OPERATIONS"],
  ["dbName", "SEED_EXPECTED_DB_NAME"],
  ["artifactVersion", "SEED_ARTIFACT_VERSION"],
]);

// DbSeedFn is a DockerImageFunction: strict command lives in ImageConfigResponse.ImageConfig.Command, NOT Handler.
export const CFG_QUERY =
  "{codeSha256:CodeSha256,version:Version,state:State,lastUpdateStatus:LastUpdateStatus,packageType:PackageType," +
  "cmd:ImageConfigResponse.ImageConfig.Command," +
  "envKeyNames:keys(Environment.Variables)," +
  "cfg:{protocol:Environment.Variables.SEED_HANDLER_PROTOCOL,targetEnv:Environment.Variables.SEED_TARGET_ENV," +
  "kiorlyEnv:Environment.Variables.KIORLY_ENV,envTag:Environment.Variables.ENV_TAG," +
  "demoAllowed:Environment.Variables.DEMO_SEED_ALLOWED,allowedOps:Environment.Variables.SEED_ALLOWED_OPERATIONS," +
  "dbName:Environment.Variables.SEED_EXPECTED_DB_NAME,artifactVersion:Environment.Variables.SEED_ARTIFACT_VERSION}}";

const FN_RE = /^kiorly-clinics-management-demo-DbSeedFn[A-Za-z0-9]+-[A-Za-z0-9]+$/;
const SHA_RE = /^[0-9a-f]{64}$/i;
const HEX64_RE = /^[0-9a-f]{64}$/;
const PROFILE_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const REGION_RE = /^[a-z]{2}-[a-z]+-[0-9]+$/;
const ACCOUNT_RE = /^[0-9]{12}$/;
const SECRETISH_ARG = /pass|secret|token|mfa|otp|totp|credential|key/i;
const ALLOWED_APPLICANT = Object.freeze(["UNVERIFIED", "PENDING", "VERIFIED", "REJECTED", "EXPIRED"]);
const STATUS_ENUM = Object.freeze(["UNVERIFIED", "PENDING", "VERIFIED", "REJECTED", "EXPIRED", "ABSENT"]);
const STATUS_PREFIX = "kx-s04-reviewer status: ";
const ENV_CHECK_IDS = Object.freeze([
  "PROTOCOL_2",
  "ENV_DECLARED",
  "ENV_NOT_PRODUCTION_CLASS",
  "DEMO_SEED_ALLOWED",
  "OPERATION_ALLOWED",
  "DB_IDENTITY",
  "ARTIFACT_VERSION",
]);
const SCOPED_ROLE_SESSION_RE = /:assumed-role\/kiorly-test-e2e-seed\/kx-e2e-[A-Za-z0-9._@=,+-]+$/;

export const Q782_CHECK_IDS = Object.freeze([
  "FUNCTION_DEMO",
  "HOST_ISOLATION",
  "ACCOUNT_MATCH",
  "CONFIG_READ",
  "CODE_SHA_FORMAT",
  "CODE_SHA_MATCH",
  "HANDLER",
  ...ENV_CHECK_IDS,
  "ENV_KEYS",
  "INVOKE_PRECONDITIONS",
  "STATUS_READ",
  "CODE_SHA_UNCHANGED",
  "FIXTURE_AVAILABLE",
  "APPLICANT_STATUS",
  "CANDIDATE_VERSION",
]);

const KNOWN_FLAGS = new Set([
  "collect",
  "stdin",
  "function-name",
  "expected-code-sha256",
  "expected-artifact-version",
  "expected-applicant-status",
  "host",
  "region",
  "profile",
  "expected-account-id",
  "json",
]);
const BOOL_FLAGS = new Set(["collect", "stdin", "json"]);

class UsageRefusal extends Error {}
class InputRefusal extends Error {}

export function parseArgs(argv) {
  const out = { json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (typeof a !== "string" || !a.startsWith("--") || a === "--") throw new UsageRefusal();
    const eq = a.indexOf("=");
    const name = a.slice(2, eq === -1 ? undefined : eq);
    if (!KNOWN_FLAGS.has(name)) throw new UsageRefusal();
    if (SECRETISH_ARG.test(name)) throw new UsageRefusal();
    if (BOOL_FLAGS.has(name)) {
      if (eq !== -1) throw new UsageRefusal();
      out[name] = true;
      continue;
    }
    const value = eq === -1 ? argv[++i] : a.slice(eq + 1);
    if (typeof value !== "string" || value.length === 0 || value.startsWith("--")) throw new UsageRefusal();
    if (Object.prototype.hasOwnProperty.call(out, name)) throw new UsageRefusal();
    out[name] = value;
  }

  if (Boolean(out.collect) === Boolean(out.stdin)) throw new UsageRefusal();
  if (out.collect && !FN_RE.test(out["function-name"] ?? "")) throw new UsageRefusal();
  if (out["function-name"] !== undefined && !FN_RE.test(out["function-name"])) throw new UsageRefusal();
  if (!SHA_RE.test(out["expected-code-sha256"] ?? "")) throw new UsageRefusal();
  const av = out["expected-artifact-version"];
  if (typeof av !== "string" || av.trim().length === 0 || av.length > 80) throw new UsageRefusal();

  const applicantExpected = out["expected-applicant-status"] ?? "PENDING";
  if (!ALLOWED_APPLICANT.includes(applicantExpected)) throw new UsageRefusal();
  out.applicantExpected = applicantExpected;
  out.expectedCodeSha256 = out["expected-code-sha256"].toLowerCase();
  out.expectedArtifactVersion = av;

  if (out.region !== undefined && !REGION_RE.test(out.region)) throw new UsageRefusal();
  out.region = out.region ?? "eu-central-1";
  if (out.profile !== undefined && !PROFILE_RE.test(out.profile)) throw new UsageRefusal();
  if (out["expected-account-id"] !== undefined && !ACCOUNT_RE.test(out["expected-account-id"])) throw new UsageRefusal();
  return out;
}

export function defaultAwsExec(args, { timeoutMs = 60_000, onSpawn } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn("aws", [...args, "--no-cli-pager"], {
        stdio: ["ignore", "pipe", "ignore"],
        env: { ...process.env, AWS_PAGER: "" },
      });
    } catch {
      resolve({ status: -1, stdout: "" });
      return;
    }
    if (typeof onSpawn === "function") onSpawn(child);
    let out = "";
    let settled = false;
    let timer = null;
    const finish = (status) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve({ status, stdout: out });
    };
    timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch { /* best effort */ }
      finish(-1);
    }, timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      if (out.length < 8 * 1024 * 1024) out += chunk;
    });
    child.on("error", () => finish(-1));
    child.on("close", (code) => finish(typeof code === "number" ? code : -1));
  });
}

function profileArgs(opts) {
  return opts.profile ? ["--profile", opts.profile] : [];
}

export function normalizeCodeSha256(raw) {
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  if (HEX64_RE.test(t.toLowerCase())) return t.toLowerCase();
  if (/^[A-Za-z0-9+/]{43}=$/.test(t)) {
    const b = Buffer.from(t, "base64");
    if (b.length === 32) return b.toString("hex");
  }
  return null;
}

function safeParseObj(text) {
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

function statusEnum(v) {
  return typeof v === "string" && STATUS_ENUM.includes(v) ? v : typeof v === "string" ? "OTHER" : "UNKNOWN";
}

function safeCount(v) {
  return Number.isInteger(v) && v >= 0 && v <= 1000000 ? v : null;
}

function parseStatusFromLogTail(b64) {
  if (typeof b64 !== "string" || b64.length === 0 || b64.length > 512 * 1024) return null;
  let text;
  try {
    text = Buffer.from(b64, "base64").toString("utf8");
  } catch {
    return null;
  }
  const lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const idx = lines[i].indexOf(STATUS_PREFIX);
    if (idx === -1) continue;
    const obj = safeParseObj(lines[i].slice(idx + STATUS_PREFIX.length).trim());
    if (obj) return obj;
  }
  return null;
}

/** Single pure source of truth for all pre-invocation gates (shared by collect decision and report). */
function computePreconditions(opts, metaObj, accountObserved) {
  const metaValid = Boolean(metaObj && typeof metaObj.cfg === "object" && metaObj.cfg !== null && !Array.isArray(metaObj.cfg));
  const vars = {};
  if (metaValid) {
    for (const [short, full] of CFG_FIELDS) {
      const val = metaObj.cfg[short];
      if (typeof val === "string") vars[full] = val;
    }
  }
  const envKeyNames = metaValid && Array.isArray(metaObj.envKeyNames) ? metaObj.envKeyNames.filter((x) => typeof x === "string") : [];
  const envKeySet = new Set(envKeyNames);
  const envKeys = Q782_ENV_KEYS.map((key) => ({ key, pass: metaValid && envKeySet.has(key) }));
  const envKeysPass = envKeys.every((k) => k.pass);

  const codeSha256 = metaValid ? normalizeCodeSha256(metaObj.codeSha256) : null;
  const codeFormatPass = codeSha256 !== null;
  const codeMatchPass = codeSha256 !== null && codeSha256 === opts.expectedCodeSha256;
  const hostPass = classifyHost(opts.host ?? DEMO_HOST).kind === "demo";
  // Exact single command element equal to strict Demo handler (CDK stack.ts:291 cmd: ["demo-seed-v2.handler"]).
  const handlerPass = metaValid && Array.isArray(metaObj.cmd) && metaObj.cmd.length === 1 && metaObj.cmd[0] === DEMO_HANDLER;

  const envChecks = metaValid ? checkFunctionEnvironment(vars, DEFAULT_OPERATION) : [];
  const envById = new Map(envChecks.map((r) => [r.id, Boolean(r.ok)]));
  const envPassFlags = ENV_CHECK_IDS.map((id) => ({ id, pass: metaValid && envById.get(id) === true }));
  const allEnvChecksPass = envPassFlags.every((e) => e.pass);

  // Donor seed-invoke.mjs strict contract gate (throws on non-strict handler, non-protocol-2, unallowed op, prod tag or local artifact).
  let donorContractPass = false;
  if (metaValid) {
    try { donorPreflight(vars, DEFAULT_OPERATION, metaObj.cmd); donorContractPass = true; } catch { donorContractPass = false; }
  }

  const candidatePass = metaValid && typeof vars.SEED_ARTIFACT_VERSION === "string" && vars.SEED_ARTIFACT_VERSION === opts.expectedArtifactVersion;
  const accountRequired = opts["expected-account-id"] !== undefined;
  const accountPass = !accountRequired || (typeof accountObserved === "string" && accountObserved.trim() === opts["expected-account-id"]);

  const invokePreconditionsPass = Boolean(
    metaValid && hostPass && codeFormatPass && codeMatchPass && handlerPass && donorContractPass && allEnvChecksPass && envKeysPass && candidatePass && accountPass,
  );

  const otherEnvKeyCount = envKeyNames.filter((k) => !KNOWN_ENV_KEYS.has(k)).length;
  return {
    metaValid, vars, envKeys, envKeysPass, otherEnvKeyCount, codeSha256, codeFormatPass, codeMatchPass, hostPass, handlerPass,
    envPassFlags, donorContractPass, candidatePass, accountRequired, accountPass, invokePreconditionsPass, codeShaUnchanged: true,
  };
}

function evaluateReport(opts, pre, statusObj, principalScoped, codeShaUnchanged = true) {
  pre = { ...pre, codeShaUnchanged };
  const checks = [];
  checks.push({ id: "FUNCTION_DEMO", pass: true });
  checks.push({ id: "HOST_ISOLATION", pass: pre.hostPass });
  if (pre.accountRequired) checks.push({ id: "ACCOUNT_MATCH", pass: pre.accountPass });
  checks.push({ id: "CONFIG_READ", pass: pre.metaValid });
  checks.push({ id: "CODE_SHA_FORMAT", pass: pre.codeFormatPass });
  checks.push({ id: "CODE_SHA_MATCH", pass: pre.codeMatchPass });
  checks.push({ id: "HANDLER", pass: pre.handlerPass });
  for (const e of pre.envPassFlags) checks.push({ id: e.id, pass: e.pass });
  checks.push({ id: "ENV_KEYS", pass: pre.envKeysPass });
  checks.push({ id: "INVOKE_PRECONDITIONS", pass: pre.invokePreconditionsPass });

  const statusValid = Boolean(statusObj && typeof statusObj === "object" && !Array.isArray(statusObj));
  checks.push({ id: "STATUS_READ", pass: statusValid });
  checks.push({ id: "CODE_SHA_UNCHANGED", pass: pre.codeShaUnchanged });

  const reviewerPresent = statusValid && statusObj.reviewerExists === true;
  const reviewerActive = statusValid && statusObj.reviewerActive === true;
  const reviewerMfaEnabled = statusValid && statusObj.reviewerMfaEnabled === true;
  const applicantStatus = statusValid ? statusEnum(statusObj.applicantStatus) : "UNKNOWN";
  const applicantFixturePresent = statusValid && STATUS_ENUM.includes(statusObj.applicantStatus) && statusObj.applicantStatus !== "ABSENT";

  checks.push({ id: "FIXTURE_AVAILABLE", pass: statusValid && applicantFixturePresent });
  checks.push({ id: "APPLICANT_STATUS", pass: statusValid && statusObj.applicantStatus === opts.applicantExpected });
  checks.push({ id: "CANDIDATE_VERSION", pass: pre.candidatePass });

  return {
    ok: checks.every((c) => c.pass),
    mode: opts.collect ? "collect" : "stdin",
    codeSha256: pre.codeSha256,
    checks,
    envKeys: pre.envKeys,
    counts: {
      otherEnvKeyCount: pre.otherEnvKeyCount,
      pendingTotal: statusValid ? safeCount(statusObj.pendingTotal) : null,
      pendingSynthetic: statusValid ? safeCount(statusObj.pendingSynthetic) : null,
    },
    status: { reviewerPresent, reviewerActive, reviewerMfaEnabled, applicantFixturePresent, applicantStatus },
    principalScopedSession: Boolean(principalScoped),
  };
}

function renderText(r) {
  const lines = [];
  for (const c of r.checks) lines.push(`${c.pass ? "PASS" : "STOP"} ${c.id}`);
  for (const k of r.envKeys) lines.push(`${k.pass ? "PASS" : "FAIL"} KEY ${k.key}`);
  lines.push(`HASH CodeSha256 ${r.codeSha256 ?? "NONE"}`);
  lines.push(`COUNT otherEnvKeyCount ${r.counts.otherEnvKeyCount}`);
  lines.push(`COUNT pendingTotal ${r.counts.pendingTotal === null ? "UNKNOWN" : r.counts.pendingTotal}`);
  lines.push(`COUNT pendingSynthetic ${r.counts.pendingSynthetic === null ? "UNKNOWN" : r.counts.pendingSynthetic}`);
  for (const k of ["reviewerPresent", "reviewerActive", "reviewerMfaEnabled", "applicantFixturePresent"]) {
    lines.push(`BOOL ${k} ${r.status[k]}`);
  }
  lines.push(`ENUM applicantStatus ${r.status.applicantStatus}`);
  lines.push(`BOOL principalScopedSession ${r.principalScopedSession}`);
  lines.push(r.ok ? "Q782 PREFLIGHT OK (redacted: booleans, hashes, counts and key names only)" : "Q782 PREFLIGHT STOP (refused; do not proceed with fixture or journey steps)");
  return lines;
}

async function collectStatusInvoke(opts, deps, pre) {
  const exec = deps.exec ?? defaultAwsExec;
  const pArgs = profileArgs(opts);
  const fn = opts["function-name"];

  let accountObserved = null;
  if (opts["expected-account-id"] !== undefined) {
    const r = await exec(["sts", "get-caller-identity", "--query", "Account", "--output", "text", ...pArgs], { timeoutMs: 30_000 });
    if (r.status === 0) accountObserved = r.stdout;
  }
  let principalScoped = false;
  {
    const r = await exec(["sts", "get-caller-identity", "--query", "Arn", "--output", "text", ...pArgs], { timeoutMs: 30_000 });
    if (r.status === 0) principalScoped = SCOPED_ROLE_SESSION_RE.test(r.stdout.trim());
  }

  let metaObj = null;
  const cfgRes = await exec(["lambda", "get-function-configuration", "--function-name", fn, "--region", opts.region, "--query", CFG_QUERY, "--output", "json", ...pArgs], { timeoutMs: 60_000 });
  if (cfgRes.status === 0) metaObj = safeParseObj(cfgRes.stdout);

  const computed = computePreconditions(opts, metaObj, accountObserved);

  let statusObj = null;
  // B1 hard gate: never invoke unless ALL contract/environment/identity/CodeSha/candidate/(account) preconditions pass AND host is Demo.
  if (computed.invokePreconditionsPass) {
    const built = buildPayload(computed.vars, DEFAULT_OPERATION, { dryRun: true, args: { action: "status" } });
    const payload = { ...built, dryRun: false };
    const tmpRoot = deps.tmpRoot ?? tmpdir();
    const dir = mkdtempSync(join(tmpRoot, "q782-preflight-"));
    let cleaned = false;
    const cleanup = () => {
      if (!cleaned) {
        cleaned = true;
        try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
      }
    };
    let activeChild = null;
    const killChild = () => { if (activeChild) { try { activeChild.kill("SIGKILL"); } catch { /* best effort */ } } };
    const onSigint = () => { killChild(); cleanup(); process.stderr.write("Q782_INTERRUPTED\n"); process.exit(130); };
    const onSigterm = () => { killChild(); cleanup(); process.stderr.write("Q782_INTERRUPTED\n"); process.exit(143); };
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
    try {
      chmodSync(dir, 0o700);
      const payloadFile = join(dir, "payload.json");
      const outFile = join(dir, "out.json");
      writeFileSync(payloadFile, JSON.stringify(payload), { mode: 0o600 });
      chmodSync(payloadFile, 0o600);
      const inv = await exec(
        [
          "lambda",
          "invoke",
          "--function-name",
          fn,
          "--region",
          opts.region,
          "--cli-binary-format",
          "raw-in-base64-out",
          "--cli-read-timeout",
          "900",
          "--cli-connect-timeout",
          "60",
          "--log-type",
          "Tail",
          "--payload",
          `fileb://${payloadFile}`,
          outFile,
          "--output",
          "json",
          ...pArgs,
        ],
        { timeoutMs: 960_000, onSpawn: (ch) => { activeChild = ch; } },
      );
      activeChild = null;
      if (inv.status === 0) {
        const invMeta = safeParseObj(inv.stdout);
        let body = null;
        try { body = safeParseObj(readFileSync(outFile, "utf8")); } catch { body = null; }
        if (invMeta && !invMeta.FunctionError && typeof invMeta.StatusCode === "number" && invMeta.StatusCode >= 200 && invMeta.StatusCode < 300 && body && body.ok === true) {
          statusObj = parseStatusFromLogTail(invMeta.LogResult);
        }
      }
      // Post-invoke CodeSha stability check (detects function code update between config read and status read; hash held in memory only).
      const postCfg = await exec(["lambda", "get-function-configuration", "--function-name", fn, "--region", opts.region, "--query", "CodeSha256", "--output", "text", ...pArgs], { timeoutMs: 30_000 });
      const postSha = postCfg.status === 0 ? normalizeCodeSha256(postCfg.stdout) : null;
      computed.codeShaUnchanged = postSha !== null && postSha === computed.codeSha256;
    } finally {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
      cleanup();
    }
  }
  return { metaObj, statusObj, accountObserved, computed, principalScoped, codeShaUnchanged: computed.codeShaUnchanged };
}

export async function main(argv, io = { out: (s) => process.stdout.write(s + "\n"), err: (s) => process.stderr.write(s + "\n") }, deps = {}) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    io.err(e instanceof UsageRefusal ? "Q782_USAGE_ERROR" : "Q782_INPUT_INVALID");
    return 2;
  }

  try {
    let report;
    if (opts.stdin) {
      const text = deps.stdinText !== undefined ? deps.stdinText : readFileSync(0, "utf8");
      const parsed = safeParseObj(text);
      if (!parsed) throw new InputRefusal();
      const metaObj = parsed.meta && typeof parsed.meta === "object" && !Array.isArray(parsed.meta) ? parsed.meta : null;
      const statusObj = parsed.status && typeof parsed.status === "object" && !Array.isArray(parsed.status) ? parsed.status : null;
      const accountObserved = typeof parsed.account === "string" ? parsed.account : null;
      const pre = computePreconditions(opts, metaObj, accountObserved);
      report = evaluateReport(opts, pre, statusObj, Boolean(parsed.principalScopedSession));
    } else {
      const { statusObj, computed, principalScoped, codeShaUnchanged } = await collectStatusInvoke(opts, deps);
      report = evaluateReport(opts, computed, statusObj, principalScoped, codeShaUnchanged);
    }
    if (opts.json) io.out(JSON.stringify(report));
    else for (const line of renderText(report)) io.out(line);
    return report.ok ? 0 : 1;
  } catch (e) {
    io.err(e instanceof InputRefusal ? "Q782_INPUT_INVALID" : e instanceof UsageRefusal ? "Q782_USAGE_ERROR" : "Q782_INTERNAL_ERROR");
    return 2;
  }
}

function isMain() {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    () => { process.stderr.write("Q782_INTERNAL_ERROR\n"); process.exitCode = 2; },
  );
}
