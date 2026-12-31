// node --test infra/lambda/demo-seed/direct-site-issue.test.mjs   (offline; no AWS, no database)
// REG-S11-G5-TRANSPORT J2' (design rev 1, review record 92a30d21a): the `issue` action of fixture.direct-site-synth.
// The runner sends a bcrypt HASH (never a secret); the Lambda stores it verbatim. Tests T4-T14, T25, T26, T29 of the design (R9 plus the review additions).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import * as contract from "../db-seed/seed-contract.mjs";
import { handler as pilotHandler } from "../db-seed/run.mjs";
import { SPEC, handler, run as runChild } from "./run.mjs";

const OP = "fixture.direct-site-synth";
// a syntactically valid cost-12 bcrypt hash of a throwaway value (the 53 characters after $2b$12$ are not a real credential)
const HASH = "$2b$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234567890".slice(0, 60);
const KEY = "ic_dsite_g5j2fakeclientkey0123";
const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const IDS = { clinicIdA: UUID(1), clinicIdB: UUID(2), clinicIdC: UUID(3), clinicianId: UUID(4), typeId: UUID(5) };
const ENV = {
  DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "demo", SEED_TARGET_ENV: "demo", SEED_EXPECTED_DB_NAME: "clinic", SEED_ARTIFACT_VERSION: "v-1",
  SEED_ALLOWED_OPERATIONS: `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,${OP}`,
};
const target = { environment: "demo", database: "clinic" };
const v2 = (args, extra = {}) => ({ protocol: 2, operation: OP, target, artifactVersion: "v-1", args, ...extra });
const issueArgs = (o = {}) => ({ action: "issue", runId: "26120001", secretHash: HASH, ...o });
const ISSUE_LINE = (o = {}) => `DIRECT_SITE_SYNTH_RESULT ${JSON.stringify({
  action: "issue", ok: true, activeDirectSiteClients: 1, syntheticClientActive: true, tenantBOrgOff: true,
  issued: { clientKey: KEY, ...IDS, extra: "dropped" }, secretHash: HASH, headers: { authorization: "x" }, ...o,
})}`;

