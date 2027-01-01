// node --test "infra/lambda/demo-seed/counts-op.test.mjs"   (offline; fake query runner, no DB, no ports, no AWS)
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXTRA_SQL, SQL, countSql, isAllowedSql } from "./counts-allowlist.mjs";
import { guardedQuery, runCounts } from "./counts-op.mjs";
import { SPEC, handler } from "./run.mjs";

const HEADS = ["20270101000000_a", "20270102000000_b"];
const fakeDb = (over = {}) => {
  const seen = [];
  const rows = {
    [SQL.tables]: [{ table_name: "Tenant" }, { table_name: "User" }],
    [SQL.columns]: [
      { table_name: "Tenant", column_name: "name", data_type: "text" },
      { table_name: "User", column_name: "email", data_type: "text" },
    ],
    [SQL.constraints]: [{ table_name: "Tenant", constraint_name: "Tenant_pkey" }, { table_name: "User", constraint_name: "User_pkey" }],
    [countSql("Tenant")]: [{ n: "3" }],
    [countSql("User")]: [{ n: 5 }],
    [EXTRA_SQL.migrations]: HEADS.map((m) => ({ migration_name: m, applied: true, rolled_back: false })),
    [EXTRA_SQL.extensions]: [{ extname: "pgcrypto" }, { extname: "plpgsql" }],
    [EXTRA_SQL.params]: [{ name: "max_connections" }, { name: "work_mem" }],
    [EXTRA_SQL.roles]: [{ rolname: "app" }, { rolname: "migrator" }, { rolname: "readonly" }, { rolname: "seed" }],
    [EXTRA_SQL.syntheticTenants]: [{ n: "3" }],
    [EXTRA_SQL.syntheticUsers]: [{ n: "5" }],
    ...over,
  };
  return { seen, query: async (sql) => { seen.push(sql); if (!(sql in rows)) throw new Error("unexpected sql"); return rows[sql]; } };
};

describe("demo.counts: allowlist (R11)", () => {
  it("accepts only the exact fixed SQL and per-identifier counts", () => {
    for (const s of [...Object.values(SQL), ...Object.values(EXTRA_SQL), countSql("Tenant")]) assert.equal(isAllowedSql(s), true);
    for (const s of ["SELECT * FROM \"User\"", "SELECT COUNT(*) AS n FROM \"User\"; DROP TABLE x", "SELECT email FROM \"User\"", "", null, `${SQL.tables} -- x`, "SELECT COUNT(*) AS n FROM \"a b\""]) assert.equal(isAllowedSql(s), false, String(s));
  });
  it("guardedQuery refuses non-allowlisted SQL before it reaches the connection", async () => {
    const sent = [];
    const q = guardedQuery(async (sql) => { sent.push(sql); return []; });
    await assert.rejects(() => q('SELECT email FROM "User"'), /not allowlisted/);
    await assert.rejects(() => q("DELETE FROM \"User\""), /not allowlisted/);
    assert.deepEqual(sent, []);
    await q(SQL.tables);
    assert.deepEqual(sent, [SQL.tables]);
  });
});

