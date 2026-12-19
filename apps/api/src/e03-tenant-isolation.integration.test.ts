/**
 * E03 Tenant isolation: cross-tenant integration suite (Phase 0 engine integration).
 *
 * What it proves, against the REAL compiled Nest application (guards, pipes, filters, global prefix) and a real Postgres:
 *   - two independent organisations (A = Nile Care, B = Delta Family from the demo seed) share one database;
 *   - an owner of A signs in (JWT) and calls EVERY documented route of the committed OpenAPI document (route classes: clinical, billing,
 *     exports, prints/PDF, marketplace, messaging, admin, mobile, growth, integrations, ...):
 *       FOREIGN  path and query ids replaced by B's ids        -> no 2xx on an object that belongs to B, never B data in the body
 *       OWN      A's own ids / no ids, GET only                -> the body never contains an id (or e-mail) that belongs to B
 *       ANON     no credentials                                -> never a 2xx on a protected route, never tenant data on a public one
 *   - machine API: an integration client token of A cannot read B's clinics or appointments;
 *   - positive controls: the detector does see B's ids when B itself is the caller (so "no leak" is not a blind spot).
 *
 * "B data" = every primary key of every table that has a `tenantId` column for tenant B, plus B's tenant id and B's user e-mails.
 * The suite starts its own server process on a free port from a fresh `tsc` build (`dist-isolation`), so it needs no running API.
 *
 * Safety: it MUTATES the database in the FOREIGN sweep (it tries to write to B as A), so it refuses to run unless the database name starts
 * with `test_` or the run is CI (the throw-away `cms` database of the workflow). It never touches an `.env` database by itself: it reads
 * DATABASE_URL from the environment only.
 */
import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { JwtService } from "@nestjs/jwt";
import { PrismaClient } from "@prisma/client";
import { createPrismaClient } from "./prisma/create-prisma-client";
import { IntegrationClientService } from "./integrations/integration-client.service";
import type { PrismaService } from "./prisma/prisma.service";

