// Q-431 P4 (V22.5-D2, design sections 7 + 9 + 13.1): trusted pre-merge verification. Offline: scratch git repos with a local bare origin, scratch base, synthetic
// trusted-run JSON served by a stub `gh`; no network, no secret, no real protected term. The gate itself is exercised by P1; here the trusted run conclusion is
// the evidence and is never read from a PR check run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..", "..");
const SCRIPT = join(HERE, "ip-premerge.mjs");
const EVAL = join(HERE, "ip-impact.mjs");
const RULES = join(HERE, "ip-impact-rules.json");
const WORKFLOW = join(REPO_ROOT, ".github", "workflows", "ip-exposure-premerge.yml");
const WORKFLOW_PATH = ".github/workflows/ip-exposure-premerge.yml";
const REAL_TMP = realpathSync(tmpdir());
const roots = [];

function git(cwd, ...args) { return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); }
// Static CI checks out only scripts/ci, .githooks and install-git-hooks.sh; workflow files live in git objects, not the sparse working tree.
function repoText(rel) {
  try { return readFileSync(join(REPO_ROOT, rel), "utf8"); } catch { return execFileSync("git", ["-C", REPO_ROOT, "show", `HEAD:${rel}`], { encoding: "utf8" }); }
}
function write(dir, rel, content) { const p = join(dir, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, content); }
function commit(repo, edits, msg = "change") {
  for (const [rel, content] of Object.entries(edits)) write(repo, rel, content);
  git(repo, "add", "-A"); git(repo, "commit", "-qm", msg, "--no-gpg-sign");
  return git(repo, "rev-parse", "HEAD");
}
function policyFiles() {
  return {
    [WORKFLOW_PATH]: repoText(WORKFLOW_PATH),
    ".github/workflows/ip-exposure.yml": repoText(".github/workflows/ip-exposure.yml"),
    ".github/ip-exposure-baseline.json": JSON.stringify({ v: 1, check: "fixture-check", entries: {} }) + "\n",
    "scripts/ci/ip-impact.mjs": readFileSync(EVAL, "utf8"),
    "scripts/ci/ip-impact-rules.json": readFileSync(RULES, "utf8"),
    "scripts/ci/ip-premerge.mjs": readFileSync(SCRIPT, "utf8"),
    "scripts/ci/safe-merge.sh": readFileSync(join(HERE, "safe-merge.sh"), "utf8"),
    "scripts/ci/safe-merge-lib.mjs": readFileSync(join(HERE, "safe-merge-lib.mjs"), "utf8"),
    "scripts/ci/exact-head-gate.mjs": readFileSync(join(HERE, "exact-head-gate.mjs"), "utf8"),
  };
}
const sha = (s) => createHash("sha256").update(s).digest("hex");

