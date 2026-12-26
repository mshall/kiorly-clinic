// node --test infra/lambda/demo-seed   (offline; no AWS)
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertAllowed, handler, run as runChild } from "./run.mjs";

describe("demo seed Lambda guard (Q10)", () => {
  it("refuses without DEMO_SEED_ALLOWED=true", () => {
    assert.throws(() => assertAllowed({ KIORLY_ENV: "staging" }), /DEMO_SEED_ALLOWED/);
  });
  it("refuses production and undeclared environments", () => {
    for (const e of ["prod", "production", "PROD", "live"]) assert.throws(() => assertAllowed({ DEMO_SEED_ALLOWED: "true", KIORLY_ENV: e }), /production/);
    assert.throws(() => assertAllowed({ DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "staging", ENV_TAG: "prod" }), /production/);
    assert.throws(() => assertAllowed({ DEMO_SEED_ALLOWED: "true" }), /not declared/);
    for (const e of ["prod1", "prodeu", "production2", "live2", "pilot1", "pilot-eu"]) {
      assert.throws(() => assertAllowed({ DEMO_SEED_ALLOWED: "true", KIORLY_ENV: e }), /production/, e);
      assert.throws(() => assertAllowed({ DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "staging", ENV_TAG: e }), /production/, e);
    }
  });
  it("allows staging", () => {
    assert.doesNotThrow(() => assertAllowed({ DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "staging" }));
  });
  it("the handler itself refuses (before touching AWS) when the guard fails", async () => {
    const keep = { ...process.env };
    try {
      process.env.DEMO_SEED_ALLOWED = "true"; process.env.KIORLY_ENV = "prod";
      await assert.rejects(handler({}), /production/);
      delete process.env.DEMO_SEED_ALLOWED;
      await assert.rejects(handler({}), /DEMO_SEED_ALLOWED/);
    } finally { process.env = keep; }
  });
});

// W597: strict contract of the demo handler (offline: recording stand-ins for the secret read and the child processes)
import { SPEC } from "./run.mjs";

