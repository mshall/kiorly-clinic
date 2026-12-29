#!/usr/bin/env node
// Q-431 P3 — Layer 1 local IP-exposure preflight (V22.5-D2; design _docs/ip-governance/IP_EXPOSURE_THREE_LAYER_ENFORCEMENT_DESIGN_2026-12-29.md section 6).
// Author-side early detection only: NOT a trust boundary and never accepted as Layer 2 evidence. It uses the existing shared gate from a local
// kiorly-ui-components checkout (KIORLY_IP_GATE_PATH or KIORLY_IP_UI_COMPONENTS_DIR; no scanner is vendored here), the private denylist only from
// KIORLY_IP_DENYLIST_FILE (env only; never copied into the repo, printed, cached or logged) and the BASE commit's impact rules/evaluator and baseline.
// Verdicts (stdout): NOT_AFFECTED (exit 0, no scan/no list needed) | CLEAN (exit 0) | FINDING (exit 1) | NOT_VERIFIED (exit 3) | usage/config error (exit 2).
// Usage: node scripts/ci/ip-preflight.mjs [--base <ref|sha>] [--worktree] [--pr <n>] [--json] [--quiet] [--require-pin]
//   --worktree  also includes staged/unstaged/untracked changes relative to the merge-base (pre-commit run)
//   --pr <n>    fetch origin pull/<n>/head and evaluate that head (coordinator pre-check)
//   --require-pin  refuse (NOT_VERIFIED) unless the gate pin is present and matched; the pre-push hook passes it (IR 1458Z)
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const SCHEMA = "kiorly.ip-preflight/1";
const RULES_SCHEMA = "kiorly.ip-impact-rules/1";
const CHANGED = new Set(["A", "M", "D", "T"]);
const USAGE = "usage: node scripts/ci/ip-preflight.mjs [--base <ref|sha>] [--worktree] [--pr <n>] [--json] [--quiet] [--require-pin]";
const sha256 = (b) => createHash("sha256").update(b).digest("hex");

function git(root, args, opts = {}) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"], ...opts });
}
function gitOut(root, args) { return git(root, args).trim(); }
function resolveCommit(root, ref) {
  try { const s = gitOut(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]); return /^[0-9a-f]{40}$/.test(s) ? s : null; } catch { return null; }
}
/** Added lines from a per-file `git diff -U0` text: only + lines inside a hunk (a real added line may start with ++). */
function addedLinesFromDiff(text) {
  const out = []; let inHunk = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("@@")) { inHunk = true; continue; }
    if (!inHunk) continue;
    if (line.startsWith("diff --git ")) { inHunk = false; continue; }
    if (line.startsWith("+")) out.push(line.slice(1));
  }
  return out;
}
function parseNameStatus(raw) {
  const parts = raw.split("\0").filter(Boolean);
  if (parts.length % 2 !== 0) return null;
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) {
    if (!CHANGED.has(parts[i])) return null;
    changes.push({ status: parts[i], path: parts[i + 1] });
  }
  return changes;
}

/** Writes the base commit's evaluator/rules into a private 0700 dir and imports them (never the candidate working tree's copy). */
async function loadBasePolicy(root, baseSha, tmpRoot) {
  let evalSrc; let rulesRaw;
  try { evalSrc = git(root, ["show", `${baseSha}:scripts/ci/ip-impact.mjs`]); } catch { return { error: "policy-unavailable" }; }
  try { rulesRaw = git(root, ["show", `${baseSha}:scripts/ci/ip-impact-rules.json`]); } catch { return { error: "rules-unreadable" }; }
  let rules;
  try { rules = JSON.parse(rulesRaw); } catch { return { error: "rules-unreadable" }; }
  const evalPath = join(tmpRoot, "ip-impact.mjs");
  const rulesPath = join(tmpRoot, "ip-impact-rules.json");
  writeFileSync(evalPath, evalSrc, { mode: 0o600 });
  writeFileSync(rulesPath, rulesRaw, { mode: 0o600 });
  let mod;
  try { mod = await import(`${pathToFileURL(evalPath).href}?t=${Date.now()}`); } catch { return { error: "policy-unavailable" }; }
  if (typeof mod.classify !== "function") return { error: "policy-unavailable" };
  if (typeof mod.validateRules === "function" && !mod.validateRules(rules)) return { error: "rules-unreadable" };
  if (!rules || rules.schema !== RULES_SCHEMA || !Number.isInteger(rules.version) || rules.version < 1 || !Array.isArray(rules.pathRules) || !Array.isArray(rules.contentRules)) return { error: "rules-unreadable" };
  return { mod, rules, policy: sha256(Buffer.concat([Buffer.from(rulesRaw), Buffer.from(evalSrc)])) };
}

