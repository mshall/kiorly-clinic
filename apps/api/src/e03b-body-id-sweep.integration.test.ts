/**
 * E03b (AH-C6 T-02): body and query foreign-id sweep, real HTTP, real Postgres, SYNTHETIC demo seed only.
 *
 * E03 replaces ids in the URL path and in `*Id` query parameters. This suite covers what E03 skips: a tenant-owned id carried in the JSON
 * BODY (top level and nested) or in a query string of ANY method. The route list is generated from the committed OpenAPI document through
 * `common/isolation-checks/body-id-sweep.ts` (the same inventory the unit gate `body-id-sweep.node.test.ts` checks), so a new route is
 * swept without editing this file; an id field that cannot be mapped to a model must be on the shrink-only allow-list or the unit gate fails.
 *
 * For every (route, id field): A (tenant owner of Nile Care) calls the route with a schema-shaped body whose ONE injected field is B's id
 * (Delta Family) and every other id is A's own. Pass conditions, all measured:
 *   1. the response never contains another B identifier (the injected id echoed back is ignored);
 *   2. no row of tenant A, in any tenant table, ends up referencing an injected B id (cross-tenant link check over every `*Id` column);
 *   3. B's rows (patients, appointments, invoices, encounters) are unchanged;
 *   4. the reference scan has a positive control (it finds A's own id when A's own ids are the "foreign" set), so silence is meaningful.
 * Safety: refuses to run unless the database name starts with `test_` or CI=true. Reads DATABASE_URL from the environment only.
 */
import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { JwtService } from "@nestjs/jwt";
import type { PrismaClient } from "@prisma/client";
import { createPrismaClient } from "./prisma/create-prisma-client";
import { buildBody, candidateModels, classifyField, discoverIdOps, parseModels, sweepModel, type OpenApiDoc, type SweepOp } from "./common/isolation-checks/body-id-sweep";