describe("demo seed Lambda: fail-closed payload contract (W597)", () => {
  const ENV = {
    DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "staging", SEED_TARGET_ENV: "staging", SEED_EXPECTED_DB_NAME: "clinic", SEED_ARTIFACT_VERSION: "v-1",
    SEED_ALLOWED_OPERATIONS: "demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org",
    SEED_BASE_ENTRY: "base.js", SEED_DEMO_ENTRY: "demo.js",
  };
  const target = { environment: "staging", database: "clinic" };
  const v2 = (operation, extra = {}) => ({ protocol: 2, operation, target, artifactVersion: "v-1", ...extra });
  const rig = (env = ENV, db = "clinic") => {
    const calls = [];
    return {
      calls,
      run: (event) => handler(event, {
        env,
        sm: async () => ({}),
        databaseUrl: async () => ({ databaseName: db, url: "postgresql://u:p@h/db" }),
        runtimeSecrets: async () => ({}),
        run: (name, args) => { calls.push([name, ...args].join(" ")); return { name, exit: 0, stdout: "" }; },
      }),
    };
  };
  const quiet = async (f) => { const l = console.log, e = console.error; console.log = console.error = () => undefined; try { return await f(); } finally { console.log = l; console.error = e; } };
  const rejects = async (event, code, env, db) => {
    const r = rig(env, db);
    const out = await quiet(() => r.run(event));
    assert.equal(out.ok, false, JSON.stringify(out));
    assert.equal(out.code, code, `${JSON.stringify(event)} -> ${out.code}`);
    assert.equal(r.calls.length, 0, "nothing runs on a rejected request");
  };

  it("an empty payload or one without an explicit step list no longer defaults to migrate + base + demo", async () => {
    await rejects(undefined, "EMPTY_PAYLOAD");
    await rejects({}, "EMPTY_PAYLOAD");
    await rejects({ reset: false }, "UNSUPPORTED_PAYLOAD");
    await rejects({ reset: true, env: {} }, "UNSUPPORTED_PAYLOAD");
    await rejects(v2("demo.seed"), "MISSING_ARGUMENT");
    await rejects(v2("demo.seed", { args: { steps: [] } }), "MALFORMED_ARGUMENT");
  });
  it("unknown operations, unknown steps, unknown keys, version and scope mismatches", async () => {
    await rejects(v2("wipe"), "UNKNOWN_OPERATION");
    await rejects(v2("demo.seed", { args: { steps: ["demo", "drop"] } }), "MALFORMED_ARGUMENT");
    await rejects(v2("demo.seed", { args: { steps: ["demo", "demo"] } }), "MALFORMED_ARGUMENT");
    await rejects(v2("demo.seed", { args: { steps: ["demo"], force: 1 } }), "UNKNOWN_ARGUMENT");
    await rejects(v2("demo.seed", { args: { steps: ["demo"], env: { DATABASE_URL: "x" } } }), "UNKNOWN_ARGUMENT");
    await rejects({ ...v2("demo.seed", { args: { steps: ["demo"] } }), protocol: 1 }, "PROTOCOL_MISMATCH");
    await rejects({ ...v2("demo.seed", { args: { steps: ["demo"] } }), artifactVersion: "v-2" }, "ARTIFACT_MISMATCH");
    await rejects({ ...v2("demo.seed", { args: { steps: ["demo"] } }), target: { environment: "test", database: "clinic" } }, "ENV_MISMATCH");
    await rejects(v2("demo.seed", { args: { steps: ["demo"] } }), "DB_MISMATCH", ENV, "other");
    await rejects(v2("demo.seed", { args: { steps: ["demo"] } }), "OPERATION_NOT_ALLOWED", { ...ENV, SEED_ALLOWED_OPERATIONS: "" });
    await rejects({ steps: ["demo"], extra: 1 }, "UNSUPPORTED_PAYLOAD");
  });
  it("migrate runs only when the step is listed; the fixtures never migrate", async () => {
    let r = rig();
    let out = await quiet(() => r.run(v2("demo.seed", { args: { steps: ["base", "demo"] } })));
    assert.equal(out.ok, true);
    assert.deepEqual(r.calls, ["base node base.js", "demo node demo.js"]);
    r = rig();
    out = await quiet(() => r.run(v2("demo.seed", { args: { steps: ["demo", "migrate", "base"], reset: true } })));
    assert.deepEqual(r.calls, ["migrate npx prisma migrate deploy", "base node base.js", "demo node demo.js --reset"], "fixed order, explicit migrate");
    r = rig();
    out = await quiet(() => r.run(v2("fixture.kx-test-only-plan", { args: { action: "ensure", ownerPassword: "synthetic-password-0123456789" } })));
    assert.equal(out.ok, true);
    assert.equal(r.calls.length, 1);
    assert.ok(!/migrate/.test(r.calls[0]));
    assert.ok(!JSON.stringify(out).includes("synthetic-password"));
  });
  it("a requested step whose entry is not configured fails closed (it used to be skipped silently)", async () => {
    const r = rig({ ...ENV, SEED_BASE_ENTRY: undefined });
    const out = await quiet(() => r.run(v2("demo.seed", { args: { steps: ["base", "demo"] } })));
    assert.equal(out.ok, false);
    assert.equal(r.calls.length, 0);
  });
  it("dryRun returns the plan and runs nothing", async () => {
    const r = rig();
    const out = await quiet(() => r.run(v2("demo.seed", { dryRun: true, args: { steps: ["migrate", "base", "demo"] } })));
    assert.equal(out.ok, true);
    assert.equal(out.dryRun, true);
    assert.deepEqual(out.plan.steps.map((s) => s.name), ["migrate", "base", "demo"]);
    assert.equal(r.calls.length, 0);
  });
  it("documented legacy shapes still work: { steps, reset? } and the two fixture shapes", async () => {
    let r = rig();
    let out = await quiet(() => r.run({ steps: ["migrate", "base", "demo"], reset: false }));
    assert.equal(out.ok, true);
    assert.equal(out.plan.legacy, true);
    assert.equal(r.calls.length, 3);
    r = rig();
    out = await quiet(() => r.run({ kxE2eOrg: "retire" }));
    assert.equal(out.ok, true);
    assert.equal(r.calls.length, 1);
    assert.ok(Object.keys(SPEC.operations).includes("fixture.kx-e2e-org"));
  });
  it("the production guard still runs first", async () => {
    await assert.rejects(handler(v2("describe"), { env: { ...ENV, KIORLY_ENV: "prod" } }), /production/);
  });
});

describe("demo seed Lambda: child output is redacted like the other handlers (W626, PR 719 N2)", () => {
  it("stdout and stderr never carry URL credentials or secret-looking env values", () => {
    const out = [], err = [];
    const wo = process.stdout.write.bind(process.stdout), we = process.stderr.write.bind(process.stderr), l = console.log;
    process.stdout.write = (c) => { out.push(String(c)); return true; };
    process.stderr.write = (c) => { err.push(String(c)); return true; };
    console.log = () => undefined;
    let res;
    try {
      const spawn = () => ({ status: 0, stdout: "DEMO_HANDOFF {}\nconnect postgresql://user:Sup3rSecretPw@db.internal/clinic", stderr: "token abcdef-token-9 DATABASE_URL=postgresql://u2:other-secret-9@h/db" });
      res = runChild("demo", ["node", "x.js"], { DATABASE_URL: "postgresql://u2:other-secret-9@h/db", SOME_API_TOKEN: "abcdef-token-9" }, undefined, spawn);
    } finally { process.stdout.write = wo; process.stderr.write = we; console.log = l; }
    const all = [...out, ...err].join("\n");
    for (const secret of ["Sup3rSecretPw", "other-secret-9", "abcdef-token-9"]) assert.ok(!all.includes(secret), `leaked ${secret}`);
    assert.ok(all.includes("***"));
    assert.ok(all.includes("DEMO_HANDOFF"), "non-secret output still passes through");
    assert.equal(res.exit, 0);
    assert.ok(res.stdout.includes("DEMO_HANDOFF {}"), "the hand-off line is still parsed from the raw stdout");
  });
});
