import assert from "node:assert/strict";
import net from "node:net";
import { describe, it } from "node:test";
import { PILOT_HOSTS, classifyBaseUrl, classifyComposedUrl, isLocalOrCiPgUrl, isLoopbackPgUrl, isTestBaseUrl, egressVerdict, forbiddenEnvKeys, gate, parseLsof, refuses, scrubbedEnv } from "./lib.mjs";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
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

/** Q-787 review B1: URL-parsing tricks must never reach a pilot host. Offline parsing only: nothing here opens a socket. One parser (lib.mjs) serves Node and both shell guards. */
describe("Q-787 B1: authority-delimiter and encoding tricks fail closed against every pilot host", () => {
  const forms = (h) => [
    `https://${h}?@a.test.kiorly.com`, `https://${h}?x=@a.test.kiorly.com`, `https://${h}#@a.test.kiorly.com`, `https://${h}\\@a.test.kiorly.com`, `https://${h}\\a.test.kiorly.com`,
    `https://${h}%40a.test.kiorly.com`, `https://${h}%2e`, `https://${h}%2E/api/v1`, `https://${h.replace(/\./g, "%2e")}/api/v1`, `https://%63linics.test.kiorly.com/api/v1`,
    `https://a.test.kiorly.com@${h}`, `https://a.test.kiorly.com:x@${h}/api/v1`, `https://user:pw@${h}/api/v1`, `https://@${h}/api/v1`,
    `https://${h}\t/api/v1`, `https://${h}\n/api/v1`, `https://${h}\r\n/api/v1`, `https://${h}\u0000/api/v1`, `https://${h}\u00a0/api/v1`, ` https://${h}/api/v1`, `https://${h} /api/v1`, `ht\ttps://${h}/api/v1`,
    `https://${h}.`, `https://${h}./api/v1`, `https://${h.toUpperCase()}/api/v1`, `https://${h.toUpperCase()}.:443/api/v1`, `https://${h}:443/api/v1`, `https://${h}:8443`, `https://${h}:`, `https://${h}:99999/x`,
    `https://x.${h}/api/v1`, `https://x.y.${h}/api/v1`, `https://${h}/api/v1?host=a.test.kiorly.com`, `https://${h}/api/v1#a.test.kiorly.com`,
    `//${h}/api/v1`, `https:${h}/api/v1`, `https:\\\\${h}`, `HTTPS://${h}/`,
  ];
  it("every form is refused by isTestBaseUrl and classified pilot or refuse, with and without BO_EXTRA_TEST_HOSTS naming the pilot", () => {
    const withEnvX = (v, fn) => { const old = process.env.BO_EXTRA_TEST_HOSTS; if (v === undefined) delete process.env.BO_EXTRA_TEST_HOSTS; else process.env.BO_EXTRA_TEST_HOSTS = v; try { fn(); } finally { if (old === undefined) delete process.env.BO_EXTRA_TEST_HOSTS; else process.env.BO_EXTRA_TEST_HOSTS = old; } };
    for (const env of [undefined, PILOT_HOSTS.join(","), PILOT_HOSTS.map((h) => `x.${h}`).join(",")]) withEnvX(env, () => {
      for (const h of PILOT_HOSTS) for (const f of forms(h)) { assert.equal(isTestBaseUrl(f), false, JSON.stringify(f)); assert.notEqual(classifyBaseUrl(f), "ok", JSON.stringify(f)); }
    });
  });
  it("a plain pilot host is classified pilot; a delimiter form naming a pilot host is also labelled pilot (never ok)", () => {
    for (const h of PILOT_HOSTS) { assert.equal(classifyBaseUrl(`https://${h}/api/v1`), "pilot"); assert.equal(classifyBaseUrl(`https://${h}?@a.test.kiorly.com`), "pilot"); assert.equal(classifyBaseUrl(`https://${h}%40a.test.kiorly.com`), "pilot"); }
  });
  it("non-pilot odd forms are refused too: query, fragment, backslash, percent, whitespace, control, non-ASCII, userinfo, IPv4 and IPv6 literals", () => {
    for (const bad of ["https://staging.test.kiorly.com?x=1", "https://staging.test.kiorly.com/api#f", "https://staging.test.kiorly.com\\api", "https://staging.test.kiorly.com/%2e%2e/x", "https://staging.test.kiorly.com/a b",
      "https://staging.test.kiorly.com/\tapi", "https://staging.test.kiorly.com/\napi", "https://staging.test.kiorly.com/\u0000", "https://staging.test.kiorly.com/\u00e9", "https://a@staging.test.kiorly.com/api", "https://127.0.0.1/api", "http://[::1]:3000/api", "http://[::ffff:127.0.0.1]:3000/api", "http://127.0.0.1@clinics.test.kiorly.com:3000/api", "http://2130706433/api", "http://0x7f.0.0.1:3000/api"])
      assert.notEqual(classifyBaseUrl(bad), "ok", JSON.stringify(bad));
  });
  it("designated forms still classify ok", () => {
    for (const good of ["http://127.0.0.1:3000/api/v1", "https://staging.test.kiorly.com/api/v1", "https://STAGING.test.kiorly.com:8443/api/v1", "https://staging.test.kiorly.com"]) assert.equal(classifyBaseUrl(good), "ok", good);
  });
  it("CLI: node lib.mjs --classify-url prints the class (exit 0 only for ok), so the shell guards share this one parser", () => {
    const lib = path.join(path.dirname(new URL(import.meta.url).pathname), "lib.mjs");
    const run = (u, env = {}) => spawnSync("node", [lib, "--classify-url", u], { encoding: "utf8", env: { ...process.env, BO_EXTRA_TEST_HOSTS: "", ...env } });
    const ok = run("https://staging.test.kiorly.com/api/v1"); assert.equal(ok.status, 0); assert.equal(ok.stdout.trim(), "ok");
    const p = run("https://d92iz83i79c05.cloudfront.net?@a.test.kiorly.com", { BO_EXTRA_TEST_HOSTS: "d92iz83i79c05.cloudfront.net" }); assert.equal(p.status, 3); assert.equal(p.stdout.trim(), "pilot");
    const r = run("https://evil.example/api"); assert.equal(r.status, 3); assert.equal(r.stdout.trim(), "refuse");
    const none = spawnSync("node", [lib, "--classify-url"], { encoding: "utf8" }); assert.equal(none.status, 3); assert.equal(none.stdout.trim(), "refuse");
  });
});

