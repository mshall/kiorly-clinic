// Q-431 P2 (V22.5-D2, design section 5 + 13.1): trusted IP-impact rules + evaluator. Offline: scratch git repositories only; no secret, no network, no real
// protected term. Every fixture path/marker is synthetic (Kiorly public paths only).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALWAYS_AFFECTED, SCHEMA, globToRegExp, classify, validateRules } from "./ip-impact.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const EVAL = join(HERE, "ip-impact.mjs");
const RULES = join(HERE, "ip-impact-rules.json");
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
    if (content === null) execFileSync("git", ["rm", "-q", "--", rel], { cwd: dir }); else write(dir, rel, content);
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
  [".github/workflows/new.yml", "on: push\n", ["trust-floor", "ci-workflows"], "ci-workflows", true],
  ["scripts/separation/note.md", "# note\n", ["trust-floor", "governance-scripts"], "governance-scripts", true],
  ["scripts/ci/foo.mjs", "export const x = 1;\n", ["trust-floor", "ci-workflows", "governance-scripts"], "governance-scripts", true],
  ["scripts/mailbox/mailbox-filename-lint.mjs", "export const x = 1;\n", ["governance-scripts"], "governance-scripts", false],
  ["scripts/kimi-mailbox/kimi-mailbox.mjs", "export const x = 1;\n", ["governance-scripts"], "governance-scripts", false],
  ["package.json", '{"name":"x"}\n', ["trust-floor", "shared-packages"], "shared-packages", true],
  ["_docs/flags/new.md", "# flag\n", ["trust-floor", "generated-docs", "public-docs"], "generated-docs", true],
  ["_docs/separation/plan.md", "# plan\n", ["trust-floor"], "trust-floor", true],
  ["tokens/new.json", "{}\n", ["product-paths"], "product-paths", false],
  ["apps/web/public/asset.txt", "asset\n", ["public-artifacts"], "public-artifacts", false],
  ["apps/api/src/message.ts", "export const msg = 'hello';\n", ["product-surface-source"], "product-surface-source", false],
  ["_docs/guide.md", "# guide\n", ["trust-floor", "public-docs"], "public-docs", true],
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

test("P2 the hard-coded floor is the full design 5.1 list and covers _docs/separation, shared packages and public docs", () => {
  const expected = [
    ".github/**", "scripts/ci/**", "scripts/separation/**", "scripts/admin-separation/**", ".githooks/**", "scripts/install-git-hooks.sh",
    "scripts/claims-check.*", "scripts/mailbox-*", "launch-gates/**", "tools/**", "package.json", "package-lock.json", "apps/*/package.json",
    "apps/*/package-lock.json", "vendor/**", "packages/**", "platform/**", "_docs/**", "Docs/**", "Design/**", "README*", "AGENTS.md", "CLAUDE.md",
    "CHANGELOG*",
  ];
  assert.deepEqual([...ALWAYS_AFFECTED].sort(), [...expected].sort(), "floor must equal design 5.1 point 2 (no omissions)");
  for (const p of ["_docs/separation/plan.md", "package.json", "package-lock.json", "apps/api/package.json", "apps/api/package-lock.json", "vendor/x.tgz", "packages/x/index.ts", "platform/x.ts", "Docs/x.md", "Design/x.ts", "README.md", "AGENTS.md", "CLAUDE.md", "CHANGELOG.md"]) {
    const c = classify([{ status: "M", path: p }], {});
    assert.equal(c.floorHit, true, p); assert.deepEqual(c.ruleIds, ["trust-floor"], p); assert.deepEqual(c.pathClasses, ["trust-floor"], p);
  }
  // The review finding: an ordinary edit under _docs/separation/** must NOT be "unaffected" (floor covers it; public-docs excludes it).
  const { dir, baseSha } = newRepo();
  change(dir, { "_docs/separation/plan.md": "# plan\n" });
  const r = run(dir, { baseSha });
  assert.equal(r.json.affected, true); assert.equal(r.json.floor_hit, true);
  assert.ok(hasRule(r.json, "trust-floor")); assert.ok(!hasRule(r.json, "public-docs"));
});

