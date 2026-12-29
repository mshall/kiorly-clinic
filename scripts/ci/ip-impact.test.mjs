// Q-431 P2 (V22.5-D2, design section 5 + 13.1): trusted IP-impact rules + evaluator. Offline: scratch git repositories only; no secret, no network, no real
// protected term. Every fixture path/marker is synthetic (Kiorly public paths only).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALWAYS_AFFECTED, SCHEMA, globToRegExp, classify } from "./ip-impact.mjs";

const EVAL = join(dirname(fileURLToPath(import.meta.url)), "ip-impact.mjs");
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const repos = [];
function newRepo(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ip-impact-"));
  repos.push(dir);
  git(dir, "init", "-q"); git(dir, "config", "user.email", "synthetic@example.test"); git(dir, "config", "user.name", "synthetic");
  const base = { "index.js": "export const base = 1;\n", "apps/api/src/base.ts": "export const b = 1;\n", "apps/api/src/base.spec.ts": "export const t = 1;\n", ...files };
  for (const [f, c] of Object.entries(base)) write(dir, f, c);
  git(dir, "add", "-A"); git(dir, "commit", "-qm", "base", "--no-gpg-sign");
  return { dir, baseSha: git(dir, "rev-parse", "HEAD") };
}
function write(dir, rel, content) {
  const p = join(dir, rel); mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
}
function change(dir, edits) {
  for (const [rel, content] of Object.entries(edits)) {
    if (content === null) execFileSync("git", ["rm", "-q", rel], { cwd: dir }); else write(dir, rel, content);
  }
  git(dir, "add", "-A"); git(dir, "commit", "-qm", "change", "--no-gpg-sign");
  return git(dir, "rev-parse", "HEAD");
}
function run(dir, { baseSha, headSha, rules, extra = [] } = {}) {
  const head = headSha ?? git(dir, "rev-parse", "HEAD");
  const args = [EVAL, "--base", baseSha, "--head", head, "--root", dir, ...(rules ? ["--rules", rules] : []), ...extra];
  const r = spawnSync("node", args, { cwd: dir, encoding: "utf8" });
  let json = null; try { json = JSON.parse(r.stdout); } catch { /* a usage error prints no JSON */ }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, json };
}
const hasRule = (j, id) => j.rule_ids.includes(id);
const hasClass = (j, c) => j.path_classes.includes(c);

test("P2 output schema is deterministic and complete for an unaffected test/scratch change", () => {
  const { dir, baseSha } = newRepo();
  change(dir, { "apps/api/src/new.spec.ts": "export const spec = true;\n", "scratch/notes.txt": "ordinary internal note\n" });
  const a = run(dir, { baseSha }); const b = run(dir, { baseSha });
  assert.equal(a.status, 0); assert.equal(a.stdout, b.stdout, "same input must produce byte-identical output");
  const j = a.json;
  assert.equal(j.schema, SCHEMA); assert.equal(j.version, 1);
  assert.equal(j.base_sha, baseSha); assert.equal(j.head_sha, git(dir, "rev-parse", "HEAD"));
  assert.equal(j.affected, false); assert.equal(j.floor_hit, false);
  assert.deepEqual(j.rule_ids, []); assert.deepEqual(j.path_classes, []);
  assert.equal(j.files, 2); assert.match(j.policy_sha256, /^[0-9a-f]{64}$/);
});

const positives = [
  [".github/workflows/new.yml", "on: push\n", ["trust-floor", "ci-workflows"], "trust-floor", true],
  ["scripts/separation/note.md", "# note\n", ["trust-floor", "governance-scripts"], "governance-scripts", true],
  ["package.json", '{"name":"x"}\n', ["shared-packages"], "shared-packages", false],
  ["_docs/flags/new.md", "# flag\n", ["generated-docs", "public-docs"], "generated-docs", false],
  ["tokens/new.json", "{}\n", ["product-paths"], "product-paths", false],
  ["apps/web/public/asset.txt", "asset\n", ["public-artifacts"], "public-artifacts", false],
  ["apps/api/src/message.ts", "export const msg = 'hello';\n", ["product-surface-source"], "product-surface-source", false],
  ["_docs/guide.md", "# guide\n", ["public-docs"], "public-docs", false],
  ["scripts/ci/ip-impact-rules.json", '{"schema":"kiorly.ip-impact-rules/1"}\n', ["trust-floor", "trust-policy"], "trust-policy", true],
];
test("P2 every trigger class matches its synthetic fixture (expected rules, class and floor flag)", () => {
  for (const [rel, content, rules, cls, floor] of positives) {
    const { dir, baseSha } = newRepo();
    change(dir, { [rel]: content });
    const r = run(dir, { baseSha });
    assert.equal(r.status, 0, rel);
    assert.equal(r.json.affected, true, `${rel} must be affected`);
    for (const id of rules) assert.ok(hasRule(r.json, id), `${rel}: rule ${id} in ${JSON.stringify(r.json.rule_ids)}`);
    assert.ok(hasClass(r.json, cls), `${rel}: class ${cls} in ${JSON.stringify(r.json.path_classes)}`);
    assert.equal(r.json.floor_hit, floor, `${rel}: floor_hit`);
    assert.equal(r.json.files, 1, rel);
  }
});