/** Diff of the working tree (tracked staged+unstaged, plus untracked non-ignored files) against a merge-base. */
function gitRaw(root, args) { return execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] }); }
/** Pinned config/options (IR 1226Z): ambient color.ui, GIT_EXTERNAL_DIFF/diff.external, textconv, diff.relative or ignore-submodules must not hide worktree evidence. */
const CLEAN_CONFIG = ["-c", "color.ui=never", "-c", "color.diff=never", "-c", "diff.relative=false"];
const CLEAN_DIFF = ["--no-color", "--no-ext-diff", "--no-textconv", "--ignore-submodules=none"];
const RAW_META = /^:(\d{6}) (\d{6}) ([0-9a-f]{40,64}) ([0-9a-f]{40,64}) ([A-Z])$/;
const EMPTY_BLOB = "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391";
const ZERO_SHA = /^0+$/;
/** Path bytes must round-trip as UTF-8 (no U+FFFD); a non-UTF-8 name is unreadable, never silently matched (IR 1226Z). */
function decodePathBytes(rawPath) { const b = Buffer.from(rawPath, "latin1"); const p = b.toString("utf8"); if (p.includes("\uFFFD") || !Buffer.from(p, "utf8").equals(b)) return null; return p; }

/** Diff of the working tree (tracked staged+unstaged, plus untracked non-ignored files) against a merge-base. Both diff calls use the pinned config/options. */
function collectWorktreeChanges(root, mb) {
  let raw;
  try { raw = gitRaw(root, [...CLEAN_CONFIG, "diff", ...CLEAN_DIFF, "--no-renames", "--raw", "--no-abbrev", "-z", mb]); } catch { return { error: "diff-unreadable" }; }
  const parts = raw.toString("latin1").split("\0"); if (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  if (parts.length % 2 !== 0) return { error: "diff-unreadable" };
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) {
    const m = RAW_META.exec(parts[i]);
    if (!m) return { error: "diff-unreadable" };
    const [, oldMode, newMode, oldSha, newSha, status] = m;
    if (!CHANGED.has(status)) return { error: "diff-unreadable" };
    if (oldMode === "160000" || newMode === "160000") return { error: "submodule-entry" };
    const path = decodePathBytes(parts[i + 1]);
    if (path === null) return { error: "diff-unreadable" };
    changes.push({ status, path, oldMode, newMode, oldSha, newSha });
  }
  let untrackedRaw;
  try { untrackedRaw = gitRaw(root, ["ls-files", "--others", "--exclude-standard", "-z"]); } catch { return { error: "diff-unreadable" }; }
  const untracked = untrackedRaw.toString("latin1").split("\0").filter(Boolean).map(decodePathBytes);
  if (untracked.some((p) => p === null)) return { error: "diff-unreadable" };
  const seen = new Set(changes.map((c) => c.path));
  for (const p of untracked) if (!seen.has(p)) { changes.push({ status: "A", path: p, untracked: true }); seen.add(p); }
  for (const ch of changes) {
    if (ch.status === "D") continue;
    if (ch.untracked) {
      let st; try { st = lstatSync(join(root, ch.path)); } catch { return { error: "worktree-error" }; }
      if (st.isSymbolicLink()) { ch.binary = true; continue; }
      if (!st.isFile()) { ch.binary = true; continue; }
      let buf; try { buf = readFileSync(join(root, ch.path)); } catch { ch.binary = true; continue; }
      if (buf.includes(0)) { ch.binary = true; continue; }
      ch.added = buf.toString("utf8").split(/\r?\n/);
    } else {
      let d;
      try { d = git(root, [...CLEAN_CONFIG, "--literal-pathspecs", "diff", ...CLEAN_DIFF, "--no-renames", "-U0", mb, "--", ch.path]); } catch { return { error: "diff-unreadable" }; }
      const binary = ch.status === "T" || /^Binary files /m.test(d) || /^GIT binary patch/m.test(d);
      if (binary) ch.binary = true;
      else {
        const hasHunk = /^@@/m.test(d);
        // No hunk is trusted only for a mode-only change (same blob, or a dirty entry with the zero new sha and a mode change) or an empty new blob; else unreadable.
        const modeOnly = ch.oldSha === ch.newSha || (ZERO_SHA.test(ch.newSha) && ch.oldMode !== ch.newMode);
        if (!hasHunk && !modeOnly && ch.newSha !== EMPTY_BLOB) return { error: "diff-unreadable" };
        ch.added = addedLinesFromDiff(d);
      }
    }
  }
  return { changes };
}

/** Pins declared by the base commit's workflows for the shared gate action (`uses: mshall/kiorly-ui-components/...ip-exposure-gate@<sha>`). */
function baseGatePins(root, baseSha) {
  let files = [];
  try { files = gitOut(root, ["ls-tree", "-r", "--name-only", baseSha, ".github/workflows"]).split("\n").filter((f) => /\.ya?ml$/.test(f)); } catch { return { pins: [], nonSha: false }; }
  const pins = new Set(); let nonSha = false;
  const re = /uses:\s*mshall\/kiorly-ui-components\/\.github\/actions\/ip-exposure-gate@(\S+)/g;
  for (const f of files) {
    let t; try { t = git(root, ["show", `${baseSha}:${f}`]); } catch { continue; }
    for (const m of t.matchAll(re)) { if (/^[0-9a-f]{40}$/.test(m[1])) pins.add(m[1]); else nonSha = true; }
  }
  return { pins: [...pins], nonSha };
}