test("P2 product-content markers on added lines are affected; a deletion cannot introduce content; ++-prefixed added lines count", () => {
  const { dir, baseSha } = newRepo({ "vendor/legacy.txt": "old\n" });
  change(dir, { "vendor/legacy.txt": null, "apps/web/src/view.ts": "export const v = 1;\nregisterProductBrand('x', {});\n" });
  const r = run(dir, { baseSha });
  assert.equal(r.json.affected, true);
  assert.ok(hasRule(r.json, "product-content"), JSON.stringify(r.json.rule_ids));
  assert.ok(hasClass(r.json, "product-content"));
  // Deleted lines only: the marker existed in the base and was removed; deletion cannot introduce exposure.
  const del = newRepo({ "scratch/old.txt": "brandRegistry\n" });
  change(del.dir, { "scratch/old.txt": null });
  const rd = run(del.dir, { baseSha: del.baseSha });
  assert.equal(rd.json.affected, false); assert.deepEqual(rd.json.rule_ids, []);
  // An added line whose CONTENT starts with "++" appears as "+++..." in the diff; it is still an added line (a ++/+++ header test would drop it).
  const plus = newRepo({ "scratch/notes.txt": "ordinary\n" });
  change(plus.dir, { "scratch/notes.txt": "ordinary\n++brandRegistry\n" });
  const rp = run(plus.dir, { baseSha: plus.baseSha });
  assert.equal(rp.json.affected, true, "++-prefixed added line must be scanned");
  assert.deepEqual(rp.json.rule_ids, ["product-content"]);
});