function newRepo({ baseFiles = {} } = {}) {
  const root = mkdtempSync(join(REAL_TMP, "ip-premerge-")); roots.push(root);
  const repo = join(root, "repo"); const origin = join(root, "origin.git"); const fix = join(root, "fix"); mkdirSync(repo); mkdirSync(fix);
  git(root, "init", "-q", "--bare", origin); git(origin, "symbolic-ref", "HEAD", "refs/heads/main");
  git(repo, "init", "-q"); git(repo, "symbolic-ref", "HEAD", "refs/heads/main");
  git(repo, "config", "user.email", "synthetic@example.test"); git(repo, "config", "user.name", "synthetic");
  const files = { ...policyFiles(), "apps/api/src/base.ts": "export const b = 1;\n", "apps/api/src/base.spec.ts": "export const t = 1;\n", ...baseFiles };
  for (const [rel, content] of Object.entries(files)) write(repo, rel, content);
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "base", "--no-gpg-sign");
  const baseSha = git(repo, "rev-parse", "HEAD");
  git(repo, "remote", "add", "origin", origin); git(repo, "push", "-q", "origin", "main");
  git(repo, "update-ref", "refs/remotes/origin/main", baseSha);
  return { root, repo, origin, fix, baseSha };
}
function candidate(f, edits = { "_docs/guide.md": "# guide\n" }) {
  git(f.repo, "checkout", "-q", "-b", "cand");
  const head = commit(f.repo, edits);
  git(f.repo, "push", "-q", "origin", `${head}:refs/pull/5/head`);
  return head;
}
function mainAdvance(f, edits, msg = "main advance") {
  git(f.repo, "checkout", "-q", "main");
  const sha2 = commit(f.repo, edits, msg);
  git(f.repo, "push", "-q", "origin", "main");
  git(f.repo, "update-ref", "refs/remotes/origin/main", sha2);
  return sha2;
}
function runObj({ id, pr = 5, head, base, runHead, status = "completed", conclusion = "success", event = "workflow_dispatch", branch = "main", path = WORKFLOW_PATH, attempt = 1, created = "2026-12-29T04:00:00Z" }) {
  return {
    id, display_title: `IP pre-merge PR ${pr} candidate=${head} base=${base}`, head_sha: runHead ?? base, head_branch: branch, status, conclusion,
    run_attempt: attempt, event, path, created_at: created, updated_at: created, html_url: `https://example.test/runs/${id}`,
  };
}
function makeGh(f, { head, runs = [], runsAfter = null, dispatchFail = false }) {
  write(f.fix, "pr.json", JSON.stringify({ state: "open", draft: false, head: { sha: head, ref: "candidate" }, base: { ref: "main", sha: f.baseSha } }));
  const writeRuns = (name, list) => {
    write(f.fix, name, JSON.stringify({ total_count: list.length, workflow_runs: list }));
    for (const r of list) write(f.fix, `run-${r.id}.json`, JSON.stringify(r));
  };
  writeRuns("runs.json", runs);
  if (runsAfter) writeRuns("runs-after.json", runsAfter);
  const gh = `#!/usr/bin/env bash
F="$GH_FIX"; echo "$*" >> "$F/log"
if [[ "$*" == *"/pulls/5"* ]]; then cat "$F/pr.json"; exit 0; fi
if [[ "$*" == *"/actions/workflows/ip-exposure-premerge.yml/runs"* ]]; then
  if [[ -f "$F/dispatched" && -f "$F/runs-after.json" ]]; then cat "$F/runs-after.json"; else cat "$F/runs.json"; fi; exit 0
fi
if [[ "$*" == *"/actions/runs/"* ]]; then id="\${*##*/}"; if [[ -f "$F/run-$id.json" ]]; then cat "$F/run-$id.json"; else echo '{}'; fi; exit 0; fi
if [[ "$*" == "workflow run "* ]]; then echo "$*" >> "$F/dispatch.log"; ${dispatchFail ? "exit 1" : "touch \"$F/dispatched\""}; exit 0; fi
echo "unexpected gh call: $*" >&2; exit 9
`;
  write(f.fix, "gh", gh); chmodSync(join(f.fix, "gh"), 0o755);
  return join(f.fix, "gh");
}
function runVerify(f, gh, args = [], extraEnv = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, "verify", "--pr", "5", ...args], { cwd: f.repo, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", KIORLY_IP_GH: gh, GH_FIX: f.fix, ...extraEnv } });
  let json = null; try { json = JSON.parse(r.stdout); } catch { /* human */ }
  const log = existsSync(join(f.fix, "log")) ? readFileSync(join(f.fix, "log"), "utf8") : "";
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, all: r.stdout + r.stderr, json, log };
}
function expectedFilesSha(repo, base, head) {
  const raw = execFileSync("git", ["diff", "--no-renames", "--name-status", "-z", `${base}..${head}`], { cwd: repo });
  const parts = raw.toString("utf8").split("\0").filter(Boolean); const lines = [];
  for (let i = 0; i < parts.length; i += 2) lines.push(`${parts[i]}\t${parts[i + 1]}`);
  lines.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  return createHash("sha256").update(`${lines.join("\n")}\n`).digest("hex");
}

test("P4 unaffected PR: base rules say NOT_AFFECTED, no trusted-run lookup and exit 0", () => {
  const f = newRepo(); const head = candidate(f, { "apps/api/src/new.spec.ts": "export const s = true;\n" });
  const gh = makeGh(f, { head, runs: [] });
  const r = runVerify(f, gh, ["--head", head, "--json"]);
  assert.equal(r.status, 0, r.all);
  assert.equal(r.json.verdict, "NOT_AFFECTED"); assert.deepEqual(r.json.rule_ids, []);
  assert.equal(r.json.evidence, null);
  assert.ok(!r.log.includes("/actions/"), "unaffected PR must not look up trusted runs");
});

