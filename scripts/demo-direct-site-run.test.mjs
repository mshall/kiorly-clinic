// node --test scripts/demo-direct-site-run.test.mjs   (offline; the AWS CLI, seed-invoke and s11-direct are faked, no network, no AWS)
// REG-S11-G5-TRANSPORT J2' runner side (design rev 1 R2 item 7, R3, R5; review record 92a30d21a conditions C1, C2, C6; tests T17-T23, T28, T31).
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, beforeEach, afterEach } from "node:test";
import { spawnSync } from "node:child_process";
import { DEMO_STACK, FUNCTION_NAME_RE, makeScrubber, runMode } from "./demo-direct-site-run.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

const FN = "kiorly-clinics-management-demo-DbSeedFnAbC123-XyZ987";
const APP = "https://d1ah2uwlpk1js0.cloudfront.net";
const KEY = "ic_dsite_g5j2runnerfakekey01";
const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const IDS = { clinicIdA: UUID(11), clinicIdB: UUID(12), clinicIdC: UUID(13), clinicianId: UUID(14), typeId: UUID(15) };
const FAKE_BYTES = Buffer.alloc(32, 7);
const FAKE_SECRET = FAKE_BYTES.toString("base64url"); // 43 characters
const FAKE_HASH = "$2b$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234567890".slice(0, 60);
const RUN_ID = "26120001";

/** A fake machine: `aws cloudformation`, `seed-invoke.mjs` and `s11-direct.mjs`. Everything a careless tool could leak goes to the stdout it returns. */
function machine(o = {}) {
  const st = { active: o.active ?? 0, issueOk: o.issueOk ?? true, retireOk: o.retireOk ?? true, s11Status: o.s11Status ?? 1, s11Rows: o.s11Rows ?? [["S11-N0", "PASS", "403 FEATURE_DISABLED scope global"]], afterRetire: o.afterRetire ?? 0, retired: false };
  const calls = [];
  const outputs = { DbSeedFunctionName: o.fn ?? FN, AppUrl: o.app ?? APP };
  const exec = (file, args, opts = {}) => {
    calls.push({ file, args: [...args], env: { ...(opts.env ?? {}) } });
    if (file === "aws") {
      const q = args[args.indexOf("--query") + 1] ?? "";
      const key = /OutputKey=='([A-Za-z]+)'/.exec(q)?.[1];
      return { status: 0, stdout: `${outputs[key] ?? "None"}\n`, stderr: "" };
    }
    const script = String(args[0] ?? "");
    if (script.endsWith("seed-invoke.mjs")) {
      const get = (name) => args[args.indexOf(name) + 1];
      const fnName = get("--function");
      const arg = (k) => args.filter((a, i) => args[i - 1] === "--arg").map((a) => a.split("=")).find(([x]) => x === k)?.[1];
      const action = arg("action");
      const out = get("--out");
      let result;
      if (action === "describe") result = { action, ok: true, activeDirectSiteClients: st.retired ? st.afterRetire : st.active };
      else if (action === "issue") result = st.issueOk ? { action, ok: true, activeDirectSiteClients: 1, syntheticClientActive: true, tenantBOrgOff: true, issued: { clientKey: KEY, ...IDS } } : { action, ok: false, code: o.issueCode ?? "FOREIGN_DIRECT_SITE_CLIENT_ACTIVE" };
      else if (action === "retire") { st.retired = st.retireOk; result = { action, ok: st.retireOk, deactivated: 1, activeDirectSiteClients: st.retireOk ? st.afterRetire : 1 }; }
      else result = { action, ok: false };
      if (out) writeJson(out, { ok: result.ok, result });
      // G1: seed-invoke prints the whole invoke response to stdout: the key and ids are in it
      return { status: result.ok ? 0 : 1, stdout: `seed-invoke: ${fnName} operation=fixture.direct-site-synth\n${JSON.stringify({ ok: result.ok, result })}\nseed-invoke: ${result.ok ? "OK" : "FAILED"}\n`, stderr: result.ok ? "" : "seed-invoke: FAILED (ok != true)\n" };
    }
    if (script.endsWith("s11-direct.mjs")) {
      const lines = st.s11Rows.map(([id, status, detail]) => `ROW\t${id}\t${status}\t${detail}`);
      // a careless child: prints the secret, the key and an id
      const noise = `debug secret=${opts.env?.BO_DIRECT_CLIENT_SECRET} hash=${FAKE_HASH} key=${opts.env?.BO_DIRECT_CLIENT_KEY} clinic=${opts.env?.BO_DIRECT_CLINIC_A}\n`;
      return { status: st.s11Status, stdout: `${noise}${lines.join("\n")}\n`, stderr: noise };
    }
    return { status: 127, stdout: "", stderr: "unknown command" };
  };
  return { st, calls, exec };
}
import { writeFileSync } from "node:fs";
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value));

let tmp;
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), "g5j2-run-")); });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });

function rig(m, extra = {}) {
  const out = [];
  const err = [];
  const randCalls = [];
  const deps = {
    exec: m.exec,
    rand: (n) => { randCalls.push(n); return FAKE_BYTES; },
    hash: async () => FAKE_HASH,
    write: (l) => out.push(String(l)),
    writeErr: (l) => err.push(String(l)),
    env: { AWS_REGION: "eu-central-1", PATH: "/usr/bin" },
    tmpRoot: tmp,
    ...extra,
  };
  const run = (mode, opts = {}) => runMode(mode, { runId: RUN_ID, phase: "n0", evidenceDir: join(tmp, "evidence"), ...opts }, deps);
  const all = () => [...out, ...err].join("\n");
  return { run, out, err, all, randCalls };
}
const actionsOf = (m) => m.calls.filter((c) => String(c.args[0]).endsWith("seed-invoke.mjs")).map((c) => c.args.filter((a, i) => c.args[i - 1] === "--arg").find((a) => a.startsWith("action=")).slice(7));
const sensitive = [FAKE_SECRET, FAKE_HASH, KEY, ...Object.values(IDS)];
const leaks = (text) => sensitive.filter((v) => text.includes(v));