// Q-787 review P2-1: the URL that is actually fetched is base + suffix. The composed URL is parsed and its hostname must be the guarded base host.
describe("classifyComposedUrl (Q-787 P2-1: composed URL, not only the base)", () => {
  const BASE = "https://good.test.kiorly.com";
  it("the userinfo trick through the API prefix is refused and labelled pilot (the composed host would be the pilot)", () => {
    assert.equal(classifyBaseUrl(BASE), "ok");
    for (const h of PILOT_HOSTS) {
      assert.equal(classifyComposedUrl(BASE, `@${h}/x/provider/website/sites/S1/publication`), "pilot", h);
      assert.equal(classifyComposedUrl(BASE, `@${h}`), "pilot", h);
    }
  });
  it("every suffix that can change the authority is refused: @ backslash : ? # % whitespace control non-ASCII, no leading slash, '//' network-path", () => {
    for (const sfx of ["@evil.example/x", "\\\\evil.example", "\\@x", ":8443/x", ":@x", "?x=1", "#f", "%40x", "/a b", "/a\tb", "/a\nb", "/\u00e9", "api/v1", "x", "/a@b", "/a:b"])
      assert.notEqual(classifyComposedUrl(BASE, sfx), "ok", JSON.stringify(sfx));
  });
  it("a base that is already refused stays refused whatever the suffix", () => {
    for (const b of ["https://evil.example", "https://clinics.test.kiorly.com", "", undefined]) assert.notEqual(classifyComposedUrl(b, "/api/v1"), "ok", String(b));
  });
  it("designated bases with a normal prefix and path stay ok, and the composed hostname equals the base hostname", () => {
    for (const [b, sfx] of [[BASE, "/api/v1/provider/website/sites/site-1/publication"], [`${BASE}/`, "/api/v1/health/ready"], ["http://127.0.0.1:3000", "/api/v1/health/ready"], [BASE, ""], [BASE, "/"]])
      assert.equal(classifyComposedUrl(b, sfx), "ok", `${b} + ${sfx}`);
  });
  it("a non-string suffix is refused", () => { assert.notEqual(classifyComposedUrl(BASE, undefined), "ok"); assert.notEqual(classifyComposedUrl(BASE, 5), "ok"); });
  it("CLI: --classify-composed <base> <suffix> shares the parser (exit 0 only for ok)", () => {
    const lib = path.join(path.dirname(new URL(import.meta.url).pathname), "lib.mjs");
    const run = (b, x) => spawnSync("node", [lib, "--classify-composed", b, x], { encoding: "utf8", env: { ...process.env, BO_EXTRA_TEST_HOSTS: "" } });
    const ok = run(BASE, "/api/v1/x"); assert.equal(ok.status, 0); assert.equal(ok.stdout.trim(), "ok");
    const p = run(BASE, "@clinics.test.kiorly.com/x"); assert.equal(p.status, 3); assert.equal(p.stdout.trim(), "pilot");
    const none = spawnSync("node", [lib, "--classify-composed", BASE], { encoding: "utf8" }); assert.equal(none.status, 3); assert.notEqual(none.stdout.trim(), "ok");
  });

  it("Q-889 JOURNEY_PG_URL guard: parses the URL and accepts only loopback/CI Postgres; the @-in-path bypass is refused", () => {
    for (const ok of [
      "postgresql://postgres@127.0.0.1:5671/postgres",
      "postgres://cms:cms@localhost:5432/cms",
      "postgresql://u:p@postgres:5432/db",
      "postgresql://u@[::1]:5432/db",
    ]) assert.equal(isLocalOrCiPgUrl(ok), true, `expected accepted: ${ok}`);
    for (const bad of [
      "postgresql://evil.invalid/x@localhost:5/p",
      "postgresql://localhost@evil.invalid:5432/db",
      "postgresql://localhost.evil.test/db",
      "postgresql://127.0.0.1.evil.test/db",
      "postgresql://postgres.evil.test/db",
      "postgres",
      "http://localhost:5432/db",
      "mysql://localhost/db",
      "not a url",
      "",
      null,
      // Q-889 M-1: pg honours query parameters/fragments and odd raw strings; every one is refused.
      "postgresql://u@localhost:5432/db?host=evil.invalid",
      "postgres://u@127.0.0.1/db?host=evil.invalid",
      "postgresql://u@localhost/db?port=6000",
      "postgresql://u@localhost/db?%68ost=evil.invalid",
      "postgresql://u@localhost/db?host=localhost&host=evil.invalid",
      "postgresql://u@localhost/db?host=/var/run/x",
      "postgresql://u@localhost/db#frag",
      " postgresql://evil.invalid\\@localhost/db",
      "postgresql://u@localhost/db\n",
    ]) assert.equal(isLocalOrCiPgUrl(bad), false, `expected refused: ${String(bad)}`);
    // Upper-case hosts/schemes are normalised and accepted; the CI service name is exact (look-alikes refused above).
    for (const ok of ["postgresql://u@LOCALHOST:5432/db", "POSTGRESQL://u@POSTGRES:5432/db", "postgresql://u@[::1]:5432/db"]) assert.equal(isLocalOrCiPgUrl(ok), true, `expected accepted: ${ok}`);
    // local-window is stricter: loopback only, never the compose service name.
    for (const ok of ["postgresql://u@127.0.0.1:5671/db", "postgresql://u@localhost/db", "postgresql://u@[::1]:5432/db"]) assert.equal(isLoopbackPgUrl(ok), true, `expected local accepted: ${ok}`);
    for (const bad of ["postgresql://u@postgres:5432/db", "postgresql://u@localhost/db?host=evil.invalid", "postgresql://u@localhost.evil.test/db"]) assert.equal(isLoopbackPgUrl(bad), false, `expected local refused: ${bad}`);
  });

  it("Q-889 L-3: run.mjs and local-window.mjs refuse the bypass URL before any build or database work", () => {
    const bypass = "postgresql://evil.invalid/x@localhost:5/p";
    const run = spawnSync("node", [path.join(REPO, "scripts/business-only/journey/run.mjs")], { encoding: "utf8", timeout: 15000, env: { ...process.env, JOURNEY_PG_URL: bypass } });
    assert.equal(run.status, 2); assert.match(run.stderr, /refusing: JOURNEY_PG_URL is not a local or CI database/);
    const lw = spawnSync("node", [path.join(REPO, "scripts/business-only/journey/local-window.mjs")], { encoding: "utf8", timeout: 15000, env: { ...process.env, JOURNEY_PG_URL: bypass } });
    assert.equal(lw.status, 3); assert.match(lw.stderr, /REFUSED: JOURNEY_PG_URL is not a local database/);
  });

  it("Q-889 s04-review refuses the bypass JOURNEY_PG_URL before building or touching a database", () => {
    const r = spawnSync("node", [path.join(REPO, "scripts/business-only/journey/s04-review.mjs")], {
      encoding: "utf8", timeout: 15000,
      env: { ...process.env, JOURNEY_PG_URL: "postgresql://evil.invalid/x@localhost:5/p" },
    });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /refusing: JOURNEY_PG_URL is not a local or CI database/);
  });
});
