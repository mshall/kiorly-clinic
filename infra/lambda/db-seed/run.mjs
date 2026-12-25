/**
 * VPC Lambda entry: load RDS credentials, run idempotent prisma seed.
 */
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function vpceHttpsFromHost(host) {
  if (!host || typeof host !== "string") return undefined;
  let h = host.trim();
  if (/^Z[a-z0-9]+:(?=vpce-)/i.test(h)) h = h.replace(/^Z[a-z0-9]+:/i, "");
  return h ? `https://${h}` : undefined;
}

async function buildDatabaseUrl() {
  const arn = process.env.DB_SECRET_ARN;
  if (!arn) throw new Error("DB_SECRET_ARN is required");
  const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "eu-central-1";
  const smEndpoint = vpceHttpsFromHost(process.env.SECRETS_MANAGER_VPCE_HOST);
  const kmsEndpoint = vpceHttpsFromHost(process.env.KMS_VPCE_HOST);
  if (kmsEndpoint) process.env.AWS_ENDPOINT_URL_KMS = kmsEndpoint;

  const client = new SecretsManagerClient({
    region,
    ...(smEndpoint ? { endpoint: smEndpoint } : {}),
  });
  const out = await client.send(new GetSecretValueCommand({ SecretId: arn }));
  const j = JSON.parse(out.SecretString ?? "{}");
  const u = encodeURIComponent(String(j.username ?? ""));
  const p = encodeURIComponent(String(j.password ?? ""));
  const host = j.host ?? j.hostname ?? j.endpoint;
  const dbPort = j.port ?? 5432;
  const dbname = j.dbname ?? j.database ?? "postgres";
  if (!host) throw new Error("DB secret JSON missing host");
  return `postgresql://${u}:${p}@${host}:${dbPort}/${dbname}?schema=public&sslmode=no-verify`;
}

function runSql(label, sql) {
  console.log(`[db-seed] ${label} …`);
  // Prisma 7: datasource/schema come from prisma.config.ts — `db execute` no longer accepts `--schema`.
  const result = spawnSync(
    "npx",
    ["prisma", "db", "execute", "--stdin"],
    {
      encoding: "utf8",
      input: sql,
      env: process.env,
      cwd: __dirname,
    },
  );
  if (result.stdout) console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  if (result.error) {
    console.error(`${label} spawn error:`, result.error);
    return { ok: false, exit: 1, detail: result.error.message };
  }
  const exit = result.status ?? 1;
  if (exit !== 0) {
    return { ok: false, exit, detail: result.stderr?.slice(-2000) ?? `${label} failed` };
  }
  return { ok: true };
}

function repairEnumValues() {
  return runSql(
    "repair UserRole enum values on RDS",
    `ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'CLINIC_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'CLINIC_ASSISTANT';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'PLATFORM_SUPER_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'CALL_CENTER';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'GROUP_SUPERVISOR';
`,
  );
}

function runMigrateDeploy() {
  console.log("[db-seed] running prisma migrate deploy …");
  const result = spawnSync("npx", ["prisma", "migrate", "deploy"], {
    encoding: "utf8",
    env: process.env,
    cwd: __dirname,
  });
  if (result.stdout) console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  if (result.error) {
    console.error("migrate spawn error:", result.error);
    return { ok: false, exit: 1, detail: result.error.message };
  }
  const exit = result.status ?? 1;
  if (exit !== 0) {
    return { ok: false, exit, detail: result.stderr?.slice(-2000) ?? "migrate deploy failed" };
  }
  return { ok: true };
}

function runSeedScript() {
  const seedScript = path.join(__dirname, "prisma", "seed.ts");
  const binDir = path.join(__dirname, "node_modules", ".bin");
  const env = {
    ...process.env,
    PATH: `${binDir}:/usr/local/bin:${process.env.PATH ?? ""}`,
  };
  const result = spawnSync("npx", ["tsx", seedScript], {
    encoding: "utf8",
    env,
    cwd: __dirname,
  });
  if (result.stdout) console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  if (result.error) {
    console.error("spawn error:", result.error);
    return { ok: false, exit: 1, detail: result.error.message };
  }
  const exit = result.status ?? 1;
  if (exit !== 0) {
    return { ok: false, exit, detail: result.stderr?.slice(-2000) ?? "seed exited non-zero" };
  }
  return { ok: true };
}

