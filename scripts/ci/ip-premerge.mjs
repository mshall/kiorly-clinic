#!/usr/bin/env node
// Q-431 P4 — Layer 2 trusted pre-merge verification (V22.5-D2; design _docs/ip-governance/IP_EXPOSURE_THREE_LAYER_ENFORCEMENT_DESIGN_2026-12-29.md sections 7 and 9).
// Two trusted entry points: the workflow_dispatch job helpers (`workflow-bind`, `workflow-evidence`) run from the trusted BASE worktree and never execute
// candidate code; `verify` is the merge-gate/audit verifier invoked by scripts/ci/safe-merge.sh. Evidence is only a trusted run on main whose PR/head/base/base-
// policy/workflow bindings match; a PR workflow, check run or job summary is never evidence. Candidate is always read as data (git objects/files + gate).
// Exit codes for `verify`: 0 verified (VERIFIED or NOT_AFFECTED), 1 refused (stable IP_* reason), 2 usage. No term, finding path or protected content is stored.
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const EVIDENCE_SCHEMA = "kiorly.ip-premerge-evidence/1";
export const POSTMERGE_SCHEMA = "kiorly.ip-postmerge-evidence/1";
export const POSTMERGE_EVENTS = new Set(["push", "workflow_dispatch", "schedule"]);
export const VERDICT_SCHEMA = "kiorly.ip-premerge-verdict/1";
export const WORKFLOW_PATH = ".github/workflows/ip-exposure-premerge.yml";
export const EXPOSURE_WORKFLOW_PATH = ".github/workflows/ip-exposure.yml";
export const BASELINE_PATH = ".github/ip-exposure-baseline.json";
export const POLICY_VERSION = 1;
export const WORKFLOW_NAME = "ip-exposure-premerge";
// Policy paths bound by evidence; any change on main voids evidence (F12). The pre-merge workflow itself is additionally checked at the run's main commit.
export const POLICY_PATHS = [
  WORKFLOW_PATH, EXPOSURE_WORKFLOW_PATH, BASELINE_PATH, "scripts/ci/ip-impact.mjs", "scripts/ci/ip-impact-rules.json",
  "scripts/ci/ip-premerge.mjs", "scripts/ci/safe-merge.sh", "scripts/ci/safe-merge-lib.mjs", "scripts/ci/exact-head-gate.mjs",
];
export const TERMINAL_NOT_GREEN = new Set(["cancelled", "timed_out", "neutral", "skipped", "startup_failure", "action_required", "stale"]);
const CHANGED = new Set(["A", "M", "D", "T"]);
const SHA40 = /^[0-9a-f]{40}$/;

const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(0, ms));