test("P2 literal pathspecs: filenames with pathspec magic, spaces or newlines cannot hide added content lines", () => {
  const { dir, baseSha } = newRepo();
  const names = [":(exclude)*", "scratch/with space.txt", "scratch/new\nline.txt"];
  for (const n of names) write(dir, n, "brandRegistry\n");
  git(dir, "add", "-A"); git(dir, "commit", "-qm", "special names", "--no-gpg-sign");
  const r = run(dir, { baseSha });
  assert.equal(r.status, 0);
  assert.equal(r.json.affected, true, "special filenames must be scanned");
  assert.equal(r.json.files, names.length, "all special paths must be in the complete diff");
  assert.ok(hasRule(r.json, "product-content"), JSON.stringify(r.json.rule_ids));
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

test("P2 fail closed: empty diff, unreadable diff, unparseable and structurally malformed rules are affected", () => {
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
  // Structurally invalid entries must not be silently skipped: every malformed variant is rules-unreadable / affected.
  const baseRules = JSON.parse(readFileSync(RULES, "utf8"));
  const malformed = [
    { ...baseRules, pathRules: [null], contentRules: [] },
    { ...baseRules, pathRules: [{ id: "x", globs: "tokens/**" }], contentRules: [] },
    { ...baseRules, pathRules: [{ id: "x", globs: ["tokens/**"], exclude: "tokens/keep/**" }], contentRules: [] },
    { ...baseRules, pathRules: [], contentRules: [{ id: "c", globs: ["**/*"], markers: [] }] },
    { ...baseRules, pathRules: [], contentRules: [{ id: "c", globs: ["**/*"], markers: "brandRegistry" }] },
    { ...baseRules, pathRules: [{ id: "x", globs: ["tokens/**"] }, { id: "x", globs: ["Docs/**"] }], contentRules: [] },
  ];
  assert.equal(validateRules(baseRules), true);
  for (const [i, rules] of malformed.entries()) {
    const f = join(dir, `malformed-${i}.json`); writeFileSync(f, JSON.stringify(rules));
    const r = run(dir, { baseSha, rules: f });
    assert.equal(r.status, 0, `malformed-${i}`);
    assert.equal(r.json.affected, true, `malformed-${i} must be affected`);
    assert.ok(hasRule(r.json, "rules-unreadable"), `malformed-${i}: ${JSON.stringify(r.json.rule_ids)}`);
    assert.equal(validateRules(rules), false, `validateRules malformed-${i}`);
  }
});

test("P2 refs resolve once to full SHAs in output, and policy_sha256 binds both rules bytes and evaluator bytes", () => {
  const { dir, baseSha } = newRepo();
  change(dir, { "apps/api/src/base.ts": "export const b = 2;\n" });
  const head = git(dir, "rev-parse", "HEAD");
  const r = run(dir, { baseSha: baseSha.slice(0, 10), headSha: "HEAD" });
  assert.equal(r.status, 0);
  assert.equal(r.json.base_sha, baseSha, "short base input must be echoed as the resolved full SHA");
  assert.equal(r.json.head_sha, head, "symbolic head input must be echoed as the resolved full SHA");
  assert.equal(r.json.affected, true);
  // Rules bytes: same classification, extra harmless field changes the digest.
  const rulesVariant = join(dir, "rules-variant.json");
  writeFileSync(rulesVariant, JSON.stringify({ ...JSON.parse(readFileSync(RULES, "utf8")), note: "digest probe" }));
  const rv = run(dir, { baseSha, rules: rulesVariant });
  assert.notEqual(rv.json.policy_sha256, r.json.policy_sha256, "rules bytes must change policy_sha256");
  // Evaluator bytes: run a byte-modified copy of the evaluator on the same diff and rules.
  const evalCopy = join(dir, "ip-impact-copy.mjs");
  writeFileSync(evalCopy, readFileSync(EVAL, "utf8") + "\n// digest probe\n");
  const re = spawnSync("node", [evalCopy, "--base", baseSha, "--head", head, "--root", dir, "--rules", RULES], { cwd: dir, encoding: "utf8" });
  const je = JSON.parse(re.stdout);
  assert.notEqual(je.policy_sha256, r.json.policy_sha256, "evaluator bytes must change policy_sha256");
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
  assert.ok(globToRegExp("**/foo").test("foo")); assert.ok(globToRegExp("**/foo").test("a/b/foo"));
  assert.ok(!globToRegExp("foo/**").test("foo")); assert.ok(globToRegExp("foo/**").test("foo/a"));
  assert.ok(globToRegExp("a?c").test("abc")); assert.ok(!globToRegExp("a?c").test("a/c"));
  assert.ok(globToRegExp("a+b(c).ts").test("a+b(c).ts")); assert.ok(!globToRegExp("a+b(c).ts").test("aab(c).ts"));
  // classify() is pure: a synthetic change list classifies without git
  const c = classify([{ status: "M", path: "tokens/x.json" }], { pathRules: [{ id: "product-paths", class: "product-paths", globs: ["tokens/**"] }], contentRules: [] });
  assert.equal(c.floorHit, false); assert.deepEqual(c.ruleIds, ["product-paths"]); assert.deepEqual(c.pathClasses, ["product-paths"]);
});


// ── IR CHANGES_REQUESTED at 19001936 (2026-12-29T1200Z): two fail-open paths, reproduced with this head's evaluator ──────────────
test("IR 1200Z finding 1: a pathname that is not valid UTF-8 fails closed instead of silently hiding the change", () => {
  const { dir, baseSha } = newRepo();
  // A filename byte 0xff cannot be written through the worktree on every filesystem; write the entry through the index (the reviewer's reproduction).
  const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: dir, input: "brandRegistry\n" }).toString().trim();
  const entry = Buffer.concat([Buffer.from(`100644 ${blob}\tscratch/x`), Buffer.from([0xff]), Buffer.from(".ts\0")]);
  execFileSync("git", ["update-index", "-z", "--index-info"], { cwd: dir, input: entry });
  execFileSync("git", ["commit", "-qm", "non-utf8 path", "--no-gpg-sign"], { cwd: dir });
  const r = run(dir, { baseSha });
  assert.equal(r.status, 0);
  assert.equal(r.json.affected, true, "a non-UTF-8 path must fail closed, never report unaffected");
  assert.ok(hasRule(r.json, "diff-unreadable") || hasRule(r.json, "evaluator-error"), JSON.stringify(r.json.rule_ids));
});

