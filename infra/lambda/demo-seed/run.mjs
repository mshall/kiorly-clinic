/**
 * Demo-data seed Lambda entry (Q10 Part B, NON-PRODUCTION ONLY). Same file in every Kiorly v2 API repo; the product is configured by env set in Dockerfile.seed:
 *   SEED_DEMO_ENTRY   compiled demo seed, e.g. dist-seed/prisma/demo/seed-demo.js          (required)
 *   SEED_BASE_ENTRY   compiled base seed that must run first (plans, market, dev clients)  (optional)
 *   SEED_SYNC_ENTRY  compiled provider sync (kiorly-marketplace only; step "sync" runs it between the Kiorly seeds and the Kiorly demo seed)
 *   SEED_MIGRATE      "true" -> `prisma migrate deploy` first (default true)
 * Event (W597, fail-closed; see ../db-seed/seed-contract.mjs): protocol 2 { protocol, operation, dryRun?, target, artifactVersion, args } with operations
 *   describe | demo.counts (R11: read-only counts, names and booleans; see counts-op.mjs) | demo.seed (args { steps: ["migrate"|"base"|"sync"|"demo", ...] REQUIRED, reset?, env? }) | fixture.kx-test-only-plan | fixture.kx-e2e-org
 *   | fixture.kx-s04-reviewer (Demo-only synthetic platform reviewer, args { action: ensure|retire|status, reviewerPassword (ensure only, >= 16 chars) }; the password is never logged or returned)
 *   | fixture.kx-s04-applicant (Q-786 Demo-only FRESH synthetic verification applicant, args { action: create, applicantPassword (>= 16 chars) }; creates ONE new
 *     applicant-<stamp>@kx-test-only.kiorly.test in the [TEST_ONLY] tenant; no reset, no delete; audit s04.applicant.created; password never logged or returned)
 *   | fixture.direct-site-synth (Q-440 G5, TEST-only synthetic DIRECT_SITE client, args { action: ensure|verify-pre|verify-post|retire|describe|issue, runId (required), baseUrl (verify, describe), secretHash (issue only: bcrypt cost 12) };
 *     returns `result`, the sanitized status-code-only result line; the client secret never leaves the child).
 * `steps` is never defaulted: a request without it is rejected, and `migrate` runs only when it is listed. Legacy shapes still understood:
 *   { steps, reset?, env? } (explicit steps), {kxTestOnlyPlan, ownerPassword}, {kxE2eOrg, ownerPassword, kxE2eBusinessOnly?}. Empty, unknown or version-mismatched payloads are rejected.
 * Returns { ok, steps: [{ name, exit }], handoff } where `handoff` is the JSON the seed printed on a `DEMO_HANDOFF {...}` line (passed on to the next product's seed).
 *
 * Guards: refuses unless DEMO_SEED_ALLOWED=true AND KIORLY_ENV/ENV_TAG is not production (the compiled seeds repeat the check, src/common/demo-seed-guard.ts).
 * Secrets: the DB credentials and the runtime secrets come from Secrets Manager into the child's environment only; nothing secret is logged or returned.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readdirSync } from "node:fs";
import { redact } from "../db-seed/seed-exec.mjs";
import { COUNTS_OPERATION, runCounts } from "./counts-op.mjs";
import {
  DIRECT_SITE_SYNTH_OPERATION, DIRECT_SITE_SYNTH_OPERATIONS, FIXTURE_OPERATIONS, PROTOCOL, SeedContractError, arg, isProductionClass, assertDatabaseIdentity, assertDirectSiteSynthTestEnvironment,
  directSiteSynthLogLine, legacyFixtureMapping, parseDirectSiteSynthResult, publicPlan, rejection, sanitizeDirectSiteSynthResult, validateRequest,
} from "../db-seed/seed-contract.mjs";

const root = process.env.LAMBDA_TASK_ROOT ?? path.dirname(fileURLToPath(import.meta.url));
/** Event env keys a caller may set (sibling products' URLs / hand-off between seeds). Anything else is ignored. */
const EVENT_ENV_ALLOWED = new Set(["KIORLY_BASE_URL", "KIORLY_CLIENT_KEY", "LAB_BASE_URL", "PHARMACY_BASE_URL", "DEMO_HANDOFF_JSON", "DEMO_SUB_MAP_JSON", "OIDC_ISSUER", "DEMO_SEED_NOW"]);

