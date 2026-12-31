/**
 * Business-only journey harness library (W163, founder directive V20.2 s09). Local and CI only: private database, private port, synthetic data.
 * Starts the REAL Clinic API (apps/api/dist) with the Marketplace genuinely absent: every Marketplace variable scrubbed from the environment,
 * nothing listening on any Marketplace address, and the process's sockets inspected afterwards.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, "../../..");
export const API_DIR = path.join(REPO, "apps/api");
const requireApi = createRequire(path.join(API_DIR, "package.json"));

/** Marketplace variables from the profile; the harness removes them (absent mode) or points them at refusing addresses (refusing mode). */
export function forbiddenEnvKeys() {
  return JSON.parse(fs.readFileSync(path.join(REPO, "infra/business-only/profile.json"), "utf8")).forbidden.envKeys;
}
export function scrubbedEnv(base, extra = {}, { refusing = false } = {}) {
  const env = { ...base };
  for (const k of forbiddenEnvKeys()) delete env[k];
  for (const k of Object.keys(env)) if (/^(KIORLY_MARKETPLACE|MARKETPLACE_|PLATFORM_API|KIORLY_OUTBOX)/.test(k)) delete env[k];
  Object.assign(env, extra);
  if (refusing) {
    // Marketplace-shaped addresses that nothing listens on: every call must be refused at connect time (port 1, 2 and 3 are closed on loopback).
    env.KIORLY_OUTBOX_WEBHOOK_URL = "http://127.0.0.1:1/api/v1/webhooks/kiorly";
    env.KIORLY_OUTBOX_WEBHOOK_SECRET = "journey-refusing-secret-0123456789abcdef";
    env.KIORLY_API_BASE_URL = "http://127.0.0.1:2/api/v1";
    env.KIORLY_MARKETPLACE_CLIENT_KEY = "journey-refusing-key";
    env.KIORLY_MARKETPLACE_CLIENT_SECRET = "journey-refusing-secret-0123456789abcdef";
  }
  return env;
}

/**
 * Base URL guard of the remote journey (W512 fix): accepts ONLY a loopback stack or a `<label>.test.kiorly.com` host (never a PILOT_HOSTS host or its sub-hosts) over https, or an exact BO_EXTRA_TEST_HOSTS host,
 * and still refuses any host that names prod, huawei, live or pilot. The earlier regex refused every `kiorly.com/` path, which also refused the real TEST host.
 */
/** Q-787: the live pilot App Runner (Dr Ahmed's tenant) answers on these two hosts (the same two the repo already names in infra/lambda/db-seed/seed-contract.mjs and apps/api/prisma/direct-site-synth.seed.ts; Docs/ENVIRONMENT_CONFIG.md "Two hosts, one service"). They are NOT TEST stacks (EVP F1/F5) and no allow-list entry (BO_EXTRA_TEST_HOSTS) can re-admit them or any sub-host: the deny list is evaluated first. */
export const PILOT_HOSTS = Object.freeze(["clinics.test.kiorly.com", "d92iz83i79c05.cloudfront.net"]);
export const PILOT_HOST = PILOT_HOSTS[0];

/**
 * Q-787 B1: ONE parser for Node and both shell guards (`node lib.mjs --classify-url <url>`), so no layer can read a different host than another. Returns "ok" (a designated TEST origin), "pilot" (names or resolves to a pilot host, or a malformed
 * string that mentions one) or "refuse". The raw string must be plain ASCII `http(s)://<host>[:port][/path]`: any whitespace, control or non-ASCII character, backslash, `%`, `@`, `?` or `#` is refused before parsing (WHATWG strips tabs and newlines, turns `\` into `/`
 * and decodes `%`, which is how a second parser would see a different host). The deny list cannot see an alias: a CNAME of the pilot under `*.test.kiorly.com` is not detectable by name (policy: operators name TEST stacks exactly).
 */
