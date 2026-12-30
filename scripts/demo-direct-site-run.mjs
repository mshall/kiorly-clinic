#!/usr/bin/env node
/**
 * REG-S11-G5-TRANSPORT, design J2' (_docs/separation/G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md): the CI runner side of the synthetic DIRECT_SITE probe on the
 * separate Demo stack (AWS TEST only). Tests: scripts/demo-direct-site-run.test.mjs. Evidence label: BUILT (FIXTURE_TESTED offline; never executed against AWS).
 *
 *   node scripts/demo-direct-site-run.mjs precheck|run|retire|postcheck --run-id <digits> [--phase n0|booking] [--evidence-dir <dir>]
 *
 *   precheck   describe: fails unless activeDirectSiteClients is 0 (a foreign or stale client is never touched, never adopted)
 *   run        generate a one-run secret, MASK it, hash it (bcryptjs cost 12) here, send ONLY the hash to the Lambda action `issue`, probe the public Demo
 *              URL with scripts/business-only/journey/s11-direct.mjs, grade its rows
 *   retire     the Lambda action `retire` (revokes), fails unless the count is 0 afterwards
 *   postcheck  describe: fails unless activeDirectSiteClients is 0
 *
 * Secret handling (review record 92a30d21a, conditions C1, C2):
 *   - the secret is crypto.randomBytes(32) base64url (43 characters), printed first as `::add-mask::<secret>`, never in argv, a file or the environment of
 *     anything but the probe child; the hash reaches seed-invoke through ITS environment (KX_DIRECT_SECRET_HASH + --secret-arg), never argv;
 *   - the repository is PUBLIC, so job logs are world-readable: every child is spawned with PIPED stdio, its stdout and stderr are captured, scrubbed
 *     (secret, hash, client key, ids, in raw, JSON-escaped and URL-encoded forms) and only then written; if the scrub throws NOTHING from the child is
 *     written (fail closed, no raw fallback). seed-invoke prints the whole Lambda response (including the client key and ids), so its stdout is never
 *     forwarded at all: the runner reads the --out file instead and removes it;
 *   - the key and ids from `issue` are masked before the probe runs.
 * No shell, no shell tracing, no step outputs or environment files. The Lambda holds no secret; the run id is correlation only (it is not authenticated).
 *
 * TODO(class D): which role runs this in CI (option P: widen the existing deploy role trust; option Q: a dedicated role behind a GitHub Environment) is
 * the founder's pending choice. This file and the workflow neither create nor change any role, trust policy or OIDC claim.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DIRECT_SITE_SYNTH_PILOT_HOSTS, DIRECT_SITE_SYNTH_OPERATION, isProductionClass } from "../infra/lambda/db-seed/seed-contract.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

export const DEMO_STACK = "kiorly-clinics-management-demo";
export const FUNCTION_NAME_RE = /^kiorly-clinics-management-demo-DbSeedFn[A-Za-z0-9]+-[A-Za-z0-9]+$/;
const HASH_RE = /^\$2[ab]\$12\$[./A-Za-z0-9]{53}$/;
const KEY_RE = /^ic_[A-Za-z0-9_-]{8,80}$/;
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const RUN_ID_RE = /^[0-9]{1,20}$/;
const CODE_RE = /^[A-Z][A-Z0-9_]{2,60}$/;
const MODES = new Set(["precheck", "run", "retire", "postcheck"]);
const PHASES = new Set(["n0", "booking"]);
/** A fictional number (555-01xx range): the probe's synthetic patient. Used by the booking phase only. */
const SYNTHETIC_PHONE = "+15550100123";

