import assert from "node:assert/strict";
import net from "node:net";
import { describe, it } from "node:test";
import { PILOT_HOSTS, isTestBaseUrl, egressVerdict, forbiddenEnvKeys, gate, parseLsof, refuses, scrubbedEnv } from "./lib.mjs";
import fs from "node:fs";
import path from "node:path";
import { REPO } from "./lib.mjs";

const LSOF = `COMMAND  PID USER   FD   TYPE DEVICE SIZE/OFF NODE NAME
node    1 u   20u  IPv4 0x1      0t0  TCP 127.0.0.1:3000 (LISTEN)
node    1 u   21u  IPv4 0x2      0t0  TCP 127.0.0.1:3000->127.0.0.1:50001 (ESTABLISHED)
node    1 u   22u  IPv4 0x3      0t0  TCP 127.0.0.1:51000->127.0.0.1:5671 (ESTABLISHED)
node    1 u   23u  IPv4 0x4      0t0  TCP 127.0.0.1:51001->127.0.0.1:5671 (ESTABLISHED)`;

describe("business-only journey harness", () => {
  it("parses lsof and accepts only database sockets; callers of the API's own port are ignored", () => {
    const v = egressVerdict(parseLsof(LSOF), [5671], 3000);
    assert.equal(v.ok, true); assert.equal(v.seen, 2);
  });
  it("NEGATIVE: a socket to anything but the database fails the egress verdict", () => {
    const v = egressVerdict(parseLsof(LSOF + "\nnode 1 u 24u IPv4 0x5 0t0 TCP 127.0.0.1:51002->10.0.0.9:443 (ESTABLISHED)"), [5671], 3000);
    assert.equal(v.ok, false); assert.equal(v.bad.length, 1);
  });
  it("an unavailable lsof is reported as not inspected, never as green", () => {
    assert.equal(egressVerdict(null, [5671]).ok, null);
  });
  it("scrubbedEnv removes every Marketplace variable of the profile, even when the parent shell has them", () => {
    const dirty = Object.fromEntries(forbiddenEnvKeys().map((k) => [k, "x"])); dirty.KIORLY_MARKETPLACE_EXTRA = "x"; dirty.KEEP_ME = "1";
    const env = scrubbedEnv(dirty);
    for (const k of forbiddenEnvKeys()) assert.ok(!(k in env), k);
    assert.ok(!("KIORLY_MARKETPLACE_EXTRA" in env)); assert.equal(env.KEEP_ME, "1");
  });
  it("refusing mode points the Marketplace variables only at closed loopback ports", async () => {
    const env = scrubbedEnv({}, {}, { refusing: true });
    for (const k of ["KIORLY_OUTBOX_WEBHOOK_URL", "KIORLY_API_BASE_URL"]) {
      const u = new URL(env[k]); assert.equal(u.hostname, "127.0.0.1"); assert.equal(await refuses(u.hostname, Number(u.port)), true);
    }
  });
  it("refuses() is true for a closed port and false for a listener (so the absent check can fail)", async () => {
    const srv = net.createServer(); await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    assert.equal(await refuses("127.0.0.1", srv.address().port), false);
    srv.close();
    assert.equal(await refuses("127.0.0.1", 1), true);
  });
  it("gate: a failed step or a missing required PASS is red; NOT_LOCAL is allowed only for steps not required", () => {
    assert.equal(gate([{ id: "S01", status: "PASS" }, { id: "S10", status: "NOT_LOCAL" }], ["S01"]).ok, true);
    assert.equal(gate([{ id: "S01", status: "FAIL" }], ["S01"]).ok, false);
    assert.equal(gate([{ id: "S01", status: "NOT_LOCAL" }], ["S01"]).ok, false);
    assert.deepEqual(gate([], ["S01"]).missing, ["S01"]);
  });
  it("steps.json lists the 20 steps in order; only S10 and S11 are not local", () => {
    const { steps } = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/business-only/journey/steps.json"), "utf8"));
    assert.deepEqual(steps.map((s) => s.n), Array.from({ length: 20 }, (_, i) => i + 1));
    assert.deepEqual(steps.filter((s) => s.kind !== "LOCAL").map((s) => s.id), ["S10", "S11"]);
  });
  it("base URL guard accepts the TEST host and loopback, refuses everything else (W512)", () => {
    for (const ok of ["https://staging.test.kiorly.com/api/v1", "https://STAGING.Test.Kiorly.COM/api/v1", "https://staging.test.kiorly.com:8443/api/v1", "http://127.0.0.1:3000/api/v1"]) assert.equal(isTestBaseUrl(ok), true, ok);
    for (const bad of ["https://clinics.kiorly.com/api/v1", "https://api.kiorly.com", "https://clinic.kiorly.com/api/v1", "https://pilot.test.kiorly.com/api", "https://live.test.kiorly.com/api",
      "https://prod.test.kiorly.com/api", "https://x.huawei.test.kiorly.com/api", "http://clinics.test.kiorly.com/api", "https://u:p@clinics.test.kiorly.com/api", "https://test.kiorly.com.evil.example/api", "http://127.0.0.2:3000", "nonsense"])
      assert.equal(isTestBaseUrl(bad), false, bad);
  });
});

