#!/usr/bin/env node
/**
 * S04 founder MFA session: OFFLINE preflight (W641, 26 Dec 2026). Prepares FOUNDER-MFA-SESSION-1; it never calls AWS, never calls a host, never reads a credential.
 *
 * Everything it checks is passed in as data:
 *   --founder-session-id FOUNDER-MFA-SESSION-<n>   REQUIRED. Without it the script refuses (a session is the founder's explicit act, never inferred).
 *   --function-name <name>                          REQUIRED. Must be exactly the Demo seed function (kiorly-clinics-management-demo-DbSeedFn...).
 *   --expected-code-sha256 <64 hex>                 REQUIRED, no default: copy it from the deploy record of the image you intend to use (a stale default would let an old image pass).
 *   --observed-code-sha256 <64 hex>                 REQUIRED: what `aws lambda get-function-configuration --query CodeSha256` returned (the founder or the agent runs that read-only call; this script does not).
 *   --config-file <path.json>                       REQUIRED: the saved output of `... --query Environment.Variables --output json` (only the allow-listed keys below are read).
 *   --observed-handler <name>                       optional: the function's Handler; when given it must be `demo-seed-v2.handler`.
 *   --host <url-or-host>                            repeatable. Demo host only; pilot, production-class and unknown hosts are refused. Default: the Demo stack host.
 *   --test-host <host>                              repeatable, only when a step truly needs a TEST host: must end in `.test.kiorly.com`, never the pilot, never production-class. Reported as a WARN.
 *   --operation <name>                              default fixture.kx-s04-reviewer.
 *   --json                                          machine-readable output.
 * Exit codes: 0 all checks pass; 2 usage error; 3 at least one precondition refused (nothing may be sent).
 * Output never contains a value from the config file except the allow-listed non-secret identity fields (environment tag, database name, artifact version).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isProductionClass, PROTOCOL } from "../../../infra/lambda/db-seed/seed-contract.mjs";

export const DEMO_HOST = "d1ah2uwlpk1js0.cloudfront.net";
export const PILOT_HOST = "clinics.test.kiorly.com";
export const DEFAULT_OPERATION = "fixture.kx-s04-reviewer";
export const DEMO_HANDLER = "demo-seed-v2.handler";
const FN_RE = /^kiorly-clinics-management-demo-DbSeedFn[A-Za-z0-9]+-[A-Za-z0-9]+$/;
const SESSION_RE = /^FOUNDER-MFA-SESSION-\d+$/;
const SHA_RE = /^[0-9a-f]{64}$/i;
const SECRETISH_ARG = /pass|secret|token|mfa|otp|totp|credential|key/i;
const KNOWN = new Set(["founder-session-id", "function-name", "expected-code-sha256", "observed-code-sha256", "config-file", "observed-handler", "host", "test-host", "operation", "json"]);
const REPEATABLE = new Set(["host", "test-host"]);

export class UsageError extends Error {}

export function parseArgs(argv) {
  const out = { host: [], "test-host": [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) throw new UsageError(`unexpected argument '${a.slice(0, 20)}'`);
    const eq = a.indexOf("=");
    const name = a.slice(2, eq === -1 ? undefined : eq);
    // a secret must never travel through argv: refuse by NAME before anything else
    if (SECRETISH_ARG.test(name) && !["expected-code-sha256", "observed-code-sha256"].includes(name)) throw new UsageError(`refusing argument --${name}: this script never accepts secrets, passwords, codes or keys`);
    if (!KNOWN.has(name)) throw new UsageError(`unknown option --${name}`);
    if (name === "json") { out.json = true; continue; }
    let value = eq === -1 ? argv[++i] : a.slice(eq + 1);
    if (value === undefined || value.startsWith("--")) throw new UsageError(`--${name} needs a value`);
    if (REPEATABLE.has(name)) out[name].push(value); else out[name] = value;
  }
  return out;
}

/** Returns { host, kind } where kind is demo | test | refused, with a reason when refused. */
export function classifyHost(input, { allowTest = false } = {}) {
  let host = String(input ?? "").trim();
  if (!host) return { kind: "refused", reason: "empty host" };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(host)) {
    let u;
    try { u = new URL(host); } catch { return { kind: "refused", reason: "unparseable URL" }; }
    if (u.protocol !== "https:") return { host: u.hostname, kind: "refused", reason: "only https is allowed" };
    if (u.username || u.password) return { host: u.hostname, kind: "refused", reason: "credentials in a URL are refused" };
    host = u.hostname;
  }
  host = host.toLowerCase().replace(/\.$/, "");
  if (!/^[a-z0-9.-]+$/.test(host)) return { host, kind: "refused", reason: "invalid host characters" };
  if (host === PILOT_HOST || host.endsWith(`.${PILOT_HOST}`)) return { host, kind: "refused", reason: "pilot host (live pilot data): never a target" };
  const labels = host.split(".");
  if (labels.some((l) => isProductionClass(l) || /^(prod|production|live|pilot|prd)[-_]/.test(l) || /[-_](prod|production|live|pilot|prd)$/.test(l))) return { host, kind: "refused", reason: "production-class host name" };
  if (host === DEMO_HOST) return { host, kind: "demo" };
  if (host === "kiorly.com" || (host.endsWith(".kiorly.com") && !host.endsWith(".test.kiorly.com"))) return { host, kind: "refused", reason: "production-class Kiorly domain" };
  if (host.endsWith(".test.kiorly.com")) return allowTest ? { host, kind: "test" } : { host, kind: "refused", reason: "TEST host not requested with --test-host" };
  return { host, kind: "refused", reason: "not the Demo host and not a TEST host" };
}

