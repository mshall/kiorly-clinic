/**
 * App Runner PID 1: bind PORT immediately, answer deploy health probes, then secret → migrate → Nest.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
process.stderr.write(`[boot] entrypoint pid=${process.pid}\n`);

/**
 * Boot phase seen by the health probe. `starting` (secret, migration, Nest warming up) answers 200 so a slow but
 * healthy migration is not killed; `failed` (migration gave up, or Nest kept crashing) answers 503 so App Runner
 * marks the revision unhealthy and rolls back instead of sending traffic to a container that can never serve.
 */
let bootPhase = "starting";
let bootFailure = null;
function failBoot(reason) {
  bootPhase = "failed";
  bootFailure = reason;
  process.stderr.write(`[boot] FAILED: ${reason} (health probe now answers 503)\n`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function vpceHttpsFromHost(host) {
  if (!host || typeof host !== "string") return undefined;
  let h = host.trim();
  if (/^Z[a-z0-9]+:(?=vpce-)/i.test(h)) h = h.replace(/^Z[a-z0-9]+:/i, "");
  return h ? `https://${h}` : undefined;
}

function normalizeHealthPath(url) {
  const raw = url?.split("?")[0] ?? "";
  if (raw === "/api/v1/health/live" || raw === "/api/v1/health/live/") return "/api/v1/health/live";
  if (raw === "/health/live" || raw === "/health/live/") return "/health/live";
  return raw.replace(/\/+$/, "") || "/";
}

function isLiveProbe(req) {
  const method = req.method ?? "GET";
  if (method !== "GET" && method !== "HEAD") return false;
  const probePath = normalizeHealthPath(req.url);
  if (probePath === "/api/v1/health/live" || probePath === "/health/live") return true;
  if (probePath === "/" || probePath === "/health") return true;
  return false;
}

function respondLive(res, req) {
  const failed = bootPhase === "failed";
  res.statusCode = failed ? 503 : 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(JSON.stringify(failed ? { status: "boot_failed", reason: bootFailure } : { status: "ok", phase: "starting" }));
}

function createProxy(upstreamPort) {
  return createServer((req, res) => {
    if (isLiveProbe(req)) {
      respondLive(res, req);
      return;
    }
    const upstreamReq = httpRequest(
      {
        hostname: "127.0.0.1",
        port: upstreamPort,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: `127.0.0.1:${upstreamPort}` },
      },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );
    upstreamReq.on("error", () => {
      if (res.headersSent) return;
      if (isLiveProbe(req)) {
        respondLive(res, req);
        return;
      }
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ status: "starting" }));
    });
    if (req.method === "GET" || req.method === "HEAD") upstreamReq.end();
    else req.pipe(upstreamReq);
  });
}

async function listenForever(server, port) {
  while (true) {
    try {
      await new Promise((resolve, reject) => {
        server.listen(port, "0.0.0.0", () => {
          process.stderr.write(`[boot] listening on ${port}\n`);
          resolve();
        });
        server.once("error", reject);
      });
      server.on("error", (err) => {
        console.error("[boot] server error (keeping process alive):", err?.message ?? err);
      });
      return;
    } catch (err) {
      console.error("[boot] listen failed, retrying:", err?.message ?? err);
      await sleep(2000);
    }
  }
}

function runChild(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env: process.env,
      cwd: __dirname,
    });
    child.on("error", (err) => {
      console.error("[boot] spawn error:", command, err?.message ?? err);
      resolve(127);
    });
    child.on("close", (code) => resolve(code ?? 1));
  });
}