describe("demo.counts: result (R11)", () => {
  it("returns counts, names and booleans only, with a digest, and only allowlisted SQL is sent", async () => {
    const db = fakeDb();
    const r = await runCounts({ query: db.query, repoHeads: HEADS, target: "test-env" });
    assert.equal(r.ok, true);
    assert.equal(r.migrations.pendingCount, 0);
    assert.equal(r.migrations.appliedCount, 2);
    assert.equal(r.migrations.headsMatch, true);
    assert.deepEqual(r.roles, ["app", "migrator", "readonly", "seed"]);
    assert.equal(r.roleCount, 4);
    assert.deepEqual(r.synthetic.tenants, { total: 3, synthetic: 3, nonSynthetic: 0 });
    assert.deepEqual(r.synthetic.users, { total: 5, synthetic: 5, nonSynthetic: 0 });
    assert.equal(r.synthetic.allSynthetic, true);
    assert.match(r.digest, /^[0-9a-f]{64}$/);
    assert.equal(r.schema.tables.find((t) => t.name === "User").count, 5);
    for (const s of db.seen) assert.equal(isAllowedSql(s), true, s);
  });
  it("is deterministic", async () => {
    const a = await runCounts({ query: fakeDb().query, repoHeads: HEADS, target: "test-env" });
    const b = await runCounts({ query: fakeDb().query, repoHeads: HEADS, target: "test-env" });
    assert.equal(a.digest, b.digest);
  });
  it("never returns row data: a row with an extra or value-bearing key is refused and nothing of it is echoed", async () => {
    const secret = "alice@example.test";
    const r = await runCounts({ query: fakeDb({ [countSql("User")]: [{ n: 5, email: secret }] }).query, repoHeads: HEADS, target: "test-env" });
    assert.equal(r.ok, false);
    assert.ok(!JSON.stringify(r).includes(secret));
    const r2 = await runCounts({ query: fakeDb({ [EXTRA_SQL.roles]: [{ rolname: "app", rolpassword: "s3cret-value" }] }).query, repoHeads: HEADS, target: "test-env" });
    assert.equal(r2.ok, false);
    assert.ok(!JSON.stringify(r2).includes("s3cret-value"));
    const r3 = await runCounts({ query: fakeDb({ [EXTRA_SQL.params]: [{ name: "value with spaces and data" }] }).query, repoHeads: HEADS, target: "test-env" });
    assert.equal(r3.ok, false);
  });
  it("reports a pending migration (repo head not applied) and not headsMatch", async () => {
    const r = await runCounts({ query: fakeDb().query, repoHeads: [...HEADS, "20270103000000_c"], target: "test-env" });
    assert.equal(r.ok, true);
    assert.equal(r.migrations.pendingCount, 1);
    assert.deepEqual(r.migrations.pending, ["20270103000000_c"]);
    assert.equal(r.migrations.headsMatch, false);
  });
  it("reports a failed or rolled-back migration and non-synthetic rows", async () => {
    const mig = [{ migration_name: HEADS[0], applied: true, rolled_back: false }, { migration_name: HEADS[1], applied: false, rolled_back: false }];
    const r = await runCounts({ query: fakeDb({ [EXTRA_SQL.migrations]: mig, [EXTRA_SQL.syntheticUsers]: [{ n: "4" }] }).query, repoHeads: HEADS, target: "test-env" });
    assert.equal(r.migrations.pendingCount, 1);
    assert.deepEqual(r.migrations.failed, [HEADS[1]]);
    assert.deepEqual(r.synthetic.users, { total: 5, synthetic: 4, nonSynthetic: 1 });
    assert.equal(r.synthetic.allSynthetic, false);
  });
  it("a runner failure is a refusal without the error text", async () => {
    const r = await runCounts({ query: async () => { throw new Error("password=hunter2 host=db"); }, repoHeads: HEADS, target: "test-env" });
    assert.equal(r.ok, false);
    assert.ok(!JSON.stringify(r).includes("hunter2"));
  });
});

describe("demo.counts: registration and handler (R11)", () => {
  it("is registered in SPEC as a read op with writes:false and no args", () => {
    const s = SPEC.operations["demo.counts"];
    assert.equal(s.kind, "read");
    assert.equal(s.writes, false);
    assert.deepEqual(s.args, {});
    assert.deepEqual(s.steps({}), []);
  });
  const ENV = { DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "staging", SEED_TARGET_ENV: "staging", SEED_EXPECTED_DB_NAME: "clinic", SEED_ARTIFACT_VERSION: "v-1", SEED_ALLOWED_OPERATIONS: "demo.counts" };
  const ev = { protocol: 2, operation: "demo.counts", target: { environment: "staging", database: "clinic" }, artifactVersion: "v-1" };
  const quiet = async (f) => { const l = console.log, e = console.error; console.log = console.error = () => undefined; try { return await f(); } finally { console.log = l; console.error = e; } };
  const deps = (extra = {}) => ({ env: ENV, sm: async () => ({}), databaseUrl: async () => ({ databaseName: "clinic", url: "postgresql://u:p@h/db" }), runtimeSecrets: async () => { throw new Error("must not read runtime secrets"); }, run: () => { throw new Error("must not spawn"); }, repoMigrations: () => HEADS, ...extra });
  it("runs through the handler: no spawn, no runtime secrets, only allowlisted SQL, read result", async () => {
    const db = fakeDb();
    const r = await quiet(() => handler(ev, deps({ withReadOnlyQuery: async (_url, fn) => fn(db.query) })));
    assert.equal(r.ok, true);
    assert.equal(r.operation, "demo.counts");
    assert.equal(r.counts.migrations.pendingCount, 0);
    assert.deepEqual(r.steps, []);
  });
  it("is refused when not in SEED_ALLOWED_OPERATIONS", async () => {
    const r = await quiet(() => handler(ev, deps({ env: { ...ENV, SEED_ALLOWED_OPERATIONS: "demo.seed" } })));
    assert.equal(r.ok, false);
    assert.equal(r.rejected, true);
  });
  it("dryRun does not open a connection", async () => {
    const r = await quiet(() => handler({ ...ev, dryRun: true }, deps({ withReadOnlyQuery: async () => { throw new Error("must not connect"); } })));
    assert.equal(r.ok, true);
    assert.equal(r.dryRun, true);
  });
  it("a production environment is refused by the guard", async () => {
    await assert.rejects(() => handler(ev, deps({ env: { ...ENV, KIORLY_ENV: "prod" } })), /production/);
  });
});