function git(root, args, opts = {}) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"], ...opts });
}
function gitOut(root, args) { return git(root, args).trim(); }
export function resolveCommit(root, ref) {
  try { const s = gitOut(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]); return SHA40.test(s) ? s : null; } catch { return null; }
}
function readBlob(root, sha, path) {
  try { return execFileSync("git", ["show", `${sha}:${path}`], { cwd: root, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; }
}
function isAncestor(root, a, b) {
  try { execFileSync("git", ["merge-base", "--is-ancestor", a, b], { cwd: root, stdio: ["ignore", "ignore", "ignore"] }); return true; } catch { return false; }
}
function gh(args, root) {
  const bin = process.env.KIORLY_IP_GH || "gh";
  const r = spawnSync(bin, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) { const e = new Error(`gh failed (${r.status}): ${r.stderr || r.error || "unknown"}`); e.ghStatus = r.status; throw e; }
  return r.stdout;
}
function ghJson(args, root) { return JSON.parse(gh(args, root)); }

/** Canonical, locale-independent files digest (design 9.1): sorted `<STATUS>\t<path>` lines, LF, one trailing LF; empty diff is refused. */
export function filesDigest(root, mergeBase, head) {
  let raw; try { raw = git(root, ["diff", "--no-renames", "--name-status", "-z", `${mergeBase}..${head}`]); } catch { return null; }
  const parts = raw.split("\0").filter(Boolean);
  if (parts.length % 2 !== 0 || parts.length === 0) return null;
  const lines = [];
  for (let i = 0; i < parts.length; i += 2) { if (!CHANGED.has(parts[i])) return null; lines.push(`${parts[i]}\t${parts[i + 1]}`); }
  lines.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  return sha256(Buffer.from(`${lines.join("\n")}\n`, "utf8"));
}

function mergeTree(root, base, head) {
  try {
    const out = gitOut(root, ["merge-tree", "--write-tree", base, head]);
    const first = out.split("\n")[0]?.trim() ?? "";
    return SHA40.test(first) ? first : null;
  } catch { return null; }
}

function parsePin(workflowText) {
  const pins = new Set(); const re = /uses:\s*mshall\/kiorly-ui-components\/\.github\/actions\/ip-exposure-gate@(\S+)/g;
  for (const m of String(workflowText).matchAll(re)) { if (SHA40.test(m[1])) pins.add(m[1]); else return null; }
  return pins.size === 1 ? [...pins][0] : null;
}

/** Policy identity at one commit. Returns null when any policy path/pin/baseline is unreadable (fail closed). */
export function policyAt(root, sha) {
  if (!SHA40.test(sha) || !resolveCommit(root, sha)) return null;
  const blob = Object.fromEntries(POLICY_PATHS.map((p) => [p, readBlob(root, sha, p)]));
  if (Object.values(blob).some((b) => b === null)) return null;
  const pin = parsePin(blob[WORKFLOW_PATH].toString("utf8"));
  if (!pin) return null;
  let baseline; try { baseline = JSON.parse(blob[BASELINE_PATH].toString("utf8")); } catch { return null; }
  if (!baseline || baseline.v !== 1 || typeof baseline.check !== "string" || !baseline.check) return null;
  return {
    workflow_sha256: sha256(blob[WORKFLOW_PATH]),
    ui_components_pin: pin,
    impact_evaluator_sha256: sha256(blob["scripts/ci/ip-impact.mjs"]),
    impact_rules_sha256: sha256(blob["scripts/ci/ip-impact-rules.json"]),
    baseline_sha256: sha256(blob[BASELINE_PATH]),
    baseline_check: baseline.check,
    safe_merge_sha256: sha256(blob["scripts/ci/safe-merge.sh"]),
    exact_head_gate_sha256: sha256(blob["scripts/ci/exact-head-gate.mjs"]),
    exposure_workflow_sha256: sha256(blob[EXPOSURE_WORKFLOW_PATH]),
    premerge_sha256: sha256(blob["scripts/ci/ip-premerge.mjs"]),
    safe_merge_lib_sha256: sha256(blob["scripts/ci/safe-merge-lib.mjs"]),
    policy_version: POLICY_VERSION,
  };
}
const policyKey = (p) => (p ? JSON.stringify(p) : "null");

/** Imports the base commit's evaluator/rules into a private temp dir (base-sourced, never the candidate copy). */
async function loadBaseEvaluator(root, sha, tmpRoot) {
  const evalRaw = readBlob(root, sha, "scripts/ci/ip-impact.mjs");
  const rulesRaw = readBlob(root, sha, "scripts/ci/ip-impact-rules.json");
  if (!evalRaw || !rulesRaw) return { error: "IP_POLICY_UNAVAILABLE" };
  let rules; try { rules = JSON.parse(rulesRaw.toString("utf8")); } catch { return { error: "IP_POLICY_UNAVAILABLE" }; }
  const evalPath = join(tmpRoot, "ip-impact.mjs"); writeFileSync(evalPath, evalRaw, { mode: 0o600 });
  let mod; try { mod = await import(`${pathToFileURL(evalPath).href}?t=${Date.now()}`); } catch { return { error: "IP_POLICY_UNAVAILABLE" }; }
  if (!mod || typeof mod.classify !== "function" || (typeof mod.validateRules === "function" && !mod.validateRules(rules))) return { error: "IP_POLICY_UNAVAILABLE" };
  return { mod, rules, policy_sha256: sha256(Buffer.concat([rulesRaw, evalRaw])) };
}

async function computeImpact(root, baseSha, headSha, tmpRoot) {
  const loaded = await loadBaseEvaluator(root, baseSha, tmpRoot);
  if (loaded.error) return { error: loaded.error };
  let diff; try { diff = loaded.mod.collectDiff ? loaded.mod.collectDiff(root, baseSha, headSha) : null; } catch { diff = null; }
  if (!diff || diff.error || !Array.isArray(diff.changes) || diff.changes.length === 0) return { error: "IP_IMPACT_UNCLASSIFIABLE" };
  let c; try { c = loaded.mod.classify(diff.changes, loaded.rules); } catch { return { error: "IP_IMPACT_UNCLASSIFIABLE" }; }
  return { affected: c.floorHit || c.ruleIds.length > 0, rule_ids: c.ruleIds, path_classes: c.pathClasses, floor_hit: c.floorHit, changes: diff.changes, merge_base_sha: diff.mergeBase ?? null, policy_sha256: loaded.policy_sha256 };
}

/** Validates a candidate baseline against the base baseline: only byte-identical or a strict shrink is allowed. Returns null when valid or an error reason. */
function baselineCheck(baseRaw, candRaw) {
  if (candRaw === null) return "IP_BASELINE_GROWTH_REFUSED";
  if (candRaw.equals(baseRaw)) return null;
  let base; let cand; try { base = JSON.parse(baseRaw.toString("utf8")); cand = JSON.parse(candRaw.toString("utf8")); } catch { return "IP_BASELINE_GROWTH_REFUSED"; }
  if (!cand || cand.v !== 1 || cand.check !== base.check || !cand.entries || typeof cand.entries !== "object") return "IP_BASELINE_GROWTH_REFUSED";
  for (const [k, n] of Object.entries(cand.entries)) {
    if (!Number.isInteger(n) || n < 0 || !Object.prototype.hasOwnProperty.call(base.entries ?? {}, k) || n > base.entries[k]) return "IP_BASELINE_GROWTH_REFUSED";
  }
  return null;
}

function parseTitle(title, pr, head) {
  const m = /^IP pre-merge PR ([1-9][0-9]*) candidate=([0-9a-f]{40}) base=([0-9a-f]{40})$/.exec(String(title ?? ""));
  if (!m) return null;
  if (Number(m[1]) !== Number(pr) || m[2] !== head) return null;
  return { base: m[3] };
}

/**
 * Evaluates trusted-run evidence for a candidate. Returns one of:
 * { state:"valid", run, dispatchBase } | { state:"pending", run } | { state:"red", run } | { state:"not-green", run }
 * | { state:"stale" } | { state:"untrusted" } | { state:"none" }.
 */
function evaluateRuns(root, repo, pr, head, originMain, policyCurrent) {
  let list; try { list = ghJson(["api", `repos/${repo}/actions/workflows/${WORKFLOW_NAME}.yml/runs?event=workflow_dispatch&per_page=100`], root); } catch { return { state: "error", reason: "IP_EVIDENCE_NOT_TRUSTED" }; }
  const runs = Array.isArray(list?.workflow_runs) ? list.workflow_runs : [];
  const matched = [];
  let sawUntrusted = false; let sawStale = false;
  const detailCache = new Map();
  for (const r of runs) {
    const t = parseTitle(r.display_title, pr, head);
    if (!t) continue;
    let run = r;
    try { const d = ghJson(["api", `repos/${repo}/actions/runs/${r.id}`], root); if (d && d.id) run = { ...r, ...d }; } catch { /* use list row */ }
    detailCache.set(r.id, run);
    if (run.event !== "workflow_dispatch" || run.head_branch !== "main" || run.path !== WORKFLOW_PATH) { sawUntrusted = true; continue; }
    const mRun = run.head_sha; const b = t.base;
    if (!SHA40.test(mRun ?? "") || !resolveCommit(root, mRun) || !isAncestor(root, mRun, originMain)) { sawUntrusted = true; continue; }
    if (!isAncestor(root, b, mRun)) { sawUntrusted = true; continue; }
    const wfAtRun = readBlob(root, mRun, WORKFLOW_PATH);
    const wfNow = readBlob(root, originMain, WORKFLOW_PATH);
    if (!wfAtRun || !wfNow || !wfAtRun.equals(wfNow)) { sawStale = true; continue; }
    const pB = policyAt(root, b);
    if (!pB || policyKey(pB) !== policyKey(policyCurrent)) { sawStale = true; continue; }
    matched.push({ run: { ...run, run_attempt: run.run_attempt ?? r.run_attempt ?? 1 }, dispatchBase: b });
  }
  if (matched.length === 0) {
    if (sawUntrusted) return { state: "untrusted" };
    if (sawStale) return { state: "stale" };
    return { state: "none" };
  }
  matched.sort((a, b) => String(b.run.created_at ?? "").localeCompare(String(a.run.created_at ?? "")) || Number(b.run.id) - Number(a.run.id));
  const { run, dispatchBase } = matched[0];
  if (run.status !== "completed") return { state: "pending", run };
  if (run.conclusion === "success") return { state: "valid", run, dispatchBase };
  if (run.conclusion === "failure") return { state: "red", run, dispatchBase };
  if (TERMINAL_NOT_GREEN.has(run.conclusion)) return { state: "not-green", run, dispatchBase };
  return { state: "not-green", run, dispatchBase };
}

function buildEvidence({ repo, pr, head, originMain, mergeBase, mergeTreeNow, filesSha, impact, policy, run, dispatchBase }) {
  const treeSha = gitOut(process.cwd(), ["rev-parse", `${head}^{tree}`]);
  const tracked = Number(gitOut(process.cwd(), ["ls-tree", "-r", "--name-only", head]).split("\n").filter(Boolean).length);
  return {
    schema: EVIDENCE_SCHEMA,
    repo, pr,
    candidate: { head_sha: head, tree_sha: treeSha, base_sha_at_dispatch: dispatchBase, merge_base_sha: mergeBase, merge_tree_sha: mergeTreeNow, files_sha256: filesSha },
    impact: { affected: true, rule_ids: impact.rule_ids, policy_sha256: impact.policy_sha256 },
    policy,
    scan: { result: "CLEAN", exit_code: 0, files_scanned: tracked, tarballs_scanned: 0, findings: 0, structural_findings: 0, baseline_mode: "base", denylist: "configured (required)" },
    trusted_run: {
      run_id: Number(run.id), run_attempt: Number(run.run_attempt ?? 1), workflow_path: WORKFLOW_PATH, event: run.event ?? "workflow_dispatch",
      head_branch: run.head_branch ?? "main", run_head_sha: run.head_sha, display_title: run.display_title, conclusion: "success",
      completed_at: run.updated_at ?? run.completed_at ?? null, url: run.html_url ?? null,
    },
    verified_at: new Date().toISOString(),
    verified_by: "scripts/ci/ip-premerge.mjs v1",
  };
}

function emitVerdict({ jsonMode, verdict, reason, evidence, repo, pr, head, originMain, mergeTreeNow, ruleIds, filesSha, policy, extra = {} }) {
  const out = { schema: VERDICT_SCHEMA, verdict, reason: reason ?? null, repo, pr, head_sha: head ?? null, origin_main_sha: originMain ?? null, merge_tree_sha: mergeTreeNow ?? null, rule_ids: ruleIds ?? [], files_sha256: filesSha ?? null, policy: policy ?? null, evidence: evidence ?? null, ...extra };
  if (jsonMode) process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  else {
    if (verdict === "VERIFIED") {
      process.stdout.write(`IP-PREMERGE: VERIFIED (trusted run ${evidence.trusted_run.run_id} attempt ${evidence.trusted_run.run_attempt}, candidate ${head})\n`);
      process.stdout.write(`  base ${evidence.candidate.base_sha_at_dispatch}  merge-tree ${evidence.candidate.merge_tree_sha}  policy ${evidence.policy.impact_evaluator_sha256.slice(0, 12)}…\n`);
      process.stdout.write(`  IP-PREMERGE-EVIDENCE ${JSON.stringify(evidence)}\n`);
    } else if (verdict === "NOT_AFFECTED") {
      process.stdout.write(`IP-PREMERGE: NOT_AFFECTED (head ${head}, base rules classify the change unaffected; rule_ids: [])\n`);
    } else {
      process.stdout.write(`IP-PREMERGE: REFUSED ${reason}\n`);
      if (reason === "IP_PREMERGE_TIMEOUT") process.stdout.write("  the trusted run did not finish within the wait budget; do not merge; retry explicitly.\n");
      if (reason === "IP_DISPATCH_FAILED") process.stdout.write("  the trusted workflow dispatch was rejected; check permissions/workflow state.\n");
    }
  }
  return verdict === "REFUSED" ? 1 : 0;
}

function parseCommon(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { out._.push(a); continue; }
    const k = a.slice(2);
    if (["ensure", "json", "no-fetch"].includes(k)) { out[k] = true; continue; }
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) return null;
    out[k] = v; i++;
  }
  return out;
}