/** IR 1458Z: a candidate tree must be COMPLETE. A sparse checkout leaves tracked entries skip-worktree and absent from disk; the shared gate lists
 * tracked files and skips missing ones while still counting them, so a sparse candidate tree could print clean for content it never scanned. Returns
 * null when every tracked entry is present on disk and not skip-worktree; otherwise a fixed reason ("sparse-checkout" | "candidate-incomplete"). */
function candidateTreeGaps(tp) {
  let raw;
  try { raw = gitRaw(tp, ["ls-files", "-t", "-z"]); } catch { return "candidate-incomplete"; }
  for (const p of raw.toString("latin1").split("\0")) {
    if (!p) continue;
    if (p.length < 3 || p[1] !== " ") return "candidate-incomplete";
    const tag = p[0]; const path = decodePathBytes(p.slice(2));
    if (path === null) return "candidate-incomplete";
    if (tag === "S") return "sparse-checkout";
    try { lstatSync(join(tp, path)); } catch { return "candidate-incomplete"; }
  }
  return null;
}

/** IR 1458Z: a new worktree inherits sparse settings. Make the temporary candidate worktree full without touching the source checkout or any shared
 * config: `git sparse-checkout disable` is per-worktree when extensions.worktreeConfig is on (as `git sparse-checkout init` sets it); without that
 * extension it would change the shared repo config, so refuse (NOT_VERIFIED) instead. Only ever run on the pristine candidate before materialise. */
function ensureFullCandidateTree(tp) {
  const first = candidateTreeGaps(tp);
  if (!first) return null;
  let sparse = ""; try { sparse = gitOut(tp, ["config", "--get", "core.sparseCheckout"]); } catch { /* unset */ }
  let ext = ""; try { ext = gitOut(tp, ["config", "--get", "extensions.worktreeConfig"]); } catch { /* unset */ }
  if (first === "sparse-checkout" || sparse === "true") {
    if (ext !== "true") return "sparse-checkout";
    try { git(tp, ["sparse-checkout", "disable"]); } catch { return "sparse-checkout"; }
  } else {
    try { gitRaw(tp, ["read-tree", "--reset", "-u", "HEAD"]); } catch { return "candidate-incomplete"; }
  }
  return candidateTreeGaps(tp) ? "candidate-incomplete" : null;
}

/** Source-index paths that are skip-worktree (a sparse checkout does not hold them on disk). Their content is the index blob, not a deletion. */
function sparseIndexSkips(root) {
  let raw;
  try { raw = gitRaw(root, ["ls-files", "-v", "-z"]); } catch { return new Set(); }
  const skipped = new Set();
  for (const p of raw.toString("latin1").split("\0")) {
    if (p.length < 3 || p[1] !== " " || p[0] !== "S") continue;
    const path = decodePathBytes(p.slice(2)); if (path !== null) skipped.add(path);
  }
  return skipped;
}

/** Copies the working-tree state of every changed path into a detached temp worktree, then stages it so `git ls-files` is the candidate tree's index. */
function materialiseWorktree(root, treePath, changes) {
  const skipped = sparseIndexSkips(root);
  for (const ch of changes) {
    const src = join(root, ch.path); const dst = join(treePath, ch.path);
    let st = null; try { st = lstatSync(src); } catch { /* deleted, or skip-worktree in a sparse checkout */ }
    try { rmSync(dst, { recursive: true, force: true }); } catch { /* parent may be a file */ }
    if (ch.status === "D") continue;
    if (!st && skipped.has(ch.path)) {
      // IR 1458Z: a skip-worktree entry is absent from disk but is NOT a deletion; copy its index blob byte-safely (symlink mode preserved).
      let buf;
      try { buf = gitRaw(root, ["cat-file", "blob", `:${ch.path}`]); } catch { throw new Error("skipped-blob-unreadable"); }
      let mode = "100644";
      try { const m = /^(\d{6}) /.exec(gitRaw(root, ["ls-files", "-s", "-z", "--", ch.path]).toString("utf8")); if (m) mode = m[1]; } catch { /* default mode */ }
      mkdirSync(dirname(dst), { recursive: true });
      if (mode === "120000") symlinkSync(buf.toString("utf8"), dst); else writeFileSync(dst, buf);
      continue;
    }
    if (!st) continue;
    mkdirSync(dirname(dst), { recursive: true });
    if (st.isSymbolicLink()) symlinkSync(readlinkSync(src), dst);
    else if (st.isFile()) writeFileSync(dst, readFileSync(src));
    else { throw new Error("unsupported worktree entry"); }
  }
  git(treePath, ["add", "-A"]);
  return gitOut(treePath, ["write-tree"]);
}