test("IR 1200Z finding 2: ambient git settings cannot hide added content (color.ui=always, GIT_EXTERNAL_DIFF, diff.external)", () => {
  // color.ui=always: ANSI colour codes would wrap every @@ and added line, so the added-line parser sees no hunk.
  const a = newRepo({ "scratch/notes.txt": "ordinary\n" });
  change(a.dir, { "scratch/notes.txt": "ordinary\nbrandRegistry\n" });
  git(a.dir, "config", "color.ui", "always");
  const ca = run(a.dir, { baseSha: a.baseSha });
  assert.equal(ca.status, 0);
  assert.equal(ca.json.affected, true, "color.ui=always must not hide added lines");
  assert.ok(hasRule(ca.json, "product-content"), JSON.stringify(ca.json.rule_ids));
  // GIT_EXTERNAL_DIFF: an external diff program replaces git's own diff output.
  const b = newRepo({ "scratch/notes.txt": "ordinary\n" });
  change(b.dir, { "scratch/notes.txt": "ordinary\nbrandRegistry\n" });
  const rb = spawnSync("node", [EVAL, "--base", b.baseSha, "--head", git(b.dir, "rev-parse", "HEAD"), "--root", b.dir, "--rules", RULES], { cwd: b.dir, encoding: "utf8", env: { ...process.env, GIT_EXTERNAL_DIFF: "/bin/false" } });
  const jb = JSON.parse(rb.stdout);
  assert.equal(jb.affected, true, "GIT_EXTERNAL_DIFF must not hide added lines");
  assert.ok(hasRule(jb, "product-content"), JSON.stringify(jb.rule_ids));
  // diff.external in local config (same idea, config path).
  const c = newRepo({ "scratch/notes.txt": "ordinary\n" });
  change(c.dir, { "scratch/notes.txt": "ordinary\nbrandRegistry\n" });
  git(c.dir, "config", "diff.external", "/bin/false");
  const cc = run(c.dir, { baseSha: c.baseSha });
  assert.equal(cc.json.affected, true, "diff.external must not hide added lines");
  assert.ok(hasRule(cc.json, "product-content"), JSON.stringify(cc.json.rule_ids));
});

