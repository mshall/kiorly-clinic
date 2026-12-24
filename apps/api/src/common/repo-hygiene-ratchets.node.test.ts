/* G01 governance guards (cheap, additive, zero-baseline or shrink-only). Each block protects a "never X" rule of the execution contract with a check that fails
   when the rule is broken, and carries a self-test proving the detector catches a synthetic offender. Nothing here relaxes an existing gate.
   Baselines are the state of main on 26 Dec 2026. A baseline may only go DOWN: lowering is a normal edit, raising needs an explicit reviewed decision.
   Scope limits are stated per block: a pattern scan cannot prove the absence of every form of the offence. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, it } from "node:test";

const root = join(__dirname, "..", "..", "..", "..");
/** Files of the checkout, found by walking (no child process: the app-test guard forbids it), skipping git data, dependencies and build or report output that is never tracked. */
const SKIP_DIR = /^(node_modules|\.git|dist.*|coverage|playwright-report|test-results|cdk\.out|\.pgdata|\.data|uploads|reports|\.sync|\.agents|\.tmp-wt|\.wt-.*|\.next|\.turbo)$/;
const walk = (dir: string, out: string[] = []): string[] => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIR.test(e.name)) walk(join(dir, e.name), out); }
    else if (e.isFile() && statSync(join(dir, e.name)).size < 2_000_000) out.push(relative(root, join(dir, e.name)).split(sep).join("/"));
  }
  return out;
};
const tracked: string[] = walk(root);
const read = (f: string): string => {
  try { return readFileSync(join(root, f), "utf8"); } catch { return ""; }
};
const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|tgz|gz|mp4|mov|svg|pem|bin)$|(^|\/)package-lock\.json$/i;
const isTestFile = (f: string) => /(\.test\.|\.spec\.)[cm]?[jt]sx?$/.test(f) || (/(^|\/)e2e\//.test(f) && /\.[cm]?[jt]sx?$/.test(f));
const testFiles = tracked.filter(isTestFile);

/* ---------- 1. tests are never suppressed, focused or weakened to a tautology ---------- */
const SKIP = /\b(?:it|test|describe|suite)\.(?:skip|todo)\(|\bx(?:it|describe|test)\(|\{\s*skip\s*:\s*(?:true|["'`])/g;
const ONLY = /\b(?:it|test|describe|suite)\.only\(|\b(?:fit|fdescribe)\(/;
const TAUTOLOGY = /expect\(\s*(?:true|1)\s*\)\.(?:toBe|toEqual|toStrictEqual)\(\s*(?:true|1)\s*\)|assert(?:\.strict)?\.(?:ok|equal|strictEqual)\(\s*(?:true|1)\s*(?:,\s*(?:true|1)\s*)?\)|assert\(\s*true\s*\)/;
/** Shrink-only baseline: conditional environment skips in browser e2e specs (need a private stack or seed). A new skip anywhere fails; a removed one lowers the baseline. */
const SKIP_BASELINE: Record<string, number> = {
  "apps/web/e2e/growth-workspace.spec.ts": 2,
  "apps/web/e2e/hf-access-levels-audit.spec.ts": 1,
  "apps/web/e2e/mfa-forced-enrollment.spec.ts": 1,
  "apps/web/e2e/on07-rep-console.spec.ts": 1,
  "apps/web/e2e/onboarding-phase1b.spec.ts": 1,
  "apps/web/e2e/pl06-nav-sidebar.spec.ts": 2,
  "apps/web/e2e/qa01-golden-flow.spec.ts": 1,
  "apps/web/e2e/quick-setup-shots.spec.ts": 1,
  "apps/web/e2e/sb03-read-only.spec.ts": 2,
  "apps/web/e2e/sb06-price-impact.spec.ts": 1,
  "apps/web/e2e/signin-edge.spec.ts": 1,
  "apps/web/e2e/v42-command-center.spec.ts": 1,
  "apps/web/e2e/wc2-world-class-rows.spec.ts": 1,
};
const SKIP_TOTAL_CEILING = 16;
const count = (re: RegExp, s: string) => (s.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`)) ?? []).length;

describe("test suppression ratchet (never suppress a failed test, never weaken assertions)", () => {
  it("no focused test (.only, fit, fdescribe) exists in any test or e2e file", () => {
    assert.deepEqual(testFiles.filter((f) => ONLY.test(read(f))), []);
  });
  it("no new skipped or todo test: skip markers per file never exceed the baseline", () => {
    const now: Record<string, number> = {};
    for (const f of testFiles) { const n = count(SKIP, read(f)); if (n > 0) now[f] = n; }
    const grown = Object.entries(now).filter(([f, n]) => n > (SKIP_BASELINE[f] ?? 0)).map(([f, n]) => `${f}: ${n} > ${SKIP_BASELINE[f] ?? 0}`);
    assert.deepEqual(grown, []);
    assert.ok(Object.values(now).reduce((a, b) => a + b, 0) <= SKIP_TOTAL_CEILING, "total skip markers exceed the ceiling");
    assert.ok(Object.values(SKIP_BASELINE).reduce((a, b) => a + b, 0) <= SKIP_TOTAL_CEILING, "the baseline itself was raised above the ceiling");
  });
  it("no tautological assertion (always-true expectation) exists in a test file", () => {
    assert.deepEqual(testFiles.filter((f) => TAUTOLOGY.test(read(f))), []);
  });
  it("no workflow runs a test command with || true, and no required PR workflow branches on a skip-ci token", () => {
    const bad: string[] = [];
    for (const f of tracked.filter((x) => /^\.github\/workflows\/.*\.ya?ml$/.test(x))) {
      read(f).split("\n").forEach((l, i) => {
        if (/(npm (run )?test|node --test|playwright test|test:unit|test:integration|jest)/.test(l) && /\|\|\s*(true|:)\b/.test(l)) bad.push(`${f}:${i + 1} test command masked with || true`);
        if (/^\s*-?\s*if:/.test(l) && /skip[ _-]?ci|ci[ _-]?skip/i.test(l)) bad.push(`${f}:${i + 1} job condition keyed on a skip token`);
      });
    }
    assert.deepEqual(bad, []);
  });
  it("detectors catch synthetic offenders", () => {
    // Offending snippets are assembled at run time so this file never contains one (it is itself scanned).
    const dot = ".";
    assert.ok(ONLY.test(`it${dot}only('x', () => {})`) && ONLY.test(`${"f"}describe('x'`));
    assert.equal(count(SKIP, `it${dot}skip('a'); ${"x"}it('b'); test${dot}todo('c'); run({ skip: ${"true"} })`), 4);
    assert.ok(TAUTOLOGY.test(`expect(${"true"}).toBe(${"true"})`) && TAUTOLOGY.test(`assert${dot}ok(${"true"})`) && TAUTOLOGY.test(`assert${dot}equal(1, 1)`));
    assert.ok(!TAUTOLOGY.test("assert.ok(result.ok)"));
  });
});

/* ---------- 2. shrink-only allow-lists never grow ("never whitelist a new regression") ---------- */
describe("existing ratchet baselines and allow-lists never grow", () => {
  it("tenant-id scan baseline total and file count stay at or below the pinned ceilings", () => {
    const b = JSON.parse(read("apps/api/src/common/isolation-checks/tenant-id-scan-baseline.json")) as { total: number; files: Record<string, number> };
    assert.ok(b.total <= 1108, `baseline total ${b.total} > 1108`);
    assert.ok(Object.keys(b.files).length <= 218, "baseline file count grew");
    assert.ok(Object.values(b.files).reduce((a, c) => a + c, 0) <= 1108, "sum of per-file counts grew");
  });
  it("body-id sweep unmapped allow-list stays at or below its ceiling", () => {
    const n = count(/\{ key: "/g, read("apps/api/src/common/isolation-checks/body-id-sweep-allowlist.ts"));
    assert.ok(n <= 75 && n > 0, `unmapped allow-list has ${n} entries (ceiling 75)`);
  });
  it("time-fixture allow-lists and the secret-scan baseline stay at or below their ceilings", () => {
    assert.ok(Object.keys((JSON.parse(read("apps/api/src/common/time-fixture-allowlist.json")) as { files: object }).files).length <= 0);
    assert.ok(Object.keys((JSON.parse(read("apps/api/src/common/time-fixture-e2e-allowlist.json")) as { files: object }).files).length <= 2);
    assert.ok((JSON.parse(read(".gitleaks-baseline.json")) as unknown[]).length <= 19);
  });
});

/* ---------- 3. no placeholder scripts ---------- */
/** Shrink-only baseline: one known no-op script (the pre-deploy database backup step is disabled; RDS automated backups stay on, and the routine-LIVE guard class demands its own restore-point evidence). Never add to this list. */
const PLACEHOLDER_BASELINE = ["scripts/cicd-pre-deploy-backup.sh"];
const SCRIPT_DIRS = /^(scripts|launch-gates|tools)\/.*\.(sh|mjs|js|py)$/;
/** A script whose only effective statements are echo/printf/exit 0/true/: is a placeholder, as is one that declares itself unimplemented. */
export const isPlaceholderScript = (src: string): boolean => {
  const body = src.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && !l.startsWith("//") && !/^set\s+-/.test(l));
  const noop = body.length > 0 && body.every((l) => /^(echo|printf)\b/.test(l) || /^exit\s+0$/.test(l) || /^(true|:)$/.test(l));
  return noop || /\b(TODO:? ?implement|FIXME:? ?implement|placeholder script|stub script)\b/i.test(src);
};
describe("no placeholder scripts (a script must do what its name says)", () => {
  it("only the known baseline script is a placeholder", () => {
    const hits = tracked.filter((f) => SCRIPT_DIRS.test(f) && isPlaceholderScript(read(f))).sort();
    assert.deepEqual(hits, PLACEHOLDER_BASELINE);
  });
  it("detector catches synthetic placeholders and passes a real script", () => {
    assert.ok(isPlaceholderScript('#!/usr/bin/env bash\necho "SKIP"\nexit 0\n'));
    assert.ok(isPlaceholderScript("#!/usr/bin/env bash\n# TODO: implement the restore\nset -e\nrm -rf x\n"));
    assert.ok(!isPlaceholderScript("#!/usr/bin/env bash\nset -euo pipefail\nnpm audit --omit=dev --audit-level=high\n"));
  });
});

/* ---------- 4. public repository hygiene: no secret material, no env files, no private keys ---------- */
/** Known token formats only (zero baseline). Generic high-entropy scanning stays with the weekly secret scan; this is the per-PR floor. */
const SECRET_PATTERNS: ReadonlyArray<[string, RegExp]> = [
  ["private key block", /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----\s*[A-Za-z0-9+\/=]{40,}/],
  ["AWS access key id", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b/],
  ["Slack token", /\bxox[baprs]-[0-9A-Za-z-]{20,}/],
  ["live payment key", /\bsk_live_[0-9A-Za-z]{16,}/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["npm auth token", new RegExp(["_auth", "Token=(?!\\$\\{)\\S+"].join(""))],
];
const SECRET_FILE = /(^|\/)\.env(?:\.[\w.-]+)?$(?<!\.(?:example|sample|template))|\.(p12|pfx|key|tfstate)$|(^|\/)id_(rsa|ed25519)$/;
const secretHits = (name: string, src: string): string[] =>
  SECRET_PATTERNS.filter(([, re]) => { const m = src.match(re); return m !== null && !/EXAMPLE|example|xxxx|YOUR/i.test(m[0]); }).map(([label]) => `${name}: ${label}`);
describe("public repository hygiene (secrets, keys, env files)", () => {
  it("no tracked file carries a known secret token format", () => {
    const hits = tracked.filter((f) => !BINARY.test(f)).flatMap((f) => secretHits(f, read(f)));
    assert.deepEqual(hits, []);
  });
  it("no tracked env, key-store, state or private-key file", () => {
    assert.deepEqual(tracked.filter((f) => SECRET_FILE.test(f)), []);
  });
  it("detectors catch synthetic secrets and ignore documented examples", () => {
    const fake = ["gh", "p_", "a".repeat(36)].join("");
    assert.deepEqual(secretHits("x", `token=${fake}`), ["x: GitHub token"]);
    const header = ["-----BEGIN ", "PRIVATE KEY-----"].join("");
    assert.deepEqual(secretHits("x", `${header}\n${"A".repeat(64)}`), ["x: private key block"]);
    assert.deepEqual(secretHits("x", `poison = ["${header}"]`), [], "a bare header inside a synthetic list is not key material");
    assert.deepEqual(secretHits("x", "AKIAIOSFODNN7EXAMPLE"), []);
    assert.ok(SECRET_FILE.test(".env.production") && SECRET_FILE.test("infra/terraform.tfstate") && !SECRET_FILE.test(".env.example"));
  });
});

/* ---------- 5. no encoded legacy identifiers (never evade a naming check by encoding) ---------- */
/** The retired brand word is assembled at run time so this file itself contains no form of it. Plain mentions are the naming gate's job (additive cutover is in progress);
    this block only fails on a word that is hidden from a plain-text search: split by a concatenation, escaped, encoded, reversed, split by invisible characters or spelled with look-alikes. */
const WORD = ["ki", "orex"].join("");
const forms = (w: string): string[] => [w, w[0].toUpperCase() + w.slice(1), w.toUpperCase()];
export const encodedLegacyHits = (src: string): string[] => {
  const hits: string[] = [];
  for (const w of forms(WORD)) {
    for (let i = 1; i < w.length; i++) if (new RegExp(`["'\`]${w.slice(0, i)}["'\`]\\s*\\+\\s*["'\`]${w.slice(i)}["'\`]`).test(src)) hits.push("split concatenation");
    if (src.includes(Buffer.from(w).toString("base64").replace(/=+$/, ""))) hits.push("base64");
    if (src.toLowerCase().includes(Buffer.from(w).toString("hex"))) hits.push("hex");
    if (new RegExp(w.split("").map((c) => `\\\\(?:u00|x)${c.charCodeAt(0).toString(16)}`).join("(?:.{0,0})")).test(src.toLowerCase())) hits.push("escape sequence");
    if (src.includes(w.split("").reverse().join("")) ) hits.push("reversed");
  }
  if (new RegExp(`fromCharCode\\(\\s*${[...WORD].map((c) => c.charCodeAt(0)).join("\\s*,\\s*")}`).test(src)) hits.push("char codes");
  const invisible = new RegExp([...WORD].join("[\\u200B-\\u200D\\u2060\\u00AD\\uFEFF]*"), "i");
  const m = src.match(invisible);
  if (m && /[\u200B-\u200D\u2060\u00AD\uFEFF]/.test(m[0])) hits.push("invisible characters");
  const alike: Record<string, string> = { i: "iіı1", o: "oо0", e: "eе3" };
  const look = new RegExp([...WORD].map((c) => `[${alike[c] ?? c}]`).join(""), "gi");
  for (const x of src.match(look) ?? []) if (x.toLowerCase() !== WORD) hits.push("look-alike spelling");
  return [...new Set(hits)];
};
describe("no encoded legacy identifier hides from the naming checks", () => {
  it("no tracked source or config file spells the retired word in an encoded or disguised form", () => {
    const offenders = tracked.filter((f) => !BINARY.test(f) && !/\.md$/.test(f) && !/^Docs?\//.test(f)).flatMap((f) => encodedLegacyHits(read(f)).map((h) => `${f}: ${h}`));
    assert.deepEqual(offenders, []);
  });
  it("detector catches each disguise and ignores unrelated text", () => {
    const cases: Array<[string, string]> = [
      [`const n = "${WORD.slice(0, 2)}" + "${WORD.slice(2)}";`, "split concatenation"],
      [Buffer.from(WORD).toString("base64"), "base64"],
      [Buffer.from(WORD).toString("hex"), "hex"],
      [WORD.split("").reverse().join(""), "reversed"],
      [[...WORD].join("\u200b"), "invisible characters"],
      [WORD.replace("i", "1"), "look-alike spelling"],
    ];
    for (const [src, label] of cases) assert.ok(encodedLegacyHits(src).includes(label), `missed: ${label}`);
    assert.deepEqual(encodedLegacyHits("const clinic = 'kiorly'; // plain brand text"), []);
  });
});