async function cmdVerify(args) {
  const a = parseCommon(args);
  if (!a || !a.pr || !/^[1-9][0-9]*$/.test(a.pr)) { console.error("usage: ip-premerge.mjs verify --pr <n> [--repo owner/name] [--head <sha>] [--ensure] [--wait <s>] [--poll <s>] [--json] [--evidence-out <file>]"); return 2; }
  const repo = a.repo ?? "mshall/kiorly-clinic";
  const pr = Number(a.pr); const jsonMode = a.json === true; const ensure = a.ensure === true;
  const waitSeconds = a.wait !== undefined ? Number(a.wait) : Number(process.env.KIORLY_IP_WAIT_SECONDS ?? 600);
  const pollMs = (a.poll !== undefined ? Number(a.poll) : Number(process.env.KIORLY_IP_POLL_SECONDS ?? 10)) * 1000;
  const root = process.cwd();
  const tmpRoot = realpathSync(mkdtempSync(join(tmpdir(), "ip-premerge-")));
  const cleanup = () => { try { rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* best effort */ } };
  const refuse = (reason, extra = {}) => { cleanup(); return emitVerdict({ jsonMode, verdict: "REFUSED", reason, repo, pr, ...extra }); };

  // 1. PR facts and fresh base/head.
  let prFacts; try { prFacts = ghJson(["api", `repos/${repo}/pulls/${pr}`], root); } catch { return refuse("IP_EVIDENCE_NOT_TRUSTED"); }
  if (prFacts.state !== "open" || prFacts.draft !== false || prFacts.base?.ref !== "main") return refuse("IP_EVIDENCE_NOT_TRUSTED");
  const headFromPr = prFacts.head?.sha;
  if (!SHA40.test(headFromPr ?? "")) return refuse("IP_EVIDENCE_HEAD_MISMATCH");
  if (a.head && a.head !== headFromPr) return refuse("IP_EVIDENCE_HEAD_MISMATCH", { head: headFromPr });
  const head = headFromPr;
  try { git(root, ["fetch", "-q", "origin", "+refs/heads/main:refs/remotes/origin/main"]); } catch { return refuse("IP_POLICY_UNAVAILABLE", { head }); }
  const originMain = resolveCommit(root, "refs/remotes/origin/main");
  if (!originMain) return refuse("IP_POLICY_UNAVAILABLE", { head });
  try { git(root, ["fetch", "-q", "origin", `refs/pull/${pr}/head`]); } catch { return refuse("IP_CANDIDATE_NOT_PR_HEAD", { head, originMain }); }
  const fetchedHead = resolveCommit(root, "FETCH_HEAD");
  if (!fetchedHead || fetchedHead !== head || !resolveCommit(root, head)) return refuse("IP_CANDIDATE_NOT_PR_HEAD", { head, originMain });

  // 2. Merge base / merge tree / baseline growth / impact under the current base policy.
  let mergeBase; try { mergeBase = gitOut(root, ["merge-base", originMain, head]); } catch { return refuse("IP_IMPACT_UNCLASSIFIABLE", { head, originMain }); }
  if (!SHA40.test(mergeBase)) return refuse("IP_IMPACT_UNCLASSIFIABLE", { head, originMain });
  const mergeTreeNow = mergeTree(root, originMain, head);
  if (!mergeTreeNow) return refuse("IP_MERGE_CONFLICT", { head, originMain });
  const filesSha = filesDigest(root, mergeBase, head);
  if (!filesSha) return refuse("IP_IMPACT_UNCLASSIFIABLE", { head, originMain, mergeTreeNow });
  const policy = policyAt(root, originMain);
  if (!policy) return refuse("IP_POLICY_UNAVAILABLE", { head, originMain, mergeTreeNow, filesSha });
  const baseBl = readBlob(root, originMain, BASELINE_PATH);
  const candBl = readBlob(root, head, BASELINE_PATH);
  if (baseBl && !candBl) return refuse("IP_BASELINE_GROWTH_REFUSED", { head, originMain, mergeTreeNow, filesSha, policy });
  if (baseBl && candBl && !baseBl.equals(candBl)) { const bad = baselineCheck(baseBl, candBl); if (bad) return refuse(bad, { head, originMain, mergeTreeNow, filesSha, policy }); }
  const impact = await computeImpact(root, originMain, head, tmpRoot);
  if (impact.error) return refuse(impact.error, { head, originMain, mergeTreeNow, filesSha, policy });
  const impactArgs = { head, originMain, mergeTreeNow, filesSha, ruleIds: impact.rule_ids, policy };
  if (!impact.affected) {
    cleanup();
    const code = emitVerdict({ jsonMode, verdict: "NOT_AFFECTED", repo, pr, ...impactArgs });
    return code;
  }

  // 3. Trusted-run evidence.
  const state = evaluateRuns(root, repo, pr, head, originMain, policy);
  if (state.state === "error") { cleanup(); return emitVerdict({ jsonMode, verdict: "REFUSED", reason: "IP_EVIDENCE_NOT_TRUSTED", repo, pr, ...impactArgs }); }
  if (state.state === "valid") {
    const evidence = buildEvidence({ repo, pr, head, originMain, mergeBase, mergeTreeNow, filesSha, impact, policy, run: state.run, dispatchBase: state.dispatchBase });
    cleanup();
    if (a["evidence-out"]) { try { writeFileSync(resolve(root, a["evidence-out"]), JSON.stringify(evidence, null, 2) + "\n"); } catch { return 1; } }
    return emitVerdict({ jsonMode, verdict: "VERIFIED", repo, pr, evidence, ...impactArgs });
  }
  const mapRefusal = (s) => {
    if (s.state === "error" || s.state === "untrusted") return "IP_EVIDENCE_NOT_TRUSTED";
    if (s.state === "red") return "IP_PREMERGE_RED";
    if (s.state === "not-green" || s.state === "pending") return "IP_PREMERGE_NOT_GREEN";
    if (s.state === "stale") return "IP_EVIDENCE_STALE_POLICY";
    return "IP_EVIDENCE_MISSING";
  };
  if (!ensure) { cleanup(); return emitVerdict({ jsonMode, verdict: "REFUSED", reason: mapRefusal(state), repo, pr, ...impactArgs }); }
  if (["untrusted", "red", "not-green"].includes(state.state)) { cleanup(); return emitVerdict({ jsonMode, verdict: "REFUSED", reason: mapRefusal(state), repo, pr, ...impactArgs }); }

  // 4. Dispatch only when no matching-policy run exists; wait for pending; latest attempt decides.
  let waitStart = Date.now();
  if (state.state === "none" || state.state === "stale") {
    try {
      gh(["workflow", "run", `${WORKFLOW_NAME}.yml`, "--repo", repo, "--ref", "main", "-f", `pr=${pr}`, "-f", `candidate_sha=${head}`, "-f", `base_sha=${originMain}`, "-f", `merge_tree_sha=${mergeTreeNow}`], root);
    } catch { cleanup(); return emitVerdict({ jsonMode, verdict: "REFUSED", reason: "IP_DISPATCH_FAILED", repo, pr, ...impactArgs }); }
    waitStart = Date.now();
    // Give the run a moment to appear in the run list.
    sleep(Math.min(pollMs, 1000));
  }
  const deadline = waitStart + Math.max(0, waitSeconds) * 1000;
  let cur = state;
  while (true) {
    if (cur.state === "valid") {
      const evidence = buildEvidence({ repo, pr, head, originMain, mergeBase, mergeTreeNow, filesSha, impact, policy, run: cur.run, dispatchBase: cur.dispatchBase });
      cleanup();
      if (a["evidence-out"]) { try { writeFileSync(resolve(root, a["evidence-out"]), JSON.stringify(evidence, null, 2) + "\n"); } catch { return 1; } }
      return emitVerdict({ jsonMode, verdict: "VERIFIED", repo, pr, evidence, ...impactArgs });
    }
    if (cur.state === "error" || cur.state === "red" || cur.state === "not-green" || cur.state === "untrusted") { cleanup(); return emitVerdict({ jsonMode, verdict: "REFUSED", reason: mapRefusal(cur), repo, pr, ...impactArgs }); }
    if (Date.now() >= deadline) { cleanup(); return emitVerdict({ jsonMode, verdict: "REFUSED", reason: "IP_PREMERGE_TIMEOUT", repo, pr, ...impactArgs }); }
    sleep(Math.min(pollMs, Math.max(100, deadline - Date.now())));
    cur = evaluateRuns(root, repo, pr, head, originMain, policy);
  }
}

