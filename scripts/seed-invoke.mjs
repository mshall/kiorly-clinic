#!/usr/bin/env node
/**
 * Caller side of the fail-closed seed contract (W597). Invokes ONE explicit operation on a seed Lambda, after a read-only preflight.
 *
 *   node scripts/seed-invoke.mjs --function <name> [--region <r>] --operation <describe|migrate|seed|fixture.*> [--dry-run]
 *        [--arg key=value ...] [--secret-arg key=ENV_NAME ...] [--out file]
 *
 * Why a preflight: a seed image that predates the strict handler ignores unknown payload keys and runs its default path (migrate + full seed).
 * The strict handler's infrastructure sets SEED_HANDLER_PROTOCOL=2 on the function; a function without it is never sent a payload.
 * The payload's environment, database and artifact version are copied from the function's OWN declared configuration (what infrastructure set),
 * and the handler validates them again against its image before any write.
 */
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const SUPPORTED_PROTOCOL = "2";

/** Handler names that exist only inside an image that carries the strict contract (W613 F1). An older image has no such file, so it cannot load them. */
export const STRICT_HANDLERS = new Set(["seed-v2.handler", "demo-seed-v2.handler"]);
const normEnv = (v) => String(v ?? "").trim().toLowerCase();
const PRODUCTION_CLASS = /^(prod|production|prd|live|pilot)([^a-z0-9].*)?$/;

/** The handler command the function runs, from `get-function-configuration` (ImageConfigResponse.ImageConfig.Command). */
export const imageCommand = (cfg) => cfg?.ImageConfigResponse?.ImageConfig?.Command ?? [];

/**
 * Throws unless the function's configuration proves a strict handler that allows this operation. Pure.
 * Two independent proofs: the handler name carried by the image (an older image cannot load it) and the declared protocol label.
 */
export function preflight(fnEnv, operation, command) {
  const v = fnEnv ?? {};
  if (!Array.isArray(command) || !command.length || !STRICT_HANDLERS.has(String(command[0]))) {
    throw new Error("preflight: the function does not run a strict handler name (seed-v2.handler / demo-seed-v2.handler), so its image may be older and fall back to migrate + full seed on a payload it does not know. Nothing was sent.");
  }
  if (v.SEED_HANDLER_PROTOCOL !== SUPPORTED_PROTOCOL) {
    throw new Error("preflight: the function does not declare SEED_HANDLER_PROTOCOL=2, so it may run an older seed image that falls back to migrate + full seed on a payload it does not know. Nothing was sent.");
  }
  if (operation !== "describe") {
    const allowed = String(v.SEED_ALLOWED_OPERATIONS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!allowed.includes(operation)) throw new Error(`preflight: operation ${operation} is not enabled on this function (allowed: ${allowed.join(", ") || "none"}). Nothing was sent.`);
    const declared = ["SEED_TARGET_ENV", "KIORLY_ENV", "ENV_TAG"].map((k) => normEnv(v[k])).filter(Boolean);
    if (!declared.length) throw new Error("preflight: the function declares no environment. Nothing was sent.");
    if (operation.startsWith("fixture.") && declared.some((d) => PRODUCTION_CLASS.test(d))) throw new Error("preflight: synthetic fixtures are refused in a production-class environment. Nothing was sent.");
    if (!normEnv(v.SEED_ARTIFACT_VERSION) || normEnv(v.SEED_ARTIFACT_VERSION) === "local") throw new Error("preflight: the function has no real artifact version (missing or the local placeholder). Nothing was sent.");
  }
}

export function buildPayload(fnEnv, operation, { dryRun = false, args = {} } = {}) {
  const environment = fnEnv.SEED_TARGET_ENV ?? fnEnv.KIORLY_ENV ?? fnEnv.ENV_TAG;
  const payload = { protocol: 2, operation };
  if (dryRun) payload.dryRun = true;
  if (operation !== "describe") {
    payload.target = { environment, database: fnEnv.SEED_EXPECTED_DB_NAME };
    payload.artifactVersion = fnEnv.SEED_ARTIFACT_VERSION;
  }
  if (Object.keys(args).length) payload.args = args;
  return payload;
}

function parse(argv) {
  const o = { args: {}, secretArgs: {}, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--function") o.fn = next();
    else if (a === "--region") o.region = next();
    else if (a === "--operation") o.operation = next();
    else if (a === "--dry-run") o.dryRun = true;
    else if (a === "--out") o.out = next();
    else if (a === "--arg" || a === "--secret-arg") {
      const [k, ...rest] = next().split("=");
      (a === "--arg" ? o.args : o.secretArgs)[k] = rest.join("=");
    } else throw new Error(`unknown option ${a}`);
  }
  if (!o.fn || !o.operation) throw new Error("--function and --operation are required (there is no default operation)");
  return o;
}

const coerce = (v) => (v === "true" ? true : v === "false" ? false : v);

function main() {
  const o = parse(process.argv.slice(2));
  const region = o.region ?? process.env.AWS_REGION ?? "eu-central-1";
  const cfg = JSON.parse(execFileSync("aws", ["lambda", "get-function-configuration", "--function-name", o.fn, "--region", region, "--output", "json"], { encoding: "utf8" }));
  const fnEnv = cfg.Environment?.Variables ?? {};
  preflight(fnEnv, o.operation, imageCommand(cfg));
  const args = Object.fromEntries(Object.entries(o.args).map(([k, v]) => [k, coerce(v)]));
  for (const [k, envName] of Object.entries(o.secretArgs)) {
    if (!process.env[envName]) throw new Error(`secret argument ${k}: environment variable ${envName} is not set`);
    args[k] = process.env[envName];
  }
  const payload = buildPayload(fnEnv, o.operation, { dryRun: o.dryRun, args });
  const dir = mkdtempSync(path.join(tmpdir(), "seed-invoke-"));
  const payloadFile = path.join(dir, "payload.json");
  const outFile = o.out ?? path.join(dir, "out.json");
  try {
    writeFileSync(payloadFile, JSON.stringify(payload), { mode: 0o600 });
    chmodSync(payloadFile, 0o600);
    console.log(`seed-invoke: ${o.fn} operation=${o.operation} dryRun=${o.dryRun} environment=${payload.target?.environment ?? "-"} artifact=${payload.artifactVersion ?? "-"} (argument values are not printed)`);
    const meta = JSON.parse(execFileSync("aws", ["lambda", "invoke", "--function-name", o.fn, "--region", region, "--cli-binary-format", "raw-in-base64-out", "--cli-read-timeout", "900", "--cli-connect-timeout", "60", "--payload", `file://${payloadFile}`, "--output", "json", outFile], { encoding: "utf8" }));
    const result = JSON.parse(readFileSync(outFile, "utf8"));
    console.log(JSON.stringify(result));
    if (meta.FunctionError || result.ok !== true) {
      console.error(`seed-invoke: FAILED (${meta.FunctionError ?? result.code ?? "ok != true"})`);
      process.exit(1);
    }
    console.log("seed-invoke: OK");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try { main(); } catch (e) { console.error(`seed-invoke: ${e.message}`); process.exit(1); }
}