const API_ROOT = join(__dirname, "..");
const dbUrl = process.env.DATABASE_URL ?? "";
const dbName = (() => { try { return new URL(dbUrl).pathname.replace(/^\//, ""); } catch { return ""; } })();
const MAY_MUTATE = dbName.startsWith("test_") || process.env.CI === "true";
/** Same exclusions as E03: they change the caller's own session / are signature-verified, and carry no tenant object ids worth the logout. */
const SKIP = [/^\/auth\//, /^\/webhooks\//, /^\/dev\//];
const GHOST = "e03b-ghost-0000000000000000";
const freePort = () => new Promise<number>((res, rej) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); }); s.on("error", rej); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Append-only records of the REQUEST itself (who asked about what): they may name a foreign id the request carried, which is not a relationship. */
const LOG_TABLES = new Set(["AuditLog"]);
/**
 * Known cross-tenant references found by this sweep on 25 Dec 2026 (W152). Opaque on purpose: this repository is public, so the readable
 * route/field list lives in the private findings folder, not here. Each id is the first 10 hex chars of sha256("Table.column").
 * SHRINK-ONLY: fixing one means deleting its id; a NEW hit (an id not listed) fails the suite.
 */
export const KNOWN_REFERENCE_FINDINGS: ReadonlySet<string> = new Set<string>(["eb6a8eb1c6", "b3da2c8cda", "800e08feab", "838f1bfe3c", "81581ef1c5", "c3979cf747", "d9f60bb093", "b688d400c7", "9a74982f39", "6071a3d982", "76f1b54242", "1dc8e8829b", "3a800cf386"]);
/**
 * AH-C6 (W174): opaque ids (`refId` of the call label) of the calls that still answer 5xx for an injected foreign id. Every other call must NOT crash:
 * a missing or foreign id is a controlled 404/400. Shrink-only; a stale id fails too. Route-level detail stays in the private findings folder.
 */
export const KNOWN_SERVER_ERROR_CALLS: ReadonlySet<string> = new Set<string>([
  "163df11b90", // pay path, owned elsewhere
  "5adad6ea01", // pay path, owned elsewhere
  "057650e117", // ops-depth (fixed in the ops-depth PR)
  "1f66dfef71", // ops-depth (fixed in the ops-depth PR)
  "0f5225df5f", // passport-consent (fixed in the passport-consent PR)
]);
export const refId = (hit: string) => createHash("sha256").update(hit).digest("hex").slice(0, 10);
const TOKEN_RE = /[A-Za-z0-9_-]{16,}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

describe("E03b body/query foreign-id sweep (AH-C6 T-02)", { skip: !MAY_MUTATE ? "needs a test_* database or CI=true (the sweep writes)" : false }, () => {
  const prisma = createPrismaClient() as unknown as PrismaClient;
  let server: ChildProcess | undefined;
  let base = "", tokenA = "", tenantA = "", tenantB = "";
  const idsA = new Map<string, string[]>();
  const idsB = new Map<string, string[]>();
  const bSecrets = new Set<string>();
  const aSecrets = new Set<string>();
  const injected = new Set<string>();
  const report: Record<string, unknown> = {};
  let fingerprint0 = "";
  let preHits: string[] = [];
  let doc!: OpenApiDoc;
  let ops: SweepOp[] = [];
  const models = parseModels(readFileSync(join(API_ROOT, "prisma/schema.prisma"), "utf8"));

  const q = <T>(sql: string, ...p: unknown[]) => prisma.$queryRawUnsafe<T[]>(sql, ...p);
  const fingerprintB = async () => {
    const r = (await q<{ s: string }>(
      `select (select count(*) from "Patient" where "tenantId"=$1)::text || '|' || (select count(*) from "Appointment" where "tenantId"=$1)::text || '|' || (select count(*) from "Invoice" where "tenantId"=$1)::text || '|' || (select count(*) from "Encounter" where "tenantId"=$1)::text || '|' ||
              coalesce((select max("updatedAt")::text from "Patient" where "tenantId"=$1),'') || '|' || coalesce((select max("updatedAt")::text from "Appointment" where "tenantId"=$1),'') || '|' || coalesce((select max("updatedAt")::text from "Invoice" where "tenantId"=$1),'') as s`, tenantB))[0]!;
    return r.s;
  };
  async function tenantTables(): Promise<string[]> {
    const rows = await q<{ table_name: string }>(`select distinct c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema and t.table_type='BASE TABLE' where c.column_name='tenantId' and c.table_schema='public'`);
    return rows.map((r) => r.table_name).filter((n) => /^[A-Za-z0-9_]+$/.test(n));
  }
  async function collect(tenantId: string, pool: Map<string, string[]>, secrets: Set<string>) {
    secrets.add(tenantId);
    for (const t of await tenantTables()) {
      let rows: { id: string }[] = [];
      try { rows = await q<{ id: string }>(`select "id"::text as id from "${t}" where "tenantId" = $1 limit 5000`, tenantId); } catch { continue; }
      if (!rows.length) continue;
      pool.set(t.toLowerCase(), rows.map((r) => r.id));
      for (const r of rows) if (r.id.length >= 16) secrets.add(r.id);
    }
    for (const m of await q<{ email: string }>(`select lower("email") as email from "User" where "tenantId" = $1`, tenantId)) if (m.email) secrets.add(m.email);
  }
  /** Rows of `tenantId` in any tenant table whose any `*Id` column equals one of `values`. */
  async function referencesTo(tenantId: string, values: string[]): Promise<string[]> {
    if (!values.length) return [];
    const cols = await q<{ table_name: string; column_name: string }>(
      `select c.table_name, c.column_name from information_schema.columns c where c.table_schema='public' and c.column_name ~ '(Id|Ids)$' and c.column_name <> 'tenantId' and c.table_name in (select table_name from information_schema.columns where table_schema='public' and column_name='tenantId')`);
    const byTable = new Map<string, string[]>();
    for (const c of cols) if (/^[A-Za-z0-9_]+$/.test(c.table_name) && /^[A-Za-z0-9_]+$/.test(c.column_name)) byTable.set(c.table_name, [...(byTable.get(c.table_name) ?? []), c.column_name]);
    const hits: string[] = [];
    for (const [t, cs] of byTable) {
      if (LOG_TABLES.has(t)) continue;
      for (const c of cs) {
        try {
          const r = (await q<{ n: number }>(`select count(*)::int as n from "${t}" where "tenantId" = $1 and "${c}"::text = any($2::text[])`, tenantId, values))[0]!;
          if (r.n > 0) hits.push(`${t}.${c}`);
        } catch { /* column type mismatch on an exotic column: not a reference */ }
      }
    }
    return hits;
  }
  async function call(method: string, url: string, token: string, body?: unknown) {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 20_000);
    try {
      const r = await fetch(url, { method, headers: { authorization: `Bearer ${token}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: ac.signal, redirect: "manual" });
      const text = await r.text();
      return { status: r.status, body: text.length > 2_000_000 ? text.slice(0, 2_000_000) : text };
    } catch (e) { return { status: 0, body: String((e as Error).message) }; } finally { clearTimeout(t); }
  }
  const leaks = (body: string, ignore: Set<string>) => {
    const hit = new Set<string>();
    for (const m of body.matchAll(TOKEN_RE)) { const tok = m[0].includes("@") ? m[0].toLowerCase() : m[0]; if (bSecrets.has(tok) && !ignore.has(tok)) hit.add(tok); }
    return [...hit];
  };
  const ownIdFor = (model: string | undefined) => (model === "Tenant" ? tenantA : model ? idsA.get(model.toLowerCase())?.[0] : undefined) ?? GHOST;
  /** Path params get A's OWN ids, so the only foreign id in the request is the injected field. */
  function pathFor(op: SweepOp): string {
    return op.path.replace(/\{(\w+)\}/g, (_m, name: string, off: number) => {
      const c = candidateModels(name, op.path.slice(0, off)).map((x) => models.get(x)?.name).find((x) => x && idsA.has(x.toLowerCase()));
      return encodeURIComponent(c ? idsA.get(c.toLowerCase())![0]! : idsA.get("patient")?.[0] ?? GHOST);
    });
  }
  const urlFor = (path: string, query = "") => `${base}/api/v1${path}${query}`.replace(`${base}/api/v1/marketplace/v1`, `${base}/marketplace/v1`).replace(`${base}/api/v1/.well-known`, `${base}/.well-known`);

  before(async () => {
    assert.ok(dbUrl, "DATABASE_URL is required");
    await prisma.$connect();
    mkdirSync(join(API_ROOT, "dist-isolation"), { recursive: true });
    const build = spawnSync("npx", ["tsc", "-p", "tsconfig.build.json", "--outDir", "dist-isolation", "--incremental", "false", "--sourceMap", "false", "--declaration", "false"], { cwd: API_ROOT, encoding: "utf8" });
    assert.ok(existsSync(join(API_ROOT, "dist-isolation/src/main.js")), `build failed: ${build.stdout}\n${build.stderr}`);
    const demoTenants = () => q<{ id: string; name: string }>(`select id, name from "Tenant" where name like 'Nile Care Medical Center (DEMO)%' or name like 'Delta Family Clinics (DEMO)%' order by name`);
    let tenants = await demoTenants();
    if (tenants.length !== 2) {
      const seed = spawnSync("npx", ["tsx", "prisma/demo/seed-demo.ts"], { cwd: API_ROOT, encoding: "utf8", env: { ...process.env, DEMO_SEED_ALLOWED: "true" } });
      assert.equal(seed.status, 0, `demo seed failed: ${seed.stdout?.slice(-800)}\n${seed.stderr?.slice(-800)}`);
      tenants = await demoTenants();
    }
    assert.equal(tenants.length, 2, "the demo seed must provide 'Nile Care' and 'Delta Family'");
    tenantA = tenants.find((t) => t.name.startsWith("Nile"))!.id; tenantB = tenants.find((t) => t.name.startsWith("Delta"))!.id;
    const owner = async (tenantId: string) => (await q<{ id: string; tenantId: string; email: string; role: string }>(`select id, "tenantId", email, role::text as role from "User" where "tenantId" = $1 and "isTenantOwner" = true limit 1`, tenantId))[0]!;
    const ua = await owner(tenantA);
    assert.ok(ua && (await owner(tenantB)), "both organisations need an owner user");
    tokenA = new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: ua.id, tenantId: ua.tenantId, email: ua.email, role: ua.role }, { expiresIn: "2h" });
    await collect(tenantA, idsA, aSecrets); await collect(tenantB, idsB, bSecrets);
    for (const s of aSecrets) bSecrets.delete(s);
    assert.ok(bSecrets.size > 200, `B must have real data to leak (found ${bSecrets.size} identifiers)`);
    fingerprint0 = await fingerprintB();
    const port = await freePort(); base = `http://127.0.0.1:${port}`;
    const log = createWriteStream(join(API_ROOT, "dist-isolation", "server-body.log"));
    server = spawn(process.execPath, ["dist-isolation/src/main.js"], { cwd: API_ROOT, env: { ...process.env, PORT: String(port), LISTEN_HOST: "127.0.0.1", NODE_ENV: "test" }, stdio: ["ignore", "pipe", "pipe"] });
    server.stdout?.pipe(log); server.stderr?.pipe(log);
    let up = false;
    for (let i = 0; i < 120 && !up; i++) { try { up = (await fetch(`${base}/api/v1/health/live`)).ok; } catch { /* not yet */ } if (!up) await sleep(500); }
    assert.ok(up, "server did not become healthy; see apps/api/dist-isolation/server-body.log");
    doc = JSON.parse(readFileSync(join(API_ROOT, "openapi/openapi.json"), "utf8")) as OpenApiDoc;
    ops = discoverIdOps(doc);
  });
  after(async () => {
    // Leave the shared test database as found: rows the sweep made in A that point at B ids would show up as "B identifiers visible to A" in
    // the E03 suite that may run next in the same job. (The links are the finding; the cleanup is only to keep suites independent.)
    try {
      if (injected.size) for (const h of await referencesTo(tenantA, [...injected])) {
        const [t, c] = h.split(".");
        try { await q(`delete from "${t}" where "tenantId" = $1 and "${c}"::text = any($2::text[])`, tenantA, [...injected]); } catch { /* FK-protected row: leave it */ }
      }
    } catch { /* best effort */ }
    server?.kill("SIGTERM"); await sleep(500); if (server && !server.killed) server.kill("SIGKILL");
    if (process.env.E03B_REPORT) writeFileSync(process.env.E03B_REPORT, JSON.stringify(report, null, 1));
    await prisma.$disconnect();
  });

  it("positive control: the reference scan finds a row of A that references A's own patient id (so zero hits for B's ids is meaningful)", async () => {
    const own = idsA.get("patient")?.slice(0, 50) ?? [];
    assert.ok(own.length > 0, "A has patients");
    const hits = await referencesTo(tenantA, own);
    assert.ok(hits.some((h) => /^Appointment /.test(h) || /Patient|Encounter|Invoice/.test(h)), `scan must find A rows pointing at A's patients, got ${JSON.stringify(hits.slice(0, 5))}`);
    preHits = await referencesTo(tenantA, [...idsB.values()].flat().slice(0, 20_000)); // a fresh test database has none; a reused one may, then the stale check below is skipped
  });

  it("SWEEP: as A, every route that takes a tenant-owned id in the body or query refuses or ignores B's id", async () => {
    const suspects: string[] = []; const errors: string[] = [];
    const stat = { calls: 0, fieldsTotal: 0, noModel: 0, noForeignRow: 0, byStatus: {} as Record<string, number>, bodyCalls: 0, queryCalls: 0, reachedHandler: 0 };
    const todo: { op: SweepOp; field: SweepOp["fields"][number]; model: string; foreign: string }[] = [];
    for (const op of ops) {
      if (SKIP.some((r) => r.test(op.path)) || /^\/(public|marketplace\/v1|integrations|\.well-known)\b/.test(op.path)) continue; // not bearer-user routes (own auth schemes, covered by E03 ANON / machine tests)
      for (const f of op.fields) {
        stat.fieldsTotal++;
        const model = sweepModel(classifyField(f, op.path, models));
        if (!model) { stat.noModel++; continue; }
        const foreign = model === "Tenant" ? tenantB : idsB.get(model.toLowerCase())?.[0];
        if (!foreign) { stat.noForeignRow++; continue; }
        todo.push({ op, field: f, model, foreign });
      }
    }
    assert.ok(todo.length > 250, `sweep must cover hundreds of fields, got ${todo.length}`);
    let i = 0;
    const attribute = process.env.E03B_ATTRIBUTE === "1"; // diagnosis only: serial, scans after every call, writes op->hit pairs to the local report
    const attributed: { op: string; field: string; newHits: string[] }[] = []; let prevHits = new Set<string>();
    await Promise.all(Array.from({ length: attribute ? 1 : 8 }, async () => {
      while (i < todo.length) {
        const { op, field, foreign } = todo[i++]!;
        injected.add(foreign);
        const path = pathFor(op);
        let url = urlFor(path), body: unknown;
        if (field.location === "query") { url = urlFor(path, `?${field.path}=${encodeURIComponent(foreign)}`); stat.queryCalls++; }
        else {
          const item = doc.paths[op.path]![op.method.toLowerCase()] as { requestBody?: { content?: Record<string, { schema?: never }> } };
          const ctx = { doc, ownId: (m: string | undefined) => ownIdFor(m), classify: (name: string) => { const c = candidateModels(name, "").map((x) => models.get(x)?.name).find(Boolean); return c; } };
          body = buildBody(ctx, item.requestBody?.content?.["application/json"]?.schema, field.path, foreign);
          stat.bodyCalls++;
        }
        const r = await call(op.method, url, tokenA, op.method === "GET" || field.location === "query" && op.method === "DELETE" ? undefined : body ?? {});
        stat.calls++;
        const cls = `${Math.floor(r.status / 100)}xx`; stat.byStatus[cls] = (stat.byStatus[cls] ?? 0) + 1;
        if (r.status !== 400 && r.status !== 422 && r.status !== 404 && r.status !== 0) stat.reachedHandler++;
        if (r.status >= 500) errors.push(`${op.method} ${op.path} ${field.location}:${field.path} [${r.status}]`);
        if (attribute) { const now = await referencesTo(tenantA, [...injected]); const fresh = now.filter((h) => !prevHits.has(h)); if (fresh.length) attributed.push({ op: `${op.method} ${op.path}`, field: `${field.location}:${field.path}`, newHits: fresh }); prevHits = new Set(now); }
        const found = leaks(r.body, new Set([foreign, foreign.toLowerCase()]));
        if (found.length) suspects.push(`${op.method} ${op.path} ${field.location}:${field.path} [${r.status}] response contains other B identifiers: ${found.slice(0, 3).join(",")}`);
      }
    }));
    report.sweep = stat; if (attribute) report.attributed = attributed; report.serverErrors = errors;
    console.log(`E03b sweep: ${stat.calls} calls (${stat.bodyCalls} body, ${stat.queryCalls} query), ${stat.reachedHandler} past validation/404; skipped ${stat.noModel} unmapped, ${stat.noForeignRow} with no B row; ${JSON.stringify(stat.byStatus)}`);
    assert.deepEqual(suspects, [], `cross-tenant exposure through a body/query id:\n${suspects.join("\n")}`);
    const crashed = [...new Set(errors)];
    const fresh5xx = crashed.filter((e) => !KNOWN_SERVER_ERROR_CALLS.has(refId(e.replace(/ \[\d+\]$/, ""))));
    assert.deepEqual(fresh5xx, [], `${fresh5xx.length} body/query-id calls crashed (5xx; a missing or foreign id must be a controlled 404/400, and a crash can hide a missing tenant check):\n${fresh5xx.join("\n")}`);
    const stale5xx = [...KNOWN_SERVER_ERROR_CALLS].filter((id) => !crashed.some((e) => refId(e.replace(/ \[\d+\]$/, "")) === id));
    assert.deepEqual(stale5xx, [], `known 5xx calls no longer crash (fixed? delete these ids from KNOWN_SERVER_ERROR_CALLS): ${stale5xx.join(", ")}`);
  });

  it("no row of A references any injected B id after the sweep (cross-tenant link check over every *Id column of every tenant table)", async () => {
    const hits = await referencesTo(tenantA, [...injected]);
    report.referenceHits = hits;
    const fresh = hits.filter((h) => !KNOWN_REFERENCE_FINDINGS.has(refId(h)) && !preHits.includes(h));
    assert.deepEqual(fresh, [], `NEW cross-tenant references (tenant A rows pointing at B ids): ${fresh.join(", ")}`);
    if (preHits.length) return; // reused database: cannot tell which hits this run caused
    const stale = [...KNOWN_REFERENCE_FINDINGS].filter((id) => !hits.some((h) => refId(h) === id));
    assert.deepEqual(stale, [], `known findings no longer reproduce (fixed? delete these ids from KNOWN_REFERENCE_FINDINGS): ${stale.join(", ")}`);
  });

  it("B's rows are unchanged after A tried to write with B's ids in bodies", async () => {
    assert.equal(await fingerprintB(), fingerprint0, "B's data changed while A was the caller");
  });
});
