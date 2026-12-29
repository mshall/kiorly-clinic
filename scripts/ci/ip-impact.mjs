#!/usr/bin/env node
// Q-431 P2 — trusted IP-impact evaluator (V22.5-D2; design _docs/ip-governance/IP_EXPOSURE_THREE_LAYER_ENFORCEMENT_DESIGN_2026-12-29.md section 5).
// Answers one deterministic question for a candidate: does this change require trusted IP verification before merge? It is trusted because the rules data
// (ip-impact-rules.json) and this evaluator are read from the BASE commit by the caller (base worktree; never the candidate) and because the self-protecting
// floor below is hard-coded here and cannot be switched off by editing the rules data. Offline (git diff + JSON), no secret, no network, no protected term.
// Output (stdout, JSON): { schema, version, base_sha, head_sha, affected, rule_ids, path_classes, files, policy_sha256, floor_hit }.
// Fail closed: unreadable/unknown diff, empty file list, unparseable/malformed rules, any evaluator error -> affected = true (rule id names the reason).
// Usage: node scripts/ci/ip-impact.mjs --base <ref|sha> --head <ref|sha> [--root <repo>] [--rules <file>] (exit 0 evaluated, 2 usage error)
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SCHEMA = "kiorly.ip-impact/1";
export const RULES_SCHEMA = "kiorly.ip-impact-rules/1";

// Hard-coded self-protecting floor (design 5.1 point 2, full list). Editing ip-impact-rules.json cannot remove or narrow this list: the evaluator ignores
// the rules data's copy of the floor. Any change to CI/governance/trusted-path/public-doc/shared-package files is affected by definition (risk-4 review).
export const ALWAYS_AFFECTED = [
  ".github/**", "scripts/ci/**", "scripts/separation/**", "scripts/admin-separation/**", ".githooks/**", "scripts/install-git-hooks.sh",
  "scripts/claims-check.*", "scripts/mailbox-*", "launch-gates/**", "tools/**", "package.json", "package-lock.json", "apps/*/package.json",
  "apps/*/package-lock.json", "vendor/**", "packages/**", "platform/**", "_docs/**", "Docs/**", "Design/**", "README*", "AGENTS.md", "CLAUDE.md",
  "CHANGELOG*",
];

// Glob -> RegExp: a double star spans directories (a leading double-star slash also matches zero directories), a single star stays within one segment, ? is one character.
export function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") { i++; re += "(?:.*/)?"; } else re += ".*";
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  // The `s` (dotAll) flag is REQUIRED: git allows line breaks (LF, U+2028, U+2029) in pathnames, and without it `.` from `**` stops at a line terminator,
  // letting a candidate-controlled pathname miss the hard-coded floor, path rules and content rules (IR CHANGES_REQUESTED 2026-12-29T1226Z).
  return new RegExp(`^${re}$`, "s");
}
const rxCache = new Map();
const rx = (g) => { let r = rxCache.get(g); if (!r) { r = globToRegExp(g); rxCache.set(g, r); } return r; };
const anyGlob = (globs, p) => Array.isArray(globs) && globs.some((g) => rx(String(g)).test(p));
const isGlobList = (g) => Array.isArray(g) && g.length > 0 && g.every((x) => typeof x === "string" && x.length > 0);
const isOptionalGlobList = (g) => g === undefined || (Array.isArray(g) && g.every((x) => typeof x === "string" && x.length > 0));

/** Strict structural validation: a rules file with any malformed rule entry is unreadable (fail closed), never silently skipped. */
export function validateRules(rules) {
  if (!rules || typeof rules !== "object" || Array.isArray(rules)) return false;
  if (rules.schema !== RULES_SCHEMA || !Number.isInteger(rules.version) || rules.version < 1) return false;
  if (!Array.isArray(rules.pathRules) || !Array.isArray(rules.contentRules)) return false;
  const seen = new Set();
  const check = (r, content) => {
    if (!r || typeof r !== "object" || Array.isArray(r)) return false;
    if (typeof r.id !== "string" || !r.id || seen.has(r.id)) return false;
    if (!isGlobList(r.globs) || !isOptionalGlobList(r.exclude)) return false;
    if (r.class !== undefined && (typeof r.class !== "string" || !r.class)) return false;
    if (content && !isGlobList(r.markers)) return false;
    seen.add(r.id); return true;
  };
  for (const r of rules.pathRules) if (!check(r, false)) return false;
  for (const r of rules.contentRules) if (!check(r, true)) return false;
  return true;
}

/**
 * Pure classification over a list of changes `[{ status, path, added?: string[], binary?: boolean }]` and a rules object.
 * Returns { floorHit, ruleIds (sorted unique), pathClasses (sorted unique) }. Deletions still match path rules (conservative); added lines drive content rules.
 */