async function cmdWorkflowBind(args) {
  const a = parseCommon(args);
  const need = ["pr", "candidate-sha", "base-sha", "merge-tree-sha"];
  if (!a || need.some((k) => !a[k]) || !/^[1-9][0-9]*$/.test(a.pr) || !SHA40.test(a["candidate-sha"]) || !SHA40.test(a["base-sha"]) || !SHA40.test(a["merge-tree-sha"])) {
    console.error("usage: ip-premerge.mjs workflow-bind --pr <n> --candidate-sha <40> --base-sha <40> --merge-tree-sha <40> [--state <file>] [--github-output <file>]"); return 2;
  }
  const root = process.cwd(); const pr = Number(a.pr); const candidate = a["candidate-sha"]; const base = a["base-sha"]; const expectedTree = a["merge-tree-sha"];
  const fail = (reason) => { console.error(`IP-PREMERGE-BIND: REFUSED ${reason}`); return 1; };
  const head = resolveCommit(root, "HEAD");
  if (!head || head !== candidate) return fail("IP_CANDIDATE_NOT_PR_HEAD");
  const originMain = resolveCommit(root, "refs/remotes/origin/main");
  if (!originMain || !resolveCommit(root, base) || !isAncestor(root, base, originMain)) return fail("IP_BASE_NOT_ON_MAIN");
  const mt = mergeTree(root, base, candidate);
  if (!mt) return fail("IP_MERGE_CONFLICT");
  if (mt !== expectedTree) return fail("IP_MERGE_TREE_MISMATCH");
  const policy = policyAt(root, base);
  if (!policy) return fail("IP_POLICY_UNAVAILABLE");
  const tmpRoot = realpathSync(mkdtempSync(join(tmpdir(), "ip-premerge-bind-")));
  try {
    const impact = await computeImpact(root, base, candidate, tmpRoot);
    if (impact.error) return fail(impact.error);
    if (!impact.affected) return fail("IP_IMPACT_NOT_AFFECTED");
    const mergeBase = impact.merge_base_sha ?? gitOut(root, ["merge-base", base, candidate]);
    const filesSha = filesDigest(root, mergeBase, candidate);
    if (!filesSha) return fail("IP_IMPACT_UNCLASSIFIABLE");
    const baseBl = readBlob(root, base, BASELINE_PATH); const candBl = readBlob(root, candidate, BASELINE_PATH);
    if (!baseBl) return fail("IP_POLICY_UNAVAILABLE");
    if (!candBl) return fail("IP_BASELINE_GROWTH_REFUSED");
    const baselineMode = baseBl.equals(candBl) ? "base" : (baselineCheck(baseBl, candBl) ? null : "base+candidate");
    if (!baselineMode) return fail("IP_BASELINE_GROWTH_REFUSED");
    const tarballs = impact.changes.filter((c) => c.status !== "D" && c.path.endsWith(".tgz")).map((c) => c.path);
    if (tarballs.some((t) => /\s/.test(t))) return fail("IP_TARBALL_PATH_UNSUPPORTED");
    const tracked = Number(gitOut(root, ["ls-tree", "-r", "--name-only", candidate]).split("\n").filter(Boolean).length);
    const treeSha = gitOut(root, ["rev-parse", `${candidate}^{tree}`]);
    const state = {
      schema: "kiorly.ip-premerge-bind/1", pr, candidate_sha: candidate, base_sha: base, merge_tree_sha: expectedTree, merge_base_sha: mergeBase,
      candidate_tree_sha: treeSha, files_sha256: filesSha, files_scanned: tracked, tarballs, candidate_baseline_differs: baselineMode === "base+candidate",
      baseline_mode: baselineMode, impact: { affected: true, rule_ids: impact.rule_ids, policy_sha256: impact.policy_sha256 }, policy,
      bound_at: new Date().toISOString(),
    };
    if (a.state) writeFileSync(resolve(root, a.state), JSON.stringify(state, null, 2) + "\n");
    const outputs = [`tarballs=${tarballs.join(" ")}`, `candidate_baseline_differs=${baselineMode === "base+candidate" ? "true" : "false"}`, `files_scanned=${tracked}`];
    if (a["github-output"]) writeFileSync(resolve(root, a["github-output"]), outputs.join("\n") + "\n", { flag: "a" });
    else process.stdout.write(outputs.join("\n") + "\n");
    console.error(`IP-PREMERGE-BIND: OK pr=${pr} candidate=${candidate} base=${base} merge-tree=${expectedTree} rule_ids=${impact.rule_ids.join(",")} baseline_mode=${baselineMode} tarballs=${tarballs.length}`);
    return 0;
  } finally { try { rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* best effort */ } }
}