/** Throwaway kx-test e2e organisation (prisma/kx-e2e-org.seed.ts): only on an explicit invocation payload, never on a deploy. */
function runKxE2eOrg(action, ownerPassword, businessOnly = false) {
  const env = {
    ...process.env,
    PATH: `${path.join(__dirname, "node_modules", ".bin")}:/usr/local/bin:${process.env.PATH ?? ""}`,
    KX_E2E_ORG_ACTION: action,
    KX_E2E_ORG_OWNER_PASSWORD: ownerPassword ?? "",
    // opt-in only (W287): {"kxE2eOrg":"ensure","kxE2eBusinessOnly":true} seeds the throwaway organisation without a Marketplace listing; absent means the original behaviour
    KX_E2E_BUSINESS_ONLY: businessOnly === true ? "1" : "",
  };
  const result = spawnSync("npx", ["tsx", path.join(__dirname, "prisma", "kx-e2e-org.cli.ts")], { encoding: "utf8", env, cwd: __dirname });
  if (result.stdout) console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  if (result.error || (result.status ?? 1) !== 0) return { ok: false, exit: result.status ?? 1, detail: result.error?.message ?? "kx-e2e-org failed" };
  return { ok: true };
}

/** Synthetic TEST_ONLY pricing fixture (W529, prisma/kx-test-only-plan.seed.ts): only on an explicit invocation payload {"kxTestOnlyPlan":"ensure"|"retire"}, never on a deploy. */
function runKxTestOnlyPlan(action, ownerPassword) {
  const env = {
    ...process.env,
    PATH: `${path.join(__dirname, "node_modules", ".bin")}:/usr/local/bin:${process.env.PATH ?? ""}`,
    KX_TEST_ONLY_PLAN_ACTION: action,
    KX_TEST_ONLY_PLAN_OWNER_PASSWORD: ownerPassword ?? "",
  };
  const result = spawnSync("npx", ["tsx", path.join(__dirname, "prisma", "kx-test-only-plan.cli.ts")], { encoding: "utf8", env, cwd: __dirname });
  if (result.stdout) console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  if (result.error || (result.status ?? 1) !== 0) return { ok: false, exit: result.status ?? 1, detail: result.error?.message ?? "kx-test-only-plan failed" };
  return { ok: true };
}

export async function handler(event) {
  console.log("[db-seed] loading DATABASE_URL from Secrets Manager …");
  process.env.DATABASE_URL = await buildDatabaseUrl();
  if (event && (event.kxE2eOrg === "ensure" || event.kxE2eOrg === "retire")) {
    // the payload (which carries the generated owner password for "ensure") is never logged
    return runKxE2eOrg(event.kxE2eOrg, event.ownerPassword, event.kxE2eBusinessOnly === true);
  }
  if (event && (event.kxTestOnlyPlan === "ensure" || event.kxTestOnlyPlan === "retire")) {
    return runKxTestOnlyPlan(event.kxTestOnlyPlan, event.ownerPassword);
  }
  process.env.PRISMA_SEED_ENSURE_DEMO_PASSWORDS = process.env.PRISMA_SEED_ENSURE_DEMO_PASSWORDS ?? "false";
  const migrate = runMigrateDeploy();
  if (!migrate.ok) {
    console.error("[db-seed] migrate failed:", migrate.detail ?? migrate.exit);
    return migrate;
  }
  const repair = repairEnumValues();
  if (!repair.ok) {
    console.error("[db-seed] enum repair failed:", repair.detail ?? repair.exit);
    return repair;
  }
  console.log("[db-seed] running prisma seed …");
  const out = runSeedScript();
  if (!out.ok) {
    console.error("[db-seed] failed:", out.detail ?? out.exit);
    return out;
  }
  console.log("[db-seed] completed OK");
  return { ok: true };
}

// Local/CI: `node run-seed.mjs`. Lambda: Dockerfile.seed CMD ["run-seed.handler"] on the AWS base image.
if (!process.env.AWS_LAMBDA_RUNTIME_API) {
  handler()
    .then((out) => {
      if (!out.ok) process.exit(out.exit ?? 1);
      process.exit(0);
    })
    .catch((err) => {
      console.error("[db-seed] unhandled:", err);
      process.exit(1);
    });
}
