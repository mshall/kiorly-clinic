import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const D = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(D, "s11-direct.mjs");
const EVJ = join(D, "evidence.mjs");
const FLAG_KEY = "clinic.direct_site_api_v1";

const req = createRequire(join(D, "../../..", "apps/api/package.json"));
assert.ok(req.resolve("@kiorly/contracts"), "@kiorly/contracts must resolve (npm ci or node_modules present)");

function startStub() {
  let gateOff = true;
  let cancelFail = false;
  const seen = [];
  const srv = createServer((rq, rs) => {
    const url = new URL(rq.url, "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean);
    const send = (code, body) => { rs.statusCode = code; rs.setHeader("content-type", "application/json"); rs.setHeader("connection", "close"); rs.end(JSON.stringify(body)); };
    let raw = "";
    rq.on("data", (c) => { raw += c; });
    rq.on("end", () => {
      const method = rq.method;
      const idem = rq.headers["idempotency-key"] || "";
      const ci = parts.indexOf("clinics");
      const clinic = ci >= 0 ? parts[ci + 1] : "";
      const bi = parts.indexOf("bookings");
      const last = parts[parts.length - 1];
      seen.push(`${method} ${url.pathname}`);
      if (method === "GET" && clinic && last === "slots") {
        if (clinic === "clinic-a1" && gateOff) return send(403, { code: "FEATURE_DISABLED", key: FLAG_KEY, scope: "global" });
        if (clinic === "clinic-b1") return send(403, { code: "FEATURE_DISABLED", key: FLAG_KEY, scope: "org" });
        if (clinic === "clinic-a1") return send(200, { channel: "DIRECT", slots: [{ startsAt: "2027-06-02T10:00:00.000Z", endsAt: "2027-06-02T10:30:00.000Z" }] });
        return send(403, { code: "FEATURE_DISABLED", key: FLAG_KEY, scope: "org" });
      }
      if (method === "POST" && last === "holds") return send(201, { id: "hold-synth-1", externalRef: idem });
      if (method === "POST" && bi >= 0 && last === "bookings") return send(201, { appointmentId: "appt-synth-1", bookingSource: "CLINIC_LINK", externalReference: idem });
      if (method === "GET" && bi >= 0) return send(200, { appointmentId: "appt-synth-1", bookingSource: "CLINIC_LINK" });
      if (method === "POST" && bi >= 0 && last === "cancel") {
        if (cancelFail) return send(500, { code: "CANCEL_FAIL" });
        return send(200, { ok: true });
      }
      return send(404, { code: "NOT_FOUND" });
    });
  });
  return new Promise((resolve) => {
    srv.listen(0, "127.0.0.1", () => {
      const port = srv.address().port;
      resolve({
        url: `http://127.0.0.1:${port}/api/v1`,
        setGate: (off) => { gateOff = off; },
        setCancelFail: (v) => { cancelFail = v; },
        seen,
        close: () => new Promise((r) => srv.close(r)),
      });
    });
  });
}

function runHelper({ phase = "booking", outDir, baseUrl, cancelFail = false, omitPhone = false }) {
  mkdirSync(outDir, { recursive: true });
  const env = {
    ...process.env,
    CI: "",
    FI_GUARDED: "1",
    FI_OUT: outDir,
    FI_RUN_ID: "run-s11-test",
    BO_DIRECT_BASE_URL: baseUrl,
    BO_DIRECT_CLIENT_KEY: "ic_dsite_synthetic_s11_test",
    BO_DIRECT_CLIENT_SECRET: "synthetic-test-only-not-a-real-secret",
    BO_DIRECT_CLINIC_A: "clinic-a1",
    BO_DIRECT_CLINICIAN_A: "doc-a1",
    BO_DIRECT_TYPE_A: "type-a1",
    BO_DIRECT_CLINIC_B: "clinic-b1",
    BO_DIRECT_PATIENT_PHONE: omitPhone ? "" : "+10000000000",
    BO_DIRECT_PHASE: phase,
    ...(cancelFail ? { STUB_CANCEL_FAIL: "1" } : {}),
  };
  return new Promise((resolve, reject) => {
    const ch = spawn(process.execPath, [SCRIPT], { env });
    let stdout = "", stderr = "";
    const timer = setTimeout(() => { ch.kill("SIGKILL"); reject(new Error("child timed out after 20s: " + stdout + stderr)); }, 20_000);
    ch.stdout.on("data", (d) => { stdout += d; });
    ch.stderr.on("data", (d) => { stderr += d; });
    ch.on("close", (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
    ch.on("error", (e) => { clearTimeout(timer); reject(e); });
  });
}

function foldRowsLikeShell(stdout, outDir) {
  for (const line of stdout.split("\n")) {
    const parts = line.split("\t");
    if (parts[0] !== "ROW" || parts.length < 4) continue;
    const id = parts[1], st = parts[2], detail = parts.slice(3).join(" ");
    appendFileSync(join(outDir, "journey.tsv"), `${id}\t${st}\t${detail}\n`);
  }
}

function parseRows(stdout) {
  return stdout.split("\n").filter((l) => l.startsWith("ROW\t")).map((l) => {
    const [, id, status] = l.split("\t");
    return { id, status };
  });
}

let stub;
let rootDir;
test.before(async () => {
  stub = await startStub();
  rootDir = mkdtempSync(join(tmpdir(), "s11-direct-test-"));
});
test.after(async () => {
  await stub.close();
  rmSync(rootDir, { recursive: true, force: true });
});

test("phase n0 records S11-N0 PASS and NO S11 PASS, and its direct exit code is non-zero (gate evidence needs S11 PASS row)", async () => {
  const dir = mkdtempSync(join(rootDir, "n0only-"));
  stub.setGate(true);
  const r = await runHelper({ phase: "n0", outDir: dir, baseUrl: stub.url });
  const rows = parseRows(r.stdout);
  assert.ok(rows.some((x) => x.id === "S11-N0" && x.status === "PASS"), r.stdout);
  assert.ok(!rows.some((x) => x.id === "S11" && x.status === "PASS"), r.stdout);
  assert.notEqual(r.code, 0, "n0-only phase must not exit 0 without an S11 PASS row");
});

test("direct helper exits non-zero on BLOCKED (missing inputs) and on FAIL (booking without N0 recorded)", async () => {
  const dir1 = mkdtempSync(join(rootDir, "blk-"));
  stub.setGate(true);
  const b = await runHelper({ phase: "booking", outDir: dir1, baseUrl: stub.url, omitPhone: true });
  assert.ok(parseRows(b.stdout).some((x) => x.id === "S11" && x.status === "BLOCKED"), b.stdout);
  assert.notEqual(b.code, 0, "BLOCKED row must not exit 0 when run directly");

  const dir2 = mkdtempSync(join(rootDir, "nofail0-"));
  const f = await runHelper({ phase: "booking", outDir: dir2, baseUrl: stub.url });
  assert.ok(parseRows(f.stdout).some((x) => x.id === "S11" && x.status === "FAIL"), f.stdout);
  assert.notEqual(f.code, 0, "S11 FAIL row must not exit 0 when run directly");
});

test("happy N0 -> booking sequence in same run dir exits 0 with S11 PASS and S11c PASS; cancel failure exits non-zero", async () => {
  const dir = mkdtempSync(join(rootDir, "happy-"));
  stub.setGate(true);
  const n0 = await runHelper({ phase: "n0", outDir: dir, baseUrl: stub.url });
  foldRowsLikeShell(n0.stdout, dir);
  stub.setGate(false);
  const bk = await runHelper({ phase: "booking", outDir: dir, baseUrl: stub.url });
  assert.equal(bk.code, 0, `expected 0: ${bk.stdout} ${bk.stderr}`);
  assert.ok(parseRows(bk.stdout).some((x) => x.id === "S11" && x.status === "PASS"));
  assert.ok(parseRows(bk.stdout).some((x) => x.id === "S11c" && x.status === "PASS"));

  const dir2 = mkdtempSync(join(rootDir, "cancelfail-"));
  stub.setGate(true);
  const n0b = await runHelper({ phase: "n0", outDir: dir2, baseUrl: stub.url });
  foldRowsLikeShell(n0b.stdout, dir2);
  stub.setGate(false);
  stub.setCancelFail(true);
  const bk2 = await runHelper({ phase: "booking", outDir: dir2, baseUrl: stub.url, cancelFail: true });
  stub.setCancelFail(false);
  assert.ok(parseRows(bk2.stdout).some((x) => x.id === "S11c" && x.status === "FAIL"));
  assert.notEqual(bk2.code, 0, "S11c cancel FAIL must not exit 0 when run directly");
});

test("journey.tsv rename by test-window.sh aws_phase (real import-tsv + mv to journey.1.tsv) does not lose N0 PASS", async () => {
  const dir = mkdtempSync(join(rootDir, "rot1-"));
  stub.setGate(true);
  const n0 = await runHelper({ phase: "n0", outDir: dir, baseUrl: stub.url });
  foldRowsLikeShell(n0.stdout, dir);
  // Exact aws_phase sequence in test-window.sh: evidence.mjs import-tsv, then mv journey.tsv and requests.tsv to .<NIMP>.tsv
  const evInit = spawnSync(process.execPath, [EVJ, "init", "--dir", dir, "--run-id", "run-s11-test", "--environment", "LOCAL_PRIVATE", "--meta", "{}"], { encoding: "utf8" });
  assert.equal(evInit.status, 0, evInit.stderr);
  const evFile = evInit.stdout.trim();
  const imp = spawnSync(process.execPath, [EVJ, "import-tsv", "--file", evFile, "--journey", join(dir, "journey.tsv"), "--requests", join(dir, "requests.tsv")], { encoding: "utf8" });
  assert.equal(imp.status, 0, imp.stderr);
  renameSync(join(dir, "journey.tsv"), join(dir, "journey.1.tsv"));
  renameSync(join(dir, "requests.tsv"), join(dir, "requests.1.tsv"));
  assert.equal(existsSync(join(dir, "journey.tsv")), false);

  stub.setGate(false);
  const bk = await runHelper({ phase: "booking", outDir: dir, baseUrl: stub.url });
  assert.ok(parseRows(bk.stdout).some((x) => x.id === "S11" && x.status === "PASS"), `S11 must PASS after rotation: ${bk.stdout}`);
  assert.equal(bk.code, 0, bk.stderr);
});

test("multiple rotations journey.1.tsv and journey.2.tsv are searched; current journey.tsv rows never break", async () => {
  const dir = mkdtempSync(join(rootDir, "rot2-"));
  writeFileSync(join(dir, "journey.1.tsv"), "S10\tPASS\tpublished\n");
  writeFileSync(join(dir, "journey.2.tsv"), `S11-N0\tPASS\tbefore the gate\n`);
  writeFileSync(join(dir, "journey.tsv"), "S01\tPASS\tclinic\n");
  stub.setGate(false);
  const bk = await runHelper({ phase: "booking", outDir: dir, baseUrl: stub.url });
  assert.ok(parseRows(bk.stdout).some((x) => x.id === "S11" && x.status === "PASS"), bk.stdout);
  assert.equal(bk.code, 0, bk.stderr);
});

test("N0 lookup stays scoped to this run dir and ignores spoofed names, malformed lines and symlinks/directories", async () => {
  const otherDir = mkdtempSync(join(rootDir, "other-run-"));
  writeFileSync(join(otherDir, "journey.tsv"), "S11-N0\tPASS\tother run\n");
  const spoofDir = mkdtempSync(join(rootDir, "spoof-"));
  writeFileSync(join(spoofDir, "journey.old.tsv"), "S11-N0\tPASS\told name\n");
  writeFileSync(join(spoofDir, "journey.9.tsv.bak"), "S11-N0\tPASS\tbak\n");
  writeFileSync(join(spoofDir, "journey.tsv"), "XS11-N0\tPASS\tprefix spoof\nS11-N0\tPASS\n");
  mkdirSync(join(spoofDir, "journey.3.tsv"));
  writeFileSync(join(spoofDir, "journey.4.tsv"), "S11-N0\tFAIL\tgate open\n");
  symlinkSync(join(otherDir, "journey.tsv"), join(spoofDir, "journey.5.tsv"));
  stub.setGate(false);
  const bk = await runHelper({ phase: "booking", outDir: spoofDir, baseUrl: stub.url });
  assert.ok(parseRows(bk.stdout).some((x) => x.id === "S11" && x.status === "FAIL"), bk.stdout);
  assert.notEqual(bk.code, 0);
});
