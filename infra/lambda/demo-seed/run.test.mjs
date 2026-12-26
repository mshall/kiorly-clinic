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

// W642 gate 3: operation fixture.kx-s04-reviewer (Demo-only synthetic platform reviewer). Binding W609 F3: the reviewer password must never reach a log, a response, an error or a command line.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

describe("demo seed Lambda: fixture.kx-s04-reviewer (W642 gate 3)", () => {
  const OP = "fixture.kx-s04-reviewer";
  const PW = "Zq7!synthetic-reviewer-pw-4821"; // synthetic test value, never a real credential
  const ENV = {
    DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "demo", SEED_TARGET_ENV: "demo", SEED_EXPECTED_DB_NAME: "clinic", SEED_ARTIFACT_VERSION: "v-1",
    SEED_ALLOWED_OPERATIONS: `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,${OP}`,
  };
  const target = { environment: "demo", database: "clinic" };
  const v2 = (args, extra = {}) => ({ protocol: 2, operation: OP, target, artifactVersion: "v-1", args, ...extra });
  const capture = async (f) => {
    const out = [];
    const keep = { log: console.log, error: console.error, warn: console.warn, info: console.info, so: process.stdout.write, se: process.stderr.write };
    const sink = (...a) => { out.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")); };
    console.log = console.error = console.warn = console.info = sink;
    process.stdout.write = (c) => { out.push(String(c)); return true; };
    process.stderr.write = (c) => { out.push(String(c)); return true; };
    try { return { result: await f(), out }; } finally { console.log = keep.log; console.error = keep.error; console.warn = keep.warn; console.info = keep.info; process.stdout.write = keep.so; process.stderr.write = keep.se; }
  };
  /** `spawnLeaks` makes the child print its whole environment (password included) to stdout and stderr, as a careless script would. */
  const rig = (env = ENV, { spawnLeaks = false, exit = 0 } = {}) => {
    const calls = [];
    const childEnvs = [];
    const spawn = (file, args, opts) => {
      calls.push({ file, args, opts: { ...opts, env: undefined } });
      childEnvs.push(opts.env);
      const leak = spawnLeaks ? `${opts.env.KX_S04_REVIEWER_PASSWORD} ${encodeURIComponent(opts.env.KX_S04_REVIEWER_PASSWORD)} ${JSON.stringify(opts.env.KX_S04_REVIEWER_PASSWORD)}\n` : "";
      return { status: exit, stdout: `child says ${leak}`, stderr: `child err ${leak}` };
    };
    return {
      calls, childEnvs,
      run: (event, db = "clinic") => capture(() => handler(event, {
        env,
        sm: async () => ({}),
        databaseUrl: async () => ({ databaseName: db, url: "postgresql://u:dbpass-123456@h/db" }),
        runtimeSecrets: async () => ({}),
        run: (name, args, e, input) => runChild(name, args, e, input, spawn),
      })),
    };
  };
  const leaked = (x) => [PW, encodeURIComponent(PW), Buffer.from(PW).toString("base64")].some((p) => x.includes(p));

  it("is registered, writes, and is a synthetic fixture (so the shared production refusal applies)", () => {
    assert.ok(Object.keys(SPEC.operations).includes(OP));
    assert.equal(SPEC.operations[OP].kind, "fixture");
    assert.equal(SPEC.operations[OP].writes, true);
  });

  it("ensure runs only the reviewer CLI with the password in the child environment, never in argv or stdin", async () => {
    const r = rig();
    const { result } = await r.run(v2({ action: "ensure", reviewerPassword: PW }));
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(r.calls.length, 1);
    assert.deepEqual([r.calls[0].file, ...r.calls[0].args], ["npx", "tsx", "prisma/kx-s04-reviewer.cli.ts"]);
    assert.ok(!r.calls[0].args.some((a) => leaked(a)), "no password in argv");
    assert.ok(!/migrate|seed-demo|prisma\/seed/.test(JSON.stringify(r.calls)), "never migrates or seeds");
    assert.equal(r.calls[0].opts.input, undefined, "no stdin");
    assert.equal(r.childEnvs[0].KX_S04_REVIEWER_ACTION, "ensure");
    assert.equal(r.childEnvs[0].KX_S04_REVIEWER_PASSWORD, PW);
  });
  it("retire and status run the same CLI with an empty password and the matching action", async () => {
    for (const action of ["retire", "status"]) {
      const r = rig();
      const { result } = await r.run(v2({ action }));
      assert.equal(result.ok, true, JSON.stringify(result));
      assert.equal(r.calls.length, 1);
      assert.equal(r.childEnvs[0].KX_S04_REVIEWER_ACTION, action);
      assert.equal(r.childEnvs[0].KX_S04_REVIEWER_PASSWORD, "");
    }
  });
  it("a dry run validates and runs nothing", async () => {
    const r = rig();
    const { result } = await r.run(v2({ action: "status" }, { dryRun: true }));
    assert.equal(result.ok, true);
    assert.equal(result.dryRun, true);
    assert.equal(r.calls.length, 0);
  });

  // ---- F3 negative test: the password is absent from the plan, the result, the command line and EVERY log line, even when the child leaks it
  it("F3: the password is absent from the plan, the result, the command line and every log line, even if the child prints it", async () => {
    const r = rig(ENV, { spawnLeaks: true });
    const { result, out } = await r.run(v2({ action: "ensure", reviewerPassword: PW }));
    assert.equal(result.ok, true);
    assert.deepEqual(result.plan.argKeys, ["action", "reviewerPassword"], "only key names are returned");
    assert.ok(!leaked(JSON.stringify(result)), "result");
    assert.ok(!leaked(JSON.stringify(r.calls)), "command line");
    assert.ok(out.length > 0, "something was logged (the check is not vacuous)");
    assert.ok(out.some((l) => l.includes("child says")), "the child output was captured");
    for (const line of out) assert.ok(!leaked(line), `log line leaks the password: ${line.slice(0, 80)}`);
    assert.ok(!out.join("\n").includes("dbpass-123456"), "the database password is not logged either");
  });
  it("F3: rejections and failures never echo the password", async () => {
    // wrong database, child failure, malformed sibling argument, unknown key: each carries the password in the payload
    const cases = [
      [v2({ action: "ensure", reviewerPassword: PW }), ENV, "other", 0],
      [v2({ action: "ensure", reviewerPassword: PW }), ENV, "clinic", 1],
      [v2({ action: "ensure", reviewerPassword: PW, extra: 1 }), ENV, "clinic", 0],
      [v2({ action: "wipe", reviewerPassword: PW }), ENV, "clinic", 0],
      [{ ...v2({ action: "ensure", reviewerPassword: PW }), artifactVersion: "v-2" }, ENV, "clinic", 0],
      [{ ...v2({ action: "ensure", reviewerPassword: PW }), target: { environment: "demo", database: "x" } }, ENV, "clinic", 0],
      [v2({ action: "ensure", reviewerPassword: PW }), { ...ENV, SEED_ALLOWED_OPERATIONS: "demo.seed" }, "clinic", 0],
      [{ ...v2({ action: "ensure", reviewerPassword: PW }), protocol: PW }, ENV, "clinic", 0],
      [{ ...v2({ action: "ensure", reviewerPassword: PW }), [PW]: 1 }, ENV, "clinic", 0],
    ];
    for (const [event, env, db, exit] of cases) {
      const r = rig(env, { spawnLeaks: true, exit });
      const { result, out } = await r.run(event, db);
      assert.ok(!leaked(JSON.stringify(result)), `result ${JSON.stringify(result).slice(0, 120)}`);
      for (const line of out) assert.ok(!leaked(line), `log leaks: ${line.slice(0, 80)}`);
    }
  });

  it("F3 (L1): a password with quote and backslash, or placed in a protocol, operation, or any key name, is never echoed (raw, JSON-escaped, URL-encoded or base64)", async () => {
    const PWQ = 'pa"ss\\word-1234567890';
    const forms = [PWQ, JSON.stringify(PWQ), JSON.stringify(PWQ).slice(1, -1), encodeURIComponent(PWQ), Buffer.from(PWQ).toString("base64")];
    const bad = (x) => forms.some((f) => x.includes(f));
    const base = v2({ action: "ensure", reviewerPassword: PW });
    const cases = [
      { ...base, protocol: PWQ },
      { ...base, operation: PWQ },
      { ...base, [PWQ]: 1 },
      { ...base, target: { ...base.target, [PWQ]: 1 } },
      { ...base, args: { ...base.args, [PWQ]: 1 } },
      { ...base, operation: PWQ, args: { action: "ensure", reviewerPassword: PWQ } },
      { ...v2({ action: "ensure", reviewerPassword: PWQ }), protocol: PWQ },
    ];
    for (const event of cases) {
      const r = rig(ENV, { spawnLeaks: true });
      const { result, out } = await r.run(event);
      assert.equal(result.ok, false);
      assert.ok(!bad(JSON.stringify(result)), `result leaks: ${JSON.stringify(result).slice(0, 140)}`);
      for (const line of out) assert.ok(!bad(line), `log leaks: ${line.slice(0, 100)}`);
    }
  });
  it("L2: a non-contract failure while reading the database credential returns fixed text, never the raw error message", async () => {
    const SECRET_TEXT = "SECRET-FRAGMENT-xyz-987654";
    const { result, out } = await capture(() => handler(v2({ action: "status" }), {
      env: ENV,
      sm: async () => ({}),
      databaseUrl: async () => { throw new SyntaxError(`Unexpected token in {"password":"${SECRET_TEXT}"`); },
      runtimeSecrets: async () => ({}),
    }));
    assert.equal(result.ok, false);
    assert.ok(!JSON.stringify(result).includes(SECRET_TEXT));
    for (const line of out) assert.ok(!line.includes(SECRET_TEXT));
  });

  // ---- argument contract
  it("ensure needs a password of at least 16 characters; retire and status refuse one", async () => {
    const bad = [
      v2({ action: "ensure" }),
      v2({ action: "ensure", reviewerPassword: "short" }),
      v2({ action: "ensure", reviewerPassword: 123456789012345678 }),
      v2({ action: "retire", reviewerPassword: PW }),
      v2({ action: "status", reviewerPassword: PW }),
      v2({ reviewerPassword: PW }),
      v2({ action: "wipe" }),
      v2({ action: "ensure", reviewerPassword: PW, ownerPassword: PW }),
      v2({ action: "status", env: { KIORLY_BASE_URL: "x" } }),
      v2({ action: "status", steps: ["demo"] }),
    ];
    for (const event of bad) {
      const r = rig();
      const { result } = await r.run(event);
      assert.equal(result.ok, false, JSON.stringify(event).replace(PW, "<pw>"));
      assert.equal(r.calls.length, 0, "nothing runs");
      assert.ok(!leaked(JSON.stringify(result)));
    }
  });
  it("only protocol 2 reaches the reviewer: legacy and shapeless payloads never map to it", async () => {
    for (const event of [{ kxS04Reviewer: "ensure", reviewerPassword: PW }, { action: "ensure", reviewerPassword: PW }, { operation: OP }, { steps: ["demo"], action: "ensure" }]) {
      const r = rig();
      const { result } = await r.run(event);
      assert.equal(result.ok, false);
      assert.equal(r.calls.length, 0);
    }
    assert.equal(SPEC.legacy({ kxS04Reviewer: "ensure", reviewerPassword: PW }), null);
  });

  // ---- refusal paths: fail closed on production-class environment names and every missing declaration
  it("refuses every production-class environment name, in any of the declared variables (SEED_TARGET_ENV alone is enough)", async () => {
    for (const name of ["prod", "production", "PROD", "prd", "live", "pilot", "prod-eu", "prod1", "prodeu", "live2", "pilot1"]) {
      for (const key of ["SEED_TARGET_ENV", "KIORLY_ENV", "ENV_TAG"]) {
        const env = { ...ENV, SEED_TARGET_ENV: "demo", KIORLY_ENV: "demo", [key]: name };
        const r = rig(env);
        let out;
        try { out = (await r.run(v2({ action: "ensure", reviewerPassword: PW }))).result; } catch (e) { out = { ok: false, thrown: String(e.message) }; }
        assert.equal(out.ok, false, `${key}=${name}`);
        assert.equal(r.calls.length, 0, `${key}=${name}: nothing runs`);
        assert.ok(!leaked(JSON.stringify(out)));
      }
    }
  });
  it("SEED_TARGET_ENV alone production-class (KIORLY_ENV looks like demo) is refused by the fixture rule with a stable code", async () => {
    const r = rig({ ...ENV, SEED_TARGET_ENV: "prod", KIORLY_ENV: "demo" });
    const { result } = await r.run(v2({ action: "ensure", reviewerPassword: PW }, { target: { environment: "prod", database: "clinic" } }));
    assert.equal(result.ok, false);
    assert.equal(result.code, "ENV_PRODUCTION_FIXTURE");
    assert.equal(r.calls.length, 0);
  });
  it("refuses without DEMO_SEED_ALLOWED, an undeclared environment, an unallowed operation, a database or version mismatch", async () => {
    const event = v2({ action: "ensure", reviewerPassword: PW });
    await assert.rejects(rig({ ...ENV, DEMO_SEED_ALLOWED: "false" }).run(event), /DEMO_SEED_ALLOWED/);
    await assert.rejects(rig({ ...ENV, KIORLY_ENV: "", SEED_TARGET_ENV: "" }).run(event), /not declared/);
    const codes = [
      [{ ...ENV, SEED_ALLOWED_OPERATIONS: "demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org" }, "clinic", event, "OPERATION_NOT_ALLOWED"],
      [{ ...ENV, SEED_ALLOWED_OPERATIONS: "" }, "clinic", event, "OPERATION_NOT_ALLOWED"],
      [ENV, "other", event, "DB_MISMATCH"],
      [{ ...ENV, SEED_EXPECTED_DB_NAME: "" }, "clinic", event, "DB_IDENTITY_UNCONFIGURED"],
      [{ ...ENV, SEED_ARTIFACT_VERSION: "" }, "clinic", event, "ARTIFACT_UNVERSIONED"],
      [ENV, "clinic", { ...event, artifactVersion: "v-9" }, "ARTIFACT_MISMATCH"],
      [ENV, "clinic", { ...event, target: undefined }, "MISSING_TARGET"],
    ];
    for (const [env, db, ev, code] of codes) {
      const r = rig(env);
      const { result } = await r.run(ev, db);
      assert.equal(result.code, code);
      assert.equal(r.calls.length, 0);
    }
  });
  it("the child failing makes the response not ok and still returns only name and exit", async () => {
    const r = rig(ENV, { exit: 1, spawnLeaks: true });
    const { result } = await r.run(v2({ action: "ensure", reviewerPassword: PW }));
    assert.equal(result.ok, false);
    assert.deepEqual(result.steps, [{ name: "kx-s04-reviewer", exit: 1 }]);
  });

  // ---- infrastructure: additive on the Demo function only, never the pilot / LIVE seed function
  it("the Demo function (CDK isDemoEnv branch) allow-list names the operation, the pilot/prod branch and every tofu list do not", () => {
    const here = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8");
    const cdk = here("../../src/kiorly-clinics-management-stack.ts").match(/SEED_ALLOWED_OPERATIONS:\s*isDemoEnv\s*\?\s*"([^"]*)"\s*:\s*"([^"]*)"/);
    assert.ok(cdk, "the CDK allow-list expression is found");
    assert.deepEqual(cdk[1].split(","), ["demo.seed", "fixture.kx-test-only-plan", "fixture.kx-e2e-org", OP], "Demo: existing entries unchanged, one appended");
    assert.deepEqual(cdk[2].split(","), ["migrate", "seed"], "pilot/prod branch unchanged and without the operation");
    assert.equal(here("../../src/kiorly-clinics-management-stack.ts").split(OP).length - 1, 1, "named exactly once in the CDK stack");
    assert.ok(!here("../../tofu/modules/product-stack/demo_seed.tf").includes(OP), "tofu staging demo seed list untouched");
    assert.ok(!here("../../tofu/modules/product-stack/seed.tf").includes(OP), "pilot/LIVE seed.tf untouched");
    assert.ok(!here("../db-seed/run.mjs").includes("kx-s04-reviewer"), "the pilot db-seed handler does not know the operation");
    assert.ok(!here("../db-seed/seed-contract.mjs").includes("kx-s04-reviewer"), "the shared contract does not register it");
  });
});