async function cmdWorkflowEvidence(args) {
  const a = parseCommon(args);
  if (!a || !a.state || !a["run-id"] || !a["run-attempt"] || !a["run-head-sha"]) { console.error("usage: ip-premerge.mjs workflow-evidence --state <file> --run-id <id> --run-attempt <n> --run-head-sha <40> [--summary <file>] [--out <file>]"); return 2; }
  const root = process.cwd();
  const fail = (reason) => { console.error(`IP-PREMERGE-EVIDENCE: REFUSED ${reason}`); return 1; };
  let st; try { st = JSON.parse(readFileSync(resolve(root, a.state), "utf8")); } catch { return fail("IP_IMPACT_UNCLASSIFIABLE"); }
  const runHead = a["run-head-sha"];
  if (!SHA40.test(runHead) || !SHA40.test(st.base_sha) || !SHA40.test(st.candidate_sha)) return fail("IP_POLICY_UNAVAILABLE");
  const originMain = resolveCommit(root, "refs/remotes/origin/main");
  if (!originMain) return fail("IP_POLICY_UNAVAILABLE");
  const pB = policyAt(root, st.base_sha); const pRun = policyAt(root, runHead); const pNow = policyAt(root, originMain);
  if (!pB || !pRun || !pNow) return fail("IP_POLICY_UNAVAILABLE");
  if (policyKey(pB) !== policyKey(pNow) || policyKey(pRun) !== policyKey(pNow)) return fail("IP_EVIDENCE_STALE_POLICY");
  if (!isAncestor(root, runHead, originMain)) return fail("IP_POLICY_UNAVAILABLE");
  const tracked = Number(gitOut(root, ["ls-tree", "-r", "--name-only", st.candidate_sha]).split("\n").filter(Boolean).length);
  const evidence = {
    schema: EVIDENCE_SCHEMA, repo: process.env.GITHUB_REPOSITORY || "mshall/kiorly-clinic", pr: Number(st.pr),
    candidate: { head_sha: st.candidate_sha, tree_sha: st.candidate_tree_sha, base_sha_at_dispatch: st.base_sha, merge_base_sha: st.merge_base_sha, merge_tree_sha: st.merge_tree_sha, files_sha256: st.files_sha256 },
    impact: { affected: true, rule_ids: st.impact.rule_ids, policy_sha256: st.impact.policy_sha256 }, policy: pNow,
    scan: { result: "CLEAN", exit_code: 0, files_scanned: st.files_scanned ?? tracked, tarballs_scanned: Array.isArray(st.tarballs) ? st.tarballs.length : 0, findings: 0, structural_findings: 0, baseline_mode: st.baseline_mode ?? (st.candidate_baseline_differs ? "base+candidate" : "base"), denylist: "configured (required)" },
    trusted_run: { run_id: Number(a["run-id"]), run_attempt: Number(a["run-attempt"]), workflow_path: WORKFLOW_PATH, event: "workflow_dispatch", head_branch: "main", run_head_sha: runHead, display_title: `IP pre-merge PR ${st.pr} candidate=${st.candidate_sha} base=${st.base_sha}`, conclusion: "success", completed_at: new Date().toISOString(), url: `${process.env.GITHUB_SERVER_URL || "https://github.com"}/${process.env.GITHUB_REPOSITORY || "mshall/kiorly-clinic"}/actions/runs/${a["run-id"]}` },
    verified_at: new Date().toISOString(), verified_by: "scripts/ci/ip-premerge.mjs v1",
  };
  const summary = [
    `## IP pre-merge evidence (trusted run ${a["run-id"]} attempt ${a["run-attempt"]})`,
    `- PR ${st.pr}; candidate head \`${st.candidate_sha}\` tree \`${st.candidate_tree_sha}\`; base at dispatch \`${st.base_sha}\`; run head \`${runHead}\``,
    `- files_sha256 \`${st.files_sha256}\`; rule ids: ${st.impact.rule_ids.join(", ") || "(none)"}; baseline mode: ${st.baseline_mode}`,
    `- scan: CLEAN (exit 0), tracked files ${st.files_scanned ?? tracked}, tarballs ${Array.isArray(st.tarballs) ? st.tarballs.length : 0}, findings 0, structural findings 0; denylist configured (required)`,
    `- policy: workflow \`${pNow.workflow_sha256}\`, pin \`${pNow.ui_components_pin}\`, evaluator \`${pNow.impact_evaluator_sha256}\`, rules \`${pNow.impact_rules_sha256}\`, baseline \`${pNow.baseline_sha256}\` (check \`${pNow.baseline_check}\`), safe-merge \`${pNow.safe_merge_sha256}\`, exact-head-gate \`${pNow.exact_head_gate_sha256}\``,
    `- evidence (no terms, no finding paths): \`${JSON.stringify(evidence)}\``,
  ].join("\n") + "\n";
  const summaryPath = a.summary ?? process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) { try { writeFileSync(resolve(root, summaryPath), summary, { flag: "a" }); } catch { return fail("IP_POLICY_UNAVAILABLE"); } }
  if (a.out) { try { writeFileSync(resolve(root, a.out), JSON.stringify(evidence, null, 2) + "\n"); } catch { return fail("IP_POLICY_UNAVAILABLE"); } }
  process.stdout.write(`IP-PREMERGE-EVIDENCE: OK run=${a["run-id"]} attempt=${a["run-attempt"]} candidate=${st.candidate_sha}\n`);
  return 0;
}