/** IR 1300Z: the staged (INDEX) state against a merge-base — what the next plain commit publishes; pinned and byte-safe like the worktree diff. */
function collectStagedChanges(root, mb) {
  let raw;
  try { raw = gitRaw(root, [...CLEAN_CONFIG, "diff", ...CLEAN_DIFF, "--cached", "--no-renames", "--raw", "--no-abbrev", "-z", mb]); } catch { return { error: "diff-unreadable" }; }
  const parts = raw.toString("latin1").split("\0"); if (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  if (parts.length % 2 !== 0) return { error: "diff-unreadable" };
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) {
    const m = RAW_META.exec(parts[i]);
    if (!m) return { error: "diff-unreadable" };
    const [, oldMode, newMode, oldSha, newSha, status] = m;
    if (!CHANGED.has(status)) return { error: "diff-unreadable" };
    if (oldMode === "160000" || newMode === "160000") return { error: "submodule-entry" };
    const path = decodePathBytes(parts[i + 1]);
    if (path === null) return { error: "diff-unreadable" };
    changes.push({ status, path, oldMode, newMode, oldSha, newSha, staged: true });
  }
  // IR 1313Z: staged entries need their own added lines for classification (content rules read ch.added). Same pinned per-file diff and binary/empty rules as the worktree path.
  for (const ch of changes) {
    if (ch.status === "D") continue;
    let d;
    try { d = git(root, [...CLEAN_CONFIG, "--literal-pathspecs", "diff", ...CLEAN_DIFF, "--cached", "--no-renames", "-U0", mb, "--", ch.path]); } catch { return { error: "diff-unreadable" }; }
    const binary = ch.status === "T" || /^Binary files /m.test(d) || /^GIT binary patch/m.test(d);
    if (binary) ch.binary = true;
    else {
      const hasHunk = /^@@/m.test(d);
      const modeOnly = ch.oldSha === ch.newSha || (ZERO_SHA.test(ch.newSha) && ch.oldMode !== ch.newMode);
      if (!hasHunk && !modeOnly && ch.newSha !== EMPTY_BLOB) return { error: "diff-unreadable" };
      ch.added = addedLinesFromDiff(d);
    }
  }
  return { changes };
}

/** Writes the INDEX state of every staged-changed path into a detached temp worktree, then stages it so `git ls-files` is the staged candidate tree (IR 1300Z). */
function materialiseStaged(root, treePath, changes) {
  for (const ch of changes) {
    const dst = join(treePath, ch.path);
    try { rmSync(dst, { recursive: true, force: true }); } catch { /* parent may be a file */ }
    if (ch.status === "D") continue;
    let buf;
    try { buf = gitRaw(root, ["cat-file", "blob", ch.newSha]); } catch { throw new Error("staged-blob-unreadable"); }
    mkdirSync(dirname(dst), { recursive: true });
    if (ch.newMode === "120000") symlinkSync(buf.toString("utf8"), dst);
    else writeFileSync(dst, buf);
  }
  git(treePath, ["add", "-A"]);
  return gitOut(treePath, ["write-tree"]);
}


function failVerdict(jsonMode, baseOut, verdict, exitCode, extra = {}) {
  const j = { schema: SCHEMA, ...baseOut, ...extra, verdict };
  if (jsonMode) process.stdout.write(JSON.stringify(j, null, 2) + "\n");
  else {
    process.stdout.write(`IP-PREFLIGHT: ${verdict}\n`);
    if (verdict === "NOT_VERIFIED") process.stdout.write(`  reason: ${j.reason ?? "unknown"}\n  an affected change cannot be verified locally; get the private denylist file into KIORLY_IP_DENYLIST_FILE or route the change through a PR (Layer 2 trusted verification).\n`);
    if (exitCode === 0 && verdict === "CLEAN") {
      if (!jsonMode && !j.quiet) process.stdout.write(`  candidate tree: ${j.candidate_tree_sha ?? "unknown"}\n  base: ${j.base_sha ?? "unknown"}\n  gate pin: ${j.gate_pin ?? "absent"} (${j.gate_pin_status ?? "unverified"})\n  rules digest: ${j.policy_sha256 ?? "unknown"}\n  files: ${j.files ?? 0}${j.gate_clean_line ? `\n  ${j.gate_clean_line}` : ""}\n`);
    }
    if (verdict === "FINDING") {
      if (!j.quiet) process.stdout.write(`  base: ${j.base_sha ?? "unknown"}  candidate: ${j.head_sha ?? "unknown"}\n`);
      if (j.gate_output) process.stdout.write(`  gate output (opaque ids / redacted paths only):\n${String(j.gate_output).split("\n").map((l) => `    ${l}`).join("\n")}\n`);
    }
    if (verdict === "NOT_AFFECTED" && !j.quiet) process.stdout.write(`  base: ${j.base_sha ?? "unknown"}  candidate: ${j.head_sha ?? "unknown"}  rule_ids: []  floor_hit: ${j.floor_hit === true}\n`);
  }
  return exitCode;
}

