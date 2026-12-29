// Q-431 P3 (V22.5-D2, design section 6 + 13.1): Layer 1 local IP-exposure preflight + pre-push hook. Offline: scratch git repositories, a fixture gate
// that implements the shared gate's CLI surface for SYNTHETIC canaries only, no secret, no network, no real protected term.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..", "..");
const PREFLIGHT = join(HERE, "ip-preflight.mjs");
const IP_HOOK = join(HERE, "ip-preflight-hook.sh"); // D5(b): the L1 hook entrypoint ships as a script; `.githooks/pre-push` wiring is held out of main
const EVAL = join(HERE, "ip-impact.mjs");
const RULES = join(HERE, "ip-impact-rules.json");
const REAL_TMP = realpathSync(tmpdir());
const roots = [];
const CANARY = "Zorbian Quartz";

// TEST FIXTURE ONLY: a tiny stand-in for the shared ip-exposure-gate CLI surface (--require, --baseline, --write-baseline). It reads the private list
// from KIORLY_IP_DENYLIST_FILE, scans `git ls-files`, applies a simple fixture baseline and prints opaque term ids only (never the list term).
const GATE_STUB = `#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, lstatSync } from "node:fs";
import { createHash } from "node:crypto";
const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const has = (k) => argv.includes(k);
const listFile = process.env.KIORLY_IP_DENYLIST_FILE;
let terms = [];
if (listFile) { try { terms = readFileSync(listFile, "utf8").split(/\\r?\\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith("#")).map((s) => s.toLowerCase()); } catch { console.error("ip-exposure-gate: unreadable denylist (details withheld)"); process.exit(2); } }
if (has("--require") && terms.length === 0) { console.error("ip-exposure-gate: no denylist configured (KIORLY_IP_DENYLIST_FILE) and it is required"); process.exit(2); }
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\\0").filter(Boolean);
const findings = [];
for (const f of files) {
  let st; try { st = lstatSync(f); } catch { continue; }
  if (!st.isFile()) continue;
  let text; try { text = readFileSync(f, "utf8"); } catch { continue; }
  const lines = text.split("\\n");
  for (const t of terms) for (let i = 0; i < lines.length; i++) if (lines[i].toLowerCase().includes(t)) findings.push({ file: f, line: i + 1, term: t });
}
const keyOf = (f) => createHash("sha256").update(f.file + "|" + f.term).digest("hex").slice(0, 12);
const wb = arg("--write-baseline");
if (wb) { const entries = {}; for (const f of findings) { const k = keyOf(f); entries[k] = (entries[k] || 0) + 1; } writeFileSync(wb, JSON.stringify({ v: 1, check: "fixture-v1", entries }, null, 1) + "\\n"); console.log("ip-exposure-gate: baseline written"); process.exit(0); }
const bf = arg("--baseline");
let allowed = {};
if (bf) {
  let b; try { b = JSON.parse(readFileSync(bf, "utf8")); } catch { console.error("ip-exposure-gate: unusable baseline file"); process.exit(2); }
  if (!b || b.v !== 1 || b.check !== "fixture-v1" || !b.entries || typeof b.entries !== "object") { console.error("ip-exposure-gate: the baseline was made with a different denylist version: regenerate it with --write-baseline"); process.exit(2); }
  allowed = b.entries;
}
const extra = []; const counts = {};
for (const f of findings) { const k = keyOf(f); counts[k] = (counts[k] || 0) + 1; if (counts[k] > (allowed[k] || 0)) extra.push(f); }
if (extra.length) {
  console.error("ip-exposure-gate: FAILED, " + extra.length + " match(es) of the private denylist (terms are not printed; id = opaque term id):");
  for (const f of extra) { const id = createHash("sha256").update(f.term).digest("hex").slice(0, 8); console.error("  " + f.file + ":" + f.line + " [content] term#" + id); }
  process.exit(1);
}
console.log("ip-exposure-gate: clean (" + files.length + " files scanned, denylist configured)");
process.exit(0);
`;


// TEST FIXTURE ONLY (IR 1200Z blocker 1): same synthetic scanner as GATE_STUB, but carrying the stock shared gate's REAL entrypoint guard
// (`import.meta.url === file://${process.argv[1]}`, ip-exposure-gate.mjs pinned 2f2ad35c). Run through a symlinked path it exits 0 with EMPTY stdout,
// which is exactly the fail-open the preflight must not treat as CLEAN.
const GATE_GUARDED = `#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, lstatSync } from "node:fs";
import { createHash } from "node:crypto";
const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const has = (k) => argv.includes(k);
function main() {
  const listFile = process.env.KIORLY_IP_DENYLIST_FILE;
  let terms = [];
  if (listFile) { try { terms = readFileSync(listFile, "utf8").split(/\\r?\\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith("#")).map((s) => s.toLowerCase()); } catch { console.error("ip-exposure-gate: unreadable denylist"); return 2; } }
  if (has("--require") && terms.length === 0) { console.error("ip-exposure-gate: no denylist configured (KIORLY_IP_DENYLIST_FILE) and it is required"); return 2; }
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\\0").filter(Boolean);
  const findings = [];
  for (const f of files) { let st; try { st = lstatSync(f); } catch { continue; } if (!st.isFile()) continue; let text; try { text = readFileSync(f, "utf8"); } catch { continue; } const lines = text.split("\\n"); for (const t of terms) for (let i = 0; i < lines.length; i++) if (lines[i].toLowerCase().includes(t)) findings.push({ file: f, line: i + 1, term: t }); }
  const keyOf = (f) => createHash("sha256").update(f.file + "|" + f.term).digest("hex").slice(0, 12);
  const wb = arg("--write-baseline");
  if (wb) { const entries = {}; for (const f of findings) { const k = keyOf(f); entries[k] = (entries[k] || 0) + 1; } writeFileSync(wb, JSON.stringify({ v: 1, check: "fixture-v1", entries }, null, 1) + "\\n"); return 0; }
  const bf = arg("--baseline");
  let allowed = {};
  if (bf) { let b; try { b = JSON.parse(readFileSync(bf, "utf8")); } catch { console.error("ip-exposure-gate: unusable baseline file"); return 2; } if (!b || b.v !== 1 || b.check !== "fixture-v1" || !b.entries || typeof b.entries !== "object") { console.error("ip-exposure-gate: the baseline was made with a different denylist version: regenerate it with --write-baseline"); return 2; } allowed = b.entries; }
  const extra = []; const counts = {};
  for (const f of findings) { const k = keyOf(f); counts[k] = (counts[k] || 0) + 1; if (counts[k] > (allowed[k] || 0)) extra.push(f); }
  if (extra.length) { console.error("ip-exposure-gate: FAILED, " + extra.length + " match(es) of the private denylist (terms are not printed; id = opaque term id):"); for (const f of extra) { const id = createHash("sha256").update(f.term).digest("hex").slice(0, 8); console.error("  " + f.file + ":" + f.line + " [content] term#" + id); } return 1; }
  console.log("ip-exposure-gate: clean (" + files.length + " files scanned, denylist configured)");
  return 0;
}
if (process.argv[1] && import.meta.url === \`file://\${process.argv[1]}\`) process.exit(main());
`;