test("P4 affected PR with a valid trusted run: exact bindings, canonical files digest, evidence record", () => {
  const f = newRepo(); const head = candidate(f);
  const run = runObj({ id: 700, head, base: f.baseSha });
  const gh = makeGh(f, { head, runs: [run] });
  const evPath = join(f.root, "evidence.json");
  const r = runVerify(f, gh, ["--head", head, "--json", "--evidence-out", evPath]);
  assert.equal(r.status, 0, r.all);
  assert.equal(r.json.verdict, "VERIFIED");
  const ev = r.json.evidence;
  assert.equal(ev.schema, "kiorly.ip-premerge-evidence/1");
  assert.equal(ev.repo, "mshall/kiorly-clinic"); assert.equal(ev.pr, 5);
  assert.equal(ev.candidate.head_sha, head); assert.equal(ev.candidate.tree_sha, git(f.repo, "rev-parse", `${head}^{tree}`));
  assert.equal(ev.candidate.base_sha_at_dispatch, f.baseSha);
  assert.equal(ev.candidate.merge_base_sha, f.baseSha);
  assert.match(ev.candidate.merge_tree_sha, /^[0-9a-f]{40}$/);
  assert.equal(ev.candidate.files_sha256, expectedFilesSha(f.repo, f.baseSha, head));
  assert.equal(ev.impact.affected, true); assert.ok(ev.impact.rule_ids.includes("trust-floor") && ev.impact.rule_ids.includes("public-docs"));
  assert.match(ev.impact.policy_sha256, /^[0-9a-f]{64}$/);
  assert.equal(ev.policy.policy_version, 1); assert.match(ev.policy.ui_components_pin, /^[0-9a-f]{40}$/);
  assert.match(ev.policy.workflow_sha256, /^[0-9a-f]{64}$/);
  assert.equal(ev.trusted_run.run_id, 700); assert.equal(ev.trusted_run.run_attempt, 1);
  assert.equal(ev.trusted_run.event, "workflow_dispatch"); assert.equal(ev.trusted_run.head_branch, "main");
  assert.equal(ev.trusted_run.run_head_sha, f.baseSha); assert.equal(ev.trusted_run.conclusion, "success");
  assert.deepEqual(JSON.parse(readFileSync(evPath, "utf8")), ev);
  // Human output carries the opaque evidence line.
  const h = runVerify(f, gh, ["--head", head]);
  assert.equal(h.status, 0, h.all); assert.match(h.all, /IP-PREMERGE: VERIFIED/); assert.match(h.all, /IP-PREMERGE-EVIDENCE \{/);
  assert.ok(!h.log.includes("/check-runs"), "PR check runs are never consulted as evidence");
});

test("P4 wrong-head / forged / stale evidence is refused with the stable reason codes", () => {
  const f = newRepo(); const head = candidate(f);
  // 1) Evidence for another candidate head does not match -> MISSING.
  let gh = makeGh(f, { head, runs: [runObj({ id: 701, head: "a".repeat(40), base: f.baseSha })] });
  let r = runVerify(f, gh, ["--head", head, "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_EVIDENCE_MISSING");
  // 2) Same title but a pull_request event / non-main branch / wrong workflow path is not trusted.
  for (const over of [{ event: "pull_request" }, { branch: "feature" }, { path: ".github/workflows/other.yml" }]) {
    gh = makeGh(f, { head, runs: [runObj({ id: 702, head, base: f.baseSha, ...over })] });
    r = runVerify(f, gh, ["--head", head, "--json"]);
    assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_EVIDENCE_NOT_TRUSTED", JSON.stringify(over));
  }
  // 3) A passing run for an older head does not cover the new head.
  const h2 = commit(f.repo, { "_docs/guide.md": "# guide\nmore\n" }, "new head");
  git(f.repo, "push", "-q", "origin", `${h2}:refs/pull/5/head`);
  gh = makeGh(f, { head: h2, runs: [runObj({ id: 703, head, base: f.baseSha })] });
  r = runVerify(f, gh, ["--head", h2, "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_EVIDENCE_MISSING");
  // 4) Head mismatch between --head and the PR API is refused.
  gh = makeGh(f, { head: h2, runs: [] });
  r = runVerify(f, gh, ["--head", head, "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_EVIDENCE_HEAD_MISMATCH");
  // 5) Both a stale (policy-changed) run and no valid run -> STALE_POLICY; base move with unchanged policy stays valid.
  const f2 = newRepo(); const head2 = candidate(f2);
  const oldRun = runObj({ id: 704, head: head2, base: f2.baseSha });
  const newMain = mainAdvance(f2, { "scripts/ci/ip-impact.mjs": readFileSync(join(f2.repo, "scripts/ci/ip-impact.mjs"), "utf8") + "// policy change\n" }, "policy change");
  gh = makeGh(f2, { head: head2, runs: [oldRun] });
  r = runVerify(f2, gh, ["--head", head2, "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_EVIDENCE_STALE_POLICY");
  assert.notEqual(newMain, f2.baseSha);
  const f3 = newRepo(); const head3 = candidate(f3);
  const run3 = runObj({ id: 705, head: head3, base: f3.baseSha });
  mainAdvance(f3, { "_docs/other.md": "# moved main\n" }, "docs-only main move");
  gh = makeGh(f3, { head: head3, runs: [run3] });
  r = runVerify(f3, gh, ["--head", head3, "--json"]);
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "VERIFIED");
  assert.equal(r.json.evidence.candidate.base_sha_at_dispatch, f3.baseSha, "dispatch base may be older when policy is unchanged");
});

test("P4 latest attempt / latest run decides: pending, cancelled, failure and a newer failure over an older success", () => {
  const f = newRepo(); const head = candidate(f);
  const mk = (over) => { const gh = makeGh(f, { head, runs: [runObj({ id: 710, head, base: f.baseSha, ...over })] }); return runVerify(f, gh, ["--head", head, "--json"]); };
  let r = mk({ status: "in_progress", conclusion: null });
  assert.equal(r.status, 1); assert.equal(r.json.reason, "IP_PREMERGE_NOT_GREEN");
  r = mk({ conclusion: "cancelled" }); assert.equal(r.status, 1); assert.equal(r.json.reason, "IP_PREMERGE_NOT_GREEN");
  r = mk({ conclusion: "timed_out" }); assert.equal(r.status, 1); assert.equal(r.json.reason, "IP_PREMERGE_NOT_GREEN");
  r = mk({ conclusion: "failure" }); assert.equal(r.status, 1); assert.equal(r.json.reason, "IP_PREMERGE_RED");
  r = mk({ conclusion: "success", attempt: 2 }); assert.equal(r.status, 0); assert.equal(r.json.evidence.trusted_run.run_attempt, 2);
  // Newer failure for the same candidate/policy masks an older success.
  const older = runObj({ id: 711, head, base: f.baseSha, created: "2026-12-29T04:00:00Z" });
  const newer = runObj({ id: 712, head, base: f.baseSha, conclusion: "failure", created: "2026-12-29T04:10:00Z" });
  const gh = makeGh(f, { head, runs: [older, newer] });
  r = runVerify(f, gh, ["--head", head, "--json"]);
  assert.equal(r.status, 1); assert.equal(r.json.reason, "IP_PREMERGE_RED");
});

test("P4 merge conflict, baseline growth and draft PR are refused before any run lookup", () => {
  // Conflict: main and candidate both edit the same file.
  const f = newRepo(); const head = candidate(f, { "apps/api/src/base.ts": "export const b = 222;\n" });
  mainAdvance(f, { "apps/api/src/base.ts": "export const b = 111;\n" }, "conflicting main");
  let gh = makeGh(f, { head, runs: [] });
  let r = runVerify(f, gh, ["--head", head, "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_MERGE_CONFLICT");
  // Baseline growth: new key in candidate baseline -> refused.
  const g = newRepo(); const ghead = candidate(g, { ".github/ip-exposure-baseline.json": JSON.stringify({ v: 1, check: "fixture-check", entries: { deadbeef0000: 1 } }) + "\n" });
  gh = makeGh(g, { head: ghead, runs: [runObj({ id: 720, head: ghead, base: g.baseSha })] });
  r = runVerify(g, gh, ["--head", ghead, "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_BASELINE_GROWTH_REFUSED");
  assert.ok(!r.log.includes("/actions/"), "baseline growth refuses before run lookup");
  // Draft PR is not a merge candidate.
  const d = newRepo(); const dhead = candidate(d);
  gh = makeGh(d, { head: dhead, runs: [] });
  write(d.fix, "pr.json", JSON.stringify({ state: "open", draft: true, head: { sha: dhead, ref: "candidate" }, base: { ref: "main", sha: d.baseSha } }));
  r = runVerify(d, gh, ["--head", dhead, "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_EVIDENCE_NOT_TRUSTED");
});

test("P4 --ensure dispatches only when no matching-policy run exists and waits for the trusted run", () => {
  const f = newRepo(); const head = candidate(f);
  // No runs initially; after dispatch a success run for the same candidate/base appears.
  const after = runObj({ id: 730, head, base: f.baseSha, created: "2026-12-29T04:20:00Z" });
  let gh = makeGh(f, { head, runs: [], runsAfter: [after] });
  let r = runVerify(f, gh, ["--head", head, "--ensure", "--wait", "10", "--poll", "1", "--json"]);
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "VERIFIED"); assert.equal(r.json.evidence.trusted_run.run_id, 730);
  const disp = readFileSync(join(f.fix, "dispatch.log"), "utf8");
  assert.match(disp, /workflow run ip-exposure-premerge\.yml --repo mshall\/kiorly-clinic --ref main -f pr=5 -f candidate_sha=/);
  assert.match(disp, new RegExp(`base_sha=${f.baseSha}`));
  // Dispatch rejected -> IP_DISPATCH_FAILED.
  const g = newRepo(); const ghead = candidate(g);
  gh = makeGh(g, { head: ghead, runs: [], dispatchFail: true });
  r = runVerify(g, gh, ["--head", ghead, "--ensure", "--wait", "2", "--poll", "1", "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_DISPATCH_FAILED");
  // No run appears -> bounded timeout, never assume clean.
  const h = newRepo(); const hhead = candidate(h);
  gh = makeGh(h, { head: hhead, runs: [], runsAfter: null });
  r = runVerify(h, gh, ["--head", hhead, "--ensure", "--wait", "0", "--poll", "1", "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_PREMERGE_TIMEOUT");
});

test("P4 workflow-bind binds exact candidate/base/merge-tree and recomputes impact; workflow-evidence writes digests only", () => {
  const f = newRepo();
  git(f.repo, "checkout", "-q", "-b", "cand");
  const head = commit(f.repo, { "_docs/guide.md": "# guide\n" });
  const mt = git(f.repo, "merge-tree", "--write-tree", f.baseSha, head).split("\n")[0].trim();
  const state = join(f.root, "state.json");
  const tmpOut = join(f.root, "gh-out.txt"); writeFileSync(tmpOut, "");
  const bind = spawnSync(process.execPath, [SCRIPT, "workflow-bind", "--pr", "5", "--candidate-sha", head, "--base-sha", f.baseSha, "--merge-tree-sha", mt, "--state", state, "--github-output", tmpOut], { cwd: f.repo, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "" } });
  assert.equal(bind.status, 0, bind.stdout + bind.stderr);
  const out = readFileSync(tmpOut, "utf8");
  assert.match(out, /candidate_baseline_differs=false/); assert.match(out, /tarballs=\n/); assert.match(out, /files_scanned=\d+/);
  const st = JSON.parse(readFileSync(state, "utf8"));
  assert.equal(st.pr, 5); assert.equal(st.candidate_sha, head); assert.equal(st.base_sha, f.baseSha); assert.equal(st.merge_tree_sha, mt);
  assert.equal(st.files_sha256, expectedFilesSha(f.repo, f.baseSha, head));
  assert.ok(st.impact.rule_ids.includes("trust-floor")); assert.match(st.impact.policy_sha256, /^[0-9a-f]{64}$/);
  assert.equal(st.policy.ui_components_pin, "468a728b8753e0b98ff3e7fde1c84711f9026de5");
  // workflow-evidence: same policy at base/run-head/origin-main; summary/evidence contain counts and digests only.
  const summary = join(f.root, "summary.md"); const evOut = join(f.root, "evidence.json");
  const ev = spawnSync(process.execPath, [SCRIPT, "workflow-evidence", "--state", state, "--run-id", "900", "--run-attempt", "1", "--run-head-sha", f.baseSha, "--summary", summary, "--out", evOut], { cwd: f.repo, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", GITHUB_REPOSITORY: "mshall/kiorly-clinic" } });
  assert.equal(ev.status, 0, ev.stdout + ev.stderr);
  const evJson = JSON.parse(readFileSync(evOut, "utf8"));
  assert.equal(evJson.schema, "kiorly.ip-premerge-evidence/1"); assert.equal(evJson.trusted_run.run_id, 900);
  assert.equal(evJson.trusted_run.display_title, `IP pre-merge PR 5 candidate=${head} base=${f.baseSha}`);
  const sum = readFileSync(summary, "utf8");
  assert.match(sum, /IP pre-merge evidence/); assert.match(sum, /files_sha256/); assert.match(sum, /policy:/);
  assert.ok(!sum.includes("zorbian") && !sum.includes("nodes_modules"), "summary carries digests/counts only");
  // Bind refusals: merge-tree mismatch, unaffected candidate, baseline growth, wrong HEAD, base not on main.
  const badMt = spawnSync(process.execPath, [SCRIPT, "workflow-bind", "--pr", "5", "--candidate-sha", head, "--base-sha", f.baseSha, "--merge-tree-sha", "0".repeat(40)], { cwd: f.repo, encoding: "utf8" });
  assert.equal(badMt.status, 1); assert.match(badMt.stderr, /IP_MERGE_TREE_MISMATCH/);
  const wrongHead = spawnSync(process.execPath, [SCRIPT, "workflow-bind", "--pr", "5", "--candidate-sha", f.baseSha, "--base-sha", f.baseSha, "--merge-tree-sha", mt], { cwd: f.repo, encoding: "utf8" });
  assert.equal(wrongHead.status, 1); assert.match(wrongHead.stderr, /IP_CANDIDATE_NOT_PR_HEAD/);
  const g = newRepo(); git(g.repo, "checkout", "-q", "-b", "cand"); const ghead = commit(g.repo, { "apps/api/src/new.spec.ts": "export const s = true;\n" });
  const gmt = git(g.repo, "merge-tree", "--write-tree", g.baseSha, ghead).split("\n")[0].trim();
  const unaff = spawnSync(process.execPath, [SCRIPT, "workflow-bind", "--pr", "5", "--candidate-sha", ghead, "--base-sha", g.baseSha, "--merge-tree-sha", gmt], { cwd: g.repo, encoding: "utf8" });
  assert.equal(unaff.status, 1); assert.match(unaff.stderr, /IP_IMPACT_NOT_AFFECTED/);
  const bg = newRepo(); git(bg.repo, "checkout", "-q", "-b", "cand"); const bghead = commit(bg.repo, { ".github/ip-exposure-baseline.json": JSON.stringify({ v: 1, check: "fixture-check", entries: { abcdef123456: 1 } }) + "\n" });
  const bgmt = git(bg.repo, "merge-tree", "--write-tree", bg.baseSha, bghead).split("\n")[0].trim();
  const bgrow = spawnSync(process.execPath, [SCRIPT, "workflow-bind", "--pr", "5", "--candidate-sha", bghead, "--base-sha", bg.baseSha, "--merge-tree-sha", bgmt], { cwd: bg.repo, encoding: "utf8" });
  assert.equal(bgrow.status, 1); assert.match(bgrow.stderr, /IP_BASELINE_GROWTH_REFUSED/);
});

test("P4 workflow static audit: trusted event only, read-only, pinned actions, secret only in the trusted gate steps, no candidate execution", () => {
  const y = repoText(WORKFLOW_PATH);
  const yaml = y.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n"); // audit effective YAML, not explanatory comments
  assert.match(yaml, /^on:\n  workflow_dispatch:/m);
  assert.ok(!/pull_request_target|pull_request:|workflow_run/.test(yaml), "no PR-triggered or workflow_run job");
  assert.match(y, /permissions:\n  contents: read\n/);
  assert.ok(!/secrets:\s*inherit/.test(y));
  assert.match(y, /timeout-minutes: 10/);
  assert.match(y, /ref: refs\/pull\/\$\{\{ inputs\.pr \}\}\/head/);
  assert.match(y, /persist-credentials: false/); assert.match(y, /submodules: false/); assert.match(y, /lfs: false/);
  assert.match(y, /uses: actions\/checkout@[0-9a-f]{40}/);
  assert.match(y, /uses: mshall\/kiorly-ui-components\/\.github\/actions\/ip-exposure-gate@[0-9a-f]{40}/);
  const secretLines = y.split("\n").filter((l) => l.includes("secrets.KIORLY_IP_DENYLIST"));
  assert.equal(secretLines.length, 2, "only the two trusted gate steps (base + shrink) may reference the secret");
  assert.ok(!/\bnpm\b|node_modules|candidate script/.test(y), "candidate code must never be installed or executed");
  // The run-name must equal the verifier's exact display-title binding.
  assert.match(y, /^run-name: "IP pre-merge PR \$\{\{ inputs\.pr \}\} candidate=\$\{\{ inputs\.candidate_sha \}\} base=\$\{\{ inputs\.base_sha \}\}"$/m);
});


// ---------- Q-431 P5: post-merge state / schedule / after-merge verification ----------
const EXPOSURE_WORKFLOW_PATH = ".github/workflows/ip-exposure.yml";
const EXPOSURE_WORKFLOW = join(REPO_ROOT, ".github", "workflows", "ip-exposure.yml");
function postRun({ id, head, event = "push", conclusion = "success", status = "completed", attempt = 1, branch = "main", path = EXPOSURE_WORKFLOW_PATH, created = "2026-12-29T04:00:00Z" }) {
  return { id, display_title: "ip-exposure", head_sha: head, head_branch: branch, status, conclusion, run_attempt: attempt, event, path, created_at: created, updated_at: created, html_url: `https://example.test/runs/${id}` };
}
function makePostGh(f, { runs = [], runsAfter = null, dispatchFail = false }) {
  const writeRuns = (name, list) => {
    write(f.fix, name, JSON.stringify({ total_count: list.length, workflow_runs: list }));
    for (const r of list) write(f.fix, `run-${r.id}.json`, JSON.stringify(r));
  };
  writeRuns("post-runs.json", runs);
  if (runsAfter) writeRuns("post-runs-after.json", runsAfter);
  const gh = `#!/usr/bin/env bash
F="$GH_FIX"; echo "$*" >> "$F/post-log"
if [[ "$*" == *"/actions/workflows/ip-exposure.yml/runs"* ]]; then
  if [[ -f "$F/dispatched" && -f "$F/post-runs-after.json" ]]; then cat "$F/post-runs-after.json"; else cat "$F/post-runs.json"; fi; exit 0
fi
if [[ "$*" == *"/actions/runs/"* ]]; then id="\${*##*/}"; if [[ -f "$F/run-$id.json" ]]; then cat "$F/run-$id.json"; else echo '{}'; fi; exit 0; fi
if [[ "$*" == "workflow run ip-exposure.yml"* ]]; then echo "$*" >> "$F/post-dispatch.log"; ${dispatchFail ? "exit 1" : "touch \"$F/dispatched\""}; exit 0; fi
echo "unexpected gh call: $*" >&2; exit 9
`;
  write(f.fix, "post-gh", gh); chmodSync(join(f.fix, "post-gh"), 0o755);
  return join(f.fix, "post-gh");
}
function runPost(f, gh, args, extraEnv = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: f.repo, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", KIORLY_IP_GH: gh, GH_FIX: f.fix, ...extraEnv } });
  let json = null; try { json = JSON.parse(r.stdout); } catch { /* human */ }
  const log = existsSync(join(f.fix, "post-log")) ? readFileSync(join(f.fix, "post-log"), "utf8") : "";
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, all: r.stdout + r.stderr, json, log };
}

test("P5 main-state: a green post-merge run at the current main tip is reused; none dispatches and waits; red/pending refuses", () => {
  const f = newRepo();
  let gh = makePostGh(f, { runs: [postRun({ id: 801, head: f.baseSha })] });
  let r = runPost(f, gh, ["main-state", "--repo", "mshall/kiorly-clinic", "--json"]);
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "GREEN"); assert.equal(r.json.run_id, 801);
  assert.ok(!r.log.includes("workflow run ip-exposure.yml"), "a green run at the tip is reused with no dispatch");
  // none -> dispatch ip-exposure.yml on main and wait for the workflow_dispatch run at the tip.
  const g = newRepo();
  gh = makePostGh(g, { runs: [], runsAfter: [postRun({ id: 802, head: g.baseSha, event: "workflow_dispatch" })] });
  r = runPost(g, gh, ["main-state", "--repo", "mshall/kiorly-clinic", "--ensure", "--wait", "10", "--poll", "1", "--json"]);
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "GREEN"); assert.equal(r.json.run_id, 802);
  assert.match(r.log, /workflow run ip-exposure\.yml --repo mshall\/kiorly-clinic --ref main/);
  // latest at the tip is red -> refuse IP_MAIN_NOT_GREEN (the line stops).
  const h = newRepo();
  gh = makePostGh(h, { runs: [postRun({ id: 803, head: h.baseSha, conclusion: "failure" })] });
  r = runPost(h, gh, ["main-state", "--repo", "mshall/kiorly-clinic", "--ensure", "--wait", "2", "--poll", "1", "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_MAIN_NOT_GREEN");
  // pending run read-only is not green.
  const p = newRepo();
  gh = makePostGh(p, { runs: [postRun({ id: 804, head: p.baseSha, status: "in_progress", conclusion: null })] });
  r = runPost(p, gh, ["main-state", "--repo", "mshall/kiorly-clinic", "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_MAIN_NOT_GREEN");
  // a run at another tip does not cover this tip.
  const q = newRepo();
  gh = makePostGh(q, { runs: [postRun({ id: 805, head: "b".repeat(40) })] });
  r = runPost(q, gh, ["main-state", "--repo", "mshall/kiorly-clinic", "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_MAIN_NOT_GREEN");
});

test("P5 after-merge: landed tree match + push run -> CLEAN; mismatch/red/missing refuse; dispatch when none", () => {
  const f = newRepo(); const landed = f.baseSha; const tree = git(f.repo, "rev-parse", "HEAD^{tree}");
  let gh = makePostGh(f, { runs: [postRun({ id: 811, head: landed, event: "push" })] });
  const evPath = join(f.root, "post-evidence.json");
  let r = runPost(f, gh, ["after-merge", "--repo", "mshall/kiorly-clinic", "--landed-sha", landed, "--expected-tree", tree, "--premerge-run", "700", "--json", "--evidence-out", evPath]);
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "CLEAN");
  const ev = r.json.evidence;
  assert.equal(ev.schema, "kiorly.ip-postmerge-evidence/1"); assert.equal(ev.landed_sha, landed); assert.equal(ev.landed_tree_sha, tree);
  assert.equal(ev.landed_tree_matches_expected, true); assert.equal(ev.premerge_run_id, 700); assert.equal(ev.result, "CLEAN");
  assert.equal(ev.run.event, "push"); assert.equal(ev.run.workflow_path, EXPOSURE_WORKFLOW_PATH); assert.equal(ev.run.head_sha, landed);
  assert.equal(JSON.parse(readFileSync(evPath, "utf8")).schema, ev.schema);
  assert.ok(!r.log.includes("workflow run ip-exposure.yml"), "the push run is reused");
  // landed tree differs from the expected merge tree -> incident, even with a green run.
  gh = makePostGh(f, { runs: [postRun({ id: 812, head: landed, event: "push" })] });
  r = runPost(f, gh, ["after-merge", "--repo", "mshall/kiorly-clinic", "--landed-sha", landed, "--expected-tree", "f".repeat(40), "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_LANDED_TREE_MISMATCH");
  assert.equal(r.json.evidence.landed_tree_matches_expected, false); assert.equal(r.json.evidence.result, "TREE_MISMATCH");
  // red post-merge run -> IP_POSTMERGE_RED.
  gh = makePostGh(f, { runs: [postRun({ id: 813, head: landed, event: "push", conclusion: "failure" })] });
  r = runPost(f, gh, ["after-merge", "--repo", "mshall/kiorly-clinic", "--landed-sha", landed, "--expected-tree", tree, "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_POSTMERGE_RED"); assert.equal(r.json.evidence.result, "RED");
  // no push run (for example a [skip ci] merge) -> dispatch ip-exposure.yml on the landed tip and wait.
  const g = newRepo();
  gh = makePostGh(g, { runs: [], runsAfter: [postRun({ id: 814, head: g.baseSha, event: "workflow_dispatch" })] });
  r = runPost(g, gh, ["after-merge", "--repo", "mshall/kiorly-clinic", "--landed-sha", g.baseSha, "--ensure", "--wait", "10", "--poll", "1", "--json"]);
  assert.equal(r.status, 0, r.all); assert.equal(r.json.verdict, "CLEAN"); assert.match(r.log, /workflow run ip-exposure\.yml --repo mshall\/kiorly-clinic --ref main/);
  // no run and no dispatch result -> IP_POSTMERGE_MISSING (never assume clean).
  const h = newRepo();
  gh = makePostGh(h, { runs: [] });
  r = runPost(h, gh, ["after-merge", "--repo", "mshall/kiorly-clinic", "--landed-sha", h.baseSha, "--ensure", "--wait", "0", "--poll", "1", "--json"]);
  assert.equal(r.status, 1, r.all); assert.equal(r.json.reason, "IP_POSTMERGE_MISSING");
});

test("P5 ip-exposure.yml schedule audit: hourly off-minute backstop, trusted events only, same gate and secret", () => {
  const y = readFileSync(EXPOSURE_WORKFLOW, "utf8");
  const yaml = y.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
  assert.match(yaml, /^on:\n  push:\n    branches: \[main\]\n  schedule:\n    - cron: "23 \* \* \* \*"\n  workflow_dispatch:/m);
  assert.ok(!/pull_request_target|pull_request:|workflow_run/.test(yaml), "no PR-triggered or workflow_run job");
  assert.match(yaml, /permissions:\n  contents: read/);
  const secretLines = y.split("\n").filter((l) => l.includes("secrets.KIORLY_IP_DENYLIST"));
  assert.equal(secretLines.length, 1, "only the trusted gate step references the secret");
  assert.match(yaml, /uses: mshall\/kiorly-ui-components\/\.github\/actions\/ip-exposure-gate@[0-9a-f]{40}/);
});

test.after(() => { for (const d of roots) rmSync(d, { recursive: true, force: true }); });