export function assertAllowed(env = process.env) {
  if (env.DEMO_SEED_ALLOWED !== "true") throw new Error("Refusing: DEMO_SEED_ALLOWED=true is not set");
  const tags = [env.KIORLY_ENV, env.ENV_TAG].map((v) => v?.trim().toLowerCase()).filter(Boolean);
  if (!tags.length) throw new Error("Refusing: the environment is not declared (KIORLY_ENV / ENV_TAG)");
  if (tags.some(isProductionClass)) throw new Error("Refusing: this is a production environment");
}

function vpceHttps(host) {
  if (!host) return undefined;
  const h = host.trim().replace(/^Z[a-z0-9]+:(?=vpce-)/i, "");
  return h ? `https://${h}` : undefined;
}

/** The Lambda Node runtime ships the AWS SDK v3; imported lazily so the guard can be tested without it. */
async function sm() {
  const { SecretsManagerClient, GetSecretValueCommand } = await import("@aws-sdk/client-secrets-manager");
  const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "eu-central-1";
  const endpoint = vpceHttps(process.env.SECRETS_MANAGER_VPCE_HOST);
  if (process.env.KMS_VPCE_HOST) process.env.AWS_ENDPOINT_URL_KMS = vpceHttps(process.env.KMS_VPCE_HOST);
  const client = new SecretsManagerClient({ region, ...(endpoint ? { endpoint } : {}) });
  return { send: (cmd) => client.send(cmd), GetSecretValueCommand };
}

async function secretString(client, id) {
  return (await client.send(new client.GetSecretValueCommand({ SecretId: id }))).SecretString ?? "";
}

async function databaseUrl(client) {
  const arn = process.env.DB_SECRET_ARN;
  if (!arn) throw new Error("DB_SECRET_ARN is required");
  const j = JSON.parse(await secretString(client, arn));
  const host = j.host ?? j.hostname ?? j.endpoint ?? process.env.DB_HOST;
  if (!host) throw new Error("DB secret has no host");
  const db = j.dbname ?? j.database ?? process.env.DB_NAME ?? "postgres";
  return { databaseName: db, url: `postgresql://${encodeURIComponent(String(j.username ?? ""))}:${encodeURIComponent(String(j.password ?? ""))}@${host}:${j.port ?? 5432}/${db}?schema=public&sslmode=no-verify&connection_limit=5` };
}

/** DEMO_SEED_RUNTIME_SECRETS = { ENV_NAME: "arn:...:secret:name-xxxx[:jsonKey::]" } (the App Runner secret syntax) -> env values for the child only. */
async function runtimeSecrets(client) {
  const out = {};
  let map = {};
  try { map = JSON.parse(process.env.DEMO_SEED_RUNTIME_SECRETS || "{}"); } catch { /* ignore */ }
  for (const [name, ref] of Object.entries(map)) {
    const m = String(ref).match(/^(arn:aws:secretsmanager:[^:]+:\d+:secret:[^:]+)(?::([^:]*):[^:]*:[^:]*)?$/);
    if (!m) continue;
    try {
      const raw = await secretString(client, m[1]);
      out[name] = m[2] ? String(JSON.parse(raw)[m[2]] ?? "") : raw;
    } catch (e) {
      console.warn(`[demo-seed] runtime secret for ${name} not readable (${e.name}); continuing without it`);
    }
  }
  return out;
}

/** Repo migration heads: the directory names under prisma/migrations in this image (the same tree `prisma migrate deploy` applies). */
export function repoMigrationHeads(dir = path.join(root, "prisma", "migrations")) {
  return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[0-9]{14}_/.test(d.name)).map((d) => d.name).sort();
}