test("IR 1200Z finding 1b: a mode-only change is readable without added lines; an empty per-file diff with a changed blob fails closed", () => {
  // Mode-only (same blob): no content change -> unaffected outside every rule, and never diff-unreadable.
  const a = newRepo({ "scratch/tool.sh": "echo ok\n" });
  chmodSync(join(a.dir, "scratch/tool.sh"), 0o755);
  git(a.dir, "add", "-A"); git(a.dir, "commit", "-qm", "mode-only", "--no-gpg-sign");
  const ra = run(a.dir, { baseSha: a.baseSha });
  assert.equal(ra.status, 0);
  assert.equal(ra.json.affected, false, "mode-only outside any rule adds no content");
  assert.deepEqual(ra.json.rule_ids, []);
  // A mode-only change on a floor path is still affected by the path.
  const b = newRepo({ "scripts/ci/tool.sh": "echo ok\n" });
  chmodSync(join(b.dir, "scripts/ci/tool.sh"), 0o755);
  git(b.dir, "add", "-A"); git(b.dir, "commit", "-qm", "mode-only floor", "--no-gpg-sign");
  const rb = run(b.dir, { baseSha: b.baseSha });
  assert.equal(rb.json.affected, true); assert.ok(hasRule(rb.json, "trust-floor"));
  // A git shim that returns an EMPTY per-file diff for a blob that really changed: must fail closed (diff-unreadable), not unaffected.
  const c = newRepo({ "scratch/notes.txt": "ordinary\n" });
  change(c.dir, { "scratch/notes.txt": "ordinary\nbrandRegistry\n" });
  const realGit = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
  const bin = join(c.dir, "fake-bin"); mkdirSync(bin, { recursive: true });
  const shim = join(bin, "git");
  writeFileSync(shim, `#!/bin/sh\nfor a in "$@"; do if [ "$a" = "--literal-pathspecs" ]; then exit 0; fi; done\nexec "${realGit}" "$@"\n`);
  chmodSync(shim, 0o755);
  const rc = spawnSync("node", [EVAL, "--base", c.baseSha, "--head", git(c.dir, "rev-parse", "HEAD"), "--root", c.dir, "--rules", RULES], { cwd: c.dir, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  const jc = JSON.parse(rc.stdout);
  assert.equal(jc.affected, true, "an empty per-file diff with a changed blob must fail closed");
  assert.ok(hasRule(jc, "diff-unreadable") || hasRule(jc, "evaluator-error"), JSON.stringify(jc.rule_ids));
});

test("IR 1200Z non-blocking hardening: a new submodule entry (gitlink 160000) outside rule paths fails closed", () => {
  const { dir, baseSha } = newRepo();
  const sub = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  const entry = `160000 ${sub}\tscratch/submod\0`;
  execFileSync("git", ["update-index", "-z", "--index-info"], { cwd: dir, input: entry });
  execFileSync("git", ["commit", "-qm", "gitlink", "--no-gpg-sign"], { cwd: dir });
  const r = run(dir, { baseSha });
  assert.equal(r.status, 0);
  assert.equal(r.json.affected, true, "a gitlink entry must fail closed");
  assert.ok(hasRule(r.json, "submodule-entry") || hasRule(r.json, "diff-unreadable") || hasRule(r.json, "evaluator-error"), JSON.stringify(r.json.rule_ids));
});

// IR CHANGES_REQUESTED at 551ede0f (2026-12-29T1226Z): git allows line breaks (LF, U+2028) in pathnames; `**` is built with `.`, which without the `s`
// flag does not match line terminators, so the floor, path and content globs could all be missed by a candidate-controlled pathname.
test("IR 1226Z: a line break in a pathname cannot hide floor, path or content rules (glob dotAll)", () => {
  // Hard-coded floor: scripts/ci/** and _docs/** with an LF in the file name.
  const a = newRepo();
  change(a.dir, { "scripts/ci/new\nfile.mjs": "export const x = 1;\n", "_docs/a\nb.md": "# note\n" });
  const ra = run(a.dir, { baseSha: a.baseSha });
  assert.equal(ra.status, 0, ra.stderr);
  assert.equal(ra.json.affected, true, "floor paths with a line break must be affected");
  assert.ok(hasRule(ra.json, "trust-floor"), JSON.stringify(ra.json.rule_ids));
  // Path rule: apps/api/src/** behind a directory whose name contains LF (product-surface-source).
  const b = newRepo();
  change(b.dir, { "apps/api/src/dir\nname/module.ts": "export const m = 1;\n" });
  const rb = run(b.dir, { baseSha: b.baseSha });
  assert.equal(rb.status, 0, rb.stderr);
  assert.equal(rb.json.affected, true, "path rule behind a line-break directory must be affected");
  assert.ok(hasClass(rb.json, "product-surface-source"), JSON.stringify(rb.json.path_classes));
  // Content rule: a marker inside a file behind a directory name with U+2028 (or LF).
  for (const dirName of ["dir\u2028name", "dir\nname"]) {
    const c = newRepo();
    change(c.dir, { [`scratch/${dirName}/notes.txt`]: "ordinary\nbrandRegistry\n" });
    const rc = run(c.dir, { baseSha: c.baseSha });
    assert.equal(rc.status, 0, rc.stderr);
    assert.equal(rc.json.affected, true, `content marker behind ${JSON.stringify(dirName)} must be affected`);
    assert.ok(hasRule(rc.json, "product-content"), `${JSON.stringify(dirName)}: ${JSON.stringify(rc.json.rule_ids)}`);
  }
});

test.after(() => { for (const d of repos) rmSync(d, { recursive: true, force: true }); });