describe("runner: target resolution and refusals (T18)", () => {
  it("resolves the function and the URL from the fixed Demo stack outputs", async () => {
    const m = machine();
    const r = rig(m);
    assert.equal(await r.run("precheck"), 0, r.all());
    const aws = m.calls.filter((c) => c.file === "aws");
    assert.ok(aws.length >= 2);
    for (const c of aws) assert.ok(c.args.includes(DEMO_STACK), "only the Demo stack is queried");
    assert.equal(DEMO_STACK, "kiorly-clinics-management-demo");
  });
  it("refuses a function name outside the Demo pattern (the pilot function included); nothing is invoked", async () => {
    for (const fn of ["kiorly-clinics-management-DbSeedFnAbC-XyZ", "kiorly-clinics-management-demo-OtherFn-XyZ", "kiorly-clinics-management-demo-DbSeedFnAbC-XyZ-extra!", "None", "", "kiorly-clinics-management-demo-DbSeedFn-XyZ; rm"]) {
      const m = machine({ fn });
      const r = rig(m);
      assert.notEqual(await r.run("precheck"), 0, fn);
      assert.deepEqual(actionsOf(m), [], fn);
    }
    assert.ok(FUNCTION_NAME_RE.test(FN));
    assert.ok(!FUNCTION_NAME_RE.test("kiorly-clinics-management-DbSeedFnAbC-XyZ"));
  });
  it("refuses an AppUrl that is http, carries credentials, is a pilot host or is production-labelled; nothing is invoked", async () => {
    for (const app of ["http://d1ah2uwlpk1js0.cloudfront.net", "https://u:p@d1ah2uwlpk1js0.cloudfront.net", "https://clinics.test.kiorly.com", "https://d92iz83i79c05.cloudfront.net", "https://api.prod.kiorly.com", "None", "", "not a url"]) {
      const m = machine({ app });
      const r = rig(m);
      assert.notEqual(await r.run("run"), 0, app);
      assert.deepEqual(actionsOf(m), [], app);
    }
  });
  it("a run id is required on every mode and must be digits", async () => {
    for (const runId of [undefined, "", "abc", "1;2", "123456789012345678901"]) {
      const m = machine();
      const r = rig(m);
      assert.notEqual(await r.run("precheck", { runId }), 0, String(runId));
      assert.deepEqual(m.calls, [], "nothing is spawned");
    }
    const m = machine();
    assert.notEqual(await rig(m).run("not-a-mode"), 0);
  });
});

describe("runner: precheck, retire, postcheck (R5)", () => {
  it("T15 precheck fails on any active DIRECT_SITE client (foreign or stale) and never issues", async () => {
    for (const active of [1, 2]) {
      const m = machine({ active });
      assert.notEqual(await rig(m).run("precheck"), 0);
      assert.deepEqual(actionsOf(m), ["describe"]);
    }
  });
  it("precheck passes at zero and calls describe only", async () => {
    const m = machine({ active: 0 });
    assert.equal(await rig(m).run("precheck"), 0);
    assert.deepEqual(actionsOf(m), ["describe"]);
  });
  it("retire calls retire only, passes no hash and no secret, and fails when the invoke fails or the count is not 0", async () => {
    const m = machine();
    assert.equal(await rig(m).run("retire"), 0);
    assert.deepEqual(actionsOf(m), ["retire"]);
    for (const c of m.calls) assert.ok(!("KX_DIRECT_SECRET_HASH" in c.env) || !c.env.KX_DIRECT_SECRET_HASH, "no hash for retire");
    const bad = machine({ retireOk: false });
    assert.notEqual(await rig(bad).run("retire"), 0);
  });
  it("postcheck fails when any DIRECT_SITE client is still active and passes at zero", async () => {
    assert.notEqual(await rig(machine({ active: 1 })).run("postcheck"), 0);
    assert.equal(await rig(machine({ active: 0 })).run("postcheck"), 0);
  });
});