function fetchMainTip(root) {
  try { git(root, ["fetch", "-q", "origin", "+refs/heads/main:refs/remotes/origin/main"]); } catch { return null; }
  return resolveCommit(root, "refs/remotes/origin/main");
}

/** Post-merge runs at exactly one main tip (push/workflow_dispatch/schedule on ip-exposure.yml). The latest run at that tip decides. */
function evaluatePostmerge(root, repo, targetSha) {
  let list; try { list = ghJson(["api", `repos/${repo}/actions/workflows/ip-exposure.yml/runs?per_page=100`], root); } catch { return { state: "error" }; }
  const runs = Array.isArray(list?.workflow_runs) ? list.workflow_runs : [];
  const matched = [];
  for (const r of runs) {
    if (r.head_sha !== targetSha) continue;
    let run = r;
    try { const d = ghJson(["api", `repos/${repo}/actions/runs/${r.id}`], root); if (d && d.id) run = { ...r, ...d }; } catch { /* use list row */ }
    if (!POSTMERGE_EVENTS.has(run.event)) continue;
    if (run.head_branch !== "main" || run.path !== EXPOSURE_WORKFLOW_PATH) continue;
    matched.push(run);
  }
  if (matched.length === 0) return { state: "none" };
  matched.sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")) || Number(b.id) - Number(a.id));
  const run = matched[0];
  if (run.status !== "completed") return { state: "pending", run };
  if (run.conclusion === "success") return { state: "valid", run };
  return { state: "not-green", run };
}

