// node --test infra/lambda/db-seed   (offline: no AWS, no database, no child process; the spawn function is a recording stand-in)
// W597: the strict contract of the db-seed handler. Nothing here can reach a database or run a real command.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SPEC, handler } from "./run.mjs";
import { PRODUCTION_CLASS_RE, PROTOCOL, SeedContractError, isProductionClass, validateRequest } from "./seed-contract.mjs";
import { redact, seedDatabase } from "./seed-exec.mjs";

const BASE = {
  SEED_TARGET_ENV: "test",
  SEED_EXPECTED_DB_NAME: "clinic",
  SEED_ARTIFACT_VERSION: "v-abc123",
  SEED_ALLOWED_OPERATIONS: "migrate,seed,fixture.kx-test-only-plan,fixture.kx-e2e-org",
};
const PW = "synthetic-password-0123456789";
const target = { environment: "test", database: "clinic" };
const v2 = (operation, extra = {}) => ({ protocol: PROTOCOL, operation, target, artifactVersion: "v-abc123", ...extra });

function rig(env = BASE, { db = "clinic", status = {} } = {}) {
  const commands = [];
  const spawn = (file, args, opts) => {
    const line = [file, ...args].join(" ");
    commands.push({ line, env: opts?.env, input: opts?.input });
    const fail = Object.entries(status).find(([needle]) => line.includes(needle));
    return { status: fail ? fail[1] : 0, stdout: "", stderr: fail ? "boom" : "" };
  };
  const loads = [];
  return {
    commands,
    loads,
    run: (event) =>
      handler(event, { env, spawn, taskRoot: "/task", loadDatabase: async () => { loads.push(1); return { databaseName: db, url: "postgresql://u:p@h:5432/" + db }; } }),
  };
}
const quiet = async (f) => {
  const l = console.log, e = console.error;
  console.log = () => undefined;
  console.error = () => undefined;
  try { return await f(); } finally { console.log = l; console.error = e; }
};
/** every rejection: ok false, a stable code, nothing executed, no credential read, no command spawned */
async function rejected(event, code, env = BASE, opts) {
  const r = rig(env, opts);
  const out = await quiet(() => r.run(event));
  assert.equal(out.ok, false, JSON.stringify(out));
  assert.equal(out.code, code, `${JSON.stringify(event)} -> ${out.code}: ${out.error}`);
  assert.deepEqual(out.executed ?? [], []);
  assert.equal(r.commands.length, 0, "no command may run on a rejected request");
  return { out, rig: r };
}