test("P2 product-content markers on added lines are affected; a deletion cannot introduce content", () => {
  const { dir, baseSha } = newRepo({ "vendor/legacy.txt": "old\n" });
  change(dir, { "vendor/legacy.txt": null, "apps/web/src/view.ts": "export const v = 1;\nregisterProductBrand('x', {});\n" });
  const r = run(dir, { baseSha });
  assert.equal(r.json.affected, true);
  assert.ok(hasRule(r.json, "product-content"), JSON.stringify(r.json.rule_ids));
  assert.ok(hasClass(r.json, "product-content"));
});

test("P2 renaming a trigger path to a non-trigger path and deleting a rule path are affected", () => {
  const a = newRepo({ "_docs/guide.md": "# guide\n" });
  mkdirSync(join(a.dir, "misc"), { recursive: true });
  execFileSync("git", ["mv", "_docs/guide.md", "misc/guide.md"], { cwd: a.dir }); git(a.dir, "add", "-A"); git(a.dir, "commit", "-qm", "rename", "--no-gpg-sign");
  const ra = run(a.dir, { baseSha: a.baseSha });
  assert.equal(ra.json.affected, true); assert.ok(hasRule(ra.json, "public-docs"));
  const b = newRepo({ "_docs/guide.md": "# guide\n" });
  change(b.dir, { "_docs/guide.md": null });
  const rb = run(b.dir, { baseSha: b.baseSha });
  assert.equal(rb.json.affected, true); assert.ok(hasRule(rb.json, "public-docs"));
});

test("P2 self-exemption attempts stay affected and the hard-coded floor cannot be disabled by rules data", () => {
  const a = newRepo();
  change(a.dir, { "scripts/ci/ip-impact.mjs": "// candidate edit\n" });
  assert.equal(run(a.dir, { baseSha: a.baseSha }).json.affected, true);
  // A candidate rules file that empties the rules (and tries to disable the floor) still cannot exempt a floor path.
  const b = newRepo();
  const rogue = join(b.dir, "rogue-rules.json");
  writeFileSync(rogue, JSON.stringify({ schema: "kiorly.ip-impact-rules/1", version: 1, disableFloor: true, floor: [], pathRules: [], contentRules: [] }));
  change(b.dir, { ".github/workflows/new.yml": "on: push\n" });
  const rb = run(b.dir, { baseSha: b.baseSha, rules: rogue });
  assert.equal(rb.json.affected, true); assert.equal(rb.json.floor_hit, true);
  assert.ok(hasRule(rb.json, "trust-floor"));
  assert.ok(ALWAYS_AFFECTED.includes(".github/**"), "floor is hard-coded in the evaluator");
});

test("P2 fail closed: empty diff, unreadable diff and unparseable rules are affected", () => {
  const { dir, baseSha } = newRepo();
  const empty = run(dir, { baseSha, headSha: baseSha });
  assert.equal(empty.status, 0); assert.equal(empty.json.affected, true, "empty diff must be affected (fail closed)");
  assert.ok(hasRule(empty.json, "empty-diff"));
  const bad = run(dir, { baseSha: "0".repeat(40), headSha: baseSha });
  assert.equal(bad.status, 0); assert.equal(bad.json.affected, true, "unreadable diff must be affected");
  assert.ok(hasRule(bad.json, "diff-unreadable") || hasRule(bad.json, "evaluator-error"), JSON.stringify(bad.json.rule_ids));
  const ruleFile = join(dir, "broken-rules.json"); writeFileSync(ruleFile, "{not json");
  change(dir, { "apps/api/src/base.ts": "export const b = 2;\n" });
  const broken = run(dir, { baseSha, rules: ruleFile });
  assert.equal(broken.status, 0); assert.equal(broken.json.affected, true, "unparseable rules must be affected");
  assert.ok(hasRule(broken.json, "rules-unreadable"));
});

test("P2 a binary change inside a content-rule scope is affected (fail closed); glob semantics hold", () => {
  const { dir, baseSha } = newRepo();
  write(dir, "apps/docs/diagram.bin", Buffer.from([0, 1, 2, 0, 3]));
  git(dir, "add", "-A"); git(dir, "commit", "-qm", "binary", "--no-gpg-sign");
  const r = run(dir, { baseSha });
  assert.equal(r.json.affected, true); assert.ok(hasRule(r.json, "product-content"), JSON.stringify(r.json.rule_ids));
  assert.ok(globToRegExp("apps/*/package.json").test("apps/api/package.json"));
  assert.ok(!globToRegExp("apps/*/package.json").test("apps/api/sub/package.json"));
  assert.ok(globToRegExp("**/brand/**").test("apps/web/src/brand/x.ts"));
  assert.ok(globToRegExp("_docs/**").test("_docs/a/b.md"));
  // classify() is pure: a synthetic change list classifies without git
  const c = classify([{ status: "M", path: "tokens/x.json" }], { pathRules: [{ id: "product-paths", class: "product-paths", globs: ["tokens/**"] }], contentRules: [] });
  assert.equal(c.floorHit, false); assert.deepEqual(c.ruleIds, ["product-paths"]); assert.deepEqual(c.pathClasses, ["product-paths"]);
});

test.after(() => { for (const d of repos) rmSync(d, { recursive: true, force: true }); });