function buildPostmergeEvidence({ root, landed, expectedTree, premergeRun, run }) {
  const landedTree = gitOut(root, ["rev-parse", `${landed}^{tree}`]);
  const matches = expectedTree ? landedTree === expectedTree : null;
  const policy = policyAt(root, landed);
  const ok = run.conclusion === "success";
  const evidence = {
    schema: POSTMERGE_SCHEMA,
    landed_sha: landed,
    landed_tree_sha: landedTree,
    run: { run_id: Number(run.id), run_attempt: Number(run.run_attempt ?? 1), workflow_path: EXPOSURE_WORKFLOW_PATH, event: run.event, head_sha: run.head_sha, conclusion: run.conclusion, completed_at: run.updated_at ?? null, url: run.html_url ?? null },
    policy,
    premerge_run_id: premergeRun ? Number(premergeRun) : null,
    landed_tree_matches_expected: matches,
    result: ok ? (matches === false ? "TREE_MISMATCH" : "CLEAN") : "RED",
    verified_at: new Date().toISOString(),
    verified_by: "scripts/ci/ip-premerge.mjs v1",
  };
  return { evidence, landedTree, matches, policy };
}

function emitPostmerge({ jsonMode, mode, verdict, reason, evidence, targetSha, extra = {} }) {
  const out = { schema: "kiorly.ip-postmerge-verdict/1", mode, verdict, reason: reason ?? null, target_sha: targetSha ?? null, evidence: evidence ?? null, ...extra };
  if (jsonMode) process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  else if (verdict === "GREEN") process.stdout.write(`IP-MAIN: GREEN (run ${out.run_id} attempt ${out.run_attempt} at ${targetSha})\n`);
  else if (verdict === "CLEAN") {
    process.stdout.write(`IP-POSTMERGE: CLEAN (run ${evidence.run.run_id} attempt ${evidence.run.run_attempt}, landed ${evidence.landed_sha}, tree ${evidence.landed_tree_sha})\n`);
    process.stdout.write(`IP-POSTMERGE-EVIDENCE ${JSON.stringify(evidence)}\n`);
  } else process.stdout.write(`${mode === "main" ? "IP-MAIN: REFUSED" : "IP-POSTMERGE: REFUSED"} ${reason}\n`);
  return verdict === "REFUSED" ? 1 : 0;
}

/** Merge-gate base-state check (design 8.2.2): current origin/main tip must have a green post-merge ip-exposure run; else dispatch+wait or refuse. */
async function cmdMainState(args) {
  const a = parseCommon(args);
  if (!a || a._.length) { console.error("usage: ip-premerge.mjs main-state [--base-ref origin/main] [--repo owner/name] [--ensure] [--wait <s>] [--poll <s>] [--json]"); return 2; }
  const repo = a.repo ?? "mshall/kiorly-clinic"; const jsonMode = a.json === true; const ensure = a.ensure === true;
  const waitSeconds = a.wait !== undefined ? Number(a.wait) : Number(process.env.KIORLY_IP_WAIT_SECONDS ?? 600);
  const pollMs = (a.poll !== undefined ? Number(a.poll) : Number(process.env.KIORLY_IP_POLL_SECONDS ?? 10)) * 1000;
  const root = process.cwd();
  const refuse = (reason, extra = {}) => emitPostmerge({ jsonMode, mode: "main", verdict: "REFUSED", reason, targetSha: extra.target_sha ?? null, extra });
  const green = (st, tip) => emitPostmerge({ jsonMode, mode: "main", verdict: "GREEN", targetSha: tip, extra: { run_id: Number(st.run.id), run_attempt: Number(st.run.run_attempt ?? 1), run_head_sha: st.run.head_sha } });
  let tip = fetchMainTip(root);
  if (!tip) return refuse("IP_MAIN_NOT_GREEN", { detail: "main-unresolved" });
  if (!ensure) {
    const st = evaluatePostmerge(root, repo, tip);
    if (st.state === "valid") return green(st, tip);
    return refuse("IP_MAIN_NOT_GREEN", { target_sha: tip, run_id: st.run?.id ?? null, conclusion: st.run?.conclusion ?? null });
  }
  const dispatched = new Set(); const deadline = Date.now() + Math.max(0, waitSeconds) * 1000;
  while (true) {
    tip = fetchMainTip(root);
    if (!tip) return refuse("IP_MAIN_NOT_GREEN", { detail: "main-unresolved" });
    const st = evaluatePostmerge(root, repo, tip);
    if (st.state === "valid") return green(st, tip);
    if (st.state === "not-green" || st.state === "error") return refuse("IP_MAIN_NOT_GREEN", { target_sha: tip, run_id: st.run?.id ?? null, conclusion: st.run?.conclusion ?? null });
    if (st.state === "none" && !dispatched.has(tip)) {
      try { gh(["workflow", "run", "ip-exposure.yml", "--repo", repo, "--ref", "main"], root); } catch { return refuse("IP_MAIN_NOT_GREEN", { target_sha: tip, detail: "dispatch-failed" }); }
      dispatched.add(tip);
      sleep(Math.min(pollMs, 1000));
      continue;
    }
    if (Date.now() >= deadline) return refuse("IP_MAIN_NOT_GREEN", { target_sha: tip, detail: "timeout" });
    sleep(Math.min(pollMs, Math.max(100, deadline - Date.now())));
  }
}