describe("db-seed contract: rejects before any credential read or command", () => {
  it("empty payloads never fall back to migrate + full seed", async () => {
    for (const e of [undefined, null, {}, [], "", "seed", 0]) {
      const { rig: r } = await rejected(e, e === undefined || e === null || (typeof e === "object" && !Array.isArray(e)) ? "EMPTY_PAYLOAD" : "MALFORMED_PAYLOAD");
      assert.equal(r.loads.length, 0, "credentials are not even read");
    }
  });
  it("unknown, missing and malformed operations", async () => {
    await rejected({ protocol: 2, operation: "wipe" }, "UNKNOWN_OPERATION");
    await rejected({ protocol: 2, operation: "SEED" }, "UNKNOWN_OPERATION");
    await rejected({ protocol: 2, operation: "__proto__" }, "UNKNOWN_OPERATION");
    await rejected({ protocol: 2, operation: "toString" }, "UNKNOWN_OPERATION");
    await rejected({ protocol: 2, operation: 7 }, "UNKNOWN_OPERATION");
    await rejected({ protocol: 2, operation: ["seed"] }, "UNKNOWN_OPERATION");
    await rejected({ protocol: 2 }, "MISSING_OPERATION");
    await rejected({ protocol: 2, operation: "seed", dryRun: "yes", target, artifactVersion: "v-abc123" }, "MALFORMED_PAYLOAD");
  });
  it("unknown top-level keys are rejected, not ignored", async () => {
    await rejected({ ...v2("seed"), force: true }, "UNKNOWN_KEY");
    await rejected({ ...v2("seed"), steps: ["migrate"] }, "UNKNOWN_KEY");
    await rejected({ ...v2("seed"), target: { ...target, host: "x" } }, "UNKNOWN_KEY");
  });
  it("legacy and look-alike payload shapes that used to trigger the default path are rejected", async () => {
    for (const e of [{ seed: true }, { reset: false }, { steps: ["migrate", "base", "demo"] }, { kxE2eOrg: "wipe" }, { kxTestOnlyPlan: "ensure", ownerPassword: PW, extra: 1 }, { kxTestOnlyPlan: "ensure", kxE2eOrg: "ensure", ownerPassword: PW }, { kxE2eBusinessOnly: true }, { ownerPassword: PW }, { kxTestOnlyPlan: "" }, { kxTestOnlyPlan: null, ownerPassword: PW }]) {
      const out = await quiet(() => rig().run(e));
      assert.equal(out.ok, false, JSON.stringify(e));
      assert.ok(["UNSUPPORTED_PAYLOAD", "MALFORMED_ARGUMENT"].includes(out.code), `${JSON.stringify(e)} -> ${out.code}`);
    }
  });
  it("incompatible payload / handler versions", async () => {
    await rejected({ operation: "seed", target, artifactVersion: "v-abc123" }, "MISSING_PROTOCOL");
    for (const p of [1, 3, "2", 2.5, null, true]) await rejected({ ...v2("seed"), protocol: p }, "PROTOCOL_MISMATCH");
    await rejected({ ...v2("seed"), artifactVersion: "v-other" }, "ARTIFACT_MISMATCH");
    await rejected({ ...v2("seed"), artifactVersion: undefined }, "MISSING_ARTIFACT_VERSION");
    await rejected({ ...v2("seed"), artifactVersion: 12 }, "MISSING_ARTIFACT_VERSION");
    await rejected(v2("seed"), "ARTIFACT_UNVERSIONED", { ...BASE, SEED_ARTIFACT_VERSION: "unversioned" });
    await rejected(v2("seed"), "ARTIFACT_UNVERSIONED", { ...BASE, SEED_ARTIFACT_VERSION: "" });
  });
  it("wrong or undeclared environment", async () => {
    await rejected({ ...v2("seed"), target: { environment: "live", database: "clinic" } }, "ENV_MISMATCH");
    await rejected(v2("seed"), "ENV_UNDECLARED", { ...BASE, SEED_TARGET_ENV: undefined });
    await rejected(v2("seed", { target: undefined }), "MISSING_TARGET");
    await rejected(v2("seed", { target: { environment: "test" } }), "MALFORMED_TARGET");
    await rejected(v2("seed", { target: [] }), "MISSING_TARGET");
  });
  it("synthetic fixtures are refused in a production environment", async () => {
    for (const e of ["prod", "production", "live"]) {
      await rejected({ ...v2("fixture.kx-test-only-plan", { args: { action: "ensure", ownerPassword: PW } }), target: { environment: e, database: "clinic" } }, "ENV_PRODUCTION_FIXTURE", { ...BASE, SEED_TARGET_ENV: e });
    }
    await rejected(v2("fixture.kx-e2e-org", { args: { action: "retire" } }), "ENV_PRODUCTION_FIXTURE", { ...BASE, KIORLY_ENV: "prod" });
  });
  it("W613 F2: every production-class spelling refuses fixtures (trim, case, prod-eu, pilot), whichever variable declares it", async () => {
    for (const e of [" PROD ", "Production", "PRD", "Live", "pilot", "prod-eu", "production-eu", "Pilot_1"]) {
      for (const k of ["SEED_TARGET_ENV", "KIORLY_ENV", "ENV_TAG"]) {
        const env = { ...BASE, ...(k === "SEED_TARGET_ENV" ? {} : { SEED_TARGET_ENV: "test" }), [k]: e };
        await rejected({ ...v2("fixture.kx-e2e-org", { args: { action: "retire" } }), target: { environment: env.SEED_TARGET_ENV, database: "clinic" } }, "ENV_PRODUCTION_FIXTURE", env);
      }
    }
    assert.equal(isProductionClass("product-lab"), false);
    assert.equal(isProductionClass("staging"), false);
  });
  it("W626 (PR 719 N1): names without a separator are production-class too; look-alikes are not", async () => {
    for (const e of ["prod1", "prodeu", "production2", "live2", "pilot1", "Pilot1", " PRD2 ", "prod", "liveeu"]) assert.equal(isProductionClass(e), true, e);
    for (const e of ["staging", "preprod", "product-lab", "products", "demo", "test", "qa", "sandbox", "", undefined]) assert.equal(isProductionClass(e), false, String(e));
    for (const e of ["prod1", "prodeu", "live2", "pilot1"]) {
      await rejected({ ...v2("fixture.kx-e2e-org", { args: { action: "retire" } }), target: { environment: "test", database: "clinic" } }, "ENV_PRODUCTION_FIXTURE", { ...BASE, SEED_TARGET_ENV: "test", ENV_TAG: e });
    }
  });
  it("W626: the production-class rule is one source: the API guard (TypeScript) carries the byte-identical pattern", async () => {
    const { readFileSync } = await import("node:fs");
    const ts = readFileSync(new URL("../../../apps/api/src/common/demo-seed-guard.ts", import.meta.url), "utf8");
    const m = /PRODUCTION_CLASS_RE = (\/.+\/);/.exec(ts);
    assert.ok(m, "pattern not found in demo-seed-guard.ts");
    assert.equal(m[1], String(PRODUCTION_CLASS_RE));
  });
  it("W613 F3: the local placeholder is not an artifact version outside NODE_ENV=test", async () => {
    for (const ver of ["local", " LOCAL "]) {
      await rejected({ ...v2("seed"), artifactVersion: ver.trim() }, "ARTIFACT_UNVERSIONED", { ...BASE, SEED_ARTIFACT_VERSION: ver });
    }
    const ok = validateRequest({ ...v2("seed"), artifactVersion: "local" }, { ...BASE, SEED_ARTIFACT_VERSION: "local", NODE_ENV: "test" }, SPEC);
    assert.equal(ok.operation, "seed");
  });
  it("W613 F4: child output is redacted before it is logged (URL credentials, password, database url)", async () => {
    const logged = [];
    const l = console.log, e = console.error;
    console.log = (...a) => logged.push(a.join(" "));
    console.error = (...a) => logged.push(a.join(" "));
    try {
      const spawn = () => ({ status: 1, stdout: "connecting postgresql://user:Sup3rSecretPw@db.internal:5432/clinic", stderr: `failed with password ${PW} and DATABASE_URL=postgresql://u2:other-secret-9@h/db` });
      const out = seedDatabase({ taskRoot: "/task", env: { DATABASE_URL: "postgresql://u2:other-secret-9@h/db", KX_E2E_ORG_OWNER_PASSWORD: PW }, spawn });
      logged.push(JSON.stringify(out));
    } finally { console.log = l; console.error = e; }
    const all = logged.join("\n");
    for (const secret of ["Sup3rSecretPw", PW, "other-secret-9"]) assert.ok(!all.includes(secret), `leaked ${secret}`);
    assert.ok(all.includes("***"));
    assert.equal(redact("plain text"), "plain text");
  });
  it("database identity is checked before any write", async () => {
    const a = await rejected(v2("seed"), "DB_MISMATCH", BASE, { db: "someone-elses" });
    assert.equal(a.rig.loads.length, 1, "the credentials were read (read only) to learn the database name");
    await rejected({ ...v2("seed"), target: { environment: "test", database: "other" } }, "DB_MISMATCH");
    await rejected(v2("seed"), "DB_IDENTITY_UNCONFIGURED", { ...BASE, SEED_EXPECTED_DB_NAME: "" });
  });
  it("operation scope: only what the function is configured for; unset means nothing but describe", async () => {
    await rejected(v2("migrate"), "OPERATION_NOT_ALLOWED", { ...BASE, SEED_ALLOWED_OPERATIONS: "seed" });
    await rejected(v2("fixture.kx-e2e-org", { args: { action: "retire" } }), "OPERATION_NOT_ALLOWED", { ...BASE, SEED_ALLOWED_OPERATIONS: "migrate,seed" });
    await rejected(v2("seed"), "OPERATION_NOT_ALLOWED", { ...BASE, SEED_ALLOWED_OPERATIONS: undefined });
    await rejected(v2("seed", { dryRun: true }), "OPERATION_NOT_ALLOWED", { ...BASE, SEED_ALLOWED_OPERATIONS: "migrate" });
  });
  it("arguments: unknown, missing and malformed", async () => {
    await rejected(v2("seed", { args: { migrate: true } }), "UNKNOWN_ARGUMENT");
    await rejected(v2("migrate", { args: { anything: 1 } }), "UNKNOWN_ARGUMENT");
    await rejected(v2("seed", { args: [] }), "MALFORMED_PAYLOAD");
    await rejected(v2("fixture.kx-test-only-plan", { args: {} }), "MISSING_ARGUMENT");
    await rejected(v2("fixture.kx-test-only-plan", { args: { action: "ensure" } }), "MISSING_ARGUMENT");
    await rejected(v2("fixture.kx-test-only-plan", { args: { action: "ensure", ownerPassword: "short" } }), "MALFORMED_ARGUMENT");
    await rejected(v2("fixture.kx-test-only-plan", { args: { action: "wipe", ownerPassword: PW } }), "MALFORMED_ARGUMENT");
    await rejected(v2("fixture.kx-test-only-plan", { args: { action: "ensure", ownerPassword: PW, businessOnly: true } }), "UNKNOWN_ARGUMENT");
    await rejected(v2("fixture.kx-e2e-org", { args: { action: "ensure", ownerPassword: PW, businessOnly: "yes" } }), "MALFORMED_ARGUMENT");
  });
  it("legacy fixture shapes can be switched off", async () => {
    await rejected({ kxTestOnlyPlan: "retire" }, "LEGACY_PAYLOAD_REJECTED", { ...BASE, SEED_LEGACY_PAYLOAD: "deny" });
  });
});