function git(cwd, ...args) { return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); }
function write(dir, rel, content) { const p = join(dir, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, content); }
function commit(repo, edits, msg = "change") {
  for (const [rel, content] of Object.entries(edits)) {
    if (content === null) execFileSync("git", ["rm", "-q", "--", rel], { cwd: repo });
    else write(repo, rel, content);
  }
  git(repo, "add", "-A"); git(repo, "commit", "-qm", msg, "--no-gpg-sign");
  return git(repo, "rev-parse", "HEAD");
}
function newFixture({ baseFiles = {}, hook = false, includePreflight = true, gate = GATE_STUB } = {}) {
  const root = mkdtempSync(join(REAL_TMP, "ip-preflight-")); roots.push(root);
  const ui = join(root, "ui"); const repo = join(root, "repo"); const listPath = join(root, "private-list.txt");
  writeFileSync(listPath, `${CANARY}\n`);
  write(ui, "scripts/ip-exposure-gate.mjs", gate);
  git(ui, "init", "-q"); git(ui, "symbolic-ref", "HEAD", "refs/heads/main"); git(ui, "config", "user.email", "synthetic@example.test"); git(ui, "config", "user.name", "synthetic");
  git(ui, "add", "-A"); git(ui, "commit", "-qm", "gate", "--no-gpg-sign");
  const pin = git(ui, "rev-parse", "HEAD");
  const files = {
    ".github/workflows/ip-exposure.yml": `on: push\njobs:\n  g:\n    steps:\n      - uses: mshall/kiorly-ui-components/.github/actions/ip-exposure-gate@${pin}\n`,
    "apps/api/src/base.ts": "export const b = 1;\n",
    "apps/api/src/base.spec.ts": "export const t = 1;\n",
    "scratch/notes.txt": "ordinary\n",
    ...baseFiles,
  };
  if (hook) {
    // D5(b): the IP hook entrypoint is run from this checkout as `scripts/ci/ip-preflight-hook.sh`; the fixture only needs a repo checkout marker
    // (package.json) and the preflight script the entrypoint calls. The real `.githooks/pre-push` wiring is held out of main until D5 is distributed.
    files["package.json"] = '{"name":"fixture","private":true}\n';
    if (includePreflight) files["scripts/ci/ip-preflight.mjs"] = readFileSync(PREFLIGHT, "utf8");
  }
  files["scripts/ci/ip-impact.mjs"] = readFileSync(EVAL, "utf8");
  files["scripts/ci/ip-impact-rules.json"] = readFileSync(RULES, "utf8");
  mkdirSync(repo, { recursive: true });
  git(repo, "init", "-q"); git(repo, "symbolic-ref", "HEAD", "refs/heads/main"); git(repo, "config", "user.email", "synthetic@example.test"); git(repo, "config", "user.name", "synthetic");
  for (const [rel, content] of Object.entries(files)) write(repo, rel, content);
  git(repo, "add", "-A");
  const gatePath = join(ui, "scripts", "ip-exposure-gate.mjs");
  const gen = spawnSync(process.execPath, [gatePath, "--write-baseline", ".github/ip-exposure-baseline.json"], { cwd: repo, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", KIORLY_IP_DENYLIST_FILE: listPath } });
  assert.equal(gen.status, 0, `fixture baseline: ${gen.stderr}`);
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "base", "--no-gpg-sign");
  const baseSha = git(repo, "rev-parse", "HEAD");
  git(repo, "update-ref", "refs/remotes/origin/main", baseSha);
  return { root, repo, ui, listPath, gatePath, baseSha, pin };
}
function runPreflight(repo, args, env = {}) {
  const r = spawnSync(process.execPath, [PREFLIGHT, ...args], { cwd: repo, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env } });
  let json = null; try { json = JSON.parse(r.stdout); } catch { /* human output */ }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, all: r.stdout + r.stderr, json };
}
const gateEnv = (f, extra = {}) => ({ KIORLY_IP_UI_COMPONENTS_DIR: f.ui, KIORLY_IP_DENYLIST_FILE: f.listPath, ...extra });
const noSuch = (s) => !/zorbian|quartz/i.test(s);
function runIpHook(f, refLine, env = {}, cwd = f.repo) {
  // D5(b): exercise the shipped L1 hook entrypoint directly (the same script `.githooks/pre-push` will call once D5 holder setup is distributed).
  const r = spawnSync("bash", [IP_HOOK], { cwd, encoding: "utf8", input: `${refLine}\n`, env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env } });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, all: r.stdout + r.stderr };
}

test("P3 NOT_AFFECTED: complete base-rules diff with no rule match needs no list, gate or baseline and runs no scan", () => {
  const f = newFixture();
  commit(f.repo, { "apps/api/src/new.spec.ts": "export const spec = true;\n" });
  const r = runPreflight(f.repo, ["--base", f.baseSha, "--json"]);
  assert.equal(r.status, 0, r.all);
  assert.equal(r.json.verdict, "NOT_AFFECTED"); assert.equal(r.json.affected, false); assert.equal(r.json.floor_hit, false);
  assert.deepEqual(r.json.rule_ids, []); assert.equal(r.json.gate_exit, null);
  assert.match(r.json.base_sha, /^[0-9a-f]{40}$/); assert.match(r.json.head_sha, /^[0-9a-f]{40}$/);
  assert.equal(r.json.gate_pin_status, "not-checked");
});

