#!/usr/bin/env node
/**
 * Local run of the TEST-window runner (W264): the REAL test-window.sh (preflight, run, restore, cleanup) against a private Postgres, a locally started
 * Clinic API with the Marketplace genuinely absent, and a 127.0.0.1 stand-in for provider-services + the edge. The synthetic tenant comes from the existing
 * seed path (kx-e2e-org ensure / retire). The "hold" is simulated: every Marketplace address is a closed loopback port and release.env records the hold line.
 * Label: FIXTURE_TESTED (private, local, nothing deployed, TEST never contacted). The evidence file says environment LOCAL_PRIVATE.
 *
 *   JOURNEY_PG_URL=postgresql://postgres:pg@127.0.0.1:55964/postgres node scripts/business-only/journey/local-window.mjs --evidence-dir <dir> [--run-id <id>] [--keep]
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { API_DIR, REPO, buildApiIfMissing, createDatabase, dropDatabase, egressVerdict, freePort, migrateAndSeedReference, refuses, scrubbedEnv, startApi, tcpPeers, withDb } from "./lib.mjs";
import { Evidence } from "./evidence.mjs";

const a = process.argv.slice(2);
const val = (n, d) => (a.includes(n) ? a[a.indexOf(n) + 1] : d);
const adminUrl = process.env.JOURNEY_PG_URL;
if (!adminUrl) { console.error("JOURNEY_PG_URL (admin URL of a LOCAL Postgres) is required"); process.exit(2); }
if (!/@(127\.0\.0\.1|localhost|\[::1\])[:/]/.test(adminUrl)) { console.error("REFUSED: JOURNEY_PG_URL is not a local database"); process.exit(3); }
if (process.env.CI) { console.error("REFUSED: the local window is a developer-machine run"); process.exit(3); }

const here = path.dirname(new URL(import.meta.url).pathname);
const stamp = `${Date.now().toString(36)}${crypto.randomBytes(2).toString("hex")}`;
const runId = val("--run-id", `local${stamp}`).replace(/[^a-zA-Z0-9-]/g, "");
const dbName = `bo_w264_${stamp}`, dbUrl = withDb(adminUrl, dbName);
const work = fs.mkdtempSync(path.join(os.tmpdir(), "bo-w264-"));
const evDir = val("--evidence-dir", path.join(work, "evidence"));
const logFile = path.join(work, "api.log");
const ownerPassword = `Own-${crypto.randomBytes(12).toString("hex")}!`;
const env = scrubbedEnv(process.env, { NODE_ENV: "development", ENV_TAG: "test", JWT_SECRET: crypto.randomBytes(24).toString("hex"), PDPC_EGYPT_LAUNCH_GATE_BYPASS: "1", OUTBOX_POLL_INTERVAL_MS: "500", KIORLY_DEPLOYMENT_PROFILE: "business-only", KIORLY_PROVIDER_MODE: "mock" });
const dbPort = Number(new URL(adminUrl).port || 5432);
const apiPort = await freePort();
let api = null, label = "build-A", published = false;
const startBuild = async (l) => { label = l; api = await startApi({ dbUrl, port: apiPort, env: scrubbedEnv(env, { WEB_BUILD_ID: l }), logFile }); };

// Stand-in for provider-services (publication) + the edge (site host) + the operator commands (release/rollback) + a "Marketplace readiness" URL.
const SITE_HOST = "bo-synth-local.test.example";
const stub = http.createServer(async (req, res) => {
  const url = req.url ?? "/";
  const send = (c, b = "") => { res.statusCode = c; res.end(b); };
  if (req.method === "POST" && url.endsWith("/publication")) { let b = ""; for await (const c of req) b += c; published = JSON.parse(b).publication === "PUBLISHED"; return send(200, "{}"); }
  if (req.method === "POST" && url === "/__ctl/release") { await api.stop(); await startBuild("build-B"); return send(200); }
  if (req.method === "POST" && url === "/__ctl/rollback") { await api.stop(); await startBuild("build-A"); return send(200); }
  if (url === "/ready") { try { const r = await fetch(`${api.base}/health/ready`); return send(r.status); } catch { return send(503); } }
  if (url === "/mp-ready") return send(200);
  if (url === "/__health" || url.endsWith("/health/ready")) return send(200);
  if (req.headers.host?.split(":")[0] === SITE_HOST || req.headers.host === SITE_HOST) return send(published ? 200 : 404);
  return send(404);
});
await new Promise((r) => stub.listen(0, "127.0.0.1", r));
const stubBase = `http://127.0.0.1:${stub.address().port}`;

const holdEnv = path.join(work, "release.env"), approval = path.join(work, "approval.md"), marker = path.join(work, "marker");
fs.writeFileSync(holdEnv, "PLATFORM_TAG=local\nKX_MARKETPLACE_SCALE=0\n");
fs.writeFileSync(approval, "approved-by: coordinator\n(local run: no real approval, nothing touches TEST)\n");
fs.writeFileSync(marker, `kind=deploy-slot run=fi-${runId} at=${new Date().toISOString()} minutes=30\n`);
const seedEnv = (action) => ({ ...process.env, DATABASE_URL: `${dbUrl}?schema=public`, KX_E2E_ORG_ACTION: action, KX_E2E_ORG_OWNER_PASSWORD: ownerPassword });
// async spawn: the stand-in server lives in THIS process and must keep answering while the runner calls it
const tw = (phase) => new Promise((resolve) => {
  const child = spawn("bash", [path.join(here, "test-window.sh"), phase, "--execute", "--run-id", runId, "--lock-file", marker], {
  stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env, FI_ENV_LABEL: "TEST", FI_ACK_TEST_ONLY: "yes", FI_EVIDENCE_DIR: evDir, BO_EVIDENCE_ENVIRONMENT: "LOCAL_PRIVATE", BO_LOCAL_STACK: "1", BO_APPROVAL_FILE: approval,
    BO_CLINIC_API_URL: api.base, BO_PROVIDER_BASE_URL: stubBase, BO_EDGE_BASE_URL: stubBase, BO_MARKETPLACE_HOSTS: "127.0.0.1:1 127.0.0.1:2 127.0.0.1:3", BO_RELEASE_ENV_FILE: holdEnv,
    BO_OWNER_EMAIL: "owner@kx-e2e.kiorly.test", BO_OWNER_PASSWORD: ownerPassword, BO_SITE_HOST: SITE_HOST, BO_SITE_ID: "site-local-1", BO_PROVIDER_TOKEN: "synthetic-local-token",
    BO_RELEASE_CMD: `curl -fsS -X POST ${stubBase}/__ctl/release`, BO_ROLLBACK_CMD: `curl -fsS -X POST ${stubBase}/__ctl/rollback`, BO_READY_URL: `${stubBase}/ready`,
    BO_CLEANUP_CMD: `cd ${API_DIR} && DATABASE_URL='${dbUrl}?schema=public' KX_E2E_ORG_ACTION=retire npx tsx prisma/kx-e2e-org.cli.ts`, BO_MARKETPLACE_READY_URL: `${stubBase}/mp-ready`,
  },
  });
  let out = ""; child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
  child.on("exit", (status) => resolve({ status, stdout: out, stderr: "" }));
});
const show = (r, name) => { console.log(`--- test-window ${name}: exit ${r.status}`); console.log(((r.stdout ?? "") + (r.stderr ?? "")).split("\n").filter((l) => /^\[window\]|PREFLIGHT|^(S\d|SNAP|VERIFY)|REFUSED|evidence file|FAILED|finalized/.test(l)).join("\n")); };

let exit = 1;
try {
  buildApiIfMissing();
  await createDatabase(adminUrl, dbName);
  migrateAndSeedReference(dbUrl, `Rev-${crypto.randomBytes(8).toString("hex")}`);
  const seed = spawnSync("npx", ["tsx", "prisma/kx-e2e-org.cli.ts"], { cwd: API_DIR, encoding: "utf8", env: seedEnv("ensure") });
  if (seed.status !== 0) throw new Error(`seed path failed: ${(seed.stderr || seed.stdout).slice(-300)}`);
  for (const port of [1, 2, 3]) if (!(await refuses("127.0.0.1", port))) throw new Error(`something listens on 127.0.0.1:${port}`);
  await startBuild("build-A");

  const pre = await tw("preflight"); show(pre, "preflight");
  const run = await tw("run"); show(run, "run");
  // after the run: the API held no connection to anything but its database, and its log has no refused outbound call
  const evFile = fs.readFileSync(path.join(evDir, runId, "evidence.path"), "utf8").trim();
  const ev = new Evidence({ file: evFile, runId: "", dir: "" });
  ev.begin("EGRESS", "The Clinic API held no connection to anything but its database");
  const v = egressVerdict(tcpPeers(api.pid), [dbPort], api.port);
  v.ok === null ? ev.end("NOT_EXERCISED", v.reason) : v.ok ? ev.end("PASS", `${v.seen} socket(s), only the database`) : ev.end("FAIL", `unexpected peers: ${JSON.stringify(v.bad)}`);
  ev.begin("EPILOGUE", "Marketplace still absent; API log free of refused outbound calls");
  const leaks = fs.readFileSync(logFile, "utf8").split("\n").filter((l) => /ECONNREFUSED|ENOTFOUND|getaddrinfo|fetch failed|Outbox DEAD|marketplace.*(error|fail)/i.test(l));
  const closed = await Promise.all([1, 2, 3].map((p) => refuses("127.0.0.1", p)));
  ev.end(leaks.length || closed.includes(false) ? "FAIL" : "PASS", leaks.length ? `log names a refused or failed outbound call: ${leaks[0]}` : closed.includes(false) ? "something listens on a Marketplace-shaped port" : "Marketplace addresses still refuse; no refused or failed outbound call in the API log");
  ev.flush();
  // restore (the unhold is simulated: the hold line leaves release.env and the stand-in Marketplace readiness answers 200) and clean-up
  fs.writeFileSync(holdEnv, "PLATFORM_TAG=local\n");
  show(await tw("restore"), "restore");
  const clean = await tw("cleanup"); show(clean, "cleanup");
  const doc = JSON.parse(fs.readFileSync(evFile, "utf8"));
  console.log(`\nverdict: ${doc.verdict}  summary: ${JSON.stringify(doc.summary)}${doc.failed?.length ? `  failed: ${doc.failed}` : ""}${doc.nonGreen?.length ? `  non-green: ${doc.nonGreen.join(", ")}` : ""}\nevidence: ${evFile}`);
  exit = doc.failed?.length ? 1 : 0;
} catch (e) {
  console.error("HARNESS FAILURE:", String(e.stack ?? e).slice(0, 800));
} finally {
  try { if (api) await api.stop(); } catch { /* down */ }
  stub.close();
  if (!a.includes("--keep")) { try { await dropDatabase(adminUrl, dbName); } catch (e) { console.error("drop failed", e.message); } }
  process.exit(exit);
}