export function classify(changes, rules = {}) {
  const ruleIds = new Set(); const classes = new Set(); let floorHit = false;
  const pathRules = Array.isArray(rules?.pathRules) ? rules.pathRules : [];
  const contentRules = Array.isArray(rules?.contentRules) ? rules.contentRules : [];
  for (const ch of changes) {
    const p = String(ch.path);
    if (anyGlob(ALWAYS_AFFECTED, p)) { floorHit = true; ruleIds.add("trust-floor"); classes.add("trust-floor"); }
    for (const r of pathRules) {
      if (!r || typeof r.id !== "string" || anyGlob(r.exclude, p)) continue;
      if (anyGlob(r.globs, p)) { ruleIds.add(r.id); classes.add(typeof r.class === "string" ? r.class : r.id); }
    }
    if (ch.status === "D") continue; // deleted text cannot introduce exposure; path rules already counted above
    for (const r of contentRules) {
      if (!r || typeof r.id !== "string" || anyGlob(r.exclude, p) || !anyGlob(r.globs, p)) continue;
      const cls = typeof r.class === "string" ? r.class : r.id;
      if (ch.binary === true || ch.added === null) { ruleIds.add(r.id); classes.add(cls); continue; } // binary/unreadable in a content-rule scope: fail closed
      const markers = (Array.isArray(r.markers) ? r.markers : []).map((m) => String(m).toLowerCase()).filter(Boolean);
      if (!markers.length) continue;
      const lines = Array.isArray(ch.added) ? ch.added : [];
      if (lines.some((l) => markers.some((m) => String(l).toLowerCase().includes(m)))) { ruleIds.add(r.id); classes.add(cls); }
    }
  }
  return { floorHit, ruleIds: [...ruleIds].sort(), pathClasses: [...classes].sort() };
}

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
}
function gitRaw(root, args) {
  return execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
}
const CHANGED = new Set(["A", "M", "D", "T"]);
/** Empty blob: an empty new/modified file has no added lines to scan; any other per-file diff with no hunk is untrusted (IR 1200Z finding 1b). */
const EMPTY_BLOB = "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391";
/** Pinned git config (before the subcommand) and diff options (after it): ambient color/external-diff/textconv/relative/submodule settings must not hide evidence (IR 1200Z finding 2). */
const CLEAN_CONFIG = ["-c", "color.ui=never", "-c", "color.diff=never", "-c", "diff.relative=false"];
const CLEAN_DIFF = ["--no-color", "--no-ext-diff", "--no-textconv", "--ignore-submodules=none"];
const RAW_META = /^:(\d{6}) (\d{6}) ([0-9a-f]{40,64}) ([0-9a-f]{40,64}) ([A-Z])$/;

/** Resolve any ref/short sha to one full 40-hex commit SHA (null when unresolvable). All diff calls use the resolved SHAs, never a moving ref. */
export function resolveCommit(root, ref) {
  try {
    const s = git(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).trim();
    return /^[0-9a-f]{40}$/.test(s) ? s : null;
  } catch { return null; }
}

/** Added lines from a per-file `git diff -U0` text: only `+` lines inside a hunk (a real added line may itself start with `++`, so `+++` is NOT a safe header test). */
export function addedLinesFromDiff(text) {
  const out = []; let inHunk = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("@@")) { inHunk = true; continue; }
    if (!inHunk) continue; // file headers (`diff --git`, `---`, `+++`) appear before the first hunk
    if (line.startsWith("diff --git ")) { inHunk = false; continue; }
    if (line.startsWith("+")) out.push(line.slice(1));
  }
  return out;
}

/**
 * Collects the complete no-renames diff with per-file added lines. Resolves base/head once up front and passes literal pathspecs so a filename containing
 * pathspec magic (e.g. `:(exclude)*`) cannot make the per-file diff silently empty. Returns { changes, baseSha, headSha, mergeBase } or { error } (never throws).
 * IR 1200Z fail-closed rules: a pathname whose bytes do not round-trip as UTF-8 makes the diff unreadable (never matched as U+FFFD); a gitlink (submodule) entry is
 * refused (`submodule-entry`); a per-file diff with no hunk is trusted only when the blob is unchanged (mode-only) or the new blob is empty — otherwise it is unreadable.
 * Every git call pins the diff config so ambient settings (color.ui=always, GIT_EXTERNAL_DIFF, diff.external, textconv, diff.relative, ignore-submodules) cannot hide a change.
 */