/** Pure check of the saved Environment.Variables object (never prints a value except identity fields). */
export function checkFunctionEnvironment(vars, operation) {
  const v = vars && typeof vars === "object" ? vars : {};
  const ops = String(v.SEED_ALLOWED_OPERATIONS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const tags = { SEED_TARGET_ENV: v.SEED_TARGET_ENV, KIORLY_ENV: v.KIORLY_ENV, ENV_TAG: v.ENV_TAG };
  const results = [];
  const add = (id, ok, detail) => results.push({ id, ok, detail });
  add("PROTOCOL_2", String(v.SEED_HANDLER_PROTOCOL) === String(PROTOCOL), `SEED_HANDLER_PROTOCOL=${v.SEED_HANDLER_PROTOCOL ?? "unset"}`);
  add("ENV_DECLARED", Boolean(String(v.SEED_TARGET_ENV ?? "").trim()), "SEED_TARGET_ENV declared");
  add("ENV_NOT_PRODUCTION_CLASS", Object.values(tags).every((t) => !isProductionClass(t)), `tags: ${Object.entries(tags).map(([k, t]) => `${k}=${t ?? "unset"}`).join(" ")}`);
  add("DEMO_SEED_ALLOWED", v.DEMO_SEED_ALLOWED === "true", "DEMO_SEED_ALLOWED=true");
  // exact match on purpose: a wildcard such as `fixture.*` is NOT enough for the founder helper, which would refuse
  add("OPERATION_ALLOWED", ops.includes(operation), ops.includes(operation) ? `${operation} is allowed` : `BLOCKED: ${operation} is not in SEED_ALLOWED_OPERATIONS (${ops.join(",") || "empty"}); the handler wiring (gate 3) and a governed Demo deploy come first`);
  add("DB_IDENTITY", Boolean(String(v.SEED_EXPECTED_DB_NAME ?? "").trim()), `SEED_EXPECTED_DB_NAME=${String(v.SEED_EXPECTED_DB_NAME ?? "").trim() || "unset"}`);
  const ver = String(v.SEED_ARTIFACT_VERSION ?? "").trim();
  add("ARTIFACT_VERSION", Boolean(ver) && !["unversioned", "local"].includes(ver.toLowerCase()), `SEED_ARTIFACT_VERSION=${ver || "unset"}`);
  return results;
}

export function preflight(args, readJson = (p) => JSON.parse(readFileSync(p, "utf8"))) {
  const results = [];
  const add = (id, ok, detail, level = "refuse") => results.push({ id, ok, detail, level });

  const sid = args["founder-session-id"];
  add("FOUNDER_SESSION_ID", SESSION_RE.test(sid ?? ""), sid ? (SESSION_RE.test(sid) ? sid : "must look like FOUNDER-MFA-SESSION-1") : "missing: pass --founder-session-id (the founder's explicit session)");

  const fn = args["function-name"] ?? "";
  add("DEMO_FUNCTION_NAME", FN_RE.test(fn), FN_RE.test(fn) ? "exact Demo seed function name" : `not the Demo seed function (got '${fn.slice(0, 60)}')`);

  const exp = args["expected-code-sha256"], obs = args["observed-code-sha256"];
  add("CODE_SHA_FORMAT", SHA_RE.test(exp ?? "") && SHA_RE.test(obs ?? ""), "expected and observed CodeSha256 are 64 hex characters");
  add("CODE_SHA_MATCH", SHA_RE.test(exp ?? "") && SHA_RE.test(obs ?? "") && exp.toLowerCase() === obs.toLowerCase(), SHA_RE.test(exp ?? "") && SHA_RE.test(obs ?? "") ? (exp.toLowerCase() === obs.toLowerCase() ? "deployed image equals the expected image" : `MISMATCH expected ${exp.slice(0, 12)}... observed ${obs.slice(0, 12)}...`) : "cannot compare");
  if (args["observed-handler"] !== undefined) add("HANDLER", args["observed-handler"] === DEMO_HANDLER, `Handler=${args["observed-handler"]} (expected ${DEMO_HANDLER})`);

  const hosts = args.host.length || args["test-host"].length ? args.host : [DEMO_HOST];
  for (const h of hosts) { const c = classifyHost(h); add("HOST", c.kind === "demo", c.kind === "demo" ? `${c.host} (Demo)` : `${c.host ?? h}: ${c.reason ?? "TEST host must be passed with --test-host"}`); }
  for (const h of args["test-host"]) { const c = classifyHost(h, { allowTest: true }); add("TEST_HOST", c.kind === "test", c.kind === "test" ? `${c.host} (TEST host, needs a written justification in the run record)` : `${c.host ?? h}: ${c.reason}`); }

  const op = args.operation ?? DEFAULT_OPERATION;
  if (!args["config-file"]) add("CONFIG_FILE", false, "missing: pass --config-file (saved Environment.Variables JSON)");
  else {
    let vars;
    try { vars = readJson(args["config-file"]); } catch { add("CONFIG_FILE", false, "cannot read or parse the config file"); }
    if (vars !== undefined) for (const r of checkFunctionEnvironment(vars, op)) add(r.id, r.ok, r.detail);
  }
  const failed = results.filter((r) => !r.ok);
  return { ok: failed.length === 0, results, failed: failed.map((r) => r.id) };
}

export function main(argv, io = { out: (s) => console.log(s), err: (s) => console.error(s) }) {
  let args;
  try { args = parseArgs(argv); } catch (e) { io.err(`usage error: ${e.message}`); return 2; }
  const r = preflight(args);
  if (args.json) io.out(JSON.stringify(r));
  else {
    for (const x of r.results) io.out(`${x.ok ? "PASS  " : "REFUSE"} ${x.id}: ${x.detail}`);
    io.out(r.ok ? "PREFLIGHT OK (offline): the exact preconditions hold. Nothing was called." : `PREFLIGHT REFUSED: ${r.failed.join(", ")}. Nothing may be sent.`);
  }
  return r.ok ? 0 : 3;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2));