export const defaultRand = (n) => randomBytes(n);
export async function defaultHash(secret, cost) {
  const bcrypt = createRequire(join(ROOT, "apps/api/package.json"))("bcryptjs");
  return bcrypt.hash(secret, cost);
}
export function defaultExec(file, args, opts = {}) {
  // piped stdio, no shell: nothing a child prints reaches the job log unless this runner writes it
  const r = spawnSync(file, args, { env: opts.env, encoding: "utf8", shell: false, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024, timeout: opts.timeoutMs ?? 600_000 });
  return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/** Replaces every value, longest first, in raw, JSON-escaped and URL-encoded form. Empty values are ignored. */
export function makeScrubber(values) {
  const forms = new Set();
  for (const v of values) {
    const s = String(v ?? "");
    if (!s) continue;
    const json = JSON.stringify(s).slice(1, -1);
    for (const f of [s, json, json.replace(/\//g, "\\/"), s.replace(/\//g, "\\/"), encodeURIComponent(s)]) if (f) forms.add(f);
  }
  const ordered = [...forms].sort((a, b) => b.length - a.length);
  return (text) => ordered.reduce((acc, f) => acc.split(f).join("***"), String(text));
}

const fail = (m) => { throw new Error(m); };

function checkAppUrl(raw) {
  let u;
  try { u = new URL(String(raw).trim()); } catch { return fail("AppUrl is not a URL"); }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (u.protocol !== "https:" || u.username || u.password) fail("AppUrl must be https without credentials");
  if (DIRECT_SITE_SYNTH_PILOT_HOSTS.includes(host)) fail("AppUrl is a pilot host");
  if (host.split(/[.-]/).some((label) => isProductionClass(label) || label.includes("huawei"))) fail("AppUrl is production-labelled");
  return `${u.origin}`;
}

function resolveTarget(deps, region) {
  const out = (key) => {
    const r = deps.exec("aws", ["cloudformation", "describe-stacks", "--stack-name", DEMO_STACK, "--region", region, "--query", `Stacks[0].Outputs[?OutputKey=='${key}'].OutputValue`, "--output", "text"], { env: deps.env });
    return r.status === 0 ? String(r.stdout).trim() : "";
  };
  const fn = out("DbSeedFunctionName");
  if (!FUNCTION_NAME_RE.test(fn)) fail("DbSeedFunctionName is not the Demo seed function");
  return { fn, appOrigin: checkAppUrl(out("AppUrl")) };
}

/** One Lambda action through seed-invoke. Its stdout/stderr are never forwarded: the response file is the only thing read, and it is always removed. */
function invoke(deps, target, region, runId, action, secretHash) {
  const dir = mkdtempSync(join(deps.tmpRoot, "g5j2-invoke-"));
  try {
    const file = join(dir, "response.json");
    const args = [join(HERE, "seed-invoke.mjs"), "--function", target.fn, "--region", region, "--operation", DIRECT_SITE_SYNTH_OPERATION, "--arg", `action=${action}`, "--arg", `runId=${runId}`];
    const env = { ...deps.env };
    if (secretHash) { args.push("--secret-arg", "secretHash=KX_DIRECT_SECRET_HASH"); env.KX_DIRECT_SECRET_HASH = secretHash; }
    args.push("--out", file);
    const r = deps.exec("node", args, { env, timeoutMs: 900_000 });
    let result = { ok: false };
    if (existsSync(file)) {
      try { const data = JSON.parse(readFileSync(file, "utf8")); result = data?.result ?? data ?? result; } catch { result = { ok: false }; }
    }
    return { status: r.status, result };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const codeOf = (result) => (CODE_RE.test(String(result?.code ?? "")) ? result.code : "UNKNOWN");

function gradeRows(rows, status, phase) {
  if (!rows.length || rows.some((r) => r.status !== "PASS")) return false;
  if (phase === "n0") return status <= 1 && rows.some((r) => r.id === "S11-N0");
  return status === 0 && rows.some((r) => r.id === "S11");
}

export async function runMode(mode, opts, deps) {
  const say = (l) => deps.write(l);
  const region = deps.env.AWS_REGION || "eu-central-1";
  const runId = opts?.runId;
  if (!MODES.has(mode)) { deps.writeErr(`direct-site: unknown mode`); return 2; }
  if (typeof runId !== "string" || !RUN_ID_RE.test(runId)) { deps.writeErr("direct-site: --run-id must be 1 to 20 digits"); return 2; }
  const phase = opts.phase ?? "n0";
  if (mode === "run" && !PHASES.has(phase)) { deps.writeErr("direct-site: --phase must be n0 or booking"); return 2; }
  let target;
  try { target = resolveTarget(deps, region); } catch (e) { deps.writeErr(`direct-site: refused: ${e.message}`); return 1; }

  if (mode === "precheck" || mode === "postcheck") {
    const r = invoke(deps, target, region, runId, "describe");
    const n = r.result?.activeDirectSiteClients;
    if (r.status !== 0 || r.result?.ok !== true || n !== 0) { deps.writeErr(`direct-site: ${mode} FAILED (active DIRECT_SITE clients: ${Number.isInteger(n) ? n : "unknown"}; expected 0)`); return 1; }
    say(`direct-site: ${mode} OK (no active DIRECT_SITE client)`);
    return 0;
  }
  if (mode === "retire") {
    const r = invoke(deps, target, region, runId, "retire");
    const n = r.result?.activeDirectSiteClients;
    if (r.status !== 0 || r.result?.ok !== true || n !== 0) { deps.writeErr(`direct-site: retire FAILED (${codeOf(r.result)}; active after: ${Number.isInteger(n) ? n : "unknown"})`); return 1; }
    say("direct-site: retire OK (active DIRECT_SITE clients: 0)");
    return 0;
  }

  // run
  const secret = (deps.rand ?? defaultRand)(32).toString("base64url");
  say(`::add-mask::${secret}`); // before anything else touches the secret
  const probeDir = mkdtempSync(join(deps.tmpRoot, "g5j2-probe-"));
  try {
    const hash = await (deps.hash ?? defaultHash)(secret, 12);
    if (typeof hash !== "string" || !HASH_RE.test(hash)) { deps.writeErr("direct-site: the hash is not a cost-12 bcrypt hash; nothing was sent"); return 1; }
    say(`::add-mask::${hash}`);
    const issued = invoke(deps, target, region, runId, "issue", hash);
    if (issued.status !== 0 || issued.result?.ok !== true) { deps.writeErr(`direct-site: issue FAILED (${codeOf(issued.result)}); nothing was probed`); return 1; }
    const i = issued.result.issued;
    const ids = [i?.clinicIdA, i?.clinicIdB, i?.clinicIdC, i?.clinicianId, i?.typeId];
    if (!KEY_RE.test(String(i?.clientKey ?? "")) || ids.some((v) => !UUID_RE.test(String(v ?? "")))) { deps.writeErr("direct-site: issue answer is malformed; nothing was probed"); return 1; }
    for (const v of [i.clientKey, ...ids]) say(`::add-mask::${v}`);
    const scrub = deps.scrub ?? makeScrubber([secret, hash, i.clientKey, ...ids]);

    // allowlisted env only: deploy-role AWS_* credentials and ambient secrets never reach the HTTP probe child
    const env = {
      FI_GUARDED: "1", FI_OUT: join(probeDir, "out"), BO_DIRECT_PHASE: phase, BO_DIRECT_BASE_URL: `${target.appOrigin}/api/v1`,
      BO_DIRECT_CLIENT_KEY: i.clientKey, BO_DIRECT_CLIENT_SECRET: secret, BO_DIRECT_CLINIC_A: i.clinicIdA, BO_DIRECT_CLINICIAN_A: i.clinicianId, BO_DIRECT_TYPE_A: i.typeId,
    };
    for (const k of ["PATH", "TMPDIR", "HOME", "LANG", "LC_ALL", "TZ"]) if (typeof deps.env[k] === "string" && deps.env[k]) env[k] = deps.env[k];
    mkdirSync(env.FI_OUT, { recursive: true });
    if (phase === "booking") { env.BO_DIRECT_CLINIC_B = i.clinicIdB; env.BO_DIRECT_PATIENT_PHONE = SYNTHETIC_PHONE; }
    const child = deps.exec("node", [join(HERE, "business-only", "journey", "s11-direct.mjs")], { env, timeoutMs: 540_000 });

    let text;
    try {
      text = scrub(`${child.stdout}${child.stderr ? `\n${child.stderr}` : ""}`);
      if (typeof text !== "string") fail("scrub returned no text");
    } catch {
      deps.writeErr("direct-site: the output scrub failed; the probe output was discarded (fail closed)");
      return 1;
    }
    const lines = text.split("\n").filter(Boolean);
    for (const l of lines) say(l);
    const rows = lines.filter((l) => l.startsWith("ROW\t")).map((l) => { const [, id, status] = l.split("\t"); return { id, status }; });
    if (opts.evidenceDir) {
      mkdirSync(opts.evidenceDir, { recursive: true });
      writeFileSync(join(opts.evidenceDir, `direct-site-${runId}.txt`), `${lines.filter((l) => l.startsWith("ROW\t")).join("\n")}\n`, { mode: 0o600 });
    }
    const ok = gradeRows(rows, child.status, phase);
    (ok ? say : deps.writeErr)(`direct-site: probe ${ok ? "PASS" : "FAILED"} (phase ${phase}, rows ${rows.length})`);
    return ok ? 0 : 1;
  } finally {
    rmSync(probeDir, { recursive: true, force: true });
  }
}

function parseArgs(argv) {
  const o = { mode: argv[0], runId: undefined, phase: "n0", evidenceDir: undefined };
  for (let k = 1; k < argv.length; k++) {
    if (argv[k] === "--run-id") o.runId = argv[++k];
    else if (argv[k] === "--phase") o.phase = argv[++k];
    else if (argv[k] === "--evidence-dir") o.evidenceDir = argv[++k];
    else return { error: true };
  }
  return o;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const o = parseArgs(process.argv.slice(2));
  if (o.error) { process.stderr.write("usage: demo-direct-site-run.mjs precheck|run|retire|postcheck --run-id <digits> [--phase n0|booking] [--evidence-dir <dir>]\n"); process.exit(2); }
  const deps = { exec: defaultExec, rand: defaultRand, hash: defaultHash, write: (l) => process.stdout.write(`${l}\n`), writeErr: (l) => process.stderr.write(`${l}\n`), env: process.env, tmpRoot: tmpdir() };
  runMode(o.mode, o, deps).then((code) => process.exit(code), () => { process.stderr.write("direct-site: internal error\n"); process.exit(1); });
}