export function classifyBaseUrl(base) {
  if (typeof base !== "string" || base === "") return "refuse";
  const lower = base.toLowerCase();
  const mentionsPilot = PILOT_HOSTS.some((p) => lower.includes(p));
  const refuse = () => (mentionsPilot ? "pilot" : "refuse");
  if (/[^\x21-\x7e]|[\\%@?#]/.test(base)) return refuse();
  const m = /^(https?):\/\/([^/]*)(\/.*)?$/.exec(base);
  if (!m || !/^[A-Za-z0-9.-]+(:[0-9]*)?$/.test(m[2])) return refuse();
  let u; try { u = new URL(base); } catch { return refuse(); }
  if (u.username || u.password) return refuse();
  const host = u.hostname.toLowerCase();
  // Fail closed on shapes that hide a host: empty host, trailing dot, empty label, or an IDN/punycode label (lookalike risk).
  if (!host || host.endsWith(".") || host.includes("..") || host.split(".").some((l) => l.startsWith("xn--"))) return refuse();
  // Q-787: pilot denial first, before every accept branch (loopback, operator list, `.test.` pattern).
  if (PILOT_HOSTS.some((p) => host === p || host.endsWith(`.${p}`))) return "pilot";
  // Loopback only as the literal 127.0.0.1 in the raw string (no decimal, hex or IPv6 spelling).
  if (u.protocol === "http:") return m[2].split(":")[0] === "127.0.0.1" ? "ok" : refuse();
  if (u.protocol !== "https:") return refuse();
  if (/(prod|huawei|live|pilot)/i.test(u.hostname)) return refuse();
  // W529: the separate synthetic Demo TEST stack is served from its own CloudFront name (no `.test.` label). The operator names that exact host in BO_EXTRA_TEST_HOSTS (comma list, exact match, never a pattern).
  const extra = (process.env.BO_EXTRA_TEST_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (extra.includes(host)) return "ok";
  // Q-787: the pattern is pinned to the kiorly.com TEST zone; any other `<x>.test.<domain>` host is refused (use BO_EXTRA_TEST_HOSTS with the exact host).
  return /^[a-z0-9-]+\.test\.kiorly\.com$/.test(host) ? "ok" : refuse();
}
export function isTestBaseUrl(base) { return classifyBaseUrl(base) === "ok"; }

/**
 * Q-787 review P2-1: the URL that is actually fetched is `base + suffix` (API prefix, site id, health path), so the COMPOSED URL is classified, not only the base. The suffix must be a plain path: it starts with `/` and has only
 * [A-Za-z0-9._/-], which excludes every character that can open userinfo (`@`), a port (`:`), a query, a fragment, an escape or a backslash (`BO_API_PREFIX='@clinics.test.kiorly.com/x'` would otherwise make the host the pilot). The composed string is then
 * parsed with the same parser and its hostname, port and protocol must equal the guarded base's (fail closed). Returns "ok" | "pilot" | "refuse".
 */
export function classifyComposedUrl(base, suffix) {
  const b = classifyBaseUrl(base);
  if (b !== "ok") return b;
  if (typeof suffix !== "string") return "refuse";
  const composed = base + suffix;
  const mentionsPilot = PILOT_HOSTS.some((p) => composed.toLowerCase().includes(p));
  const refuse = () => (mentionsPilot ? "pilot" : "refuse");
  if (suffix !== "" && !/^\/(?!\/)[A-Za-z0-9._\/-]*$/.test(suffix) && suffix !== "/") return refuse();
  const c = classifyBaseUrl(composed);
  if (c !== "ok") return c;
  let ub, uc; try { ub = new URL(base); uc = new URL(composed); } catch { return refuse(); }
  if (ub.protocol !== uc.protocol || ub.hostname !== uc.hostname || ub.port !== uc.port || uc.username || uc.password) return refuse();
  return "ok";
}

// CLI used by the shell guards: `node lib.mjs --classify-url <url>` prints ok|pilot|refuse (exit 0 only for ok, 3 otherwise; a missing argument is refuse).
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) && process.argv[2] === "--classify-url") {
  const c = classifyBaseUrl(process.argv[3]); console.log(c); process.exit(c === "ok" ? 0 : 3);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) && process.argv[2] === "--classify-composed") {
  const c = classifyComposedUrl(process.argv[3], process.argv[4]); console.log(c); process.exit(c === "ok" ? 0 : 3);
}