describe("W529 extra test hosts", () => {
  it("accepts only the exact host named in BO_EXTRA_TEST_HOSTS, never a pattern, and still refuses prod-like names", () => {
    const prev = process.env.BO_EXTRA_TEST_HOSTS;
    try {
      delete process.env.BO_EXTRA_TEST_HOSTS;
      assert.equal(isTestBaseUrl("https://d1abc.cloudfront.net/api/v1"), false);
      process.env.BO_EXTRA_TEST_HOSTS = "d1abc.cloudfront.net";
      assert.equal(isTestBaseUrl("https://d1abc.cloudfront.net/api/v1"), true);
      assert.equal(isTestBaseUrl("https://d2xyz.cloudfront.net/api/v1"), false);
      process.env.BO_EXTRA_TEST_HOSTS = "live.example.com";
      assert.equal(isTestBaseUrl("https://live.example.com/api/v1"), false);
    } finally { if (prev === undefined) delete process.env.BO_EXTRA_TEST_HOSTS; else process.env.BO_EXTRA_TEST_HOSTS = prev; }
  });
});

describe("Q-787 pilot-host denial (fail closed, no real data)", () => {
  const withEnv = (value, fn) => {
    const prev = process.env.BO_EXTRA_TEST_HOSTS;
    try { if (value === undefined) delete process.env.BO_EXTRA_TEST_HOSTS; else process.env.BO_EXTRA_TEST_HOSTS = value; fn(); }
    finally { if (prev === undefined) delete process.env.BO_EXTRA_TEST_HOSTS; else process.env.BO_EXTRA_TEST_HOSTS = prev; }
  };
  it("refuses the pilot host in every spelling (the pilot is Dr Ahmed's live tenant)", () => {
    withEnv(undefined, () => {
      for (const bad of [
        "https://clinics.test.kiorly.com/api/v1", "https://clinics.test.kiorly.com", "https://CLINICS.TEST.KIORLY.COM/api/v1",
        "https://clinics.test.kiorly.com:443/api/v1", "https://clinics.test.kiorly.com:8443/api/v1", "https://clinics.test.kiorly.com./api/v1",
        "https://api.clinics.test.kiorly.com/api/v1", "https://a.b.clinics.test.kiorly.com/api/v1", "https://clinics.test.kiorly.com%2e/api/v1",
        "https://clinics\u3002test\u3002kiorly\u3002com/api/v1", "https://\uFF43linics.test.kiorly.com/api/v1", "https://clinics.test.kiorly.com\\@evil.example/api/v1",
        "https://clinics.test.kiorly.com@staging.test.kiorly.com/api/v1", "https://staging.test.kiorly.com@clinics.test.kiorly.com/api/v1",
      ]) assert.equal(isTestBaseUrl(bad), false, bad);
    });
  });
  it("the operator allow-list can never re-admit the pilot host or a sub-host", () => {
    withEnv("clinics.test.kiorly.com,api.clinics.test.kiorly.com,CLINICS.TEST.KIORLY.COM", () => {
      for (const bad of ["https://clinics.test.kiorly.com/api/v1", "https://api.clinics.test.kiorly.com/api/v1", "https://clinics.test.kiorly.com:8443/x"])
        assert.equal(isTestBaseUrl(bad), false, bad);
    });
  });
  it("F1: the legacy pilot CloudFront host is denied too, in every spelling, and no allow-list entry re-admits it", () => {
    const legacy = ["https://d92iz83i79c05.cloudfront.net/api/v1", "https://d92iz83i79c05.cloudfront.net", "https://D92IZ83I79C05.CloudFront.NET:443/api/v1", "https://d92iz83i79c05.cloudfront.net:8443/x", "https://x.d92iz83i79c05.cloudfront.net/api/v1", "https://d92iz83i79c05.cloudfront.net./api/v1"];
    withEnv(undefined, () => { for (const bad of legacy) assert.equal(isTestBaseUrl(bad), false, bad); });
    withEnv("d92iz83i79c05.cloudfront.net,D92IZ83I79C05.CLOUDFRONT.NET,x.d92iz83i79c05.cloudfront.net", () => { for (const bad of legacy) assert.equal(isTestBaseUrl(bad), false, bad); });
  });
  it("F2: the deny list wins over any env-provided allow extension, for every pilot host, and an unrelated extra host still works", () => {
    withEnv("clinics.test.kiorly.com,d92iz83i79c05.cloudfront.net,d1abc.cloudfront.net", () => {
      for (const h of PILOT_HOSTS) assert.equal(isTestBaseUrl(`https://${h}/api/v1`), false, h);
      assert.equal(isTestBaseUrl("https://d1abc.cloudfront.net/api/v1"), true);
    });
  });
  it("PILOT_HOSTS lists exactly the two pilot hosts already named in the repo (no new value)", () => {
    assert.deepEqual([...PILOT_HOSTS].sort(), ["clinics.test.kiorly.com", "d92iz83i79c05.cloudfront.net"]);
  });
  it("refuses lookalike, suffix, IDN, trailing-dot and non-kiorly .test. hosts (fail closed)", () => {
    withEnv(undefined, () => {
      for (const bad of [
        "https://clinics.test.kiorly.com.evil.example/api/v1", "https://clinics-test.kiorly.com/api/v1", "https://clinicsXtest.kiorly.com/api/v1",
        "https://evilclinics.test.kiorly.com.attacker.io/api", "https://x.test.example.org/api/v1", "https://x.test.evil.example/api/v1",
        "https://staging.test.kiorly.com./api/v1", "https://staging..test.kiorly.com/api/v1", "https://xn--clinics-9ya.test.kiorly.com/api/v1",
        "https://clinic\u0455.test.kiorly.com/api/v1", "https://staging.test.kiorly.com.cn/api", "https://kiorly.com/api", "https://test.kiorly.com/api",
        "ftp://staging.test.kiorly.com/api", "//staging.test.kiorly.com/api", "https://[::1]/api", "http://localhost:3000", "http://127.0.0.1.evil.example:3000",
        "", "   ", "https://",
      ]) assert.equal(isTestBaseUrl(bad), false, bad);
    });
  });
  it("designated TEST forms still pass: loopback, <label>.test.kiorly.com except the pilot, and an exact allow-listed host", () => {
    withEnv("d1abc.cloudfront.net", () => {
      for (const ok of ["http://127.0.0.1:3000/api/v1", "https://staging.test.kiorly.com/api/v1", "https://d1abc.cloudfront.net/api/v1", "https://D1ABC.cloudfront.net:443/api/v1"])
        assert.equal(isTestBaseUrl(ok), true, ok);
      assert.equal(isTestBaseUrl("https://d1abc.cloudfront.net./api/v1"), false);
      assert.equal(isTestBaseUrl("https://d1abc.cloudfront.net.evil.example/api/v1"), false);
    });
  });
});