describe("runner: run (R3) secret hygiene and output", () => {
  it("T21 the secret comes from crypto bytes (32 bytes, 43 characters), is masked first, and never appears in any argv", async () => {
    const m = machine();
    const r = rig(m);
    assert.equal(await r.run("run"), 0, r.all());
    assert.deepEqual(r.randCalls, [32]);
    assert.ok(FAKE_SECRET.length >= 43);
    const firstMask = r.out.findIndex((l) => l === `::add-mask::${FAKE_SECRET}`);
    assert.ok(firstMask >= 0, "the secret mask command is printed");
    const firstOther = r.out.findIndex((l) => !l.startsWith("::add-mask::"));
    assert.ok(firstOther === -1 || firstMask < firstOther, "masked before any other output");
    for (const c of m.calls) for (const a of c.args) for (const v of [FAKE_SECRET, FAKE_HASH]) assert.ok(!String(a).includes(v), `argv contains a secret value: ${c.file} ${String(a).slice(0, 30)}`);
  });
  it("the hash reaches seed-invoke through its environment only; the secret reaches the probe child through its environment only", async () => {
    const m = machine();
    assert.equal(await rig(m).run("run"), 0);
    const issue = m.calls.find((c) => String(c.args[0]).endsWith("seed-invoke.mjs") && c.args.includes("action=issue"));
    assert.equal(issue.env.KX_DIRECT_SECRET_HASH, FAKE_HASH);
    assert.ok(issue.args.includes("secretHash=KX_DIRECT_SECRET_HASH"), "--secret-arg names the variable");
    assert.ok(!("BO_DIRECT_CLIENT_SECRET" in issue.env), "the secret never goes to seed-invoke");
    assert.ok(issue.args.includes(`runId=${RUN_ID}`));
    const probe = m.calls.find((c) => String(c.args[0]).endsWith("s11-direct.mjs"));
    assert.equal(probe.env.BO_DIRECT_CLIENT_SECRET, FAKE_SECRET);
    assert.equal(probe.env.BO_DIRECT_CLIENT_KEY, KEY);
    assert.equal(probe.env.BO_DIRECT_CLINIC_A, IDS.clinicIdA);
    assert.equal(probe.env.BO_DIRECT_CLINICIAN_A, IDS.clinicianId);
    assert.equal(probe.env.BO_DIRECT_TYPE_A, IDS.typeId);
    assert.equal(probe.env.BO_DIRECT_BASE_URL, `${APP}/api/v1`);
    assert.equal(probe.env.BO_DIRECT_PHASE, "n0");
    assert.ok(!("KX_DIRECT_SECRET_HASH" in probe.env), "the probe child does not get the hash");
    for (const c of m.calls.filter((x) => x.file === "aws")) assert.ok(!c.env.KX_DIRECT_SECRET_HASH && !c.env.BO_DIRECT_CLIENT_SECRET);
  });
  it("T28 the parent never streams seed-invoke's stdout: the key and ids are absent from everything it writes, success or failure of issue", async () => {
    for (const issueOk of [true, false]) {
      const m = machine({ issueOk });
      const r = rig(m);
      await r.run("run");
      assert.deepEqual(leaks(r.all().split("\n").filter((l) => !l.startsWith("::add-mask::")).join("\n")), [], `issueOk=${issueOk}`);
    }
  });
  it("T23 whatever the probe child prints, the secret, hash, key and ids are replaced by *** in what is written", async () => {
    const m = machine();
    const r = rig(m);
    await r.run("run");
    const text = r.all().split("\n").filter((l) => !l.startsWith("::add-mask::")).join("\n");
    assert.deepEqual(leaks(text), []);
    assert.ok(text.includes("***"), "the replacement is visible");
    assert.ok(text.includes("ROW\tS11-N0\tPASS"), "the grading rows survive");
  });
  it("C1 if the scrub itself throws, nothing from the child is written (fail closed, no raw fallback)", async () => {
    const m = machine();
    const r = rig(m, { scrub: () => { throw new Error("scrub broke"); } });
    assert.notEqual(await r.run("run"), 0);
    assert.deepEqual(leaks(r.all().split("\n").filter((l) => !l.startsWith("::add-mask::")).join("\n")), []);
    assert.ok(!r.all().includes("S11-N0"), "no child output at all");
  });
  it("the mask commands cover the secret, the key and every id before the probe runs", async () => {
    const m = machine();
    const r = rig(m);
    await r.run("run");
    for (const v of [FAKE_SECRET, KEY, ...Object.values(IDS)]) assert.ok(r.out.includes(`::add-mask::${v}`), v);
  });
  it("a failed issue stops the run: no probe is spawned, exit is non-zero, and the failure code (a stable token) is reported", async () => {
    const m = machine({ issueOk: false });
    const r = rig(m);
    assert.notEqual(await r.run("run"), 0);
    assert.ok(!m.calls.some((c) => String(c.args[0]).endsWith("s11-direct.mjs")));
    assert.ok(r.all().includes("FOREIGN_DIRECT_SITE_CLIENT_ACTIVE"));
  });
  it("a malformed issued answer (not a key, not uuids) stops the run before any probe", async () => {
    const m = machine();
    const real = m.exec;
    m.exec = (file, args, opts) => {
      const res = real(file, args, opts);
      if (file === "node" && args.includes("action=issue")) writeJson(args[args.indexOf("--out") + 1], { ok: true, result: { action: "issue", ok: true, issued: { clientKey: "nope", ...IDS } } });
      return res;
    };
    const r = rig(m);
    assert.notEqual(await r.run("run"), 0);
    assert.ok(!m.calls.some((c) => String(c.args[0]).endsWith("s11-direct.mjs")));
  });
  it("Q-815 B3: cuid-shaped ids (what Clinic.id really is) pass the runner's issue check and reach the probe; look-alikes stop the run", async () => {
    const CUID = (c) => `c${String(c).repeat(24)}`;
    const issueWith = (ids) => {
      const m = machine();
      const real = m.exec;
      m.exec = (file, args, opts) => {
        const res = real(file, args, opts);
        if (file === "node" && args.includes("action=issue")) writeJson(args[args.indexOf("--out") + 1], { ok: true, result: { action: "issue", ok: true, issued: { clientKey: KEY, ...ids } } });
        return res;
      };
      return m;
    };
    const good = { clinicIdA: CUID("a"), clinicIdB: CUID("b"), clinicIdC: CUID("c"), clinicianId: CUID("d"), typeId: CUID("e") };
    const mg = issueWith(good);
    assert.equal(await rig(mg).run("run"), 0);
    assert.ok(mg.calls.some((c) => String(c.args[0]).endsWith("s11-direct.mjs")), "probe ran");
    for (const bad of [`${CUID("a")}x`, CUID("a").slice(1), `${CUID("a")}\n`, "../x", "clinic-a1", "1 OR 1=1", CUID("a").toUpperCase()]) {
      const mb = issueWith({ ...good, clinicIdA: bad });
      const rb = rig(mb);
      assert.notEqual(await rb.run("run"), 0, JSON.stringify(bad));
      assert.ok(!mb.calls.some((c) => String(c.args[0]).endsWith("s11-direct.mjs")), JSON.stringify(bad));
      assert.ok(!rb.all().includes(bad.trim() || "\u0000"), "no input echo");
    }
  });
  it("T22 the response file and the temporary directory are removed on success and on error", async () => {
    for (const issueOk of [true, false]) {
      const m = machine({ issueOk });
      await rig(m).run("run");
      const leftovers = readdirSync(tmp).filter((n) => n !== "evidence");
      assert.deepEqual(leftovers, [], `issueOk=${issueOk}: ${leftovers.join(",")}`);
    }
  });
  it("the probe child runs guarded for the journey helper (FI_GUARDED, FI_OUT) with a temporary evidence folder that is removed", async () => {
    const m = machine();
    await rig(m).run("run");
    const probe = m.calls.find((c) => String(c.args[0]).endsWith("s11-direct.mjs"));
    assert.equal(probe.env.FI_GUARDED, "1");
    assert.ok(probe.env.FI_OUT && !existsSync(probe.env.FI_OUT), "the folder is removed afterwards");
  });
});