/** After-merge verification (design 8.2.3): landed tree vs expected merge tree, and a green post-merge run exactly at the landed SHA. */
async function cmdAfterMerge(args) {
  const a = parseCommon(args);
  if (!a || !a["landed-sha"] || !SHA40.test(a["landed-sha"]) || (a["expected-tree"] && !SHA40.test(a["expected-tree"]))) {
    console.error("usage: ip-premerge.mjs after-merge --landed-sha <40> [--expected-tree <40>] [--premerge-run <id>] [--repo owner/name] [--ensure] [--wait <s>] [--poll <s>] [--json] [--evidence-out <file>]"); return 2;
  }
  const repo = a.repo ?? "mshall/kiorly-clinic"; const jsonMode = a.json === true; const ensure = a.ensure === true;
  const landed = a["landed-sha"]; const expectedTree = a["expected-tree"] ?? null; const premergeRun = a["premerge-run"] ?? null;
  const waitSeconds = a.wait !== undefined ? Number(a.wait) : Number(process.env.KIORLY_IP_WAIT_SECONDS ?? 600);
  const pollMs = (a.poll !== undefined ? Number(a.poll) : Number(process.env.KIORLY_IP_POLL_SECONDS ?? 10)) * 1000;
  const root = process.cwd();
  const refuse = (reason, { evidence = null, extra = {} } = {}) => emitPostmerge({ jsonMode, mode: "postmerge", verdict: "REFUSED", reason, evidence, targetSha: landed, extra });
  const tipAtStart = fetchMainTip(root);
  if (!tipAtStart || !resolveCommit(root, landed)) return refuse("IP_POSTMERGE_MISSING", { extra: { detail: "landed-commit-unresolved" } });
  const dispatched = new Set(); const graceMs = Math.min(pollMs, 10_000); let graceUsed = false; const deadline = Date.now() + Math.max(0, waitSeconds) * 1000;
  while (true) {
    const st = evaluatePostmerge(root, repo, landed);
    if (st.state === "error") return refuse("IP_POSTMERGE_MISSING", { extra: { detail: "run-list-error" } });
    if (st.state === "valid" || st.state === "not-green") {
      const policy = policyAt(root, landed);
      if (!policy) return refuse("IP_POLICY_UNAVAILABLE");
      const built = buildPostmergeEvidence({ root, landed, expectedTree, premergeRun, run: st.run });
      if (a["evidence-out"]) { try { writeFileSync(resolve(root, a["evidence-out"]), JSON.stringify(built.evidence, null, 2) + "\n"); } catch { /* best effort */ } }
      if (st.state === "not-green") {
        const reason = built.matches === false ? "IP_LANDED_TREE_MISMATCH" : "IP_POSTMERGE_RED";
        return refuse(reason, { evidence: built.evidence, extra: { landed_tree_matches_expected: built.matches, run_id: Number(st.run.id), conclusion: st.run.conclusion } });
      }
      if (built.matches === false) return emitPostmerge({ jsonMode, mode: "postmerge", verdict: "REFUSED", reason: "IP_LANDED_TREE_MISMATCH", evidence: built.evidence, targetSha: landed, extra: { landed_tree_matches_expected: false, run_id: Number(st.run.id) } });
      return emitPostmerge({ jsonMode, mode: "postmerge", verdict: "CLEAN", evidence: built.evidence, targetSha: landed, extra: { landed_tree_matches_expected: built.matches, run_id: Number(st.run.id) } });
    }
    if (st.state === "none" && !ensure) return refuse("IP_POSTMERGE_MISSING", { extra: { detail: "no-run" } });
    if (st.state === "pending" && !ensure) return refuse("IP_POSTMERGE_MISSING", { extra: { detail: "pending" } });
    const tip = fetchMainTip(root);
    if (st.state === "none" && ensure && tip === landed && !dispatched.has(landed)) {
      // Reuse first: give the push-triggered run a short grace window to appear before dispatching a duplicate workflow_dispatch run.
      if (!graceUsed && Date.now() + graceMs < deadline) { graceUsed = true; sleep(graceMs); continue; }
      try { gh(["workflow", "run", "ip-exposure.yml", "--repo", repo, "--ref", "main"], root); } catch { return refuse("IP_POSTMERGE_MISSING", { extra: { detail: "dispatch-failed" } }); }
      dispatched.add(landed);
      sleep(Math.min(pollMs, 1000));
      continue;
    }
    if (Date.now() >= deadline) return refuse("IP_POSTMERGE_MISSING", { extra: { detail: st.state === "pending" ? "timeout-pending" : "timeout-none" } });
    sleep(Math.min(pollMs, Math.max(100, deadline - Date.now())));
  }
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === "verify") return cmdVerify(rest);
  if (cmd === "workflow-bind") return cmdWorkflowBind(rest);
  if (cmd === "workflow-evidence") return cmdWorkflowEvidence(rest);
  if (cmd === "main-state") return cmdMainState(rest);
  if (cmd === "after-merge") return cmdAfterMerge(rest);
  console.error("usage: ip-premerge.mjs <verify|workflow-bind|workflow-evidence|main-state|after-merge> ...");
  return 2;
}
main().then((c) => process.exit(c)).catch(() => { console.error("IP-PREMERGE-EVIDENCE: REFUSED IP_POLICY_UNAVAILABLE"); process.exit(1); });