/** Nest CLI emits `dist/src/main.js` (not `dist/main.js`). */
function resolveNestMainJs(apiRoot) {
  const candidates = [
    path.join(apiRoot, "dist", "src", "main.js"),
    path.join(apiRoot, "dist", "main.js"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

/** Prisma applies a migration without a transaction and a failed one blocks every retry (P3009), so retries are bounded. */
async function runMigrate() {
  const maxAttempts = Math.max(1, Number(process.env.PRISMA_MIGRATE_MAX_ATTEMPTS ?? "3") || 3);
  const baseDelayMs = Math.max(0, Number(process.env.PRISMA_MIGRATE_RETRY_DELAY_MS ?? "5000"));
  let attempt = 0;
  while (attempt < maxAttempts) {
    attempt++;
    console.error(`[boot] prisma migrate deploy (attempt ${attempt}/${maxAttempts}) …`);
    const exit = await runChild("npx", ["prisma", "migrate", "deploy"]);
    if (exit === 0) {
      console.error("[boot] prisma migrate deploy completed OK");
      return true;
    }
    console.error("[boot] migrate failed with status", exit);
    if (attempt < maxAttempts) await sleep(Math.min(30_000, baseDelayMs * attempt));
  }
  failBoot(`prisma migrate deploy failed ${maxAttempts} times; resolve the failed migration before redeploying`);
  return false;
}

async function loadDbSecretFromArn(dbSecretArn) {
  const { createSecretFetcher, databaseUrlFromSecretJson } = await import("./boot-db-secret.mjs");
  let attempt = 0;
  let fetchSecret;
  while (true) {
    attempt++;
    try {
      fetchSecret ??= createSecretFetcher(process.env);
      const built = databaseUrlFromSecretJson(await fetchSecret(dbSecretArn));
      process.env.DATABASE_URL = built.url;
      console.error("[boot] DATABASE_URL built (host/port/db):", built.host, String(built.port), built.dbname);
      return;
    } catch (e) {
      console.error(`[boot] DB secret fetch attempt ${attempt} failed:`, e?.message ?? e);
      fetchSecret = undefined;
      await sleep(Math.min(30_000, 750 * 2 ** Math.min(attempt - 1, 6)));
    }
  }
}

async function bootWorker(internalPort) {
  const kmsEp = vpceHttpsFromHost(process.env.KMS_VPCE_HOST);
  const stsEp = vpceHttpsFromHost(process.env.STS_VPCE_HOST);
  const smEp = vpceHttpsFromHost(process.env.SECRETS_MANAGER_VPCE_HOST);
  if (smEp) process.env.AWS_ENDPOINT_URL_SECRETS_MANAGER = smEp;
  if (kmsEp) process.env.AWS_ENDPOINT_URL_KMS = kmsEp;
  if (stsEp) process.env.AWS_ENDPOINT_URL_STS = stsEp;

  const dbSecretArn = (process.env.DB_SECRET_ARN ?? process.env.DB_SECRET_REF ?? "").trim() || undefined; // none: DATABASE_URL was injected by the runtime
  if (dbSecretArn) await loadDbSecretFromArn(dbSecretArn);
  if (process.env.PRISMA_MIGRATE_ON_BOOT === "true") {
    const migrated = await runMigrate();
    if (!migrated) return; // never start Nest on a database the migrations could not bring up to date
  }

  const mainJs = resolveNestMainJs(__dirname);
  const nestEnv = { ...process.env, PORT: String(internalPort), LISTEN_HOST: "127.0.0.1" };
  // Opt-in database TLS verification (DB_SSL_VERIFY=true): the app (node-postgres) verifies the server certificate chain and host name
  // against the bundled RDS CA bundle. Off by default so a deploy never changes the live connection by itself. `prisma migrate deploy`
  // above keeps the encrypted-but-unverified URL: the Prisma CLI did not enforce a CA in a local test (see Phase 0 checkpoint, Update 9).
  if (process.env.DB_SSL_VERIFY === "true" && process.env.DATABASE_URL) {
    const ca = process.env.DB_SSL_CA ?? path.join(__dirname, "certs", "rds-global-bundle.pem");
    if (!existsSync(ca)) {
      failBoot(`DB_SSL_VERIFY=true but the CA bundle is missing at ${ca}`);
      return;
    }
    const u = new URL(process.env.DATABASE_URL);
    u.searchParams.set("sslmode", "verify-full");
    u.searchParams.set("sslrootcert", ca);
    nestEnv.DATABASE_URL = u.toString();
    console.error("[boot] database TLS verification ON (verify-full) using", ca);
  }
  let nestRestarts = 0;

  function spawnNest() {
    console.error("[boot] spawning Nest", mainJs, "PORT=", internalPort);
    const child = spawn(process.execPath, [mainJs], { stdio: "inherit", env: nestEnv });
    child.on("exit", (code, signal) => {
      if (code === 0 && !signal) return;
      nestRestarts++;
      console.error("[boot] Nest exited code=", code, "signal=", signal, "restart=", nestRestarts);
      if (nestRestarts <= 5) setTimeout(spawnNest, 2000);
      else failBoot("Nest exited repeatedly and was not restarted");
    });
  }

  spawnNest();
}

async function main() {
  const publicPort = Number(process.env.PORT ?? "3000");
  const internalPort = Number(process.env.NEST_INTERNAL_PORT ?? "3001");
  const proxy = createProxy(internalPort);
  await listenForever(proxy, publicPort);
  bootWorker(internalPort).catch((err) => {
    console.error("[boot] worker error (proxy stays on PORT):", err?.message ?? err);
  });
}

main().catch((err) => {
  console.error("[boot] entrypoint error:", err?.message ?? err);
});