describe("db-seed operations: distinct, each runs only its own commands", () => {
  it("migrate runs `prisma migrate deploy` and nothing else", async () => {
    const r = rig();
    const out = await quiet(() => r.run(v2("migrate")));
    assert.equal(out.ok, true);
    assert.deepEqual(r.commands.map((c) => c.line), ["npx prisma migrate deploy"]);
    assert.deepEqual(out.executed, [{ name: "migrate-deploy", exit: 0 }]);
  });
  it("seed never migrates: a read-only status check, the enum repair and the seed script", async () => {
    const r = rig();
    const out = await quiet(() => r.run(v2("seed")));
    assert.equal(out.ok, true);
    const lines = r.commands.map((c) => c.line);
    assert.equal(lines.length, 3);
    assert.equal(lines[0], "npx prisma migrate status");
    assert.ok(lines.every((l) => !/migrate deploy|migrate dev|migrate reset|db push/.test(l)), lines.join(" | "));
    assert.match(lines[2], /tsx \/task\/prisma\/seed\.ts$/);
  });
  it("seed refuses to run on a schema that is not current (no implicit migration to fix it)", async () => {
    const r = rig(BASE, { status: { "migrate status": 1 } });
    const out = await quiet(() => r.run(v2("seed")));
    assert.equal(out.ok, false);
    assert.equal(out.code, "SCHEMA_NOT_CURRENT");
    assert.deepEqual(r.commands.map((c) => c.line), ["npx prisma migrate status"], "stopped at the check: no repair, no seed, no migrate");
  });
  it("a fixture request must not migrate, must not seed, and runs only its own CLI", async () => {
    for (const [op, cli] of [["fixture.kx-test-only-plan", "kx-test-only-plan.cli.ts"], ["fixture.kx-e2e-org", "kx-e2e-org.cli.ts"]]) {
      for (const action of ["ensure", "retire"]) {
        const r = rig();
        const out = await quiet(() => r.run(v2(op, { args: { action, ownerPassword: PW } })));
        assert.equal(out.ok, true, JSON.stringify(out));
        assert.equal(r.commands.length, 1);
        assert.match(r.commands[0].line, new RegExp(`tsx /task/prisma/${cli.replace(".", "\\.")}$`));
        assert.ok(!/migrate|seed\.ts|db execute/.test(r.commands[0].line));
      }
    }
  });
  it("the fixture password reaches only the child's environment: never the plan, the result, the command line or the log", async () => {
    const r = rig();
    const logs = [];
    const l = console.log;
    console.log = (...a) => logs.push(a.join(" "));
    let out;
    try { out = await r.run(v2("fixture.kx-test-only-plan", { args: { action: "ensure", ownerPassword: PW } })); } finally { console.log = l; }
    assert.ok(!JSON.stringify(out).includes(PW));
    assert.ok(!logs.join("\n").includes(PW));
    assert.ok(!r.commands[0].line.includes(PW));
    assert.equal(r.commands[0].env.KX_TEST_ONLY_PLAN_OWNER_PASSWORD, PW);
    assert.deepEqual(out.plan.argKeys, ["action", "ownerPassword"]);
  });
  it("repeated fixture execution is idempotent at the handler: same commands, same result, no extra step", async () => {
    const run = async () => {
      const r = rig();
      const out = await quiet(() => r.run(v2("fixture.kx-e2e-org", { args: { action: "ensure", ownerPassword: PW, businessOnly: true } })));
      return { out, lines: r.commands.map((c) => c.line), flag: r.commands[0].env.KX_E2E_BUSINESS_ONLY };
    };
    const first = await run();
    const second = await run();
    assert.deepEqual(second, first);
    assert.equal(first.flag, "1");
  });
  it("a failing child is reported as ok false with its step, never as success", async () => {
    const r = rig(BASE, { status: { "kx-e2e-org.cli.ts": 3 } });
    const out = await quiet(() => r.run(v2("fixture.kx-e2e-org", { args: { action: "retire" } })));
    assert.equal(out.ok, false);
    assert.deepEqual(out.executed, [{ name: "fixture-kx-e2e-org", exit: 3 }]);
  });
});