export function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
    s.on("error", reject);
  });
}
/** True when nothing accepts a connection on host:port (the Marketplace-absent condition, checked for real). */
export function refuses(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const s = net.connect({ host, port, timeout: timeoutMs });
    s.on("connect", () => { s.destroy(); resolve(false); });
    s.on("timeout", () => { s.destroy(); resolve(false); });
    s.on("error", () => resolve(true));
  });
}

export function pgClient(url) {
  const { Client } = requireApi("pg");
  return new Client({ connectionString: url });
}
export function withDb(url, name) { const u = new URL(url); u.pathname = `/${name}`; return u.toString(); }

export async function createDatabase(adminUrl, name) {
  const c = pgClient(adminUrl); await c.connect();
  try { await c.query(`CREATE DATABASE "${name}"`); } finally { await c.end(); }
}
export async function dropDatabase(adminUrl, name) {
  const c = pgClient(adminUrl); await c.connect();
  try { await c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`); } finally { await c.end(); }
}
export async function sql(url, text, params = []) {
  const c = pgClient(url); await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

function run(cmd, args, opts) {
  const r = spawnSync(cmd, args, { encoding: "utf8", ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed (${r.status}): ${(r.stderr || r.stdout || "").slice(-1500)}`);
  return r.stdout;
}
export function migrateAndSeedReference(dbUrl, reviewerPassword) {
  const env = { ...process.env, DATABASE_URL: `${dbUrl}?schema=public`, BO_REVIEWER_PASSWORD: reviewerPassword };
  run("npx", ["prisma", "migrate", "deploy"], { cwd: API_DIR, env });
  run("npx", ["tsx", "scripts/business-only-reference.ts"], { cwd: API_DIR, env });
}
export function buildApiIfMissing() {
  if (fs.existsSync(path.join(API_DIR, "dist/src/main.js"))) return false;
  run("npm", ["run", "build", "-w", "api"], { cwd: REPO, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://x@127.0.0.1:5432/x?schema=public" } });
  return true;
}

/** Start the real API; resolves when /health/live answers. The returned object stops it and keeps its log. */
export async function startApi({ dbUrl, port, env, logFile }) {
  const out = fs.openSync(logFile, "a");
  const child = spawn("node", ["dist/src/main.js"], { cwd: API_DIR, env: { ...env, PORT: String(port), API_PORT: String(port), DATABASE_URL: `${dbUrl}?schema=public` }, stdio: ["ignore", out, out] });
  let exited = null;
  child.on("exit", (c) => { exited = c; });
  const base = `http://127.0.0.1:${port}/api/v1`;
  const deadline = Date.now() + 120_000;
  for (;;) {
    if (exited !== null) throw new Error(`API exited early (${exited}); see ${logFile}`);
    try { const r = await fetch(`${base}/health/live`); if (r.status < 500) break; } catch { /* not up yet */ }
    if (Date.now() > deadline) { child.kill("SIGKILL"); throw new Error(`API did not become live; see ${logFile}`); }
    await new Promise((r) => setTimeout(r, 400));
  }
  return {
    base, pid: child.pid, port,
    stop: () => new Promise((resolve) => { if (exited !== null) return resolve(); child.once("exit", () => resolve()); child.kill("SIGTERM"); setTimeout(() => child.kill("SIGKILL"), 8000).unref(); }),
  };
}

/** Sockets held by a process: [{peer:"127.0.0.1:5671", state}] for non-listening TCP sockets. lsof is on macOS and ubuntu runners; ss is the fallback. */
export function tcpPeers(pid) {
  const l = spawnSync("lsof", ["-nP", "-a", "-p", String(pid), "-iTCP"], { encoding: "utf8" });
  if (l.error || (l.status !== 0 && l.status !== 1)) return null;
  return parseLsof(l.stdout);
}
export function parseLsof(text) {
  const peers = [];
  for (const line of text.split("\n")) {
    const m = line.match(/TCP\s+(\S+)->(\S+)\s+\((\w+)\)/);
    if (m) peers.push({ local: m[1], peer: m[2], state: m[3] });
  }
  return peers;
}
/** Egress verdict: every established/connecting peer must be on the private database port; anything else is a call to something that is not the database. */
export function egressVerdict(peers, allowedPorts, listenPort = -1) {
  if (peers === null) return { ok: null, reason: "lsof not available" };
  // Sockets accepted on the API's own listening port are its callers (the harness), not outbound calls.
  const outbound = peers.filter((p) => Number(p.local.split(":").pop()) !== listenPort);
  const bad = outbound.filter((p) => !allowedPorts.includes(Number(p.peer.split(":").pop())));
  return { ok: bad.length === 0, bad, seen: outbound.length };
}

/** Minimal HTTP client with a bearer token and a per-step record. */
export class Http {
  constructor(base) { this.base = base; this.token = null; }
  async call(method, p, body, { token = this.token, headers = {} } = {}) {
    const form = typeof FormData !== "undefined" && body instanceof FormData;
    const res = await fetch(this.base + p, {
      method,
      headers: { ...(form || body === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, json, headers: res.headers };
  }
}
export function check(cond, msg) { if (!cond) throw new Error(msg); }
export function expectStatus(r, want, what) {
  const ok = Array.isArray(want) ? want.includes(r.status) : r.status === want;
  check(ok, `${what}: expected ${want}, got ${r.status} ${JSON.stringify(r.json).slice(0, 220)}`);
  return r.json;
}

/** Step results to the pass/fail gate. NOT_LOCAL steps are declared, never silently green. */
export function gate(results, required) {
  const byId = new Map(results.map((r) => [r.id, r]));
  const failed = results.filter((r) => r.status === "FAIL").map((r) => r.id);
  const missing = required.filter((id) => byId.get(id)?.status !== "PASS");
  return { ok: failed.length === 0 && missing.length === 0, failed, missing };
}

const PG_LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

/**
 * Q-889 (review M-1): parse JOURNEY_PG_URL strictly. pg-connection-string lets query parameters override the host/port
 * (`?host=evil.invalid`, `?%68ost=...`, duplicate keys) and accepts odd raw strings, so the guard refuses:
 *  - any whitespace/control character or backslash anywhere, or leading/trailing whitespace;
 *  - any query string or fragment (`?` / `#`, including percent-encoded keys and port/host overrides);
 *  - a scheme other than postgres/postgresql, or an unparsable URL.
 * `isLocalOrCiPgUrl` additionally allows the exact CI compose service name `postgres`; `isLoopbackPgUrl` is the
 * stricter local-window variant (loopback only). Look-alike host names are not accepted (exact host match).
 */
function parsePgUrl(raw) {
  if (typeof raw !== "string" || raw.length === 0 || raw !== raw.trim()) return null;
  if (/[\s\u0000-\u001f\\]/.test(raw)) return null;
  if (raw.includes("?") || raw.includes("#")) return null;
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "postgres:" && u.protocol !== "postgresql:") return null;
  if (u.search !== "" || u.hash !== "" || u.hostname === "") return null;
  return u;
}
const pgHost = (u) => u.hostname.replace(/^\[|\]$/g, "").toLowerCase();

/** The JOURNEY_PG_URL guard for CI/local runs: postgres/postgresql on 127.0.0.1, localhost, [::1] or the CI service `postgres`. */
export function isLocalOrCiPgUrl(raw) {
  const u = parsePgUrl(raw);
  if (!u) return false;
  const host = pgHost(u);
  return PG_LOOPBACK_HOSTS.has(host) || host === "postgres";
}

/** The stricter local-window guard: loopback only (never the CI compose service name). */
export function isLoopbackPgUrl(raw) {
  const u = parsePgUrl(raw);
  return u !== null && PG_LOOPBACK_HOSTS.has(pgHost(u));
}