/** Opens ONE connection in a READ ONLY transaction, hands `fn` a `query(sql) -> rows`, always rolls back. The `pg` driver ships with the image (adapter-pg). */
async function withReadOnlyQuery(url, fn) {
  const { default: pg } = await import("pg");
  const u = new URL(url);
  const client = new pg.Client({ user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), host: u.hostname, port: Number(u.port || 5432), database: u.pathname.slice(1), ssl: { rejectUnauthorized: false }, statement_timeout: 30000 });
  await client.connect();
  try {
    await client.query("BEGIN READ ONLY");
    return await fn(async (sql) => (await client.query(sql)).rows);
  } finally {
    try { await client.query("ROLLBACK"); } catch { /* connection already unusable */ }
    await client.end().catch(() => undefined);
  }
}

/**
 * Child output is redacted (same `redact` as the db-seed handler) before it is logged; the raw stdout is kept only to read the DEMO_HANDOFF line.
 * `opts.echo: false` logs none of the child's output: for a child that holds a value `redact` cannot know (a secret it created itself, not one in its environment).
 */
export function run(name, args, env, input, spawn = spawnSync, opts = {}) {
  console.log(`[demo-seed] step ${name} ...`);
  const r = spawn(args[0], args.slice(1), { cwd: root, env, encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024 });
  if (opts.echo !== false && r.stdout) process.stdout.write(redact(r.stdout, env));
  if (opts.echo !== false && r.stderr) process.stderr.write(redact(r.stderr, env));
  return { name, exit: r.status ?? 1, stdout: r.stdout ?? "" };
}

const S04_REVIEWER_OPERATION = "fixture.kx-s04-reviewer";
const S04_APPLICANT_OPERATION = "fixture.kx-s04-applicant";
const DEMO_STEPS = ["migrate", "base", "sync", "demo"];
export const SPEC = {
  name: "demo-seed",
  operations: {
    describe: { kind: "read", writes: false, args: {}, steps: () => [] },
    // R11: counts-only read (names, booleans and counts; never a row value or a secret). Read-only transaction, allowlisted SQL only (counts-op.mjs).
    [COUNTS_OPERATION]: { kind: "read", writes: false, args: {}, steps: () => [] },
    "demo.seed": {
      kind: "seed",
      writes: true,
      // steps is REQUIRED: there is no default step list, so `migrate` can never run implicitly
      args: { steps: { required: true, validate: arg.stringArrayOf(DEMO_STEPS) }, reset: { validate: arg.boolean }, env: { validate: arg.stringMapOf([...EVENT_ENV_ALLOWED]) } },
      steps: (a) => a.steps.map((name) => ({ name, writes: true, effect: name === "migrate" ? "schema (explicitly requested)" : "demo data" })),
    },
    ...FIXTURE_OPERATIONS,
    // W642 gate 3 (S04 Demo-only synthetic platform reviewer). Registered HERE only: never in the shared FIXTURE_OPERATIONS, so the pilot / LIVE seed handler cannot run it.
    // kind "fixture" => the contract refuses it in any production-class environment (ENV_PRODUCTION_FIXTURE), on top of assertAllowed and the handler check below.
    [S04_REVIEWER_OPERATION]: {
      kind: "fixture",
      writes: true,
      args: { action: { required: true, validate: arg.enumOf(["ensure", "retire", "status"]) }, reviewerPassword: { validate: arg.secretString(16) } },
      refine: (a) => {
        if (a.action === "ensure" && a.reviewerPassword === undefined) throw new SeedContractError("MISSING_ARGUMENT", "args.reviewerPassword (>= 16 characters) is required for action ensure");
        if (a.action !== "ensure" && a.reviewerPassword !== undefined) throw new SeedContractError("UNKNOWN_ARGUMENT", `args.reviewerPassword is accepted only for action ensure`);
      },
      steps: (a) => [{ name: `fixture-kx-s04-reviewer:${a.action}`, writes: a.action !== "status", effect: "Demo-only synthetic platform reviewer (MFA enrolment still required)" }],
    },
    // Q-786: Demo-only FRESH synthetic verification applicant (one decision per applicant; no reset, no delete). Registered HERE only, like the reviewer:
    // never in the shared FIXTURE_OPERATIONS, so the pilot / LIVE seed handler cannot run it. kind "fixture" => production-class environments are refused.
    [S04_APPLICANT_OPERATION]: {
      kind: "fixture",
      writes: true,
      args: { action: { required: true, validate: arg.enumOf(["create"]) }, applicantPassword: { validate: arg.secretString(16) } },
      refine: (a) => {
        if (a.applicantPassword === undefined) throw new SeedContractError("MISSING_ARGUMENT", "args.applicantPassword (>= 16 characters) is required for action create");
      },
      steps: (a) => [{ name: `fixture-kx-s04-applicant:${a.action}`, writes: true, effect: "Demo-only fresh synthetic verification applicant (one decision per applicant; no reset, no delete)" }],
    },
    // Q-440 G5: TEST-only synthetic DIRECT_SITE issuer. Shared contract definition, registered HERE only (the pilot db-seed handler does not know it).
    ...DIRECT_SITE_SYNTH_OPERATIONS,
  },
  /** Legacy demo shape: { steps (required), reset?, env? } only. {} and { reset } alone are NOT mapped (they used to run migrate + base + demo). */
  legacy(event) {
    const keys = Object.keys(event);
    if (Array.isArray(event.steps) && keys.every((k) => ["steps", "reset", "env"].includes(k))) return { operation: "demo.seed", args: { steps: event.steps, reset: event.reset, env: event.env } };
    return legacyFixtureMapping(event);
  },
};