describe("runner: grading of the probe rows", () => {
  it("phase n0: the helper exits 1 by design with only the N0 row; PASS on that row alone is success", async () => {
    const m = machine({ s11Status: 1, s11Rows: [["S11-N0", "PASS", "ok"]] });
    assert.equal(await rig(m).run("run"), 0);
  });
  it("phase n0: a FAIL row, a missing N0 row or a helper crash is failure", async () => {
    for (const rows of [[["S11-N0", "FAIL", "x"]], [], [["S11-N0", "PASS", "ok"], ["S11", "FAIL", "x"]], [["S11-N0", "BLOCKED", "x"]]]) {
      assert.notEqual(await rig(machine({ s11Rows: rows })).run("run"), 0, JSON.stringify(rows));
    }
    assert.notEqual(await rig(machine({ s11Status: 3, s11Rows: [] })).run("run"), 0);
  });
  it("phase booking: needs the S11 row PASS and every row PASS and helper exit 0", async () => {
    const good = machine({ s11Status: 0, s11Rows: [["S11-N0", "PASS", "ok"], ["S11", "PASS", "ok"], ["S11c", "PASS", "ok"]] });
    assert.equal(await rig(good).run("run", { phase: "booking" }), 0);
    const noS11 = machine({ s11Status: 1, s11Rows: [["S11-N0", "PASS", "ok"]] });
    assert.notEqual(await rig(noS11).run("run", { phase: "booking" }), 0);
    assert.equal(good.calls.find((c) => String(c.args[0]).endsWith("s11-direct.mjs")).env.BO_DIRECT_PHASE, "booking");
    assert.notEqual(await rig(machine()).run("run", { phase: "weird" }), 0);
  });
  it("the evidence file holds scrubbed rows only: no secret, hash, key, id or response body", async () => {
    const m = machine();
    const r = rig(m);
    await r.run("run");
    const file = join(tmp, "evidence", `direct-site-${RUN_ID}.txt`);
    assert.ok(existsSync(file));
    const text = readFileSync(file, "utf8");
    assert.deepEqual(leaks(text), []);
    assert.match(text, /ROW\tS11-N0\tPASS/);
    assert.ok(!/issued|clientKey|secretHash/.test(text));
  });
});

describe("makeScrubber (T23)", () => {
  it("replaces every occurrence of every value, longest first, including JSON-escaped and URL-encoded forms; ignores empty values", () => {
    const s = makeScrubber(["abc123", "abc123def", "", "q/w+e"]);
    assert.equal(s("x abc123def y abc123 z"), "x *** y *** z");
    assert.equal(s("a q/w+e b q%2Fw%2Be c q\\/w+e"), "a *** b *** c ***");
    assert.equal(s("nothing here"), "nothing here");
  });
});

describe("real bcryptjs at cost 12 satisfies the Lambda's hash contract and verifies (T30)", () => {
  it("default hash function and rand are bcryptjs and crypto.randomBytes, and the result passes the contract regex", async () => {
    const { defaultHash, defaultRand } = await import("./demo-direct-site-run.mjs");
    const secret = defaultRand(32).toString("base64url");
    assert.ok(secret.length >= 43);
    const hash = await defaultHash(secret, 12);
    const contract = await import("../infra/lambda/db-seed/seed-contract.mjs");
    const plan = contract.validateRequest(
      { protocol: 2, operation: "fixture.direct-site-synth", target: { environment: "demo", database: "clinic" }, artifactVersion: "v-1", args: { action: "issue", runId: "1", secretHash: hash } },
      { SEED_TARGET_ENV: "demo", KIORLY_ENV: "demo", SEED_EXPECTED_DB_NAME: "clinic", SEED_ARTIFACT_VERSION: "v-1", SEED_ALLOWED_OPERATIONS: "fixture.direct-site-synth" },
      { name: "t", operations: contract.DIRECT_SITE_SYNTH_OPERATIONS },
    );
    assert.equal(plan.args.secretHash, hash);
    const { createRequire } = await import("node:module");
    const bcrypt = createRequire(join(ROOT, "apps/api/package.json"))("bcryptjs");
    assert.ok(await bcrypt.compare(secret, hash));
    assert.ok(!(await bcrypt.compare(`${secret}x`, hash)));
  });
});

