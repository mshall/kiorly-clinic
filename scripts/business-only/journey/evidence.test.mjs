// Unit tests of the evidence collector (W264): redaction, request recording, resume, tsv import, verdict. No network, no database.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { Evidence, redactRoute, redactText, recordingHttp } from "./evidence.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ev-test-"));
const CLI = path.join(path.dirname(new URL(import.meta.url).pathname), "evidence.mjs");

test("routes lose ids and query values", () => {
  assert.equal(redactRoute("/appointments/3f2b8c1e-1a2b-4c3d-8e9f-0123456789ab/status"), "/appointments/:id/status");
  assert.equal(redactRoute("/patients?search=Sara&limit=1"), "/patients?search=…&limit=…");
  assert.equal(redactRoute("/encounters/ckzm1234567890abcdefghij/finalize"), "/encounters/:id/finalize");
  assert.equal(redactRoute("/health/ready"), "/health/ready");
});

test("free text never carries a token, e-mail, phone, password or long hex", () => {
  const dirty = "login a.b@example.com with password=hunter2 Bearer abcdefghijklmnop jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcd phone +201012345678 key 0123456789abcdef0123456789abcdef";
  const clean = redactText(dirty);
  for (const leak of ["a.b@example.com", "hunter2", "abcdefghijklmnop", "eyJhbGci", "+201012345678", "0123456789abcdef0123456789abcdef"]) assert.ok(!clean.includes(leak), `leaked ${leak}: ${clean}`);
});

test("steps record status, detail and request statuses; the file is valid JSON after every step", () => {
  const dir = tmp(), ev = new Evidence({ dir, runId: "t1", environment: "LOCAL_PRIVATE", meta: { commit: "abc" } });
  ev.begin("S02", "login"); ev.req("POST", "/auth/login", 200, 12.4); ev.req("GET", "/clinics", 401, 3); ev.end("PASS", "ok for owner@example.com");
  const onDisk = JSON.parse(fs.readFileSync(ev.file, "utf8"));
  assert.equal(onDisk.steps[0].requests.length, 2);
  assert.deepEqual(onDisk.steps[0].requests.map((r) => r.status), [200, 401]);
  assert.ok(!onDisk.steps[0].detail.includes("owner@example.com"));
  assert.match(fs.readFileSync(ev.tsv, "utf8"), /S02\tPASS\t2\t200,401/);
  assert.ok(!JSON.stringify(onDisk).includes("hunter2"));
});

test("a second Evidence on the same file resumes it (one evidence file per window)", () => {
  const dir = tmp(), a = new Evidence({ dir, runId: "t2", environment: "TEST" });
  a.skip("S0", "PASS", "held");
  const b = new Evidence({ file: a.file, runId: "", dir: "" });
  b.skip("S01", "PASS", "ready");
  assert.deepEqual(JSON.parse(fs.readFileSync(a.file, "utf8")).steps.map((s) => s.id), ["S0", "S01"]);
});

test("importTsv folds the bash driver's rows and request statuses in order", () => {
  const dir = tmp(), ev = new Evidence({ dir, runId: "t3", environment: "TEST" });
  const j = path.join(dir, "j.tsv"), r = path.join(dir, "r.tsv");
  fs.writeFileSync(j, "S10\tPASS\tpublished 200\nS11\tBLOCKED\tno credential\n");
  fs.writeFileSync(r, "S10\tPOST\t/api/v1/x/:id/publication\t200\t30\nS10\tGET\t/\t200\t12\n");
  ev.importTsv(j, r);
  const d = JSON.parse(fs.readFileSync(ev.file, "utf8"));
  assert.equal(d.steps[0].requests.length, 2); assert.equal(d.steps[1].status, "BLOCKED"); assert.equal(d.steps[1].requests.length, 0);
});

test("finalize: FAIL beats everything, non-green steps are listed and never become PASS", () => {
  const dir = tmp(), ev = new Evidence({ dir, runId: "t4", environment: "TEST" });
  ev.skip("S1", "PASS", "x"); ev.skip("S11", "BLOCKED", "no credential");
  const ok = spawnSync("node", [CLI, "finalize", "--file", ev.file], { encoding: "utf8" });
  assert.equal(ok.status, 0); assert.match(ok.stdout, /PASS_WITH_NON_GREEN_STEPS/); assert.match(ok.stdout, /S11=BLOCKED/);
  ev.skip("S2", "FAIL", "boom");
  const bad = spawnSync("node", [CLI, "finalize", "--file", ev.file], { encoding: "utf8" });
  assert.equal(bad.status, 1); assert.match(bad.stdout, /"verdict":"FAIL"/);
});

test("recordingHttp records method, redacted route and status; never the body or the token", async () => {
  const dir = tmp(), ev = new Evidence({ dir, runId: "t5", environment: "LOCAL_PRIVATE" });
  class Fake { constructor(b) { this.base = b; this.token = "secret-token-value"; } async call(m, p) { return { status: p.startsWith("/boom") ? 500 : 204, json: { token: "secret-token-value" }, headers: new Headers() }; } }
  const h = recordingHttp(Fake, "http://x", ev);
  ev.begin("S1");
  await h.call("POST", "/patients/3f2b8c1e-1a2b-4c3d-8e9f-0123456789ab", { password: "pw-in-body" });
  await h.call("GET", "/boom");
  ev.end("PASS");
  const text = fs.readFileSync(ev.file, "utf8");
  assert.ok(!text.includes("secret-token-value") && !text.includes("pw-in-body"));
  assert.deepEqual(JSON.parse(text).steps[0].requests.map((r) => `${r.method} ${r.route} ${r.status}`), ["POST /patients/:id 204", "GET /boom 500"]);
});