/**
 * A rejection that is safe to log and return (W642 L1/L2, W609 F3). The shared contract echoes caller-controlled values in its messages (protocol, operation, unknown key names)
 * and a non-contract error can carry a fragment of a secret document, so neither the message nor any event content is ever returned or logged: only the stable code.
 */
export function safeRejection(err) {
  const r = rejection(err);
  return { ok: false, rejected: r.rejected, code: r.code, error: r.rejected ? `request rejected (${r.code})` : "internal error while preparing the request", executed: [] };
}

export async function handler(event, deps = {}) {
  const env0 = deps.env ?? process.env;
  assertAllowed(env0);
  let plan;
  try {
    plan = validateRequest(event, env0, SPEC);
  } catch (err) {
    const r = safeRejection(err);
    console.error(`[demo-seed] REJECTED ${r.code}: ${r.error}`);
    return r;
  }
  if (plan.operation === DIRECT_SITE_SYNTH_OPERATION) {
    try {
      assertDirectSiteSynthTestEnvironment(env0);
    } catch (err) {
      const r = safeRejection(err);
      console.error(`[demo-seed] REJECTED ${r.code}: ${r.error}`);
      return r;
    }
  }
  const shown = publicPlan(plan);
  console.log(`[demo-seed] NON-PRODUCTION demo seed plan ${JSON.stringify(shown)}`);
  if (plan.operation === "describe") return { ok: true, dryRun: true, plan: shown, handler: { name: SPEC.name, protocol: PROTOCOL, operations: Object.keys(SPEC.operations) }, steps: [] };

  const client = await (deps.sm ?? sm)();
  let db;
  try {
    db = await (deps.databaseUrl ?? databaseUrl)(client);
    assertDatabaseIdentity(plan, db.databaseName);
  } catch (err) {
    const r = safeRejection(err);
    console.error(`[demo-seed] REJECTED ${r.code}: ${r.error}`);
    return { ...r, plan: shown, steps: [] };
  }
  if (plan.dryRun) return { ok: true, dryRun: true, plan: shown, steps: [] };

  // R11: counts-only read. No child process, no runtime secrets, no write: one read-only transaction with allowlisted statements.
  if (plan.operation === COUNTS_OPERATION) {
    let result;
    try {
      const heads = (deps.repoMigrations ?? repoMigrationHeads)();
      result = await (deps.withReadOnlyQuery ?? withReadOnlyQuery)(db.url, (query) => runCounts({ query, repoHeads: heads, target: env0.SEED_TARGET_ENV ?? env0.KIORLY_ENV }));
    } catch {
      result = { ok: false, refusals: [{ code: "RUNNER_ERROR" }] };
    }
    if (!result.ok) console.error(`[demo-seed] demo.counts REFUSED ${result.refusals.map((r) => r.code).join(",")}`);
    else console.log(`[demo-seed] demo.counts digest=${result.digest} pending=${result.migrations.pendingCount}`);
    return { ok: result.ok, operation: COUNTS_OPERATION, plan: shown, steps: [], counts: result.ok ? result : undefined, refusals: result.ok ? undefined : result.refusals };
  }

  const runStep = deps.run ?? run;
  const env = { ...env0, ...(await (deps.runtimeSecrets ?? runtimeSecrets)(client)) };
  const args = plan.args;
  for (const [k, v] of Object.entries(args.env ?? {})) env[k] = v; // keys already restricted to EVENT_ENV_ALLOWED by the contract
  if (args.reset) env.DEMO_REISSUE_LINKS = "true"; // the Lab seed re-issues the nurse-sample report link on a reset
  env.DATABASE_URL = db.url;
  env.PATH = `${path.join(root, "node_modules", ".bin")}:/usr/local/bin:${env0.PATH ?? ""}`;

  // synthetic fixtures: their own CLI only, never part of a step list, no migration. The password goes through the child's environment only.
  if (plan.operation === "fixture.kx-test-only-plan") {
    const s = runStep("kx-test-only-plan", ["npx", "tsx", "prisma/kx-test-only-plan.cli.ts"], { ...env, KX_TEST_ONLY_PLAN_ACTION: args.action, KX_TEST_ONLY_PLAN_OWNER_PASSWORD: String(args.ownerPassword ?? "") });
    return { ok: s.exit === 0, plan: shown, steps: [{ name: s.name, exit: s.exit }] };
  }
  if (plan.operation === "fixture.kx-e2e-org") {
    const s = runStep("kx-e2e-org", ["npx", "tsx", "prisma/kx-e2e-org.cli.ts"], { ...env, KX_E2E_ORG_ACTION: args.action, KX_E2E_ORG_OWNER_PASSWORD: String(args.ownerPassword ?? ""), KX_E2E_BUSINESS_ONLY: args.businessOnly === true ? "1" : "" });
    return { ok: s.exit === 0, plan: shown, steps: [{ name: s.name, exit: s.exit }] };
  }

  // W642: the Demo-only synthetic S04 reviewer. The password reaches the child through its environment only (never argv, stdin, plan, result or a log line; W609 F3);
  // `run` redacts the child's output against that environment, and only { name, exit } is returned.
  if (plan.operation === S04_REVIEWER_OPERATION) {
    if (env0.DEMO_SEED_ALLOWED !== "true" || [env0.SEED_TARGET_ENV, env0.KIORLY_ENV, env0.ENV_TAG].some(isProductionClass)) return { ok: false, rejected: true, code: "ENV_PRODUCTION_FIXTURE", error: "the S04 reviewer exists only on a declared non-production Demo environment", plan: shown, steps: [] };
    const s = runStep("kx-s04-reviewer", ["npx", "tsx", "prisma/kx-s04-reviewer.cli.ts"], { ...env, KX_S04_REVIEWER_ACTION: args.action, KX_S04_REVIEWER_PASSWORD: args.action === "ensure" ? String(args.reviewerPassword) : "" });
    return { ok: s.exit === 0, plan: shown, steps: [{ name: s.name, exit: s.exit }] };
  }

  // Q-786: the Demo-only FRESH S04 applicant. Same guards and password handling as the reviewer: the password reaches the child through its environment only
  // (never argv, stdin, plan or result), the child's output is redacted against that environment, and only { name, exit } is returned (the created e-mail is in
  // the redacted child log line). No reset, no delete.
  if (plan.operation === S04_APPLICANT_OPERATION) {
    if (env0.DEMO_SEED_ALLOWED !== "true" || [env0.SEED_TARGET_ENV, env0.KIORLY_ENV, env0.ENV_TAG].some(isProductionClass)) return { ok: false, rejected: true, code: "ENV_PRODUCTION_FIXTURE", error: "the fresh S04 applicant exists only on a declared non-production Demo seed target; refusing" };
    const s = runStep("kx-s04-applicant", ["npx", "tsx", "prisma/kx-s04-applicant.cli.ts"], { ...env, KX_S04_APPLICANT_ACTION: args.action, KX_S04_APPLICANT_PASSWORD: String(args.applicantPassword) });
    return { ok: s.exit === 0, plan: shown, steps: [{ name: s.name, exit: s.exit }] };
  }

  // Q-440 G5: nothing the child prints is logged (echo off). `issue` (G5 J2') receives a bcrypt HASH from the runner through the child ENVIRONMENT only (never argv,
  // stdin, plan or log); no other action receives one. Only directSiteSynthLogLine() (action, exit, runId, counts) is logged; the sanitized result, which carries
  // `issued` (client key and ids) for `issue` only, is returned to the caller and never logged.
  if (plan.operation === DIRECT_SITE_SYNTH_OPERATION) {
    const childEnv = { ...env, DIRECT_SITE_SYNTH_ACTION: args.action, DIRECT_SITE_SYNTH_BASE_URL: args.baseUrl ?? "", DIRECT_SITE_SYNTH_SECRET_HASH: args.action === "issue" ? args.secretHash : "", DIRECT_SITE_SYNTH_RUN_ID: args.runId };
    const s = runStep("direct-site-synth", ["npx", "tsx", "prisma/direct-site-synth.cli.ts"], childEnv, undefined, undefined, { echo: false });
    const parsed = parseDirectSiteSynthResult(s.stdout);
    const result = parsed && parsed.action === args.action ? sanitizeDirectSiteSynthResult(parsed) : null;
    console.log(directSiteSynthLogLine({ action: args.action, exit: s.exit, runId: args.runId, result }));
    return { ok: s.exit === 0 && result?.ok === true, plan: shown, steps: [{ name: s.name, exit: s.exit }], result };
  }

  const wanted = args.steps;
  const steps = [];
  let handoff = null;
  const commands = {
    migrate: () => ["npx", "prisma", "migrate", "deploy"],
    base: () => ["node", env0.SEED_BASE_ENTRY],
    sync: () => ["node", env0.SEED_SYNC_ENTRY],
    demo: () => ["node", env0.SEED_DEMO_ENTRY, ...(args.reset ? ["--reset"] : [])],
  };
  // an explicitly requested step whose entry is not configured in this image fails closed (it used to be skipped silently)
  for (const name of DEMO_STEPS.filter((n) => wanted.includes(n))) {
    if (name !== "migrate" && !env0[{ base: "SEED_BASE_ENTRY", sync: "SEED_SYNC_ENTRY", demo: "SEED_DEMO_ENTRY" }[name]]) {
      steps.push({ name, exit: 1, error: "entry not configured in this image" });
      return { ok: false, plan: shown, steps };
    }
    if (name === "migrate" && env0.SEED_MIGRATE === "false") {
      steps.push({ name, exit: 1, error: "migrate requested but SEED_MIGRATE=false on this function" });
      return { ok: false, plan: shown, steps };
    }
    const s = runStep(name, commands[name](), env);
    steps.push({ name: s.name, exit: s.exit });
    if (name === "demo") {
      const line = s.stdout.split("\n").find((l) => l.startsWith("DEMO_HANDOFF "));
      if (line) { try { handoff = JSON.parse(line.slice("DEMO_HANDOFF ".length)); } catch { /* ignore */ } }
    }
    if (s.exit !== 0) return { ok: false, plan: shown, steps, handoff };
  }
  console.log("[demo-seed] completed OK");
  return { ok: true, plan: shown, steps, handoff };
}

// Local/CI dry run of the guard only: `node run.mjs --check`
if (process.argv[2] === "--check") {
  try { assertAllowed(); console.log("guard: allowed"); } catch (e) { console.error(`guard: ${e.message}`); process.exit(2); }
}
