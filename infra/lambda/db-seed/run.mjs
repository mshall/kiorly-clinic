/**
 * db-seed Lambda entry (W597: fail-closed rewrite). Schema migration, database seeding and synthetic fixtures are DISTINCT operations.
 * An unknown, empty, legacy full-seed or version-mismatched payload is rejected before any credential is read or any command runs.
 * See seed-contract.mjs for the request shape and the environment that scopes this function.
 *
 *   describe                   read only: the contract, versions, allowed operations
 *   migrate                    prisma migrate deploy (nothing else)
 *   seed                       idempotent seed (migrate STATUS check, enum repair, seed script); never migrates
 *   fixture.kx-test-only-plan  synthetic TEST_ONLY pricing fixture, args { action: ensure|retire, ownerPassword }
 *   fixture.kx-e2e-org         throwaway e2e organisation, args { action, ownerPassword, businessOnly? }
 * Legacy shapes still understood (fixtures only, documented): {kxE2eOrg, ownerPassword, kxE2eBusinessOnly?}, {kxTestOnlyPlan, ownerPassword}.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FIXTURE_OPERATIONS, PROTOCOL, assertDatabaseIdentity, legacyFixtureMapping, publicPlan, rejection, validateRequest } from "./seed-contract.mjs";
import { migrateDeploy, runFixture, seedDatabase } from "./seed-exec.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
/** Lambda: the task root (prisma/, node_modules/). Anywhere else: apps/api of this repository. */
const taskRoot = process.env.LAMBDA_TASK_ROOT ?? path.resolve(here, "..", "..", "..", "apps", "api");

export const SPEC = {
  name: "db-seed",
  operations: {
    describe: { kind: "read", writes: false, args: {}, steps: () => [] },
    migrate: { kind: "migration", writes: true, args: {}, steps: () => [{ name: "migrate-deploy", writes: true, effect: "schema" }] },
    seed: {
      kind: "seed",
      writes: true,
      args: {},
      steps: () => [
        { name: "schema-current-check", writes: false, effect: "none" },
        { name: "enum-repair", writes: true, effect: "idempotent enum additions" },
        { name: "seed-script", writes: true, effect: "idempotent seed rows" },
      ],
    },
    ...FIXTURE_OPERATIONS,
  },
  legacy: legacyFixtureMapping,
};

function vpceHttpsFromHost(host) {
  if (!host || typeof host !== "string") return undefined;
  let h = host.trim();
  if (/^Z[a-z0-9]+:(?=vpce-)/i.test(h)) h = h.replace(/^Z[a-z0-9]+:/i, "");
  return h ? `https://${h}` : undefined;
}

/** Reads the DB credentials (read only). Returns the connection URL and the database name for the identity check. */
export async function loadDatabase(env = process.env) {
  // lazy: the validation path (and the unit tests) never need the AWS SDK
  const { GetSecretValueCommand, SecretsManagerClient } = await import("@aws-sdk/client-secrets-manager");
  const arn = env.DB_SECRET_ARN;
  if (!arn) throw new Error("DB_SECRET_ARN is required");
  const region = env.AWS_REGION ?? env.AWS_DEFAULT_REGION ?? "eu-central-1";
  const smEndpoint = vpceHttpsFromHost(env.SECRETS_MANAGER_VPCE_HOST);
  const kmsEndpoint = vpceHttpsFromHost(env.KMS_VPCE_HOST);
  if (kmsEndpoint) process.env.AWS_ENDPOINT_URL_KMS = kmsEndpoint;
  const client = new SecretsManagerClient({ region, ...(smEndpoint ? { endpoint: smEndpoint } : {}) });
  const out = await client.send(new GetSecretValueCommand({ SecretId: arn }));
  const j = JSON.parse(out.SecretString ?? "{}");
  const host = j.host ?? j.hostname ?? j.endpoint;
  if (!host) throw new Error("DB secret JSON missing host");
  const dbname = j.dbname ?? j.database ?? "postgres";
  const u = encodeURIComponent(String(j.username ?? ""));
  const p = encodeURIComponent(String(j.password ?? ""));
  return { databaseName: dbname, url: `postgresql://${u}:${p}@${host}:${j.port ?? 5432}/${dbname}?schema=public&sslmode=no-verify` };
}

/**
 * Order is fixed: validate (offline) -> read credentials -> identity check -> dry-run stop -> execute.
 * `deps` exists for tests: { env, loadDatabase, exec: { migrate, seed, fixture } }.
 */
export async function handler(event, deps = {}) {
  const env = deps.env ?? process.env;
  let plan;
  try {
    plan = validateRequest(event, env, SPEC);
  } catch (err) {
    const r = rejection(err);
    console.error(`[db-seed] REJECTED ${r.code}: ${r.error}`);
    return r;
  }
  const shown = publicPlan(plan);
  console.log(`[db-seed] plan ${JSON.stringify(shown)}`); // argument values (the fixture password) are never part of the plan

  if (plan.operation === "describe") {
    return { ok: true, dryRun: true, plan: shown, handler: { name: SPEC.name, protocol: PROTOCOL, operations: Object.keys(SPEC.operations), allowed: String(env.SEED_ALLOWED_OPERATIONS ?? "").split(",").filter(Boolean) }, executed: [] };
  }

  let db;
  try {
    db = await (deps.loadDatabase ?? loadDatabase)(env);
    assertDatabaseIdentity(plan, db.databaseName);
  } catch (err) {
    const r = rejection(err);
    console.error(`[db-seed] REJECTED ${r.code}: ${r.error}`);
    return { ...r, plan: shown };
  }
  if (plan.dryRun) return { ok: true, dryRun: true, plan: shown, executed: [] };

  const ctx = { taskRoot: deps.taskRoot ?? taskRoot, env: { ...env, DATABASE_URL: db.url }, spawn: deps.spawn };
  const exec = deps.exec ?? { migrate: migrateDeploy, seed: seedDatabase, fixture: runFixture };
  let result;
  if (plan.operation === "migrate") result = exec.migrate(ctx);
  else if (plan.operation === "seed") result = exec.seed(ctx);
  else result = exec.fixture(plan.operation, plan.args, ctx);
  if (!result.ok) console.error(`[db-seed] ${plan.operation} failed: ${result.code ?? result.steps.find((s) => !s.ok)?.detail ?? "see steps"}`);
  else console.log(`[db-seed] ${plan.operation} completed OK`);
  return { ok: result.ok, dryRun: false, ...(result.code ? { code: result.code } : {}), plan: shown, executed: result.steps.map(({ name, exit }) => ({ name, exit })) };
}