describe("dry run and execution plan", () => {
  it("dryRun validates everything, reads the credentials only to check the identity, and runs nothing", async () => {
    for (const op of ["migrate", "seed", "fixture.kx-test-only-plan"]) {
      const r = rig();
      const out = await quiet(() => r.run(v2(op, { dryRun: true, args: op.startsWith("fixture") ? { action: "ensure", ownerPassword: PW } : {} })));
      assert.equal(out.ok, true);
      assert.equal(out.dryRun, true);
      assert.deepEqual(out.executed, []);
      assert.equal(r.commands.length, 0);
      assert.equal(out.plan.operation, op);
      assert.equal(out.plan.implicitMigration, false);
      assert.ok(out.plan.steps.length >= 1);
      assert.ok(out.plan.checks.includes("database-identity"));
      assert.ok(!JSON.stringify(out).includes(PW));
    }
  });
  it("dryRun still fails on a database mismatch (the identity check is part of the plan)", async () => {
    const r = rig(BASE, { db: "other" });
    const out = await quiet(() => r.run(v2("seed", { dryRun: true })));
    assert.equal(out.code, "DB_MISMATCH");
  });
  it("the seed plan lists exactly the steps that run, and the migrate plan is separate", () => {
    const seed = validateRequest(v2("seed"), BASE, SPEC);
    assert.deepEqual(seed.steps.map((s) => s.name), ["schema-current-check", "enum-repair", "seed-script"]);
    const mig = validateRequest(v2("migrate"), BASE, SPEC);
    assert.deepEqual(mig.steps.map((s) => s.name), ["migrate-deploy"]);
  });
  it("describe is read only and needs no credentials, target or artifact version", async () => {
    const r = rig({ SEED_ALLOWED_OPERATIONS: "seed" });
    const out = await quiet(() => r.run({ protocol: 2, operation: "describe" }));
    assert.equal(out.ok, true);
    assert.equal(r.loads.length, 0);
    assert.equal(r.commands.length, 0);
    assert.deepEqual(out.handler.operations, ["describe", "migrate", "seed", "fixture.kx-test-only-plan", "fixture.kx-e2e-org"]);
    assert.equal(out.handler.protocol, 2);
  });
});