async function main(argv) {
  const argValue = (k) => { const i = argv.indexOf(k); if (i < 0) return undefined; const v = argv[i + 1]; if (v === undefined || v.startsWith("--")) return null; return v; };
  const has = (k) => argv.includes(k);
  const allowed = new Set(["--base", "--worktree", "--pr", "--json", "--quiet", "--require-pin"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!allowed.has(a)) { console.error(`${USAGE}\nunknown option: ${a}`); return 2; }
    if (a === "--base" || a === "--pr") { if (argValue(a) === null) { console.error(`${USAGE}\n${a} needs a value`); return 2; } i++; }
  }
  const baseArg = argValue("--base") ?? "origin/main";
  const prArg = argValue("--pr");
  const worktree = has("--worktree"); const jsonMode = has("--json"); const quiet = has("--quiet"); const requirePin = has("--require-pin");
  if (worktree && prArg !== undefined) { console.error(`${USAGE}\n--worktree and --pr are mutually exclusive`); return 2; }
  if (prArg !== undefined && !/^[1-9][0-9]*$/.test(prArg)) { console.error(`${USAGE}\n--pr must be a positive number`); return 2; }

  let root;
  try { root = gitOut(process.cwd(), ["rev-parse", "--show-toplevel"]); } catch { console.error("ip-preflight: not inside a git repository"); return 2; }

  const tmpRoot = realpathSync(mkdtempSync(join(tmpdir(), "ip-preflight-")));
  chmodSync(tmpRoot, 0o700);
  let treePath = null; let treeAdded = false;
  const createdWorktrees = [];
  const baseOut = { base_sha: null, head_sha: null, merge_base_sha: null, candidate_tree_sha: null, affected: null, rule_ids: [], path_classes: [], floor_hit: false, files: 0, policy_sha256: null, gate_pin: null, gate_pin_status: "not-checked", reason: null, gate_exit: null, quiet };
  const finish = (verdict, code, extra = {}) => {
    // IR 1313Z hygiene: remove EVERY temp worktree created (worktree and staged candidates), not only the first, before prune/tmp cleanup.
    for (const tp of createdWorktrees) { try { git(root, ["worktree", "remove", "--force", tp]); } catch { try { rmSync(tp, { recursive: true, force: true }); } catch { /* best effort */ } } }
    if (treePath && treeAdded && !createdWorktrees.includes(treePath)) { try { git(root, ["worktree", "remove", "--force", treePath]); } catch { try { rmSync(treePath, { recursive: true, force: true }); } catch { /* best effort */ } } }
    try { git(root, ["worktree", "prune"]); } catch { /* best effort */ }
    try { rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* best effort */ }
    return failVerdict(jsonMode, { ...baseOut, ...extra }, verdict, code);
  };

  // Base resolution (a stale/unfetchable base is an error, never an empty diff). Default origin/main gets one fetch attempt if missing locally.
  let baseSha = resolveCommit(root, baseArg);
  if (!baseSha && baseArg === "origin/main") {
    try { git(root, ["fetch", "-q", "origin", "main"]); baseSha = resolveCommit(root, baseArg); } catch { /* reported below */ }
  }
  if (!baseSha) return finish("NOT_VERIFIED", 3, { reason: "base-unresolved", base_sha: baseArg });

  // Candidate resolution (--pr fetches the pull head; --worktree/HEAD uses the current commit).
  let candidateRef = "HEAD";
  if (prArg !== undefined) {
    try { git(root, ["fetch", "-q", "origin", `refs/pull/${prArg}/head`]); } catch { return finish("NOT_VERIFIED", 3, { reason: "pr-fetch-failed", base_sha: baseSha }); }
    candidateRef = "FETCH_HEAD";
  }
  const headSha = resolveCommit(root, candidateRef);
  if (!headSha) return finish("NOT_VERIFIED", 3, { reason: "head-unresolved", base_sha: baseSha });
  let mb;
  try { mb = gitOut(root, ["merge-base", baseSha, headSha]); } catch { return finish("NOT_VERIFIED", 3, { reason: "diff-unreadable", base_sha: baseSha, head_sha: headSha }); }
  if (!/^[0-9a-f]{40}$/.test(mb)) return finish("NOT_VERIFIED", 3, { reason: "diff-unreadable", base_sha: baseSha, head_sha: headSha });
  baseOut.base_sha = baseSha; baseOut.head_sha = headSha; baseOut.merge_base_sha = mb;

  // Base-sourced policy.
  const policy = await loadBasePolicy(root, baseSha, tmpRoot);
  if (policy.error) return finish("NOT_VERIFIED", 3, { reason: policy.error });
  baseOut.policy_sha256 = policy.policy;

  // Changes.
  let changes; let stagedChanges = []; let untracked = false;
  if (worktree) {
    const w = collectWorktreeChanges(root, mb);
    if (w.error) return finish("NOT_VERIFIED", 3, { reason: w.error });
    // IR 1300Z: the next plain commit publishes the INDEX, not the working tree; evaluate staged changes too and classify the union.
    const s = collectStagedChanges(root, mb);
    if (s.error) return finish("NOT_VERIFIED", 3, { reason: s.error });
    stagedChanges = s.changes;
    changes = w.changes; untracked = changes.some((c) => c.untracked === true);
  } else {
    let d;
    try { d = policy.mod.collectDiff ? policy.mod.collectDiff(root, baseSha, headSha) : null; } catch { d = { error: "evaluator-error" }; }
    if (!d) return finish("NOT_VERIFIED", 3, { reason: "policy-unavailable" });
    if (d.error) return finish("NOT_VERIFIED", 3, { reason: d.error === "unknown-status" ? "diff-unreadable" : d.error });
    changes = d.changes;
  }
  // IR 1313Z: keep BOTH entries for a shared path when classifying — the worktree entry carries the worktree added lines, the staged entry the index added lines.
  // Dropping the staged entry made a staged-only marker/canary on a path outside every rule NOT_AFFECTED. Dedup only for the reported file count.
  const classificationChanges = [...changes, ...stagedChanges];
  baseOut.files = new Set(classificationChanges.map((c) => c.path)).size;
  if (classificationChanges.length === 0) return finish("NOT_VERIFIED", 3, { reason: "empty-diff", rule_ids: ["empty-diff"] });


  let c;
  try { c = policy.mod.classify(classificationChanges, policy.rules); } catch { return finish("NOT_VERIFIED", 3, { reason: "evaluator-error" }); }
  baseOut.rule_ids = c.ruleIds; baseOut.path_classes = c.pathClasses; baseOut.floor_hit = c.floorHit;
  baseOut.affected = c.floorHit || c.ruleIds.length > 0;
  if (!baseOut.affected) return finish("NOT_AFFECTED", 0);

  // From here the change is affected: nothing local may pass without the private list, the shared gate and the base baseline.
  const gateEnv = process.env.KIORLY_IP_GATE_PATH || (process.env.KIORLY_IP_UI_COMPONENTS_DIR ? join(process.env.KIORLY_IP_UI_COMPONENTS_DIR, "scripts", "ip-exposure-gate.mjs") : "");
  // IR 1200Z blocker 1: canonicalize the gate path. The stock shared gate runs main() only when import.meta.url === file://${process.argv[1]}; a symlinked
  // path (/tmp on macOS, a symlinked checkout) would make it exit 0 with empty stdout. Canonicalize here (fail closed if realpath fails).
  const gateRaw = gateEnv ? resolve(root, gateEnv) : "";
  let gatePath = "";
  try { if (gateRaw) gatePath = realpathSync(gateRaw); } catch { gatePath = ""; }
  let gateBytes;
  try { if (!gatePath || !statSync(gatePath).isFile()) return finish("NOT_VERIFIED", 3, { reason: "gate-unavailable" }); gateBytes = readFileSync(gatePath); } catch { return finish("NOT_VERIFIED", 3, { reason: "gate-unavailable" }); }

  // Gate pin: compare the base workflow's pinned gate blob with the local gate file (mismatch is NOT_VERIFIED; unavailable pin blob is reported unverified).
  const { pins, nonSha } = baseGatePins(root, baseSha);
  if (nonSha || pins.length > 1) return finish("NOT_VERIFIED", 3, { reason: "gate-pin-mismatch" });
  const pin = pins[0] ?? null;
  baseOut.gate_pin = pin;
  if (!pin) baseOut.gate_pin_status = "absent";
  else {
    let uiRoot = null;
    try { uiRoot = gitOut(dirname(gatePath), ["rev-parse", "--show-toplevel"]); } catch { uiRoot = null; }
    let pinned = null;
    if (uiRoot) { try { pinned = execFileSync("git", ["-C", uiRoot, "show", `${pin}:scripts/ip-exposure-gate.mjs`], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); } catch { pinned = null; } }
    if (pinned === null) baseOut.gate_pin_status = "unverified";
    else if (Buffer.compare(pinned, gateBytes) !== 0) return finish("NOT_VERIFIED", 3, { reason: "gate-pin-mismatch" });
    else baseOut.gate_pin_status = "matched";
  }
  // IR 1458Z: the pre-push hook passes --require-pin: an absent pin or one that cannot be checked (stale / non-git UI checkout) must not accept a
  // CLEAN push. A checked pin that differs was already refused above; direct runs keep reporting `unverified` without failing.
  if (requirePin && baseOut.gate_pin_status !== "matched") return finish("NOT_VERIFIED", 3, { reason: baseOut.gate_pin_status === "absent" ? "gate-pin-absent" : "gate-pin-unverified" });

  // Private list: env path only; never copied, cached or printed. Missing/unreadable/empty never yields CLEAN.
  const listFile = process.env.KIORLY_IP_DENYLIST_FILE || "";
  if (!listFile) return finish("NOT_VERIFIED", 3, { reason: "list-unavailable" });
  let listPath;
  try {
    listPath = resolve(root, listFile); const st = statSync(listPath);
    if (!st.isFile()) return finish("NOT_VERIFIED", 3, { reason: "list-unavailable" });
    if (!readFileSync(listPath, "utf8").trim()) return finish("NOT_VERIFIED", 3, { reason: "list-empty" });
  } catch { return finish("NOT_VERIFIED", 3, { reason: "list-unavailable" }); }

  // Base baseline: authoritative for pass/fail. Candidate baseline is used only to validate a byte-identical/strict shrink.
  let baseBaselineRaw;
  try { baseBaselineRaw = git(root, ["show", `${baseSha}:.github/ip-exposure-baseline.json`]); } catch { return finish("NOT_VERIFIED", 3, { reason: "baseline-unavailable" }); }
  let baseBaseline; try { baseBaseline = JSON.parse(baseBaselineRaw); } catch { return finish("NOT_VERIFIED", 3, { reason: "baseline-unavailable" }); }
  if (!baseBaseline || baseBaseline.v !== 1 || typeof baseBaseline.entries !== "object" || baseBaseline.entries === null) return finish("NOT_VERIFIED", 3, { reason: "baseline-unavailable" });
  const baseBaselineFile = join(tmpRoot, "baseline-base.json"); writeFileSync(baseBaselineFile, baseBaselineRaw, { mode: 0o600 });

  const BASELINE_PATH = ".github/ip-exposure-baseline.json";
  // Candidate baseline(s): the worktree read and or the staged index blob; a second candidate tree may publish a different baseline (IR 1300Z).
  const candBaselineRaws = [];
  const addBaseline = (raw) => { if (raw !== baseBaselineRaw && !candBaselineRaws.includes(raw)) candBaselineRaws.push(raw); };
  if (classificationChanges.some((ch) => ch.path === BASELINE_PATH)) {
    if (worktree) {
      try { addBaseline(readFileSync(join(root, BASELINE_PATH), "utf8")); } catch { return finish("NOT_VERIFIED", 3, { reason: "baseline-invalid" }); }
      const sc = stagedChanges.find((ch) => ch.path === BASELINE_PATH);
      if (sc) {
        if (sc.status === "D") return finish("NOT_VERIFIED", 3, { reason: "baseline-invalid" });
        try { addBaseline(gitRaw(root, ["cat-file", "blob", sc.newSha]).toString("utf8")); } catch { return finish("NOT_VERIFIED", 3, { reason: "baseline-invalid" }); }
      }
    } else {
      let candRaw; try { candRaw = git(root, ["show", `${headSha}:${BASELINE_PATH}`]); } catch { return finish("NOT_VERIFIED", 3, { reason: "baseline-invalid" }); }
      addBaseline(candRaw);
    }
  }
  const candBaselineFiles = [];
  for (const raw of candBaselineRaws) {
    let cand; try { cand = JSON.parse(raw); } catch { return finish("NOT_VERIFIED", 3, { reason: "baseline-invalid" }); }
    if (!cand || cand.v !== 1 || cand.check !== baseBaseline.check || typeof cand.entries !== "object" || cand.entries === null) return finish("NOT_VERIFIED", 3, { reason: "baseline-growth-refused" });
    for (const [k, n] of Object.entries(cand.entries)) {
      if (!Number.isInteger(n) || n < 0 || !Object.prototype.hasOwnProperty.call(baseBaseline.entries, k) || n > baseBaseline.entries[k]) return finish("NOT_VERIFIED", 3, { reason: "baseline-growth-refused" });
    }
    const bf = join(tmpRoot, `baseline-cand-${candBaselineFiles.length}.json`); writeFileSync(bf, raw, { mode: 0o600 }); candBaselineFiles.push(bf);
  }

  // Candidate materialisation (IR 1300Z): --worktree evaluates BOTH the working-tree candidate and the STAGED index candidate (what the next plain commit publishes).
  const trees = [];
  const addTree = (label, materialise) => {
    const tp = join(tmpRoot, `tree-${label}`);
    try { git(root, ["worktree", "add", "--detach", "--quiet", tp, headSha]); } catch { return { error: "worktree-error" }; }
    createdWorktrees.push(tp);
    // IR 1458Z: a new worktree inherits sparse settings; the candidate tree must be FULL before anything is copied or scanned.
    const gap = ensureFullCandidateTree(tp);
    if (gap) return { error: gap };
    let sha;
    try { sha = materialise(tp); } catch (e) { return { error: /submodule/.test(String(e)) ? "submodule-entry" : "worktree-error" }; }
    // IR 1458Z: fail closed if any tracked entry is still skip-worktree or missing on disk after materialisation.
    if (candidateTreeGaps(tp)) return { error: "candidate-incomplete" };
    return { tp, sha };
  };
  if (worktree) {
    const wt = addTree("worktree", (tp) => materialiseWorktree(root, tp, changes));
    if (wt.error) return finish("NOT_VERIFIED", 3, { reason: wt.error });
    treePath = wt.tp; treeAdded = true; baseOut.candidate_tree_sha = wt.sha;
    trees.push({ tp: wt.tp, changes });
    if (stagedChanges.length > 0) {
      const st = addTree("staged", (tp) => materialiseStaged(root, tp, stagedChanges));
      if (st.error) return finish("NOT_VERIFIED", 3, { reason: st.error });
      trees.push({ tp: st.tp, changes: stagedChanges, staged: true });
    }
  } else {
    const tp = join(tmpRoot, "tree");
    try { git(root, ["worktree", "add", "--detach", "--quiet", tp, headSha]); treeAdded = true; createdWorktrees.push(tp); } catch { treeAdded = false; return finish("NOT_VERIFIED", 3, { reason: "worktree-error" }); }
    // IR 1458Z: commit-range and --pr candidates inherit sparse settings too; make the temporary tree full (or NOT_VERIFIED, never a partial scan).
    const gap = ensureFullCandidateTree(tp);
    if (gap) return finish("NOT_VERIFIED", 3, { reason: gap });
    try { baseOut.candidate_tree_sha = gitOut(tp, ["rev-parse", "HEAD^{tree}"]); } catch { return finish("NOT_VERIFIED", 3, { reason: "worktree-error" }); }
    treePath = tp;
    trees.push({ tp, changes });
  }

  const childEnv = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", TMPDIR: process.env.TMPDIR ?? tmpdir(), KIORLY_IP_DENYLIST_FILE: listPath };
  const runGate = (cwd, tbs, baselineFile) => {
    const args = [gatePath, "--require", "--baseline", baselineFile, ...tbs.flatMap((t) => ["--tarball", t])];
    const r = spawnSync(process.execPath, args, { cwd, env: childEnv, encoding: "utf8", maxBuffer: 1 << 28 });
    return { status: r.status, signal: r.signal, stdout: r.stdout ?? "", stderr: r.stderr ?? "", error: r.error ? String(r.error.message ?? r.error) : null };
  };
  const interpret = (r) => {
    baseOut.gate_exit = r.status;
    if (r.error || r.status === null) return { verdict: "NOT_VERIFIED", code: 3, reason: "gate-error" };
    if (r.status === 0) {
      // IR 1200Z blocker 1: exit 0 alone is not a clean scan. A real clean run prints one summary line `ip-exposure-gate: clean (<n> files scanned, ...)`;
      // empty or unrecognised stdout (for example when the gate entrypoint guard did not run) or a skipped-scan wording becomes NOT_VERIFIED.
      const cleanLine = (r.stdout.split("\n").map((l) => l.trim()).find((l) => /^ip-exposure-gate: clean \(.+\)$/.test(l)) ?? "");
      if (!cleanLine || /skipp?ed|not run|structural checks only|no files scanned|\b0 files scanned\b/i.test(cleanLine)) return { verdict: "NOT_VERIFIED", code: 3, reason: "gate-clean-unconfirmed" };
      return { verdict: "CLEAN", code: 0, cleanLine };
    }
    if (r.status === 1) return { verdict: "FINDING", code: 1, out: `${r.stdout}${r.stderr}`.trim() };
    if (r.status === 2) {
      if (/tarball refused/i.test(r.stderr)) return { verdict: "FINDING", code: 1, out: `${r.stdout}${r.stderr}`.trim() };
      if (/no denylist configured|unreadable denylist|no usable entries/i.test(r.stderr)) return { verdict: "NOT_VERIFIED", code: 3, reason: "list-unreadable" };
      if (/baseline/i.test(r.stderr)) return { verdict: "NOT_VERIFIED", code: 3, reason: "baseline-invalid" };
      return { verdict: "NOT_VERIFIED", code: 3, reason: "gate-error" };
    }
    return { verdict: "NOT_VERIFIED", code: 3, reason: "gate-error" };
  };
  const tarballsFor = (tp, chs) => {
    const out = [];
    for (const ch of chs) {
      if (ch.status === "D" || !ch.path.endsWith(".tgz")) continue;
      const p = join(tp, ch.path); try { if (statSync(p).isFile()) out.push(p); } catch { /* missing */ }
    }
    return out;
  };

  // Every candidate tree is scanned; FINDING dominates NOT_VERIFIED, which dominates CLEAN (IR 1300Z: a clean worktree cannot pass a dirty index).
  let finding = null; let notVerified = null; let clean = null;
  for (const t of trees) {
    const tbs = tarballsFor(t.tp, t.changes);
    for (const [cand, bf] of [[false, baseBaselineFile], ...candBaselineFiles.map((f) => [true, f])]) {
      const v = interpret(runGate(t.tp, tbs, bf)); v.cand = cand;
      if (v.verdict === "FINDING") { finding = v; break; }
      if (v.verdict === "NOT_VERIFIED") notVerified = notVerified ?? v;
      if (v.verdict === "CLEAN" && !clean) clean = v;
    }
    if (finding) break;
  }
  if (finding) return finish("FINDING", 1, { gate_output: finding.out, ...(finding.cand ? { candidate_baseline_note: "candidate baseline is a shrink but the candidate tree fails with it (post-merge would fail)" } : {}) });
  if (notVerified) return finish("NOT_VERIFIED", 3, { reason: notVerified.reason });
  return finish("CLEAN", 0, { gate_clean_line: clean.cleanLine });

}

main(process.argv.slice(2)).then((code) => process.exit(code)).catch(() => {
  // Never fail open: an unexpected error is NOT_VERIFIED with a fixed reason (no list content, no raw path/term).
  process.stdout.write(JSON.stringify({ schema: SCHEMA, verdict: "NOT_VERIFIED", affected: true, rule_ids: [], path_classes: [], floor_hit: false, reason: "preflight-error" }, null, 2) + "\n");
  process.exit(3);
});