export function collectDiff(root, base, head) {
  let b; let h; let mb; let raw;
  try {
    b = resolveCommit(root, base); h = resolveCommit(root, head);
    if (!b || !h) return { error: "diff-unreadable" };
    mb = git(root, ["merge-base", b, h]).trim();
    if (!/^[0-9a-f]{40}$/.test(mb)) return { error: "diff-unreadable" };
    raw = gitRaw(root, [...CLEAN_CONFIG, "diff", ...CLEAN_DIFF, "--no-renames", "--raw", "--no-abbrev", "-z", `${mb}..${h}`]);
  } catch { return { error: "diff-unreadable" }; }
  // Keep path bytes 1:1 (latin1) until each one is verified to round-trip as UTF-8.
  const parts = raw.toString("latin1").split("\0");
  if (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  if (parts.length % 2 !== 0) return { error: "diff-unreadable" };
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) {
    const m = RAW_META.exec(parts[i]); const rawPath = parts[i + 1];
    if (!m) return { error: "diff-unreadable" };
    const [, oldMode, newMode, oldSha, newSha, status] = m;
    if (!CHANGED.has(status)) return { error: "unknown-status" };
    if (oldMode === "160000" || newMode === "160000") return { error: "submodule-entry" };
    const pathBytes = Buffer.from(rawPath, "latin1");
    const path = pathBytes.toString("utf8");
    if (path.includes("\uFFFD") || !Buffer.from(path, "utf8").equals(pathBytes)) return { error: "diff-unreadable" };
    const ch = { status, path };
    if (status !== "D") {
      let d;
      try { d = git(root, [...CLEAN_CONFIG, "--literal-pathspecs", "diff", ...CLEAN_DIFF, "--no-renames", "-U0", `${mb}..${h}`, "--", path]); } catch { return { error: "diff-unreadable" }; }
      const binary = status === "T" || /^Binary files /m.test(d) || /^GIT binary patch/m.test(d);
      if (binary) ch.binary = true;
      else {
        const hasHunk = /^@@/m.test(d);
        // IR 1200Z finding 1b: an empty per-file diff is only trusted for a mode-only change (same blob) or an empty new blob.
        if (!hasHunk && oldSha !== newSha && newSha !== EMPTY_BLOB) return { error: "diff-unreadable" };
        ch.added = addedLinesFromDiff(d);
      }
    }
    changes.push(ch);
  }
  return { changes, baseSha: b, headSha: h, mergeBase: mb };
}

function main(argv) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const base = arg("--base"); const head = arg("--head");
  if (!base || !head) { console.error("usage: node scripts/ci/ip-impact.mjs --base <ref|sha> --head <ref|sha> [--root <repo>] [--rules <file>]"); return 2; }
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(arg("--root") ?? process.cwd());
  const rulesPath = arg("--rules") ? resolve(arg("--rules")) : join(here, "ip-impact-rules.json");
  const evaluator = readFileSync(fileURLToPath(import.meta.url));
  let rulesRaw = Buffer.from(""); let rules = null; let rulesError = null;
  try {
    rulesRaw = readFileSync(rulesPath);
    rules = JSON.parse(rulesRaw.toString("utf8"));
    if (!validateRules(rules)) rulesError = "rules-unreadable";
  } catch { rulesError = "rules-unreadable"; }
  let baseSha = null; let headSha = null;
  try { baseSha = resolveCommit(root, base); headSha = resolveCommit(root, head); } catch { /* emit fail-closed below with raw inputs */ }
  const policy_sha256 = createHash("sha256").update(rulesRaw).update(evaluator).digest("hex");
  const baseOut = { schema: SCHEMA, version: rules && Number.isInteger(rules.version) ? rules.version : 0, base_sha: baseSha ?? base, head_sha: headSha ?? head, affected: true, rule_ids: [], path_classes: [], files: 0, policy_sha256, floor_hit: false };
  const emit = (j) => { process.stdout.write(JSON.stringify(j, null, 2) + "\n"); return 0; };
  if (rulesError) return emit({ ...baseOut, rule_ids: [rulesError] });
  if (!baseSha || !headSha) return emit({ ...baseOut, rule_ids: ["diff-unreadable"] });
  let diff;
  try { diff = collectDiff(root, baseSha, headSha); } catch { diff = { error: "evaluator-error" }; }
  if (diff.error) return emit({ ...baseOut, rule_ids: [diff.error] });
  if (diff.changes.length === 0) return emit({ ...baseOut, rule_ids: ["empty-diff"] });
  const c = classify(diff.changes, rules);
  return emit({ ...baseOut, affected: c.floorHit || c.ruleIds.length > 0, rule_ids: c.ruleIds, path_classes: c.pathClasses, files: diff.changes.length, floor_hit: c.floorHit });
}

function isMain() {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
}
if (process.argv[1] && isMain()) {
  try { process.exit(main(process.argv.slice(2))); }
  catch {
    // Never fail open: an unexpected evaluator error is affected=true with a fixed reason (no raw path/term in the message).
    process.stdout.write(JSON.stringify({ schema: SCHEMA, version: 0, base_sha: "", head_sha: "", affected: true, rule_ids: ["evaluator-error"], path_classes: [], files: 0, policy_sha256: "", floor_hit: false }, null, 2) + "\n");
    process.exit(0);
  }
}