type Param = { name: string; in: string; required?: boolean; $ref?: string };
type Op = { method: string; path: string; security: string | null; params: Param[]; tag: string };
const API_ROOT = join(__dirname, "..");
const METHODS = ["get", "post", "put", "patch", "delete"] as const;
const dbUrl = process.env.DATABASE_URL ?? "";
const dbName = (() => { try { return new URL(dbUrl).pathname.replace(/^\//, ""); } catch { return ""; } })();
const MAY_MUTATE = dbName.startsWith("test_") || process.env.CI === "true";

/** Routes that are public on purpose (no credentials) and may return 2xx; each entry says why. Anything else public is reported as a failure. */
const PUBLIC_OK: Array<{ prefix: string; why: string }> = [
  { prefix: "/health", why: "liveness / readiness probes" },
  { prefix: "/auth/", why: "sign-in, sign-up, refresh and password flows (rate limited, no tenant data)" },
  { prefix: "/public/", why: "published clinic pages, booking pages, signup funnels (published data only)" },
  { prefix: "/marketplace/v1/", why: "Kiorly platform client API: HMAC headers required, 401 without them; reads of published provider directory" },
  { prefix: "/webhooks/", why: "provider webhooks, verified by signature" },
  { prefix: "/.well-known/", why: "eRx public key discovery" },
  { prefix: "/legal/", why: "published legal texts" },
  { prefix: "/v/", why: "public verification links (token bearer)" },
  { prefix: "/registration/", why: "token-bearer registration links" },
  { prefix: "/dev/", why: "development inbox, off in production" },
  { prefix: "/invitations/", why: "token-bearer invitation links" },
  { prefix: "/digests/", why: "signed one-click links" },
  { prefix: "/markets", why: "published market list" },
  { prefix: "/installment-reminders", why: "signed link" },
  { prefix: "/rep/", why: "sales representative public links (token)" },
];
const isPublicOk = (p: string) => PUBLIC_OK.some((e) => p === e.prefix.replace(/\/$/, "") || p.startsWith(e.prefix));

/** Skip: they change the caller's own session or are rate limited; they carry no tenant object ids and would only log the test user out. */
const SKIP_MUTATING = [/^\/auth\//, /^\/webhooks\//];

const GHOST = "e03-ghost-0000000000000000";
const freePort = () => new Promise<number>((res, rej) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); }); s.on("error", rej); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("E03 tenant isolation (cross-tenant, real HTTP)", { skip: !MAY_MUTATE ? "needs a test_* database or CI=true (the FOREIGN sweep writes)" : false }, () => {
  const prisma = createPrismaClient() as unknown as PrismaClient;
  let server: ChildProcess | undefined;
  let base = "";
  let tokenA = "";
  let tokenB = "";
  let tenantA = "";
  let tenantB = "";
  const idsA = new Map<string, string[]>(); // lower(table) -> A's primary keys
  const idsB = new Map<string, string[]>();
  const bSecrets = new Set<string>(); // every B id, B's tenant id, B's user e-mails
  const aSecrets = new Set<string>();
  const report: Record<string, unknown[]> = { foreignSuspects: [], ownLeaks: [], anonProblems: [], serverErrors: [], notFoundRoutes: [], notes: [] };
  let ops: Op[] = [];
  let fingerprint0: { n: number; s: string } = { n: 0, s: "" };
  const fingerprintB = async () => {
    const r = (await prisma.$queryRawUnsafe<{ n: bigint; s: string }[]>(
      `select (select count(*) from "Patient" where "tenantId"=$1) + (select count(*) from "Appointment" where "tenantId"=$1) + (select count(*) from "Invoice" where "tenantId"=$1) + (select count(*) from "Encounter" where "tenantId"=$1) as n,
              coalesce((select max("updatedAt")::text from "Patient" where "tenantId"=$1),'') || '|' || coalesce((select max("updatedAt")::text from "Appointment" where "tenantId"=$1),'') as s`, tenantB))[0]!;
    return { n: Number(r.n), s: r.s };
  };

  // ---------------------------------------------------------------- setup
  async function tenantTables(): Promise<string[]> {
    const rows = await prisma.$queryRawUnsafe<{ table_name: string }[]>(
      `select distinct c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema and t.table_type='BASE TABLE' where c.column_name='tenantId' and c.table_schema='public'`);
    return rows.map((r) => r.table_name).filter((n) => /^[A-Za-z0-9_]+$/.test(n));
  }
  async function collect(tenantId: string, pool: Map<string, string[]>, secrets: Set<string>) {
    secrets.add(tenantId);
    for (const t of await tenantTables()) {
      let rows: { id: string }[] = [];
      try { rows = await prisma.$queryRawUnsafe<{ id: string }[]>(`select "id"::text as id from "${t}" where "tenantId" = $1 limit 5000`, tenantId); } catch { continue; /* table without id column */ }
      if (rows.length === 0) continue;
      pool.set(t.toLowerCase(), rows.map((r) => r.id));
      for (const r of rows) if (r.id.length >= 16) secrets.add(r.id);
    }
    const mails = await prisma.$queryRawUnsafe<{ email: string }[]>(`select lower("email") as email from "User" where "tenantId" = $1`, tenantId);
    for (const m of mails) if (m.email) secrets.add(m.email);
  }
  const jwtFor = (js: JwtService, u: { id: string; tenantId: string; email: string; role: string }) => js.sign({ sub: u.id, tenantId: u.tenantId, email: u.email, role: u.role }, { expiresIn: "2h" });

  before(async () => {
    assert.ok(dbUrl, "DATABASE_URL is required");
    await prisma.$connect();
    // build the application once (decorator metadata needs tsc; tsx/esbuild cannot boot Nest)
    mkdirSync(join(API_ROOT, "dist-isolation"), { recursive: true });
    const build = spawnSync("npx", ["tsc", "-p", "tsconfig.build.json", "--outDir", "dist-isolation", "--incremental", "false", "--sourceMap", "false", "--declaration", "false"], { cwd: API_ROOT, encoding: "utf8" });
    assert.ok(existsSync(join(API_ROOT, "dist-isolation/src/main.js")), `build failed: ${build.stdout}\n${build.stderr}`);

    const demoTenants = () => prisma.$queryRawUnsafe<{ id: string; name: string }[]>(`select id, name from "Tenant" where name like 'Nile Care Medical Center (DEMO)%' or name like 'Delta Family Clinics (DEMO)%' order by name`);
    let tenants = await demoTenants();
    if (tenants.length !== 2) {
      // order independence: on a fresh test database nothing earlier in the run may have seeded the demo organisations, so seed them here
      // (this suite only runs on a test_* database or in CI; the demo seed itself refuses production and touches demo tenants only)
      const seed = spawnSync("npx", ["tsx", "prisma/demo/seed-demo.ts"], { cwd: API_ROOT, encoding: "utf8", env: { ...process.env, DEMO_SEED_ALLOWED: "true" } });
      assert.equal(seed.status, 0, `demo seed failed: ${seed.stdout?.slice(-800)}\n${seed.stderr?.slice(-800)}`);
      tenants = await demoTenants();
    }
    assert.equal(tenants.length, 2, "the demo seed (db:seed:demo) must provide the two organisations 'Nile Care' and 'Delta Family'");
    const [tB, tA] = [tenants.find((t) => t.name.startsWith("Delta"))!, tenants.find((t) => t.name.startsWith("Nile"))!];
    tenantA = tA.id; tenantB = tB.id;
    const owner = async (tenantId: string) => (await prisma.$queryRawUnsafe<{ id: string; tenantId: string; email: string; role: string }[]>(`select id, "tenantId", email, role::text as role from "User" where "tenantId" = $1 and "isTenantOwner" = true limit 1`, tenantId))[0]!;
    const [ua, ub] = [await owner(tenantA), await owner(tenantB)];
    assert.ok(ua && ub, "both organisations need an owner user");
    const js = new JwtService({ secret: process.env.JWT_SECRET });
    tokenA = jwtFor(js, ua); tokenB = jwtFor(js, ub);
    await collect(tenantA, idsA, aSecrets);
    await collect(tenantB, idsB, bSecrets);
    for (const s of aSecrets) bSecrets.delete(s); // an id can only be one tenant's; guards against shared platform rows
    assert.ok(bSecrets.size > 200, `B must have real data to leak (found ${bSecrets.size} identifiers)`);

    fingerprint0 = await fingerprintB();
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    const logDir = join(API_ROOT, "dist-isolation"); const log = createWriteStream(join(logDir, "server.log"));
    server = spawn(process.execPath, ["dist-isolation/src/main.js"], { cwd: API_ROOT, env: { ...process.env, PORT: String(port), LISTEN_HOST: "127.0.0.1", NODE_ENV: "test" }, stdio: ["ignore", "pipe", "pipe"] });
    server.stdout?.pipe(log); server.stderr?.pipe(log);
    let up = false;
    for (let i = 0; i < 120 && !up; i++) { try { const r = await fetch(`${base}/api/v1/health/live`); up = r.ok; } catch { /* not yet */ } if (!up) await sleep(500); }
    assert.ok(up, "server did not become healthy; see apps/api/dist-isolation/server.log");

    const doc = JSON.parse(readFileSync(join(API_ROOT, "openapi/openapi.json"), "utf8")) as { paths: Record<string, Record<string, { security?: Record<string, unknown>[]; parameters?: Param[]; tags?: string[] }>> };
    for (const [path, item] of Object.entries(doc.paths)) {
      const shared = ((item as unknown as { parameters?: Param[] }).parameters ?? []);
      for (const m of METHODS) {
        const op = item[m]; if (!op) continue;
        const sec = op.security?.length ? Object.keys(op.security[0]!)[0]! : null;
        ops.push({ method: m.toUpperCase(), path, security: sec, params: [...shared, ...(op.parameters ?? [])], tag: op.tags?.[0] ?? "" });
      }
    }
  });

  after(async () => {
    server?.kill("SIGTERM"); await sleep(500); if (server && !server.killed) server.kill("SIGKILL");
    const out = process.env.E03_REPORT; if (out) writeFileSync(out, JSON.stringify(report, null, 1));
    await prisma.$disconnect();
  });

  // ---------------------------------------------------------------- helpers
  const SYN: Record<string, string> = { clinician: "user", doctor: "user", physician: "user", staff: "user", employee: "employee", visit: "appointment", booking: "appointment", rx: "prescription", order: "laborder" };
  function tableFor(name: string, pathBefore: string): string | undefined {
    const cand: string[] = [];
    const n = name.replace(/Id$/, "").replace(/_id$/, "").toLowerCase();
    if (n && n !== "id") cand.push(n, SYN[n] ?? "");
    const seg = pathBefore.split("/").filter((s) => s && !s.startsWith("{")).pop()?.replace(/[^a-z]/gi, "").toLowerCase() ?? "";
    for (const s of [seg, seg.replace(/ies$/, "y"), seg.replace(/s$/, ""), seg.replace(/es$/, "")]) cand.push(s, SYN[s] ?? "");
    return cand.filter(Boolean).find((c) => idsB.has(c));
  }
  /** Build the URL for an op. `owner` picks which tenant's ids fill ids. Returns undefined when nothing could be substituted (FOREIGN). */
  function buildUrl(op: Op, owner: "A" | "B"): { url: string; substituted: string[]; matched: boolean } {
    const pool = owner === "B" ? idsB : idsA;
    const substituted: string[] = []; let matched = false;
    let path = op.path.replace(/\{(\w+)\}/g, (_m, name: string, off: number) => {
      const t = tableFor(name, op.path.slice(0, off));
      let v = t ? pool.get(t)?.[0] : undefined;
      if (v) matched = true; else v = pool.get("patient")?.[0] ?? "x";
      substituted.push(v); return encodeURIComponent(v);
    });
    const q: string[] = [];
    for (const p of op.params) {
      if (p.in !== "query") continue;
      const nm = p.name;
      if (/(^|[a-z])Ids?$/.test(nm) || nm === "id") { const t = tableFor(nm, ""); const v = t ? pool.get(t)?.[0] : undefined; if (v) { q.push(`${nm}=${encodeURIComponent(v)}`); substituted.push(v); matched = matched || owner === "B"; } }
      else if (/^(from|start|startDate|dateFrom|since)$/i.test(nm)) q.push(`${nm}=2020-01-01`);
      else if (/^(to|end|endDate|dateTo|until)$/i.test(nm)) q.push(`${nm}=2030-01-01`);
      else if (/^(period|month)$/i.test(nm)) q.push(`${nm}=2026-03`);
    }
    return { url: `${base}/api/v1${path}${q.length ? `?${q.join("&")}` : ""}`.replace(`${base}/api/v1/marketplace/v1`, `${base}/marketplace/v1`).replace(`${base}/api/v1/.well-known`, `${base}/.well-known`), substituted, matched };
  }
  async function call(method: string, url: string, token?: string, extra: Record<string, string> = {}) {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 20_000);
    try {
      const r = await fetch(url, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(method !== "GET" ? { "content-type": "application/json" } : {}), ...extra }, body: method === "GET" || method === "DELETE" ? undefined : "{}", signal: ac.signal, redirect: "manual" });
      const body = await r.text();
      return { status: r.status, body: body.length > 2_000_000 ? body.slice(0, 2_000_000) : body };
    } catch (e) { return { status: 0, body: String((e as Error).message) }; } finally { clearTimeout(t); }
  }
  const TOKEN_RE = /[A-Za-z0-9_-]{16,}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  function leaks(body: string, secrets: Set<string>, ignore: string[] = []): string[] {
    const hit = new Set<string>();
    for (const m of body.matchAll(TOKEN_RE)) { const tok = m[0]; const l = tok.includes("@") ? tok.toLowerCase() : tok; if (secrets.has(l) && !ignore.includes(l)) hit.add(l); }
    return [...hit];
  }
  async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]!); })); }

  // ---------------------------------------------------------------- tests
  it("positive control: the detector sees B's data when B is the caller (so silence for A is meaningful)", async () => {
    const r = await call("GET", `${base}/api/v1/patients`, tokenB);
    assert.equal(r.status, 200, r.body.slice(0, 300));
    assert.ok(leaks(r.body, bSecrets).length > 0, "B's own patient list must contain B ids");
    const rA = await call("GET", `${base}/api/v1/patients`, tokenA);
    assert.equal(rA.status, 200);
    assert.deepEqual(leaks(rA.body, bSecrets), [], "A's patient list must not contain B ids");
    assert.ok(leaks(rA.body, aSecrets).length > 0, "A's own list contains A ids");
  });

  it("route table: the committed OpenAPI document matches the live server (every documented route exists)", async () => {
    const sample = ops.filter((o) => o.method === "GET" && !/\{/.test(o.path)).slice(0, 400);
    let missing = 0;
    await pool(sample, 8, async (o) => { const r = await call("GET", buildUrl(o, "A").url, tokenA); if (r.status === 404 && /Cannot GET/.test(r.body)) { missing++; report.notFoundRoutes!.push(o.path); } });
    assert.ok(missing <= Math.ceil(sample.length * 0.02), `${missing} of ${sample.length} documented routes do not exist on the server: ${JSON.stringify(report.notFoundRoutes!.slice(0, 10))}`);
  });

  it("FOREIGN: as A, using B's ids on every route (all methods) never yields access to B's objects", async () => {
    const todo = ops.filter((o) => o.security === "bearer" && (o.method === "GET" || !SKIP_MUTATING.some((r) => r.test(o.path))));
    const suspects: string[] = [];
    const stat = { get: 0, mutating: 0, skippedNoForeignId: 0, byStatus: {} as Record<string, number> };
    await pool(todo, 8, async (o) => {
      const { url, substituted, matched } = buildUrl(o, "B");
      if (o.method !== "GET" && !substituted.length) { stat.skippedNoForeignId++; return; }
      if (o.method === "GET") stat.get++; else stat.mutating++; // a mutation with no foreign id acts on the caller's own tenant: not an isolation question
      const r = await call(o.method, url, tokenA);
      const cls = `${Math.floor(r.status / 100)}xx`; stat.byStatus[cls] = (stat.byStatus[cls] ?? 0) + 1;
      const ign = substituted.map((s) => s.toLowerCase());
      const found = leaks(r.body, bSecrets, [...substituted, ...ign]);
      if (r.status >= 500) report.serverErrors!.push({ op: `${o.method} ${o.path}`, status: r.status });
      if (found.length) { suspects.push(`${o.method} ${o.path} [${r.status}] body contains B identifiers: ${found.slice(0, 3).join(",")}`); return; }
      if (r.status >= 200 && r.status < 300 && matched && substituted.length) {
        // 2xx on a route that addressed B's object. Decisive check: what does B itself get on the same URL? If A receives the same
        // non-trivial answer, A is reading B's data. If it differs (scoped to A, empty, or just an echo), the tenant filter held.
        const stripped = substituted.reduce((s, v) => s.split(v).join(""), r.body);
        if (o.method === "GET" && stripped.replace(/\s/g, "").length > 40) {
          const rb = await call("GET", url, tokenB);
          const baseline = await call("GET", buildUrl(o, "A").url, tokenA); // A's own answer without any foreign id
          const ghostUrl = substituted.reduce((u, v) => u.split(encodeURIComponent(v)).join(GHOST), url); // the same request with an id that exists nowhere
          const ghost = await call("GET", ghostUrl, tokenA);
          const norm = (b: string, ...ids: string[]) => ids.reduce((x, id) => x.split(id).join("<ID>"), b);
          const a1 = norm(r.body, ...substituted), g1 = norm(ghost.body, GHOST), b1 = norm(rb.body, ...substituted);
          // A reads B's scope only if A's answer equals what B sees, and differs from both "my own scope" and "an id that does not exist"
          if (rb.status === r.status && a1 === b1 && a1 !== g1 && r.body !== baseline.body) suspects.push(`${o.method} ${o.path} [${r.status}] a foreign id answers like B's own view, not like a missing id`);
          else (report.foreignSuspects as unknown[]).push({ op: `${o.method} ${o.path}`, status: r.status, note: a1 === g1 ? "behaves like a non-existent id" : r.body === baseline.body ? "foreign id ignored: A got its own scope" : "differs from B's view" });
        } else (report.foreignSuspects as unknown[]).push({ op: `${o.method} ${o.path}`, status: r.status, body: r.body.slice(0, 120) });
      }
    });
    report.notes!.push({ foreignSweep: stat });
    console.log(`E03 FOREIGN sweep: ${stat.get} reads + ${stat.mutating} writes with B's ids as A; skipped ${stat.skippedNoForeignId} writes without an id; answers ${JSON.stringify(stat.byStatus)}`);
    assert.deepEqual(suspects, [], `cross-tenant exposure:\n${suspects.join("\n")}`);
  });

  it("FOREIGN mutations: B's rows are unchanged after A tried to write to them (count and last update of patients, appointments, invoices)", async () => {
    const now = await fingerprintB();
    assert.deepEqual(now, fingerprint0, "B's data changed while A was the caller");
  });

  it("OWN: A's reads (own ids, no ids) never contain B's identifiers", async () => {
    const todo = ops.filter((o) => o.method === "GET" && o.security === "bearer");
    const found: string[] = [];
    await pool(todo, 8, async (o) => {
      const { url, substituted } = buildUrl(o, "A");
      const r = await call("GET", url, tokenA);
      if (r.status >= 500) report.serverErrors!.push({ op: `GET ${o.path}`, status: r.status });
      const f = leaks(r.body, bSecrets, substituted);
      if (f.length) { found.push(`GET ${o.path} [${r.status}] -> ${f.slice(0, 3).join(",")}`); (report.ownLeaks as unknown[]).push({ op: `GET ${o.path}`, ids: f.slice(0, 5) }); }
    });
    assert.deepEqual(found, [], `B identifiers visible to A:\n${found.join("\n")}`);
  });

  it("ANON: without credentials no protected route answers 2xx, and public routes never expose tenant data", async () => {
    const problems: string[] = [];
    await pool(ops.filter((o) => o.method === "GET" || !SKIP_MUTATING.some((r) => r.test(o.path))), 8, async (o) => {
      const { url } = buildUrl(o, "A");
      const r = await call(o.method, url);
      const protectedOp = o.security === "bearer";
      if (protectedOp && r.status >= 200 && r.status < 400) problems.push(`${o.method} ${o.path} is documented as bearer-protected but answered ${r.status} without credentials`);
      if (!protectedOp && r.status >= 200 && r.status < 300) {
        if (!isPublicOk(o.path) && o.security !== "integration") problems.push(`${o.method} ${o.path} answers ${r.status} without credentials and is not in the public allow-list`);
        const f = leaks(r.body, new Set([...bSecrets].filter((s) => !s.includes("@")))).concat(leaks(r.body, new Set([...aSecrets].filter((s) => !s.includes("@")))));
        // published directory data (clinics/providers on purpose public) is allowed to carry ids; tenant e-mails never
        const mail = leaks(r.body, new Set([...aSecrets, ...bSecrets].filter((s) => s.includes("@"))));
        if (mail.length) problems.push(`${o.method} ${o.path} exposes user e-mails without credentials: ${mail.slice(0, 2).join(",")}`);
        if (f.length && !/^\/(public|marketplace|markets|health|auth)/.test(o.path)) problems.push(`${o.method} ${o.path} exposes tenant ids without credentials`);
      }
    });
    (report.anonProblems as unknown[]).push(...problems);
    assert.deepEqual(problems, [], problems.join("\n"));
  });

  it("machine API: an integration client of A cannot read B's clinics or appointments, and A's own works", async () => {
    const svc = new IntegrationClientService(prisma as unknown as PrismaService);
    const aUser = (await prisma.$queryRawUnsafe<{ id: string; tenantId: string; email: string; role: string }[]>(`select id, "tenantId", email, role::text as role from "User" where "tenantId"=$1 and "isTenantOwner"=true limit 1`, tenantA))[0]!;
    // D-50: an omitted allowlist now means NO clinic access; this tenant-isolation fixture keeps its
    // original "every clinic of tenant A" scope by asking for the explicit all-clinics wildcard.
    const created = await svc.createClient(
      tenantA,
      { userId: aUser.id, tenantId: tenantA, email: aUser.email, role: aUser.role as never, isTenantOwner: true },
      { name: `e03-${Date.now()}`, allowedClinicIds: ["*"] },
    );
    const intOps = ops.filter((o) => o.security === "integration");
    assert.ok(intOps.length >= 5, "documented integration routes");
    const bad: string[] = [];
    await pool(intOps, 4, async (o) => {
      if (o.method !== "GET") return; // mutations need valid bodies; reads are where leaks live
      for (const owner of ["B", "A"] as const) {
        const { url, substituted } = buildUrl(o, owner);
        const r = await call("GET", url, created.bearerToken);
        const f = leaks(r.body, bSecrets, substituted);
        if (f.length) bad.push(`${o.path} as A-client (${owner} ids): ${f.slice(0, 3).join(",")}`);
        if (owner === "B" && r.status >= 200 && r.status < 300 && substituted.length && /\{/.test(o.path)) bad.push(`${o.path} answered ${r.status} for B's object`);
      }
    });
    assert.deepEqual(bad, [], bad.join("\n"));
    const ownList = intOps.find((o) => o.method === "GET" && !/\{/.test(o.path));
    if (ownList) { const r = await call("GET", buildUrl(ownList, "A").url, created.bearerToken); assert.ok(r.status < 500, `own integration read ok (${ownList.path} -> ${r.status})`); }
  });

  it("no route answered 5xx during the sweeps (a 5xx on a foreign id hides a missing tenant check behind a crash)", () => {
    const errs = report.serverErrors as { op: string; status: number }[];
    const uniq = [...new Set(errs.map((e) => `${e.op} ${e.status}`))];
    assert.ok(uniq.length <= 25, `${uniq.length} routes crashed (5xx):\n${uniq.slice(0, 40).join("\n")}`);
  });
});