const capture = async (f) => {
  const out = [];
  const keep = { log: console.log, error: console.error, warn: console.warn, info: console.info, so: process.stdout.write, se: process.stderr.write };
  const sink = (...a) => { out.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")); };
  console.log = console.error = console.warn = console.info = sink;
  const tap = (stream, original) => (c, ...rest) => { out.push(typeof c === "string" ? c : Buffer.from(c).toString("utf8")); return typeof c === "string" ? true : original.call(stream, c, ...rest); };
  process.stdout.write = tap(process.stdout, keep.so);
  process.stderr.write = tap(process.stderr, keep.se);
  try { return { result: await f(), out }; } finally { Object.assign(console, { log: keep.log, error: keep.error, warn: keep.warn, info: keep.info }); process.stdout.write = keep.so; process.stderr.write = keep.se; }
};
/** A careless child: prints the hash, the key and the ids on stdout and stderr next to its result line. */
const rig = (env = ENV, { exit = 0, line = ISSUE_LINE() } = {}) => {
  const calls = [];
  const spawn = (file, args, opts) => {
    calls.push({ file, args, env: opts.env, input: opts.input });
    return { status: exit, stdout: `leak ${HASH} ${KEY} ${IDS.clinicIdA}\n${line}\n`, stderr: `leak ${HASH} ${KEY} ${IDS.typeId}\n` };
  };
  return {
    calls,
    run: (event, db = "clinic") => capture(() => handler(event, {
      env,
      sm: async () => ({}),
      databaseUrl: async () => ({ databaseName: db, url: "postgresql://u:dbpass-123456@h/db" }),
      runtimeSecrets: async () => ({}),
      run: (name, args, e, input, _spawn, opts) => runChild(name, args, e, input, spawn, opts),
    })),
  };
};
const everything = () => [HASH, KEY, ...Object.values(IDS)];
const leaksAny = (s) => everything().some((v) => s.includes(v));

describe("G5 J2' issue: argument contract (positive)", () => {
  it("issue takes runId and a cost-12 bcrypt secretHash and nothing else", () => {
    const p = contract.validateRequest(v2(issueArgs()), ENV, SPEC);
    assert.equal(p.operation, OP);
    assert.equal(p.args.action, "issue");
    assert.equal(p.args.secretHash, HASH);
    assert.equal(p.args.runId, "26120001");
  });
  it("T4 the plan that is logged carries argument KEYS only: no hash, no run id value", () => {
    const shown = contract.publicPlan(contract.validateRequest(v2(issueArgs()), ENV, SPEC));
    assert.deepEqual(shown.argKeys, ["action", "runId", "secretHash"]);
    assert.ok(!JSON.stringify(shown).includes(HASH));
  });
});

describe("G5 J2' issue: argument contract (negative)", () => {
  const refused = (args, code) => {
    let got = "NOT_REFUSED";
    try { contract.validateRequest(v2(args), ENV, SPEC); } catch (e) { got = e.code; }
    assert.equal(got, code, JSON.stringify(args).replace(HASH, "<hash>"));
  };
  it("T9 secretHash: missing, wrong prefix, wrong cost, wrong length, bad charset, wrong type", () => {
    refused({ action: "issue", runId: "1" }, "MISSING_ARGUMENT");
    for (const bad of [
      "plain-secret-not-a-hash-0123456789012345678901234567890",
      HASH.replace("$2b$12$", "$2y$12$"),
      HASH.replace("$2b$12$", "$2b$10$"),
      HASH.replace("$2b$12$", "$2b$04$"),
      HASH.slice(0, 59),
      `${HASH}x`,
      HASH.slice(0, 40) + "!" + HASH.slice(41),
      HASH.slice(0, 40) + " " + HASH.slice(41),
      "", 12, null, {}, [HASH],
    ]) refused({ action: "issue", runId: "1", secretHash: bad }, "MALFORMED_ARGUMENT");
  });
  it("T10 secretHash is refused for ensure, retire, describe, verify-pre, verify-post", () => {
    for (const action of ["ensure", "retire", "describe"]) refused({ action, runId: "1", secretHash: HASH }, "UNKNOWN_ARGUMENT");
    for (const action of ["verify-pre", "verify-post"]) refused({ action, runId: "1", baseUrl: "https://d1ah2uwlpk1js0.cloudfront.net", secretHash: HASH }, "UNKNOWN_ARGUMENT");
  });
  it("T11 runId is required on every action and must be 1 to 20 digits", () => {
    for (const action of ["ensure", "retire", "describe", "issue"]) {
      refused(action === "issue" ? { action, secretHash: HASH } : { action }, "MISSING_ARGUMENT");
      for (const bad of ["", "abc", "12a", "-1", "1.5", "123456789012345678901", " 1", "1 ", "1e3", 1.5, -1, null, {}]) {
        refused(action === "issue" ? { action, secretHash: HASH, runId: bad } : { action, runId: bad }, "MALFORMED_ARGUMENT");
      }
    }
    refused({ action: "verify-pre", baseUrl: "https://d1ah2uwlpk1js0.cloudfront.net" }, "MISSING_ARGUMENT");
    for (const ok of ["0", "7", "26120001", "12345678901234567890"]) assert.equal(contract.validateRequest(v2(issueArgs({ runId: ok })), ENV, SPEC).args.runId, ok);
  });
  it("T12 baseUrl is refused on issue (no network for the issuer)", () => {
    refused(issueArgs({ baseUrl: "https://d1ah2uwlpk1js0.cloudfront.net" }), "UNKNOWN_ARGUMENT");
  });
  it("no argument can carry a secret, a client key, scopes, an allowlist or a name", () => {
    for (const extra of [{ secret: "x" }, { clientSecret: "x" }, { clientKey: KEY }, { scopes: ["a"] }, { allowedClinicIds: [UUID(9)] }, { name: "x" }, { ipAllowlist: ["1.1.1.1"] }]) {
      refused(issueArgs(extra), "UNKNOWN_ARGUMENT");
    }
  });
  it("T26 the hash value never appears in a rejection message nor in the safe rejection of the handler", async () => {
    for (const bad of [HASH.slice(0, 59), HASH.replace("$2b$12$", "$2b$10$"), `${HASH}x`]) {
      let message = "";
      try { contract.validateRequest(v2(issueArgs({ secretHash: bad })), ENV, SPEC); } catch (e) { message = String(e.message); }
      assert.ok(message && !message.includes(bad) && !message.includes(HASH), message);
      const r = rig();
      const { result, out } = await r.run(v2(issueArgs({ secretHash: bad })));
      assert.equal(result.ok, false);
      assert.equal(result.code, "MALFORMED_ARGUMENT");
      assert.equal(r.calls.length, 0, "nothing runs");
      assert.ok(!JSON.stringify(result).includes(bad) && !out.join("\n").includes(bad));
    }
  });
});

describe("G5 J2' issue: authorisation (positive and negative)", () => {
  it("positive: with the Demo list, issue runs the one synthetic CLI; the hash goes through the child ENVIRONMENT only, never argv or stdin", async () => {
    const r = rig();
    const { result } = await r.run(v2(issueArgs()));
    assert.equal(r.calls.length, 1);
    assert.deepEqual([r.calls[0].file, ...r.calls[0].args], ["npx", "tsx", "prisma/direct-site-synth.cli.ts"]);
    assert.equal(r.calls[0].env.DIRECT_SITE_SYNTH_ACTION, "issue");
    assert.equal(r.calls[0].env.DIRECT_SITE_SYNTH_SECRET_HASH, HASH);
    assert.equal(r.calls[0].env.DIRECT_SITE_SYNTH_RUN_ID, "26120001");
    assert.equal(r.calls[0].input, undefined);
    assert.ok(!JSON.stringify(r.calls[0].args).includes(HASH));
    assert.equal(result.ok, true, JSON.stringify(result));
  });
  it("the hash is handed to the child for issue only: other actions get an empty value", async () => {
    for (const args of [{ action: "ensure", runId: "5" }, { action: "retire", runId: "5" }, { action: "describe", runId: "5" }]) {
      const r = rig();
      await r.run(v2(args));
      assert.equal(r.calls[0].env.DIRECT_SITE_SYNTH_SECRET_HASH, "");
      assert.equal(r.calls[0].env.DIRECT_SITE_SYNTH_RUN_ID, "5");
    }
  });
  it("T5 operation absent from SEED_ALLOWED_OPERATIONS: OPERATION_NOT_ALLOWED and nothing runs (mutant: the string removed)", async () => {
    const without = ENV.SEED_ALLOWED_OPERATIONS.split(",").filter((o) => o !== OP).join(",");
    assert.ok(!without.includes(OP));
    const r = rig({ ...ENV, SEED_ALLOWED_OPERATIONS: without });
    const { result } = await r.run(v2(issueArgs()));
    assert.equal(result.ok, false);
    assert.equal(result.code, "OPERATION_NOT_ALLOWED");
    assert.equal(r.calls.length, 0);
    const mutant = rig();
    assert.equal((await mutant.run(v2(issueArgs()))).result.code, undefined, "with the string present the request is not refused for that reason");
  });
  it("T6 the pilot/LIVE list string migrate,seed refuses issue", async () => {
    const r = rig({ ...ENV, SEED_ALLOWED_OPERATIONS: "migrate,seed" });
    const { result } = await r.run(v2(issueArgs()));
    assert.equal(result.code, "OPERATION_NOT_ALLOWED");
    assert.equal(r.calls.length, 0);
  });
  it("T7 the pilot db-seed handler does not know the operation at all (UNKNOWN_OPERATION), whatever its list says", async () => {
    const pilotEnv = { SEED_TARGET_ENV: "clinic-platform-cell", SEED_EXPECTED_DB_NAME: "clinic", SEED_ARTIFACT_VERSION: "v-1", SEED_ALLOWED_OPERATIONS: `migrate,seed,${OP}` };
    const { result } = await capture(() => pilotHandler({ ...v2(issueArgs()), target: { environment: "clinic-platform-cell", database: "clinic" } }, { env: pilotEnv, loadDatabase: async () => { throw new Error("credentials read"); } }));
    assert.equal(result.ok, false);
    assert.equal(result.code, "UNKNOWN_OPERATION");
  });
  it("T8 production-class, pilot, undeclared and non-TEST environments refuse issue before anything runs", async () => {
    for (const name of ["prod", "production", "live", "pilot", "prod-eu"]) {
      for (const key of ["SEED_TARGET_ENV", "KIORLY_ENV", "ENV_TAG"]) {
        const r = rig({ ...ENV, [key]: name });
        let res;
        try { res = (await r.run(v2(issueArgs()))).result; } catch (e) { res = { ok: false, thrown: String(e.message) }; }
        assert.equal(res.ok, false, `${key}=${name}`);
        assert.equal(r.calls.length, 0);
      }
    }
    await assert.rejects(rig({ ...ENV, KIORLY_ENV: "", SEED_TARGET_ENV: "" }).run(v2(issueArgs())), /not declared/);
    for (const name of ["staging", "clinic-platform-cell", "dev"]) {
      const r = rig({ ...ENV, KIORLY_ENV: name, SEED_TARGET_ENV: name });
      const { result } = await r.run({ ...v2(issueArgs()), target: { environment: name, database: "clinic" } });
      assert.equal(result.code, "ENV_NOT_TEST", name);
      assert.equal(r.calls.length, 0, name);
    }
  });
  it("a wrong database name, a missing guard flag and the legacy shapes never reach issue", async () => {
    const wrong = rig();
    const { result } = await wrong.run(v2(issueArgs()), "some-other-db");
    assert.equal(result.ok, false);
    assert.equal(wrong.calls.length, 0);
    await assert.rejects(rig({ ...ENV, DEMO_SEED_ALLOWED: "false" }).run(v2(issueArgs())), /DEMO_SEED_ALLOWED/);
    const legacy = rig();
    const { result: l } = await legacy.run({ action: "issue", secretHash: HASH, runId: "1" });
    assert.equal(l.ok, false);
    assert.equal(legacy.calls.length, 0);
  });
  it("T16 the CDK stack lists the operation on at most the Demo list, and never on the pilot/LIVE branch", () => {
    const src = readFileSync(fileURLToPath(new URL("../../src/kiorly-clinics-management-stack.ts", import.meta.url)), "utf8");
    const m = src.match(/SEED_ALLOWED_OPERATIONS:\s*isDemoEnv\s*\?\s*"([^"]*)"\s*:\s*"([^"]*)"/);
    assert.ok(m, "the allow-list expression exists");
    assert.ok(!m[2].split(",").includes(OP), "pilot/LIVE branch never lists it");
    assert.ok(src.split(OP).length - 1 <= 1, "named at most once (PR 1047 adds the Demo entry; this change adds none)");
    for (const f of ["../../tofu/modules/product-stack/seed.tf", "../../tofu/modules/product-stack/demo_seed.tf"]) {
      assert.ok(!readFileSync(fileURLToPath(new URL(f, import.meta.url)), "utf8").includes(OP), f);
    }
  });
});

describe("G5 J2' issue: output projections and logging", () => {
  it("T4 the response carries `issued` (key and ids, format-checked) for issue only; unknown keys and the hash are dropped", async () => {
    const r = rig();
    const { result } = await r.run(v2(issueArgs()));
    assert.equal(result.ok, true);
    assert.deepEqual(result.result, {
      action: "issue", ok: true, activeDirectSiteClients: 1, syntheticClientActive: true, tenantBOrgOff: true,
      issued: { clientKey: KEY, ...IDS },
    });
    assert.ok(!JSON.stringify(result).includes(HASH));
  });
  it("`issued` is dropped for every other action, even if a child emits it", () => {
    for (const action of ["ensure", "retire", "describe", "verify-pre"]) {
      const out = contract.sanitizeDirectSiteSynthResult({ action, ok: true, issued: { clientKey: KEY, ...IDS }, clientKey: KEY });
      assert.ok(!("issued" in out), action);
      assert.ok(!JSON.stringify(out).includes(KEY), action);
    }
  });
  it("a malformed `issued` fails closed: ok is false and no id is returned", () => {
    for (const issued of [undefined, null, {}, { clientKey: "not-a-key", ...IDS }, { clientKey: KEY, ...IDS, clinicIdA: "not-a-uuid" }, { clientKey: KEY, ...IDS, typeId: undefined }, { clientKey: `${KEY}\n`, ...IDS }]) {
      const out = contract.sanitizeDirectSiteSynthResult({ action: "issue", ok: true, issued });
      assert.equal(out.ok, false);
      assert.equal(out.code, "ISSUED_MALFORMED");
      assert.ok(!("issued" in out));
    }
    assert.equal(contract.sanitizeDirectSiteSynthResult({ action: "issue", ok: false, code: "FIXTURE_A_ABSENT" }).code, "FIXTURE_A_ABSENT");
  });
  it("Q-815 B3: the ids Prisma really issues (cuid, 25 chars) and UUIDs are accepted; nothing broader; failures echo no input", () => {
    const CUIDS = ["cm0abcdefghij0123456789xyz".slice(0, 25), "ckjw3e8q40000z2k9yq1f7n2a", "c000000000000000000000000"];
    for (const id of CUIDS) assert.match(id, /^c[a-z0-9]{24}$/, "fixture is cuid-shaped");
    const ok = contract.sanitizeDirectSiteSynthResult({ action: "issue", ok: true, issued: { clientKey: KEY, clinicIdA: CUIDS[0], clinicIdB: CUIDS[1], clinicIdC: CUIDS[2], clinicianId: CUIDS[0], typeId: CUIDS[1] } });
    assert.equal(ok.ok, true);
    assert.equal(ok.issued.clinicIdA, CUIDS[0]);
    const mixed = contract.sanitizeDirectSiteSynthResult({ action: "issue", ok: true, issued: { clientKey: KEY, ...IDS, clinicIdA: CUIDS[0] } });
    assert.equal(mixed.ok, true);
    const BAD = [
      "", " ", "c", CUIDS[0].slice(1), `${CUIDS[0]}x`, `${CUIDS[0]}\n`, `\n${CUIDS[0]}`, CUIDS[0].toUpperCase(), `x${CUIDS[0].slice(1)}`,
      "cm0abcdefghij0123456789xy-", "cm0abcdefghij0123456789xy/", "../etc/passwd", "clinic-a1", "1 OR 1=1", "'; DROP TABLE \"Clinic\";--", "c' OR '1'='1xxxxxxxxxxxxxx",
      "cm0abcdefghij0123456789xyz?x=1", "cm0abcdefghij012345678%2f", "ABCDEF00-0000-4000-8000-000000000001", `${UUID(1)}\n`, "00000000-0000-4000-8000-00000000000g", 12345, null, {}, ["cm0abcdefghij0123456789xy"],
    ];
    for (const bad of BAD) {
      for (const f of ["clinicIdA", "clinicIdB", "clinicIdC", "clinicianId", "typeId"]) {
        const out = contract.sanitizeDirectSiteSynthResult({ action: "issue", ok: true, issued: { clientKey: KEY, ...IDS, [f]: bad } });
        assert.equal(out.ok, false, `${f}=${JSON.stringify(bad)}`);
        assert.equal(out.code, "ISSUED_MALFORMED");
        assert.deepEqual(Object.keys(out).sort(), ["action", "code", "ok"], "no issued ids and no echoed input");
        if (typeof bad === "string" && bad.length > 3) assert.ok(!JSON.stringify(out).includes(bad.trim()));
      }
    }
  });
  it("T14 the hash, the client key, the ids and the db password appear in NO stdout or stderr line of the handler, also when the child prints them and when it fails", async () => {
    for (const exit of [0, 1]) {
      const r = rig(ENV, { exit });
      const { result, out } = await r.run(v2(issueArgs()));
      assert.deepEqual(result.steps, [{ name: "direct-site-synth", exit }], "the child ran (not vacuous)");
      assert.ok(out.length > 0, "something was logged");
      for (const line of out) assert.ok(!leaksAny(line) && !line.includes("dbpass-123456"), `log line leaks: ${line.slice(0, 90)}`);
      if (exit) assert.equal(result.ok, false);
    }
  });
  it("T4 the log line is a projection: action, exit, runId, ok, code, counts. Nothing else", async () => {
    const r = rig();
    const { out } = await r.run(v2(issueArgs()));
    const line = out.find((l) => l.startsWith("[demo-seed] direct-site-synth"));
    assert.ok(line, "the projection line exists");
    assert.equal(line, "[demo-seed] direct-site-synth issue exit 0 runId 26120001 ok=true activeDirectSiteClients=1 syntheticClientActive=true tenantBOrgOff=true");
    assert.ok(!/issued|clientKey|secretHash|clinicId/.test(line));
  });
  it("the log projection of a refusal carries the stable code", async () => {
    const r = rig(ENV, { exit: 3, line: `DIRECT_SITE_SYNTH_RESULT ${JSON.stringify({ action: "issue", ok: false, code: "FOREIGN_DIRECT_SITE_CLIENT_ACTIVE", activeDirectSiteClients: 2 })}` });
    const { result, out } = await r.run(v2(issueArgs()));
    assert.equal(result.ok, false);
    assert.equal(result.result.code, "FOREIGN_DIRECT_SITE_CLIENT_ACTIVE");
    assert.ok(out.some((l) => l === "[demo-seed] direct-site-synth issue exit 3 runId 26120001 ok=false code=FOREIGN_DIRECT_SITE_CLIENT_ACTIVE activeDirectSiteClients=2"), out.join("\n"));
  });
  it("directSiteSynthLogLine never prints a value outside its allowlist (hostile result object)", () => {
    const line = contract.directSiteSynthLogLine({ action: "issue", exit: 0, runId: "9", result: { action: "issue", ok: true, code: "X Y", clientKey: KEY, issued: { clientKey: KEY }, activeDirectSiteClients: "1; rm", syntheticClientActive: "true", snapshot: { a: 1 } } });
    assert.ok(!line.includes(KEY) && !line.includes("rm") && !line.includes("snapshot"), line);
    assert.equal(contract.directSiteSynthLogLine({ action: "retire", exit: 1, runId: "9", result: null }), "[demo-seed] direct-site-synth retire exit 1 runId 9 result=none");
  });
  it("the shared contract states that a hash, never a secret, may cross (pinned comment edited on purpose)", () => {
    const src = readFileSync(fileURLToPath(new URL("../db-seed/seed-contract.mjs", import.meta.url)), "utf8");
    assert.match(src, /a hash, never a secret, may cross/);
    assert.ok(!/The secret never crosses this contract: no argument carries it/.test(src));
  });
});

describe("G5 J2' issue: replay of the same payload (T25)", () => {
  it("re-delivery runs the same CLI with the same environment each time: nothing in the handler makes a second delivery differ", async () => {
    const a = rig();
    const b = rig();
    const ra = await a.run(v2(issueArgs()));
    const rb = await b.run(v2(issueArgs()));
    assert.deepEqual(ra.result, rb.result);
    assert.deepEqual(a.calls[0].env.DIRECT_SITE_SYNTH_SECRET_HASH, b.calls[0].env.DIRECT_SITE_SYNTH_SECRET_HASH);
  });
});