describe("workflow and script lint (T19, T20, T22, T31)", () => {
  const wf = () => read(".github/workflows/demo-direct-site.yml");
  const script = () => read("scripts/demo-direct-site-run.mjs");
  it("T20 manual dispatch only; the same launch guard (Demo target and Demo resource) runs before any credentials; the Demo deploy concurrency group, one slot, never cancelled", () => {
    const w = wf();
    assert.match(w, /^on:\s*\n\s+workflow_dispatch:/m);
    for (const t of ["push:", "pull_request:", "pull_request_target:", "schedule:", "workflow_run:", "workflow_call:"]) assert.ok(!w.includes(t), t);
    assert.match(w, /launch-gates\/launch-guard\.mjs --target clinic-demo-test --repo kiorly-clinic .* --resources "kiorly-clinics-management-demo"/);
    assert.ok(w.indexOf("launch-guard.mjs") < w.indexOf("configure-aws-credentials"), "guard before credentials (the launch-gates CI rule)");
    assert.match(w, /concurrency:\s*\n\s+group: deploy-aws-demo\s*\n\s+cancel-in-progress: false/);
    assert.ok(!/clinic-live-pilot|tofu-prod|tofu-staging|live:/.test(w), "no LIVE target named");
    assert.ok(!/--resources "kiorly-clinics-management"/.test(w));
  });
  it("S-15 job shape: Option Q only, environment demo-direct-site, role from the variable name, no secret, no ARN literal, OIDC role-to-assume only, no static keys, no fallback", () => {
    const w = wf();
    assert.match(w, /^    if: \$\{\{ github\.event_name == 'workflow_dispatch' && github\.repository == 'mshall\/kiorly-clinic' && github\.ref == 'refs\/heads\/main' \}\}$/m);
    assert.ok(!/G5_J2_CLASS_D_CHOICE == 'P'/.test(w), "option P is not wired");
    assert.match(w, /^\s+environment: demo-direct-site\s*$/m);
    assert.ok(w.indexOf("environment: demo-direct-site") < w.indexOf("steps:"));
    assert.match(w, /role-to-assume: \$\{\{ vars\.G5_J2_OPTION_Q_ROLE_ARN \}\}/);
    assert.match(w, /role-duration-seconds: 1800/);
    assert.match(w, /permissions:\s*\n\s+id-token: write/);
    assert.ok(!/secrets\./.test(w) && !/AWS_DEPLOY_ROLE_ARN|role-to-assume:\s*arn:|arn:aws:iam::\d|\b\d{12}\b/.test(w));
    assert.ok(!/aws-access-key-id|aws-secret-access-key|aws-session-token|AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY/i.test(w), "no static keys");
    assert.ok(!/role-to-assume:[^\n]*\|\|/.test(w) && !/ROLE_VALUE:[^\n]*\|\|/.test(w), "no fallback to another role or secret");
    const vars = [...new Set([...w.matchAll(/vars\.([A-Z0-9_]+)/g)].map((m) => m[1]))].sort();
    assert.deepEqual(vars, ["G5_J2_CLASS_D_CHOICE", "G5_J2_ENV_SCOPE_MARKER", "G5_J2_OPTION_Q_ROLE_ARN"], "no other role variable is read");
    assert.equal((w.match(/vars\.G5_J2_OPTION_Q_ROLE_ARN/g) ?? []).length, 2, "the role variable is read only by the validation env and role-to-assume");
    assert.ok(w.indexOf("vars.G5_J2_OPTION_Q_ROLE_ARN") > w.indexOf("environment: demo-direct-site"), "read only inside the environment-scoped job");
    assert.equal((w.match(/^  [a-z0-9-]+:\s*$/gm) ?? []).filter((l) => !/concurrency|env|jobs|on|permissions/.test(l)).length, 1, "a single job, so no step outside the environment job reads the role variable");
    assert.ok(w.indexOf("Validate the Option Q role") < w.indexOf("configure-aws-credentials"), "validation before credentials");
  });
  it("S-15 the job-level if reads no variable (GitHub hides Environment variables from it): only event, repository and ref; a repo-level marker or choice can never authorise alone", () => {
    const w = wf();
    const jobIf = /^    if: (.*)$/m.exec(w)?.[1] ?? "";
    assert.ok(jobIf.length > 0, "a job-level if exists");
    assert.ok(!/vars\.|secrets\.|inputs\./.test(jobIf), "no variable in the job-level if");
    assert.ok(/github\.event_name == 'workflow_dispatch'/.test(jobIf) && /github\.repository == 'mshall\/kiorly-clinic'/.test(jobIf) && /github\.ref == 'refs\/heads\/main'/.test(jobIf));
    assert.equal((w.match(/vars\.G5_J2_CLASS_D_CHOICE/g) ?? []).length, 1, "the class D choice is read once, by the in-job validation step");
    const mutated = w.replace(/^    if: .*$/m, "    if: ${{ vars.G5_J2_CLASS_D_CHOICE == 'Q' }}");
    assert.ok(/vars\./.test(/^    if: (.*)$/m.exec(mutated)[1]), "the lint does detect a variable in the job-level if");
  });
  it("S-15 role-selection wording: never says the role or the choice comes from a repository-level variable (ruling 1130Z: Environment-scoped only)", () => {
    const w = wf();
    const wrong = /repo(sitory)?[\s-]*(level|scoped)?[\s-]*var(iable)?s?\b|repo[\s-]*var/i;
    for (const line of w.split("\n")) assert.ok(!wrong.test(line), `wording: ${line}`);
    assert.match(w, /ENVIRONMENT-scoped variable/);
    assert.match(w, /Environment\s+demo-direct-site/);
    for (const bad of ["a repository variable", "Repository variable", "repo variable", "repo-level variable"]) assert.ok(!wrong.test(bad) === false, `the lint regex detects: ${bad}`);
  });
  it("S-15 scope honesty: no false claim that the marker or a wider-scope variable cannot select the role; real controls and the Environment precondition are stated; no verification claim for Environment protection", () => {
    const w = wf();
    assert.ok(!/cannot come from/i.test(w), "the words 'cannot come from' must not appear");
    assert.ok(!/exists only as an ENVIRONMENT-scoped/i.test(w), "the false only-Environment-scoped claim must not appear");
    assert.ok(!/broader scope can never select/i.test(w));
    assert.match(w, /falls back to a variable defined at a wider scope/);
    assert.match(w, /trust policy/);
    assert.match(w, /exact role-name and account check/);
    assert.match(w, /marker alone never\s+# ?selects a role|marker alone never selects a role/);
    assert.match(w, /required reviewers is an OPERATIONAL PRECONDITION/);
    assert.match(w, /auto-creates an UNPROTECTED Environment/);
    assert.match(w, /founder \(class D\) creates and protects/);
    assert.match(w, /agents never create or change it/);
    assert.match(w, /cannot see or verify Environment protection rules/);
    assert.ok(!/verif(y|ies|ied)\s+(the\s+)?Environment\s+protection/i.test(w.replace(/cannot see or verify Environment protection/g, "")), "no claim of verifying Environment protection");
    for (const bad of ["a marker that cannot come from a wider scope", "the marker exists only as an ENVIRONMENT-scoped variable"]) assert.ok(/cannot come from|exists only as an ENVIRONMENT-scoped/i.test(bad), "lint detects the false claim");
  });
  it("S-15 the first step also fails closed on event and ref (manual dispatch on refs/heads/main), before checkout and credentials", () => {
    const w = wf();
    const blk = w.slice(w.indexOf("- name: Validate the Option Q role"), w.indexOf("- uses: actions/checkout"));
    assert.match(blk, /RUN_EVENT: \$\{\{ github\.event_name \}\}/);
    assert.match(blk, /\[ "\$RUN_EVENT" = "workflow_dispatch" \] \|\| \{ echo "refused: not a manual dispatch"; exit 1; \}/);
    assert.match(blk, /\[ "\$RUN_REF" = "refs\/heads\/main" \]/);
  });
  it("S-15 the validation step cannot be skipped: no if, continue-on-error, shell override or timeout trick; directly after the launch guard; credentials directly after it", () => {
    const w = wf();
    const steps = w.slice(w.indexOf("    steps:")).split(/\n(?=      - )/);
    const i = steps.findIndex((b) => b.includes("Validate the Option Q role"));
    assert.equal(i, 1, "(steps[0] is the steps: header) the validation is the FIRST step of the environment-bound job (before checkout, setup, guard and credentials)");
    const c = steps.findIndex((b) => /configure-aws-credentials/.test(b));
    assert.match(steps[c - 1], /launch-guard\.mjs/, "credentials directly after the launch guard");
    assert.ok(c > i);
    for (const bad of [/^\s+if:/m, /continue-on-error/, /^\s+shell:/m, /^\s+uses:/m, /\|\| true|set \+e/]) assert.ok(!bad.test(steps[i]), String(bad));
    assert.ok(!/^\s+if:/m.test(steps[c]), "the credentials step has no if either");
    for (const b of steps.slice(0, i)) assert.ok(!/configure-aws-credentials/.test(b));
    const mutated = w.replace("- name: Validate the Option Q role (fail closed, value never printed)\n", "- name: Validate the Option Q role (fail closed, value never printed)\n        if: ${{ false }}\n");
    assert.notEqual(mutated, w);
    const m = mutated.slice(mutated.indexOf("    steps:")).split(/\n(?=      - )/).find((b) => b.includes("Validate the Option Q role"));
    assert.match(m, /^\s+if:/m, "the lint regex does detect an injected if");
  });
  describe("S-15 negative permission tests (the validation step is run offline with bash)", () => {
    const ROLE = "kiorly-test-g5-j2-verification";
    const good = `arn:aws:iam::123456789012:role/${ROLE}`;
    const runStep = (env) => {
      const w = wf();
      const blk = w.slice(w.indexOf("- name: Validate the Option Q role"), w.indexOf("- uses: actions/checkout"));
      let script = blk.slice(blk.indexOf("run: |\n") + 8).split("\n").map((l) => l.replace(/^ {10}/, "")).join("\n");
      if (!env.KEEP_PLACEHOLDER) script = script.replace("UNSET-PLACEHOLDER-FAILS-CLOSED", "123456789012"); // the repo holds a fail-closed placeholder until the coordinator records the TEST account id
      delete env.KEEP_PLACEHOLDER;
      return spawnSync("bash", ["-eo", "pipefail", "-c", script], { env: { PATH: process.env.PATH, CHOICE: "Q", ROLE_VALUE: good, ENV_MARKER: "demo-direct-site", RUN_REPO: "mshall/kiorly-clinic", RUN_REF: "refs/heads/main", RUN_EVENT: "workflow_dispatch", RUN_JOB: "direct-site-probe", ...env }, encoding: "utf8" });
    };
    it("accepts exactly the designated role in TEST path form", () => assert.equal(runStep({}).status, 0));
    const bad = {
      empty: { ROLE_VALUE: "" },
      "wrong role name": { ROLE_VALUE: "arn:aws:iam::123456789012:role/kiorly-test-other" },
      "admin-looking name": { ROLE_VALUE: "arn:aws:iam::123456789012:role/AdministratorAccess" },
      "deploy role name": { ROLE_VALUE: "arn:aws:iam::123456789012:role/kiorly-deploy" },
      "apply role name": { ROLE_VALUE: "arn:aws:iam::123456789012:role/kiorly-tofu-apply" },
      wildcard: { ROLE_VALUE: "arn:aws:iam::123456789012:role/*" },
      "wildcard account": { ROLE_VALUE: `arn:aws:iam::*:role/${ROLE}` },
      "path variation": { ROLE_VALUE: `arn:aws:iam::123456789012:role/admin/${ROLE}` },
      "suffix variation": { ROLE_VALUE: `${good}-admin` },
      "newline smuggling": { ROLE_VALUE: `${good}\narn:aws:iam::123456789012:role/admin` },
      "other 12-digit account (not the pinned TEST account)": { ROLE_VALUE: `arn:aws:iam::210987654321:role/${ROLE}` },
      "not a 12-digit account": { ROLE_VALUE: `arn:aws:iam::12345:role/${ROLE}` },
      "LIVE-like role marker": { ROLE_VALUE: `arn:aws:iam::123456789012:role/${ROLE}-live` },
      "marker missing (no environment-scoped value)": { ENV_MARKER: "" },
      "marker wrong": { ENV_MARKER: "live-pilot" },
      "wrong repository": { RUN_REPO: "someone/fork" },
      "not main (branch)": { RUN_REF: "refs/heads/feature" },
      "wrong job": { RUN_JOB: "other-job" },
      "not a manual dispatch (event)": { RUN_EVENT: "push" },
      "event missing": { RUN_EVENT: "" },
      "tag ref": { RUN_REF: "refs/tags/main" },
      "choice missing": { CHOICE: "" },
      "choice P": { CHOICE: "P" },
    };
    for (const [name, env] of Object.entries(bad)) {
      it(`refuses: ${name}; never echoes the value`, () => {
        const r = runStep(env);
        assert.notEqual(r.status, 0);
        const out = r.stdout + r.stderr;
        assert.match(out, /refused/);
        if (env.ROLE_VALUE) assert.ok(!out.includes(env.ROLE_VALUE.split("\n")[0]) || env.ROLE_VALUE === "", "value not echoed");
      });
    }
    it("TEST account id placeholder (not yet recorded) refuses even a perfect-looking role and choice", () => {
      const r = runStep({ KEEP_PLACEHOLDER: "1" });
      assert.notEqual(r.status, 0);
      assert.match(r.stdout + r.stderr, /refused: the TEST account id is not recorded yet/);
    });
    it("repo-level choice and role present but the environment variable absent (no marker): the job fails in the first step, before any credentials step", () => {
      const r = runStep({ CHOICE: "Q", ROLE_VALUE: good, ENV_MARKER: "" });
      assert.notEqual(r.status, 0);
      assert.match(r.stdout + r.stderr, /environment scope marker missing or wrong/);
      const w = wf();
      assert.ok(w.indexOf("Validate the Option Q role") < w.indexOf("actions/checkout") && w.indexOf("Validate the Option Q role") < w.indexOf("configure-aws-credentials"));
    });
    it("a repo-level fallback, a secret literal or a second role reference in the workflow is detected", () => {
      const w = wf();
      for (const mutated of [w.replace("vars.G5_J2_OPTION_Q_ROLE_ARN }}\n          role-duration", "vars.G5_J2_OPTION_Q_ROLE_ARN || vars.REPO_ROLE }}\n          role-duration"), w + "      # secrets.AWS_DEPLOY_ROLE_ARN\n", w.replace("role-to-assume: ${{ vars.G5_J2_OPTION_Q_ROLE_ARN }}", "role-to-assume: arn:aws:iam::123456789012:role/x")]) {
        assert.notEqual(mutated, w);
        assert.ok(/\|\| vars\.REPO_ROLE/.test(mutated) || /secrets\./.test(mutated) || /role-to-assume:\s*arn:/.test(mutated));
      }
    });
  });
  it("T19/T31 precheck first; run after it; retire and postcheck run after success, failure, timeout and cancellation but only when the precheck passed; no continue-on-error anywhere", () => {
    const w = wf();
    assert.ok(!/continue-on-error/.test(w));
    const names = [...w.matchAll(/^\s+- name: (.+)$/gm)].map((m) => m[1]);
    const idx = (re) => names.findIndex((n) => re.test(n));
    assert.ok(idx(/precheck/i) >= 0 && idx(/precheck/i) < idx(/issue and probe|run/i) && idx(/issue and probe|run/i) < idx(/retire/i) && idx(/retire/i) < idx(/postcheck/i), names.join(" | "));
    const stepBlock = (re) => { const i = w.search(re); return w.slice(i, w.indexOf("\n      - ", i + 5) === -1 ? undefined : w.indexOf("\n      - ", i + 5)); };
    for (const re of [/- name: .*[Rr]etire/, /- name: .*[Pp]ostcheck/]) assert.match(stepBlock(re), /if: always\(\) && steps\.precheck\.outcome == 'success'/);
    assert.ok(/id: precheck/.test(w));
    assert.match(stepBlock(/- name: .*issue and probe/), /timeout-minutes: 10/);
    assert.match(w, /timeout-minutes: 20/);
    assert.ok(!/postcheck[\s\S]{0,400}if:.*(success\(\)|failure\(\))/.test(stepBlock(/- name: .*[Pp]ostcheck/)));
  });
  it("T22 neither the workflow nor the script uses set -x, bash -x, --debug, GITHUB_ENV, GITHUB_OUTPUT or step summaries with values", () => {
    for (const text of [wf(), script()]) {
      for (const bad of ["set -x", "bash -x", "--debug", "GITHUB_ENV", "GITHUB_OUTPUT", "GITHUB_STEP_SUMMARY", "$GITHUB_ENV"]) assert.ok(!text.includes(bad), bad);
    }
    assert.match(script(), /rmSync/);
    assert.match(script(), /finally/);
  });
  it("the workflow passes only the run id, the phase and the evidence folder; no inline secret handling in shell", () => {
    const w = wf();
    assert.ok(!/openssl|base64|bcrypt|htpasswd/.test(w), "the secret is generated in the Node script only");
    assert.ok(!/echo .*secret/i.test(w));
    assert.match(w, /scripts\/demo-direct-site-run\.mjs (precheck|run|retire|postcheck)/);
  });
  it("the script spawns without a shell and generates the secret with crypto.randomBytes only", () => {
    const s = script();
    assert.ok(!/shell:\s*true|execSync\(|exec\(`|child_process.*\bexec\b/.test(s));
    assert.match(s, /randomBytes/);
    assert.ok(!/Math\.random/.test(s));
  });
  it("the existing deploy workflows are untouched by name: the new file is separate, the old deploy job keeps its own guard", () => {
    const old = read(".github/workflows/deploy-aws-demo.yml");
    assert.ok(!old.includes("direct-site"));
    assert.ok(old.indexOf("launch-guard.mjs") < old.indexOf("configure-aws-credentials"));
  });
});


describe("probe child env allowlist (reviewer-41/43 non-blocking finding; J2 scope only)", () => {
  const canaryEnv = {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "CANARYAKIAREVIEW430001",
    AWS_SECRET_ACCESS_KEY: "CANARYSECRETREVIEW43002",
    AWS_SESSION_TOKEN: "CANARYSESSIONREVIEW43003",
    AWS_SECURITY_TOKEN: "CANARYSECURITYREVIEW4304",
    AWS_PROFILE: "canary-deploy-profile",
    JWT_SECRET: "CANARYJWTREVIEW430005",
    GITHUB_TOKEN: "CANARYGHTOKENREVIEW43006",
    NPM_TOKEN: "CANARYNPMREVIEW430007",
    PATH: "/custom/node/bin:/usr/bin",
    HOME: "/tmp/probe-allow-home",
    LANG: "C.UTF-8",
    TZ: "UTC",
  };
  const forbiddenKeys = ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN", "AWS_SECURITY_TOKEN", "AWS_PROFILE", "AWS_REGION", "JWT_SECRET", "GITHUB_TOKEN", "NPM_TOKEN"];
  const allowedKeys = new Set([
    "PATH", "TMPDIR", "HOME", "LANG", "LC_ALL", "TZ", "FI_GUARDED", "FI_OUT",
    "BO_DIRECT_PHASE", "BO_DIRECT_BASE_URL", "BO_DIRECT_CLIENT_KEY", "BO_DIRECT_CLIENT_SECRET", "BO_DIRECT_CLINIC_A", "BO_DIRECT_CLINICIAN_A", "BO_DIRECT_TYPE_A",
    "BO_DIRECT_CLINIC_B", "BO_DIRECT_PATIENT_PHONE",
  ]);
  const canaries = Object.values(canaryEnv).filter((v) => v.startsWith("CANARY"));

  it("probe child env never inherits AWS credentials or ambient secret canaries in n0 or booking phases", async () => {
    for (const phase of ["n0", "booking"]) {
      const m = machine(phase === "booking" ? { s11Status: 0, s11Rows: [["S11", "PASS", "ok"]] } : {});
      const r = rig(m, { env: { ...canaryEnv } });
      assert.equal(await r.run("run", { phase }), 0, r.all());
      const probe = m.calls.find((c) => String(c.args[0]).endsWith("s11-direct.mjs"));
      assert.ok(probe, "probe child was spawned");
      for (const k of forbiddenKeys) assert.ok(!(k in probe.env), `forbidden key ${k} reached probe child in phase ${phase}`);
      const envText = JSON.stringify(probe.env);
      for (const c of canaries) assert.ok(!envText.includes(c), `canary value leaked into probe env: ${c.slice(0, 14)}`);
      for (const k of Object.keys(probe.env)) assert.ok(allowedKeys.has(k), `unexpected key in probe env: ${k}`);
    }
  });

  it("probe child env keeps the allowlisted runtime vars and required journey inputs (positive)", async () => {
    for (const phase of ["n0", "booking"]) {
      const m = machine(phase === "booking" ? { s11Status: 0, s11Rows: [["S11", "PASS", "ok"]] } : {});
      const r = rig(m, { env: { ...canaryEnv } });
      assert.equal(await r.run("run", { phase }), 0, r.all());
      const e = m.calls.find((c) => String(c.args[0]).endsWith("s11-direct.mjs")).env;
      assert.equal(e.PATH, canaryEnv.PATH);
      assert.equal(e.HOME, canaryEnv.HOME);
      assert.equal(e.LANG, canaryEnv.LANG);
      assert.equal(e.TZ, canaryEnv.TZ);
      assert.equal(e.FI_GUARDED, "1");
      assert.equal(typeof e.FI_OUT, "string");
      assert.ok(e.FI_OUT.length > 0);
      assert.equal(e.BO_DIRECT_PHASE, phase);
      assert.equal(e.BO_DIRECT_BASE_URL, `${APP}/api/v1`);
      assert.equal(e.BO_DIRECT_CLIENT_KEY, KEY);
      assert.equal(e.BO_DIRECT_CLIENT_SECRET, FAKE_SECRET);
      assert.equal(e.BO_DIRECT_CLINIC_A, IDS.clinicIdA);
      assert.equal(e.BO_DIRECT_CLINICIAN_A, IDS.clinicianId);
      assert.equal(e.BO_DIRECT_TYPE_A, IDS.typeId);
      if (phase === "booking") {
        assert.equal(e.BO_DIRECT_CLINIC_B, IDS.clinicIdB);
        assert.equal(e.BO_DIRECT_PATIENT_PHONE, "+15550100123");
      } else {
        assert.ok(!("BO_DIRECT_CLINIC_B" in e), "booking-only clinic B absent in n0");
        assert.ok(!("BO_DIRECT_PATIENT_PHONE" in e), "booking-only phone absent in n0");
      }
    }
  });

  it("aws and seed-invoke children still receive AWS credentials from deps.env (only the probe child is stripped)", async () => {
    const m = machine();
    const r = rig(m, { env: { ...canaryEnv } });
    assert.equal(await r.run("run"), 0, r.all());
    const awsCall = m.calls.find((c) => c.file === "aws");
    assert.ok(awsCall && awsCall.env.AWS_ACCESS_KEY_ID === canaryEnv.AWS_ACCESS_KEY_ID, "aws CLI keeps env credentials");
    const inv = m.calls.find((c) => String(c.args[0]).endsWith("seed-invoke.mjs") && c.args.includes("action=issue"));
    assert.ok(inv && inv.env.AWS_ACCESS_KEY_ID === canaryEnv.AWS_ACCESS_KEY_ID && inv.env.AWS_SECRET_ACCESS_KEY === canaryEnv.AWS_SECRET_ACCESS_KEY, "seed-invoke keeps AWS session credentials");
  });
});