test("P3 affected without the private list is NOT_VERIFIED (exit 3), prints no term, and never copies the list into the repo", () => {
  const f = newFixture();
  commit(f.repo, { "_docs/guide.md": "# guide\n" });
  const before = git(f.repo, "status", "--porcelain");
  const r = runPreflight(f.repo, ["--base", f.baseSha, "--json"], { KIORLY_IP_UI_COMPONENTS_DIR: f.ui });
  assert.equal(r.status, 3, r.all);
  assert.equal(r.json.verdict, "NOT_VERIFIED"); assert.equal(r.json.reason, "list-unavailable");
  assert.ok(noSuch(r.all), "no list term may appear in output");
  assert.equal(git(f.repo, "status", "--porcelain"), before, "the repo must be unchanged");
  assert.equal(git(f.repo, "ls-files").includes("private-list"), false);
});

test("P3 affected clean and finding through the shared-gate contract: synthetic canary is never printed", () => {
  const f = newFixture();
  commit(f.repo, { "_docs/guide.md": "# guide\n" });
  const clean = runPreflight(f.repo, ["--base", f.baseSha, "--json"], gateEnv(f));
  assert.equal(clean.status, 0, clean.all);
  assert.equal(clean.json.verdict, "CLEAN"); assert.equal(clean.json.affected, true);
  assert.equal(clean.json.floor_hit, true); assert.equal(clean.json.gate_pin, f.pin); assert.equal(clean.json.gate_pin_status, "matched");
  assert.match(clean.json.candidate_tree_sha, /^[0-9a-f]{40}$/); assert.match(clean.json.policy_sha256, /^[0-9a-f]{64}$/);
  assert.ok(clean.json.rule_ids.includes("trust-floor") && clean.json.rule_ids.includes("public-docs"));
  assert.equal(clean.json.gate_exit, 0);
  commit(f.repo, { "_docs/guide.md": `# guide\n${CANARY}\n` });
  const finding = runPreflight(f.repo, ["--base", f.baseSha, "--json"], gateEnv(f));
  assert.equal(finding.status, 1, finding.all);
  assert.equal(finding.json.verdict, "FINDING");
  assert.ok(noSuch(finding.all), "canary term must never be printed");
  assert.match(finding.json.gate_output, /term#[0-9a-f]{8}/);
  // Human output is also opaque.
  const human = runPreflight(f.repo, ["--base", f.baseSha], gateEnv(f));
  assert.equal(human.status, 1); assert.ok(noSuch(human.all)); assert.match(human.all, /term#[0-9a-f]{8}/);
});

test("P3 the base baseline governs pass/fail; candidate baseline growth is refused and a candidate shrink must pass with the candidate baseline", () => {
  // Base already has an allowed historical finding covered by the base baseline.
  const f = newFixture({ baseFiles: { "_docs/allowed.md": `${CANARY}\n` } });
  // 1) New finding in the candidate without touching the baseline: base baseline does not cover it -> FINDING.
  commit(f.repo, { "_docs/new.md": `${CANARY}\n` });
  const r1 = runPreflight(f.repo, ["--base", f.baseSha, "--json"], gateEnv(f));
  assert.equal(r1.status, 1, r1.all); assert.equal(r1.json.verdict, "FINDING"); assert.ok(noSuch(r1.all));
  // 2) Candidate baseline growth: adding an entry is refused before the gate runs (NOT_VERIFIED, baseline-growth-refused).
  const baseBl = JSON.parse(readFileSync(join(f.repo, ".github", "ip-exposure-baseline.json"), "utf8"));
  const grown = { ...baseBl, entries: { ...baseBl.entries, deadbeef0000: 1 } };
  commit(f.repo, { "_docs/new.md": null, "_docs/guide.md": "# guide\n", ".github/ip-exposure-baseline.json": JSON.stringify(grown, null, 1) + "\n" });
  const r2 = runPreflight(f.repo, ["--base", f.baseSha, "--json"], gateEnv(f));
  assert.equal(r2.status, 3, r2.all); assert.equal(r2.json.reason, "baseline-growth-refused");
  // 3) Candidate strict shrink that is too small: the allowed finding still exists, so the candidate-baseline run fails -> FINDING.
  const shrunk = { ...baseBl, entries: {} };
  commit(f.repo, { ".github/ip-exposure-baseline.json": JSON.stringify(shrunk, null, 1) + "\n" });
  const r3 = runPreflight(f.repo, ["--base", f.baseSha, "--json"], gateEnv(f));
  assert.equal(r3.status, 1, r3.all); assert.equal(r3.json.verdict, "FINDING");
  assert.equal(r3.json.candidate_baseline_note, "candidate baseline is a shrink but the candidate tree fails with it (post-merge would fail)");
  assert.ok(noSuch(r3.all));
});

test("P3 worktree mode includes staged/unstaged/untracked files in classification and in the materialised candidate tree", () => {
  const f = newFixture({ baseFiles: { "apps/api/src/message.ts": "export const a = 1;\n" } });
  // Uncommitted tracked change: a ++-prefixed added marker line classifies as product-content.
  write(f.repo, "apps/api/src/message.ts", "export const a = 1;\n++brandRegistry\n");
  let r = runPreflight(f.repo, ["--base", f.baseSha, "--worktree", "--json"], gateEnv(f));
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "CLEAN"); assert.ok(r.json.rule_ids.includes("product-content"));
  assert.ok(r.json.candidate_tree_sha && r.json.candidate_tree_sha !== git(f.repo, "rev-parse", "HEAD^{tree}"), "worktree tree must include the uncommitted change");
  // Untracked file with a canary: it must be scanned in the temp worktree -> FINDING; the real working tree is untouched.
  write(f.repo, "_docs/new.md", `${CANARY}\n`);
  r = runPreflight(f.repo, ["--base", f.baseSha, "--worktree", "--json"], gateEnv(f));
  assert.equal(r.status, 1, r.all); assert.equal(r.json.verdict, "FINDING"); assert.ok(noSuch(r.all));
  assert.equal(readFileSync(join(f.repo, "_docs/new.md"), "utf8"), `${CANARY}\n`);
  assert.match(git(f.repo, "status", "--porcelain"), /_docs\//, "the real working tree keeps the untracked file");
  const wl = git(f.repo, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree "));
  assert.equal(wl.length, 1, "preflight must remove its temporary worktree");
  // No worktree changes at all -> empty diff is NOT_VERIFIED (fail closed).
  git(f.repo, "checkout", "-q", "--", "."); rmSync(join(f.repo, "_docs"), { recursive: true, force: true });
  r = runPreflight(f.repo, ["--base", f.baseSha, "--worktree", "--json"], gateEnv(f));
  assert.equal(r.status, 3); assert.equal(r.json.reason, "empty-diff");
});

test("P3 gate pin mismatch, missing gate, unresolved base and CLI usage errors are fail-closed", () => {
  const f = newFixture();
  commit(f.repo, { "_docs/guide.md": "# guide\n" });
  // Missing gate -> NOT_VERIFIED gate-unavailable.
  let r = runPreflight(f.repo, ["--base", f.baseSha, "--json"], { KIORLY_IP_DENYLIST_FILE: f.listPath });
  assert.equal(r.status, 3); assert.equal(r.json.reason, "gate-unavailable");
  // Local gate bytes differ from the base workflow pin -> NOT_VERIFIED gate-pin-mismatch.
  write(f.ui, "scripts/ip-exposure-gate.mjs", `${GATE_STUB}\n// local unpinned edit\n`);
  git(f.ui, "add", "-A"); git(f.ui, "commit", "-qm", "local edit", "--no-gpg-sign");
  r = runPreflight(f.repo, ["--base", f.baseSha, "--json"], gateEnv(f));
  assert.equal(r.status, 3); assert.equal(r.json.reason, "gate-pin-mismatch");
  assert.equal(r.json.gate_pin, f.pin);
  // Unresolvable base -> NOT_VERIFIED, never an empty diff.
  r = runPreflight(f.repo, ["--base", "refs/heads/no-such-base", "--json"], gateEnv(f));
  assert.equal(r.status, 3); assert.equal(r.json.reason, "base-unresolved");
  // Usage/config errors -> exit 2.
  for (const args of [["--bogus"], ["--pr", "abc"], ["--worktree", "--pr", "7"], ["--base"]]) {
    const u = runPreflight(f.repo, args);
    assert.equal(u.status, 2, `${args.join(" ")}: ${u.all}`);
  }
});

test("P3 --pr fetches origin pull/<n>/head and evaluates that head rather than HEAD", () => {
  const f = newFixture();
  const bare = join(f.root, "origin.git");
  git(f.root, "init", "-q", "--bare", bare);
  git(f.repo, "remote", "add", "origin", bare);
  git(f.repo, "push", "-q", "origin", "HEAD:refs/heads/main");
  git(f.repo, "checkout", "-q", "-b", "cand");
  const cand = commit(f.repo, { "_docs/guide.md": "# guide\n" });
  git(f.repo, "push", "-q", "origin", `${cand}:refs/pull/7/head`);
  git(f.repo, "checkout", "-q", "--detach", f.baseSha); // HEAD is the base: only --pr can see the candidate
  const plain = runPreflight(f.repo, ["--base", "origin/main", "--json"], gateEnv(f));
  assert.equal(plain.status, 3); assert.equal(plain.json.reason, "empty-diff");
  const pr = runPreflight(f.repo, ["--base", "origin/main", "--pr", "7", "--json"], gateEnv(f));
  assert.equal(pr.status, 0, pr.all); assert.equal(pr.json.verdict, "CLEAN"); assert.equal(pr.json.head_sha, cand);
});

test("P3 IP hook entrypoint (D5(b): pre-push wiring held): main pushes run L1; unaffected docs pass without a list; affected without list/gate blocks; clean allows; feature branches and explicit pilot skip are not blocked", () => {
  const f = newFixture({ hook: true });
  // 1) Unaffected root-level docs push to main: allowed with no list and no gate.
  let head = commit(f.repo, { "notes.md": "# note\n" });
  let h = runIpHook(f, `refs/heads/main ${head} refs/heads/main ${f.baseSha}`);
  assert.equal(h.status, 0, h.all);
  // 2) Affected direct docs push to main without the private list/gate: blocked (NOT_VERIFIED).
  head = commit(f.repo, { "_docs/guide.md": "# guide\n" });
  h = runIpHook(f, `refs/heads/main ${head} refs/heads/main ${f.baseSha}`);
  assert.equal(h.status, 1, h.all); assert.match(h.all, /IP preflight NOT_VERIFIED|IP-PREFLIGHT: NOT_VERIFIED/);
  // 3) Same affected push with list + gate: CLEAN -> allowed.
  h = runIpHook(f, `refs/heads/main ${head} refs/heads/main ${f.baseSha}`, { KIORLY_IP_UI_COMPONENTS_DIR: f.ui, KIORLY_IP_DENYLIST_FILE: f.listPath });
  assert.equal(h.status, 0, h.all);
  // 4) Explicit, logged pilot skip allows the push (not a default).
  h = runIpHook(f, `refs/heads/main ${head} refs/heads/main ${f.baseSha}`, { SKIP_IP_PREFLIGHT: "1" });
  assert.equal(h.status, 0, h.all); assert.match(h.all, /SKIP_IP_PREFLIGHT=1/);
  // 5) Feature-branch push with the same affected docs change: L1 hook is only for main; not blocked and no list needed.
  git(f.repo, "checkout", "-q", "-b", "feature");
  const feat = commit(f.repo, { "_docs/feature.md": "# feature\n" });
  h = runIpHook(f, `refs/heads/feature ${feat} refs/heads/feature ${"0".repeat(40)}`);
  assert.equal(h.status, 0, h.all);
  // 6) A real repo checkout with the preflight script missing fails closed on a main push (checkout path in fixture).
  const g = newFixture({ hook: true, includePreflight: false });
  const ghead = commit(g.repo, { "_docs/guide.md": "# guide\n" });
  h = runIpHook(g, `refs/heads/main ${ghead} refs/heads/main ${g.baseSha}`);
  assert.equal(h.status, 1, h.all); assert.match(h.all, /ip-preflight\.mjs is missing/);
});


// ── IR/kimi CHANGES_REQUESTED on PR 996 at a92582e9 (2026-12-29T1033Z): blockers 1 and 2 ──────────────────────────────────────────
test("IR 1200Z blocker 1: a symlinked gate path cannot turn the shared gate into an exit-0 no-op; the canary is still scanned and refused", () => {
  const f = newFixture({ gate: GATE_GUARDED });
  const alias = join(f.root, "ui-alias");
  symlinkSync(f.ui, alias);
  commit(f.repo, { "_docs/guide.md": `# guide\n${CANARY}\n` });
  // Fixture sanity: the stock-style guarded gate invoked through the symlink exits 0 with EMPTY stdout (no scan at all).
  const direct = spawnSync(process.execPath, [join(alias, "scripts", "ip-exposure-gate.mjs"), "--require"], { cwd: f.repo, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", KIORLY_IP_DENYLIST_FILE: f.listPath } });
  assert.equal(direct.status, 0, direct.stderr); assert.equal(direct.stdout.trim(), "", "symlinked stock-style gate is a silent exit 0");
  // Preflight reached through a symlinked KIORLY_IP_UI_COMPONENTS_DIR: must canonicalize and scan -> FINDING, never CLEAN.
  const r1 = runPreflight(f.repo, ["--base", f.baseSha, "--json"], { KIORLY_IP_UI_COMPONENTS_DIR: alias, KIORLY_IP_DENYLIST_FILE: f.listPath });
  assert.equal(r1.status, 1, r1.all); assert.equal(r1.json.verdict, "FINDING"); assert.ok(noSuch(r1.all));
  // Same through a symlinked KIORLY_IP_GATE_PATH.
  const r2 = runPreflight(f.repo, ["--base", f.baseSha, "--json"], { KIORLY_IP_GATE_PATH: join(alias, "scripts", "ip-exposure-gate.mjs"), KIORLY_IP_DENYLIST_FILE: f.listPath });
  assert.equal(r2.status, 1, r2.all); assert.equal(r2.json.verdict, "FINDING");
  // And the pre-push hook with the symlinked gate path refuses the canary push to main.
  const hf = newFixture({ hook: true, gate: GATE_GUARDED });
  const hAlias = join(hf.root, "ui-alias"); symlinkSync(hf.ui, hAlias);
  const bad = commit(hf.repo, { "_docs/guide.md": `# guide\n${CANARY}\n` });
  const h = runIpHook(hf, `refs/heads/main ${bad} refs/heads/main ${hf.baseSha}`, { KIORLY_IP_UI_COMPONENTS_DIR: hAlias, KIORLY_IP_DENYLIST_FILE: hf.listPath });
  assert.equal(h.status, 1, h.all); assert.ok(noSuch(h.all));
});

test("IR 1200Z blocker 1b: exit 0 with empty or skipped-scan stdout is NOT_VERIFIED (exit 3), never CLEAN", () => {
  const emptyGate = "#!/usr/bin/env node\nprocess.exit(0);\n";
  const f = newFixture({ gate: emptyGate, baseFiles: { ".github/ip-exposure-baseline.json": '{"v":1,"check":"fixture-v1","entries":{}}\n' } });
  commit(f.repo, { "_docs/guide.md": "# guide\n" });
  const r = runPreflight(f.repo, ["--base", f.baseSha, "--json"], gateEnv(f));
  assert.equal(r.status, 3, r.all); assert.equal(r.json.verdict, "NOT_VERIFIED");
  assert.equal(r.json.reason, "gate-clean-unconfirmed", JSON.stringify(r.json));
  const skippedGate = `#!/usr/bin/env node\nconsole.log("ip-exposure-gate: clean (0 files scanned, scan skipped)");\nprocess.exit(0);\n`;
  const g = newFixture({ gate: skippedGate, baseFiles: { ".github/ip-exposure-baseline.json": '{"v":1,"check":"fixture-v1","entries":{}}\n' } });
  commit(g.repo, { "_docs/guide.md": "# guide\n" });
  const r2 = runPreflight(g.repo, ["--base", g.baseSha, "--json"], gateEnv(g));
  assert.equal(r2.status, 3, r2.all); assert.equal(r2.json.verdict, "NOT_VERIFIED");
  assert.equal(r2.json.reason, "gate-clean-unconfirmed", JSON.stringify(r2.json));
});

test("IR 1200Z blocker 2: the IP hook entrypoint cannot narrow its diff base with KIORLY_IP_BASE_REF; a multi-commit canary push is refused", () => {
  const f = newFixture({ hook: true });
  const c1 = commit(f.repo, { "_docs/a.md": `# a\n${CANARY}\n` }); // earlier commit: canary in a floor path
  const c2 = commit(f.repo, { "notes.md": "# notes\n" }); // later commit touching only a root file that matches no rule
  // HEAD is c2 and the hook is told a main push of c2 from baseSha: the whole pushed range c1..c2 contains the canary.
  let h = runIpHook(f, `refs/heads/main ${c2} refs/heads/main ${f.baseSha}`, { KIORLY_IP_UI_COMPONENTS_DIR: f.ui, KIORLY_IP_DENYLIST_FILE: f.listPath, KIORLY_IP_BASE_REF: c1 });
  assert.equal(h.status, 1, `KIORLY_IP_BASE_REF must not narrow the hook base: ${h.all}`);
  assert.ok(noSuch(h.all));
  // Without the override the same push is refused too (the documented base is origin/main == baseSha).
  h = runIpHook(f, `refs/heads/main ${c2} refs/heads/main ${f.baseSha}`, { KIORLY_IP_UI_COMPONENTS_DIR: f.ui, KIORLY_IP_DENYLIST_FILE: f.listPath });
  assert.equal(h.status, 1, h.all);
});

// IR CHANGES_REQUESTED at 1308915a (2026-12-29T1226Z): `--worktree` mode ran its own `git diff` without the pinned config/options, so ambient
// color.ui/GIT_EXTERNAL_DIFF could hide added lines (NOT_AFFECTED) even though --worktree is the runbook-recommended pre-commit mode.
test("IR 1226Z: --worktree mode pins its diff against ambient color/external-diff config and line-break pathnames", () => {
  const f = newFixture({ baseFiles: { "apps/api/src/message.ts": "export const a = 1;\n" } });
  write(f.repo, "apps/api/src/message.ts", "export const a = 1;\n++brandRegistry\n"); // tracked file, modified in the worktree (not untracked)
  let r = runPreflight(f.repo, ["--base", f.baseSha, "--worktree", "--json"], gateEnv(f));
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "CLEAN"); assert.ok(r.json.rule_ids.includes("product-content"));
  git(f.repo, "config", "color.ui", "always");
  r = runPreflight(f.repo, ["--base", f.baseSha, "--worktree", "--json"], gateEnv(f));
  assert.equal(r.status, 0, r.all);
  assert.ok(r.json.rule_ids.includes("product-content"), `color.ui=always must not hide the worktree marker: ${JSON.stringify(r.json)}`);
  git(f.repo, "config", "--unset", "color.ui");
  r = runPreflight(f.repo, ["--base", f.baseSha, "--worktree", "--json"], { ...gateEnv(f), GIT_EXTERNAL_DIFF: "/bin/false" });
  assert.equal(r.status, 0, r.all);
  assert.ok(r.json.rule_ids.includes("product-content"), `GIT_EXTERNAL_DIFF must not hide the worktree marker: ${JSON.stringify(r.json)}`);
  // line-break pathname: untracked floor file in the worktree
  const g = newFixture();
  write(g.repo, "_docs/new\nfile.md", "# note\n");
  const rg = runPreflight(g.repo, ["--base", g.baseSha, "--worktree", "--json"], gateEnv(g));
  assert.equal(rg.status, 0, rg.all); assert.equal(rg.json.verdict, "CLEAN"); assert.ok(rg.json.rule_ids.includes("trust-floor"), JSON.stringify(rg.json.rule_ids));
  // line-break pathname: tracked file behind a line-break directory, modified uncommitted with a content marker
  const h = newFixture({ baseFiles: { "apps/api/src/base\nx.ts": "export const b = 1;\n" } });
  write(h.repo, "apps/api/src/base\nx.ts", "export const b = 1;\nbrandRegistry\n");
  const rh = runPreflight(h.repo, ["--base", h.baseSha, "--worktree", "--json"], gateEnv(h));
  assert.equal(rh.status, 0, rh.all); assert.equal(rh.json.verdict, "CLEAN");
  assert.ok(rh.json.rule_ids.includes("product-content"), JSON.stringify(rh.json.rule_ids));
});

// IR CHANGES_REQUESTED at 26e12d17 (2026-12-29T1300Z): --worktree mode never read the INDEX, so it could pass content the next commit publishes.
// The next plain commit publishes the staged tree, not the working tree: a new file staged with a marker/canary and then overwritten clean in the
// worktree gave NOT_AFFECTED/CLEAN on the worktree copy while the index still held the canary. The staged candidate tree must be scanned too.
test("IR 1300Z: --worktree also scans the staged index tree (a clean worktree over a dirty index cannot pass)", () => {
  // Scenario 1 (IR MEASURED): new file staged with the marker and the canary, then overwritten clean without `git add`.
  const f = newFixture({ baseFiles: { "apps/api/src/message.ts": "export const a = 1;\n" } });
  write(f.repo, "apps/api/src/staged.ts", `export const s = 1;\n++brandRegistry\n${CANARY}\n`);
  git(f.repo, "add", "apps/api/src/staged.ts");
  write(f.repo, "apps/api/src/staged.ts", "export const s = 1;\n"); // tracked now; index keeps the marker+canary, worktree is clean
  let r = runPreflight(f.repo, ["--base", f.baseSha, "--worktree", "--json"], gateEnv(f));
  assert.equal(r.status, 1, `a clean worktree over a dirty index must not pass: ${r.all}`);
  assert.equal(r.json.verdict, "FINDING");
  assert.ok(noSuch(r.all), "canary must never be printed");
  // Scenario 2: tracked file staged with the marker+canary, then reverted in the worktree (worktree == base, index dirty).
  const g = newFixture({ baseFiles: { "apps/api/src/message.ts": "export const a = 1;\n" } });
  write(g.repo, "apps/api/src/message.ts", `export const a = 1;\n++brandRegistry\n${CANARY}\n`);
  git(g.repo, "add", "apps/api/src/message.ts");
  write(g.repo, "apps/api/src/message.ts", "export const a = 1;\n");
  r = runPreflight(g.repo, ["--base", g.baseSha, "--worktree", "--json"], gateEnv(g));
  assert.equal(r.status, 1, `a reverted worktree over a dirty index must not pass: ${r.all}`);
  assert.equal(r.json.verdict, "FINDING");
  assert.ok(noSuch(r.all));
  // Control: same staged content also present in the worktree -> FINDING (no regression).
  const h = newFixture({ baseFiles: { "apps/api/src/message.ts": "export const a = 1;\n" } });
  write(h.repo, "apps/api/src/message.ts", `export const a = 1;\n++brandRegistry\n${CANARY}\n`);
  r = runPreflight(h.repo, ["--base", h.baseSha, "--worktree", "--json"], gateEnv(h));
  assert.equal(r.status, 1, r.all); assert.equal(r.json.verdict, "FINDING");
  // Control: clean staged and worktree changes still pass (both candidates clean).
  const k = newFixture({ baseFiles: { "apps/api/src/message.ts": "export const a = 1;\n" } });
  write(k.repo, "apps/api/src/message.ts", "export const a = 1;\n++brandRegistry\n");
  git(k.repo, "add", "apps/api/src/message.ts");
  r = runPreflight(k.repo, ["--base", k.baseSha, "--worktree", "--json"], gateEnv(k));
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "CLEAN"); assert.ok(r.json.rule_ids.includes("product-content"));
});

// IR CHANGES_REQUESTED at 6193b94e (2026-12-29T1313Z): on a path modified in BOTH index and worktree, the staged entry was dropped before
// classify, so a staged-only marker/canary on a path outside every floor glob and path rule stayed NOT_AFFECTED (exit 0) while the next
// commit would publish it. Both entries for a shared path must reach classify; the staged temp worktree must also be cleaned up.
test("IR 1313Z: a staged-only marker/canary on a path outside every rule is not NOT_AFFECTED", () => {
  // lib/helper.ts matches no floor glob and no path rule (checked against ip-impact-rules.json + ALWAYS_AFFECTED).
  const f = newFixture({ baseFiles: { "lib/helper.ts": "export const v = 1;\n" } });
  write(f.repo, "lib/helper.ts", "export const v = 1;\nexport const brandRegistry = true;\n");
  git(f.repo, "add", "lib/helper.ts");
  write(f.repo, "lib/helper.ts", "export const v = 2;\n"); // benign worktree text, no re-add
  let r = runPreflight(f.repo, ["--base", f.baseSha, "--worktree", "--json"], gateEnv(f));
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "CLEAN");
  assert.equal(r.json.affected, true, `staged marker on a non-rule path must be classified: ${JSON.stringify(r.json)}`);
  assert.ok(r.json.rule_ids.includes("product-content"), JSON.stringify(r.json.rule_ids));
  // staged canary + benign worktree -> FINDING (never NOT_AFFECTED), canary never printed
  const g = newFixture({ baseFiles: { "lib/helper.ts": "export const v = 1;\n" } });
  write(g.repo, "lib/helper.ts", `export const v = 1;\nexport const brandRegistry = true;\n${CANARY}\n`);
  git(g.repo, "add", "lib/helper.ts");
  write(g.repo, "lib/helper.ts", "export const v = 2;\n");
  r = runPreflight(g.repo, ["--base", g.baseSha, "--worktree", "--json"], gateEnv(g));
  assert.equal(r.status, 1, `staged canary on a non-rule path must be FINDING: ${r.all}`);
  assert.equal(r.json.verdict, "FINDING"); assert.ok(noSuch(r.all));
  // hygiene: both temp worktrees are removed before prune -> only the real working tree remains registered
  const wl = git(g.repo, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree "));
  assert.equal(wl.length, 1, `stale temp worktree left behind: ${wl.join(", ")}`);
});

// ── IR CHANGES_REQUESTED at 093f2457 (2026-12-29T1458Z): blocker — sparse checkout fail-open ─────────────────────────────────────────
// A linked worktree inherits sparse settings; the old temporary candidate worktree was sparse too, so the shared gate listed tracked files
// that were absent from disk, skipped their content and still printed clean. Every candidate tree must be FULL (temporary worktree only),
// and a candidate that remains incomplete must be NOT_VERIFIED, never CLEAN.
test("IR 1458Z: a sparse checkout cannot make the preflight skip tracked files (commit-range, --pr, --worktree, pre-push hook)", () => {
  // (1) commit-range from a sparse checkout: the canary is committed in a tracked file outside the cone.
  const f = newFixture({ baseFiles: { "_docs/guide.md": "# guide\n", "apps/api/src/message.ts": "export const a = 1;\n" } });
  const head = commit(f.repo, { "_docs/guide.md": `# guide\n${CANARY}\n` });
  git(f.repo, "sparse-checkout", "init", "--cone");
  git(f.repo, "sparse-checkout", "set", "apps");
  assert.equal(existsSync(join(f.repo, "_docs/guide.md")), false, "precondition: the sparse checkout hides the committed _docs canary");
  let r = runPreflight(f.repo, ["--base", f.baseSha, "--json"], gateEnv(f));
  assert.equal(r.status, 1, `sparse commit-range preflight must be FINDING: ${r.all}`);
  assert.equal(r.json.verdict, "FINDING"); assert.ok(noSuch(r.all));
  // The source checkout stays sparse and no temp worktree is left behind: only the temp candidate tree is made full.
  assert.equal(git(f.repo, "sparse-checkout", "list"), "apps");
  assert.equal(git(f.repo, "config", "--get", "core.sparseCheckout"), "true");
  const wl1 = git(f.repo, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree "));
  assert.equal(wl1.length, 1, `stale temp worktree left behind: ${wl1.join(", ")}`);

  // (2) --pr pre-check from a sparse checkout (candidate fetched as origin pull/8/head, HEAD is the base).
  const f2 = newFixture({ baseFiles: { "_docs/guide.md": "# guide\n", "apps/api/src/message.ts": "export const a = 1;\n" } });
  const bare = join(f2.root, "origin.git");
  git(f2.root, "init", "-q", "--bare", bare); git(f2.repo, "remote", "add", "origin", bare);
  git(f2.repo, "push", "-q", "origin", "HEAD:refs/heads/main");
  git(f2.repo, "checkout", "-q", "-b", "cand");
  const cand = commit(f2.repo, { "_docs/guide.md": `# guide\n${CANARY}\n` });
  git(f2.repo, "push", "-q", "origin", `${cand}:refs/pull/8/head`);
  git(f2.repo, "checkout", "-q", "--detach", f2.baseSha);
  git(f2.repo, "sparse-checkout", "init", "--cone");
  git(f2.repo, "sparse-checkout", "set", "apps");
  assert.equal(existsSync(join(f2.repo, "_docs/guide.md")), false, "precondition: the sparse checkout hides _docs");
  r = runPreflight(f2.repo, ["--base", "origin/main", "--pr", "8", "--json"], gateEnv(f2));
  assert.equal(r.status, 1, `sparse --pr preflight must be FINDING: ${r.all}`);
  assert.equal(r.json.verdict, "FINDING"); assert.equal(r.json.head_sha, cand); assert.ok(noSuch(r.all));

  // (3) --worktree from a sparse checkout where HEAD (ahead of origin/main) carries a canary in a tracked out-of-cone file that is
  // skip-worktree and therefore absent from disk. The candidate must keep HEAD's index blob; it is not a deletion.
  const g = newFixture({ baseFiles: { "_docs/guide.md": "# guide\n", "apps/api/src/message.ts": "export const a = 1;\n" } });
  commit(g.repo, { "_docs/guide.md": `# guide\n${CANARY}\n` });
  git(g.repo, "sparse-checkout", "init", "--cone");
  git(g.repo, "sparse-checkout", "set", "apps");
  write(g.repo, "apps/api/src/message.ts", "export const a = 2;\n"); // a normal in-cone worktree edit
  assert.equal(existsSync(join(g.repo, "_docs/guide.md")), false, "precondition: the committed out-of-cone canary is absent from disk");
  r = runPreflight(g.repo, ["--base", g.baseSha, "--worktree", "--json"], gateEnv(g));
  assert.equal(r.status, 1, `sparse --worktree preflight must be FINDING: ${r.all}`);
  assert.equal(r.json.verdict, "FINDING"); assert.ok(noSuch(r.all));
  const wl3 = git(g.repo, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree "));
  assert.equal(wl3.length, 1, `stale temp worktree left behind: ${wl3.join(", ")}`);

  // (4) IP hook entrypoint from a sparse linked worktree (the entrypoint runs the default commit-range preflight; pre-push wiring held for D5).
  const h = newFixture({ hook: true, baseFiles: { "_docs/guide.md": "# guide\n", "apps/api/src/message.ts": "export const a = 1;\n" } });
  const wt = join(h.root, "sparse-linked");
  git(h.repo, "worktree", "add", "-q", "-b", "sparse-main", wt, "main");
  const hhead = commit(wt, { "_docs/guide.md": `# guide\n${CANARY}\n` });
  git(wt, "sparse-checkout", "init", "--cone");
  git(wt, "sparse-checkout", "set", "apps", "scripts");
  assert.equal(existsSync(join(wt, "_docs/guide.md")), false, "precondition: the sparse linked worktree hides the committed _docs canary");
  const hookEnv = { KIORLY_IP_UI_COMPONENTS_DIR: h.ui, KIORLY_IP_DENYLIST_FILE: h.listPath };
  const hr = runIpHook(h, `refs/heads/main ${hhead} refs/heads/main ${h.baseSha}`, hookEnv, wt);
  assert.equal(hr.status, 1, `sparse hook push must be refused: ${hr.all}`);
  assert.match(hr.all, /IP-PREFLIGHT: FINDING|IP preflight FINDING/); assert.ok(noSuch(hr.all));
  // the sparse linked worktree and its sparse settings are untouched by the preflight
  assert.equal(existsSync(join(wt, "_docs/guide.md")), false, "the source sparse worktree must keep its sparse state");
  assert.equal(git(wt, "sparse-checkout", "list").split("\n").sort().join(","), "apps,scripts");
});

test("IR 1458Z: a candidate tree that stays incomplete (sparse configured on the shared repo config) is NOT_VERIFIED, never CLEAN, and the shared config is not changed", () => {
  const k = newFixture({ baseFiles: { "_docs/guide.md": "# guide\n", "apps/api/src/message.ts": "export const a = 1;\n" } });
  commit(k.repo, { "_docs/guide.md": `# guide\n${CANARY}\n` });
  // Sparse settings NOT kept per worktree (extensions.worktreeConfig unset): the temp worktree inherits them and cannot be made full without touching shared config.
  git(k.repo, "config", "core.sparseCheckout", "true");
  git(k.repo, "config", "core.sparseCheckoutCone", "false");
  write(k.repo, ".git/info/sparse-checkout", "/apps/\n");
  git(k.repo, "read-tree", "-mu", "HEAD");
  assert.equal(existsSync(join(k.repo, "_docs/guide.md")), false, "precondition: the sparse checkout hides _docs");
  let ext0 = ""; try { ext0 = git(k.repo, "config", "--get", "extensions.worktreeConfig"); } catch { /* unset */ }
  assert.equal(ext0, "", "precondition: no per-worktree config extension");
  const r = runPreflight(k.repo, ["--base", k.baseSha, "--json"], gateEnv(k));
  assert.equal(r.status, 3, `an incomplete candidate tree must be NOT_VERIFIED: ${r.all}`);
  assert.equal(r.json.verdict, "NOT_VERIFIED"); assert.equal(r.json.reason, "sparse-checkout");
  // shared config untouched: no extension enabled, sparse still on, source tree still sparse, no temp worktree left
  let ext = ""; try { ext = git(k.repo, "config", "--get", "extensions.worktreeConfig"); } catch { /* unset */ }
  assert.equal(ext, "", "preflight must not enable extensions.worktreeConfig on the shared repo");
  assert.equal(git(k.repo, "config", "--get", "core.sparseCheckout"), "true");
  assert.equal(existsSync(join(k.repo, "_docs/guide.md")), false);
  const wl = git(k.repo, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree "));
  assert.equal(wl.length, 1, `stale temp worktree left behind: ${wl.join(", ")}`);
});

test("IR 1458Z: the IP hook entrypoint requires a verified gate pin; a stand-in gate outside a git checkout is refused, while direct preflight still reports it unverified", () => {
  const f = newFixture({ hook: true });
  const standIn = join(f.root, "standin-gate.mjs");
  writeFileSync(standIn, readFileSync(f.gatePath, "utf8"));
  const head = commit(f.repo, { "_docs/guide.md": "# guide\n" });
  const env = { KIORLY_IP_GATE_PATH: standIn, KIORLY_IP_DENYLIST_FILE: f.listPath };
  // direct run: the gate is clean but its pin cannot be checked -> reported unverified, still CLEAN (no change for non-hook callers)
  let r = runPreflight(f.repo, ["--base", f.baseSha, "--json"], env);
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "CLEAN"); assert.equal(r.json.gate_pin_status, "unverified");
  // hook: the same stand-in gate must not accept a push to main
  const h = runIpHook(f, `refs/heads/main ${head} refs/heads/main ${f.baseSha}`, env);
  assert.equal(h.status, 1, `the hook must refuse an unverified gate pin: ${h.all}`);
  assert.match(h.all, /IP preflight NOT_VERIFIED|IP-PREFLIGHT: NOT_VERIFIED/);
});

test.after(() => { for (const d of roots) rmSync(d, { recursive: true, force: true }); });
