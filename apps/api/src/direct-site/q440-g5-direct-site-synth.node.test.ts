/**
 * Q-440 G5: pure checks of the TEST-only DIRECT_SITE issuer `fixture.direct-site-synth` (no database, no network).
 * Environment refusals (production, pilot, undeclared, not a declared test environment), target host refusals (pilot hosts, plain http off loopback,
 * production-labelled hosts), refusal before any database or network access, and source-level guarantees: never a flag ON, never a gate,
 * never MFA or step-up, never a file, never a log line with the secret or the client key.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const API = process.cwd();
const SEED = path.join(API, "prisma", "direct-site-synth.seed.ts");
const CLI = path.join(API, "prisma", "direct-site-synth.cli.ts");
const load = () => import("../../prisma/direct-site-synth.seed");

const refusedCode = (f: () => unknown): string => {
  try {
    f();
  } catch (e) {
    return String((e as { code?: string }).code ?? (e as Error).name);
  }
  return "NOT_REFUSED";
};

describe("Q-440 G5 fixture.direct-site-synth: environment guard", () => {
  it("refuses every production-class name (pilot included) in any declaring variable", async () => {
    const m = await load();
    for (const name of ["prod", "production", "PROD", "prd", "live", "pilot", "Pilot_1", "prod-eu", "prod1", "live2", "pilot1"]) {
      for (const key of ["SEED_TARGET_ENV", "KIORLY_ENV", "ENV_TAG"]) {
        assert.equal(refusedCode(() => m.assertDirectSiteSynthEnvironment({ ENV_TAG: "test", [key]: name })), "ENV_PRODUCTION", `${key}=${name}`);
      }
    }
  });
  it("refuses an undeclared environment", async () => {
    const m = await load();
    for (const env of [{}, { ENV_TAG: "" }, { KIORLY_ENV: "  ", SEED_TARGET_ENV: "" }, { NODE_ENV: "test" }]) {
      assert.equal(refusedCode(() => m.assertDirectSiteSynthEnvironment(env)), "ENV_UNDECLARED", JSON.stringify(env));
    }
  });
  it("refuses any declared name that is not a TEST environment (the pilot seed function declares clinic-platform-cell)", async () => {
    const m = await load();
    for (const env of [{ SEED_TARGET_ENV: "clinic-platform-cell" }, { KIORLY_ENV: "staging" }, { ENV_TAG: "dev" }, { ENV_TAG: "preprod" }, { ENV_TAG: "test", SEED_TARGET_ENV: "clinic-platform-cell" }]) {
      assert.equal(refusedCode(() => m.assertDirectSiteSynthEnvironment(env)), "ENV_NOT_TEST", JSON.stringify(env));
    }
  });
  it("refuses a database URL that looks like production even in a declared test environment", async () => {
    const m = await load();
    assert.equal(refusedCode(() => m.assertDirectSiteSynthEnvironment({ ENV_TAG: "test", DATABASE_URL: "postgresql://u:p@clinic-prod.internal:5432/clinic" })), "DB_LOOKS_PRODUCTION");
  });
  it("accepts only the declared TEST environments", async () => {
    const m = await load();
    assert.deepEqual([...m.DIRECT_SITE_SYNTH_TEST_ENVIRONMENTS].sort(), ["demo", "kx-test", "test"]);
    for (const env of [{ ENV_TAG: "test" }, { KIORLY_ENV: "demo", SEED_TARGET_ENV: "demo" }, { SEED_TARGET_ENV: "KX-TEST" }]) {
      assert.equal(refusedCode(() => m.assertDirectSiteSynthEnvironment(env)), "NOT_REFUSED", JSON.stringify(env));
    }
  });
});

describe("Q-440 G5 fixture.direct-site-synth: target host guard", () => {
  it("refuses the pilot Clinic hosts, whatever the spelling", async () => {
    const m = await load();
    for (const u of ["https://clinics.test.kiorly.com", "https://CLINICS.test.kiorly.com/api", "https://d92iz83i79c05.cloudfront.net", "https://clinics.test.kiorly.com.:443/"]) {
      assert.equal(refusedCode(() => m.assertTargetBaseUrl(u)), "TARGET_HOST_REFUSED", u);
    }
  });
  it("refuses plain http off loopback, credentials in the URL, production-labelled hosts and garbage", async () => {
    const m = await load();
    for (const u of ["http://d1ah2uwlpk1js0.cloudfront.net", "https://user:pw@d1ah2uwlpk1js0.cloudfront.net", "https://api.prod.kiorly.com", "https://live.kiorly.com", "https://pilot-eu.example.test", "https://clinic.huawei.example", "not a url", "", "ftp://127.0.0.1"]) {
      assert.equal(refusedCode(() => m.assertTargetBaseUrl(u)), "TARGET_HOST_REFUSED", u);
    }
  });
  it("accepts an https TEST host and a loopback http host (local runs only)", async () => {
    const m = await load();
    assert.equal(m.assertTargetBaseUrl("https://d1ah2uwlpk1js0.cloudfront.net").host, "d1ah2uwlpk1js0.cloudfront.net");
    assert.equal(m.assertTargetBaseUrl("http://127.0.0.1:4555").port, "4555");
  });
  it("the Lambda contract carries the same pilot host list (one rule in two runtimes)", async () => {
    const m = await load();
    const contract = readFileSync(path.join(API, "..", "..", "infra", "lambda", "db-seed", "seed-contract.mjs"), "utf8");
    for (const h of m.DIRECT_SITE_SYNTH_PILOT_HOSTS) assert.ok(contract.includes(`"${h}"`), h);
  });
});

describe("Q-440 G5 fixture.direct-site-synth: refusal happens before any database or network access", () => {
  const exploding = new Proxy({}, { get: () => { throw new Error("database touched"); } });
  it("every action in a production, pilot or undeclared environment returns ok false with a code and touches nothing", async () => {
    const m = await load();
    let calls = 0;
    const fetch = (async () => { calls += 1; throw new Error("network touched"); }) as unknown as typeof globalThis.fetch;
    for (const env of [{ ENV_TAG: "production" }, { KIORLY_ENV: "pilot" }, {}, { SEED_TARGET_ENV: "clinic-platform-cell" }]) {
      for (const action of m.DIRECT_SITE_SYNTH_ACTIONS) {
        const r = await m.runDirectSiteSynth(exploding as never, action, { baseUrl: "https://d1ah2uwlpk1js0.cloudfront.net" }, { env, fetch });
        assert.equal(r.ok, false, `${action} ${JSON.stringify(env)}`);
        assert.match(String(r.code), /^ENV_(PRODUCTION|UNDECLARED|NOT_TEST)$/);
      }
    }
    assert.equal(calls, 0);
  });
  it("verify needs a base URL and refuses a pilot host before any access", async () => {
    const m = await load();
    for (const action of ["verify-pre", "verify-post"] as const) {
      assert.equal((await m.runDirectSiteSynth(exploding as never, action, {}, { env: { ENV_TAG: "test" } })).code, "BASE_URL_REQUIRED");
      assert.equal((await m.runDirectSiteSynth(exploding as never, action, { baseUrl: "https://clinics.test.kiorly.com" }, { env: { ENV_TAG: "test" } })).code, "TARGET_HOST_REFUSED");
    }
  });
  it("the result line is one line, prefixed, JSON", async () => {
    const m = await load();
    const line = m.formatResultLine({ action: "describe", ok: false, code: "ENV_UNDECLARED" });
    assert.ok(line.startsWith(m.DIRECT_SITE_SYNTH_RESULT_PREFIX));
    assert.ok(!line.includes("\n"));
    assert.deepEqual(JSON.parse(line.slice(m.DIRECT_SITE_SYNTH_RESULT_PREFIX.length)), { action: "describe", ok: false, code: "ENV_UNDECLARED" });
  });
});

describe("Q-440 G5 fixture.direct-site-synth: source-level guarantees", () => {
  const src = () => `${readFileSync(SEED, "utf8")}\n${readFileSync(CLI, "utf8")}`;
  it("never switches a flag ON: the only flag write is the org OFF row of tenant B", () => {
    const s = src();
    assert.ok(!/enabled:\s*true/.test(s), "no `enabled: true` anywhere");
    const writes = s.match(/tenantFeatureFlag\.(upsert|create|update|updateMany|createMany)\(/g) ?? [];
    assert.equal(writes.length, 1, "exactly one TenantFeatureFlag write");
    assert.match(s, /tenantFeatureFlag\.upsert\([\s\S]{0,400}enabled:\s*false[\s\S]{0,200}enabled:\s*false/);
  });
  it("never records or revokes a gate, never touches MFA or step-up, never edits a control-plane value", () => {
    const s = src();
    for (const re of [/flagGateEvidence/i, /\/gate/i, /recordGate/i, /mfa/i, /step-?up/i, /flagValue/i, /launchState/i, /UNMANAGED_/]) assert.ok(!re.test(s), String(re));
    assert.ok(!/kiorlyFlagSnapshot\.(upsert|create|update|delete)/.test(s), "the persisted snapshot is read only");
  });
  it("never writes a file and never logs a secret-bearing value", () => {
    const s = src();
    for (const re of [/writeFile/, /appendFile/, /createWriteStream/, /from "node:fs"/, /from "fs"/]) assert.ok(!re.test(s), String(re));
    for (const line of s.split("\n").filter((l) => /console\.(log|error|warn|info)|process\.(stdout|stderr)\.write/.test(l))) {
      assert.ok(!/secret|clientKey|headers|signed/i.test(line), `log line: ${line.trim()}`);
    }
  });
  it("signs with @kiorly/contracts (no local HMAC copy)", () => {
    const s = readFileSync(SEED, "utf8");
    assert.match(s, /from "@kiorly\/contracts"/);
    assert.match(s, /signKiorlyRequest/);
    assert.ok(!/createHmac/.test(s));
  });
});

// G5 J2' (design rev 1, review record 92a30d21a): action `issue` stores a runner-computed bcrypt HASH. No database, no network.
describe("G5 J2' fixture.direct-site-synth issue: refusals before any database or network access", () => {
  const exploding = new Proxy({}, { get: () => { throw new Error("database touched"); } });
  // a syntactically valid cost-12 bcrypt hash of a throwaway value (not a real credential)
  const HASH = "$2b$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234567890".slice(0, 60);
  const fetchNever = (async () => { throw new Error("network touched"); }) as unknown as typeof globalThis.fetch;
  it("`issue` is a declared action", async () => {
    const m = await load();
    assert.ok((m.DIRECT_SITE_SYNTH_ACTIONS as readonly string[]).includes("issue"));
  });
  it("issue in a production, pilot or undeclared environment returns ok false with a code and touches nothing", async () => {
    const m = await load();
    for (const env of [{ ENV_TAG: "production" }, { KIORLY_ENV: "pilot" }, {}, { SEED_TARGET_ENV: "clinic-platform-cell" }]) {
      const r = await m.runDirectSiteSynth(exploding as never, "issue", { secretHash: HASH } as never, { env, fetch: fetchNever });
      assert.equal(r.ok, false, JSON.stringify(env));
      assert.match(String(r.code), /^ENV_(PRODUCTION|UNDECLARED|NOT_TEST)$/);
    }
  });
  it("issue needs a well-formed cost-12 bcrypt hash; anything else is refused before the database", async () => {
    const m = await load();
    const bad = [undefined, "", "secret-not-a-hash", HASH.replace("$2b$12$", "$2y$12$"), HASH.replace("$2b$12$", "$2b$10$"), HASH.slice(0, 59), `${HASH}x`, HASH.slice(0, 30) + "!" + HASH.slice(31)];
    for (const secretHash of bad) {
      const r = await m.runDirectSiteSynth(exploding as never, "issue", { secretHash } as never, { env: { ENV_TAG: "test" }, fetch: fetchNever });
      assert.equal(r.ok, false);
      assert.equal(r.code, secretHash === undefined || secretHash === "" ? "SECRET_HASH_REQUIRED" : "SECRET_HASH_MALFORMED", String(secretHash));
      if (secretHash) assert.ok(!JSON.stringify(r).includes(secretHash), "the value is never echoed");
    }
  });
  it("a secretHash on any other action is refused before the database; a baseUrl on issue too", async () => {
    const m = await load();
    for (const action of ["ensure", "retire", "describe", "verify-pre", "verify-post"] as const) {
      const r = await m.runDirectSiteSynth(exploding as never, action, { secretHash: HASH, baseUrl: "https://d1ah2uwlpk1js0.cloudfront.net" } as never, { env: { ENV_TAG: "test" }, fetch: fetchNever });
      assert.equal(r.ok, false, action);
      assert.equal(r.code, "SECRET_HASH_NOT_ACCEPTED", action);
    }
    const r = await m.runDirectSiteSynth(exploding as never, "issue", { secretHash: HASH, baseUrl: "https://d1ah2uwlpk1js0.cloudfront.net" } as never, { env: { ENV_TAG: "test" }, fetch: fetchNever });
    assert.equal(r.code, "BASE_URL_NOT_ACCEPTED");
  });
  it("the CLI reads the hash from the environment only, validates it again and writes one line that never contains it", async () => {
    const m = await load();
    const lines: string[] = [];
    const code = await m.runDirectSiteSynthCli({ ENV_TAG: "test", DIRECT_SITE_SYNTH_ACTION: "issue", DIRECT_SITE_SYNTH_SECRET_HASH: "not-a-hash", DIRECT_SITE_SYNTH_RUN_ID: "7" }, (l) => lines.push(l), (() => ({ $disconnect: async () => undefined })) as never);
    assert.equal(code, 3, "a refusal");
    assert.equal(lines.length, 1);
    assert.ok(lines[0]!.startsWith(m.DIRECT_SITE_SYNTH_RESULT_PREFIX) && !lines[0]!.includes("not-a-hash"));
    assert.match(lines[0]!, /SECRET_HASH_MALFORMED/);
  });
  it("source: the issue path never creates a secret, never logs, and the hash is read from the environment only (not argv)", () => {
    const s = readFileSync(SEED, "utf8");
    const cli = readFileSync(CLI, "utf8");
    const fn = s.slice(s.indexOf("async function issue("), s.indexOf("type Probe"));
    assert.ok(fn.length > 200, "the issue function is found");
    assert.ok(!/generateClientSecret/.test(fn));
    assert.ok(!/console\.|process\.std(out|err)|process\.argv/.test(fn));
    assert.match(cli + s, /DIRECT_SITE_SYNTH_SECRET_HASH/);
    assert.ok(!/process\.argv/.test(cli + s));
  });
});