describe("documented operations keep working (code and fixtures only; nothing real is invoked)", () => {
  it("v2: describe, migrate, seed, both fixtures", async () => {
    for (const [event, expect] of [
      [{ protocol: 2, operation: "describe" }, 0],
      [v2("migrate"), 1],
      [v2("seed"), 3],
      [v2("fixture.kx-test-only-plan", { args: { action: "ensure", ownerPassword: PW } }), 1],
      [v2("fixture.kx-test-only-plan", { args: { action: "retire" } }), 1],
      [v2("fixture.kx-e2e-org", { args: { action: "ensure", ownerPassword: PW } }), 1],
      [v2("fixture.kx-e2e-org", { args: { action: "ensure", ownerPassword: PW, businessOnly: true } }), 1],
      [v2("fixture.kx-e2e-org", { args: { action: "retire" } }), 1],
    ]) {
      const r = rig();
      const out = await quiet(() => r.run(event));
      assert.equal(out.ok, true, JSON.stringify(event));
      assert.equal(r.commands.length, expect);
    }
  });
  it("legacy fixture payloads {kxE2eOrg|kxTestOnlyPlan, ownerPassword, kxE2eBusinessOnly?} map to the fixture operations, flagged legacy", async () => {
    const cases = [
      [{ kxE2eOrg: "ensure", ownerPassword: PW }, "fixture.kx-e2e-org", ""],
      [{ kxE2eOrg: "ensure", ownerPassword: PW, kxE2eBusinessOnly: true }, "fixture.kx-e2e-org", "1"],
      [{ kxE2eOrg: "retire" }, "fixture.kx-e2e-org", ""],
      [{ kxTestOnlyPlan: "ensure", ownerPassword: PW }, "fixture.kx-test-only-plan", undefined],
      [{ kxTestOnlyPlan: "retire" }, "fixture.kx-test-only-plan", undefined],
    ];
    for (const [event, op, flag] of cases) {
      const r = rig();
      const out = await quiet(() => r.run(event));
      assert.equal(out.ok, true, JSON.stringify(event));
      assert.equal(out.plan.operation, op);
      assert.equal(out.plan.legacy, true);
      assert.equal(r.commands.length, 1);
      assert.ok(!/migrate/.test(r.commands[0].line));
      if (flag !== undefined) assert.equal(r.commands[0].env.KX_E2E_BUSINESS_ONLY, flag);
    }
  });
  it("a legacy fixture payload is still scoped: allow-list, declared environment, database identity, production refusal", async () => {
    await rejected({ kxTestOnlyPlan: "retire" }, "OPERATION_NOT_ALLOWED", { ...BASE, SEED_ALLOWED_OPERATIONS: "migrate,seed" });
    await rejected({ kxTestOnlyPlan: "retire" }, "ENV_PRODUCTION_FIXTURE", { ...BASE, SEED_TARGET_ENV: "prod" });
    await rejected({ kxTestOnlyPlan: "retire" }, "DB_MISMATCH", BASE, { db: "other" });
  });
});

describe("structural guarantees (source level)", () => {
  it("the handler has no default path and the only `migrate deploy` is in the migrate executor", async () => {
    const { readFileSync } = await import("node:fs");
    const here = (f) => new URL(f, import.meta.url);
    const exec = readFileSync(here("./seed-exec.mjs"), "utf8");
    const run = readFileSync(here("./run.mjs"), "utf8");
    assert.ok(!/"deploy"/.test(run), "run.mjs never builds a migrate deploy command");
    assert.equal((exec.match(/"deploy"/g) ?? []).length, 1);
    const seedFn = exec.slice(exec.indexOf("export function seedDatabase"), exec.indexOf("export function runFixture"));
    const fixtureFn = exec.slice(exec.indexOf("export function runFixture"));
    assert.ok(!/deploy/.test(seedFn) && !/deploy/.test(fixtureFn));
    assert.ok(!/AWS_LAMBDA_RUNTIME_API/.test(run), "no import-time auto run");
    assert.ok(SeedContractError);
  });
});
