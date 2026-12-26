/**
 * Executors for the db-seed operations (W597). One function per operation; none of them calls another operation's command:
 *   migrateDeploy    -> `prisma migrate deploy`            (operation "migrate" only)
 *   seedDatabase     -> migrate STATUS (read only), enum repair, seed script   (operation "seed"; never migrates)
 *   runFixture       -> the synthetic fixture CLI           (operations "fixture.*"; never migrates, never seeds)
 * `spawn` is injectable so tests can prove which commands would run without running any of them.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

const withBin = (taskRoot, env) => ({ ...env, PATH: `${path.join(taskRoot, "node_modules", ".bin")}:/usr/local/bin:${env.PATH ?? ""}` });

/** Child output is redacted before it is logged or returned (W613 F4): URL credentials and every secret-looking environment value. */
export function redact(text, env = {}) {
  let out = String(text ?? "").replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]*@/gi, "$1***@");
  const secrets = Object.entries(env)
    .filter(([k, v]) => /PASSWORD|SECRET|TOKEN|DATABASE_URL|API_KEY|PRIVATE/i.test(k) && typeof v === "string" && v.length >= 6)
    .map(([, v]) => v)
    .sort((a, b) => b.length - a.length);
  for (const s of secrets) out = out.split(s).join("***");
  return out;
}

function exec(label, file, args, { taskRoot, env, input, spawn = spawnSync }) {
  console.log(`[db-seed] ${label} ...`);
  const r = spawn(file, args, { encoding: "utf8", input, env, cwd: taskRoot, maxBuffer: 64 * 1024 * 1024 });
  if (r.stdout) console.log(redact(r.stdout, env));
  if (r.stderr) console.error(redact(r.stderr, env));
  if (r.error) return { name: label, ok: false, exit: 1, detail: redact(r.error.message, env) };
  const exit = r.status ?? 1;
  return exit === 0 ? { name: label, ok: true, exit } : { name: label, ok: false, exit, detail: redact(String(r.stderr ?? "").slice(-2000), env) || `${label} failed` };
}

const ENUM_REPAIR_SQL = `ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'CLINIC_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'CLINIC_ASSISTANT';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'PLATFORM_SUPER_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'CALL_CENTER';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'GROUP_SUPERVISOR';
`;

export function migrateDeploy(ctx) {
  const r = exec("migrate-deploy", "npx", ["prisma", "migrate", "deploy"], { ...ctx, env: ctx.env });
  return { steps: [r], ok: r.ok };
}

export function seedDatabase(ctx) {
  const env = withBin(ctx.taskRoot, { ...ctx.env, PRISMA_SEED_ENSURE_DEMO_PASSWORDS: ctx.env.PRISMA_SEED_ENSURE_DEMO_PASSWORDS ?? "false" });
  const steps = [];
  // read only: the seed refuses to run on a schema that is not current; it never applies a migration itself
  const status = exec("schema-current-check", "npx", ["prisma", "migrate", "status"], { ...ctx, env });
  steps.push(status);
  if (!status.ok) return { steps, ok: false, code: "SCHEMA_NOT_CURRENT" };
  const repair = exec("enum-repair", "npx", ["prisma", "db", "execute", "--stdin"], { ...ctx, env, input: ENUM_REPAIR_SQL });
  steps.push(repair);
  if (!repair.ok) return { steps, ok: false };
  const seed = exec("seed-script", "npx", ["tsx", path.join(ctx.taskRoot, "prisma", "seed.ts")], { ...ctx, env });
  steps.push(seed);
  return { steps, ok: seed.ok };
}

/** Fixtures run their own CLI only. The password (if any) travels in the child's environment and is never logged or returned. */
export function runFixture(operation, args, ctx) {
  const env = withBin(ctx.taskRoot, ctx.env);
  if (operation === "fixture.kx-test-only-plan") {
    const r = exec("fixture-kx-test-only-plan", "npx", ["tsx", path.join(ctx.taskRoot, "prisma", "kx-test-only-plan.cli.ts")], {
      ...ctx,
      env: { ...env, KX_TEST_ONLY_PLAN_ACTION: args.action, KX_TEST_ONLY_PLAN_OWNER_PASSWORD: args.ownerPassword ?? "" },
    });
    return { steps: [r], ok: r.ok };
  }
  if (operation === "fixture.kx-e2e-org") {
    const r = exec("fixture-kx-e2e-org", "npx", ["tsx", path.join(ctx.taskRoot, "prisma", "kx-e2e-org.cli.ts")], {
      ...ctx,
      env: { ...env, KX_E2E_ORG_ACTION: args.action, KX_E2E_ORG_OWNER_PASSWORD: args.ownerPassword ?? "", KX_E2E_BUSINESS_ONLY: args.businessOnly === true ? "1" : "" },
    });
    return { steps: [r], ok: r.ok };
  }
  return { steps: [], ok: false, code: "UNKNOWN_OPERATION" };
}
