#!/usr/bin/env node
// Q-431 P2 — trusted IP-impact evaluator (V22.5-D2; design _docs/ip-governance/IP_EXPOSURE_THREE_LAYER_ENFORCEMENT_DESIGN_2026-12-29.md section 5).
// Answers one deterministic question for a candidate: does this change require trusted IP verification before merge? It is trusted because the rules data
// (ip-impact-rules.json) and this evaluator are read from the BASE commit by the caller (base worktree; never the candidate) and because the self-protecting
// floor below is hard-coded here and cannot be switched off by editing the rules data. Offline (git diff + JSON), no secret, no network, no protected term.
// Output (stdout, JSON): { schema, version, base_sha, head_sha, affected, rule_ids, path_classes, files, policy_sha256, floor_hit }.
// Fail closed: unreadable/unknown diff, empty file list, unparseable/missing rules, any evaluator error -> affected = true (rule id names the reason).
// Usage: node scripts/ci/ip-impact.mjs --base <sha> --head <sha> [--root <repo>] [--rules <file>]      (exit 0 evaluated, 2 usage error)
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SCHEMA = "kiorly.ip-impact/1";
export const RULES_SCHEMA = "kiorly.ip-impact-rules/1";

// Hard-coded self-protecting floor (design 5.1 point 2). Editing ip-impact-rules.json cannot remove or narrow this list: the evaluator ignores the rules
// data's copy of the floor. Any change to CI/governance/trusted-path files is affected by definition (and needs risk-4 review).
export const ALWAYS_AFFECTED = [
  ".github/**", "scripts/ci/**", "scripts/separation/**", "scripts/admin-separation/**", ".githooks/**", "scripts/install-git-hooks.sh",
  "scripts/claims-check.*", "scripts/mailbox-*", "launch-gates/**", "tools/**", "scripts/ci-speed/**", "scripts/bootstrap.mjs",
];
/** Marker that makes a content match fail closed even when a file is binary/unreadable in a content-rule scope. */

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
  return new RegExp(`^${re}$`);
}
const rxCache = new Map();
const rx = (g) => { let r = rxCache.get(g); if (!r) { r = globToRegExp(g); rxCache.set(g, r); } return r; };
const anyGlob = (globs, p) => Array.isArray(globs) && globs.some((g) => rx(String(g)).test(p));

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
const CHANGED = new Set(["A", "M", "D", "T"]);

/** Collects the complete no-renames diff with per-file added lines. Returns { changes } or { error } (never throws for a git/diff failure). */
export function collectDiff(root, base, head) {
  let mb; let raw;
  try {
    mb = git(root, ["merge-base", base, head]).trim();
    if (!/^[0-9a-f]{40}$/.test(mb)) return { error: "diff-unreadable" };
    raw = git(root, ["diff", "--no-renames", "--name-status", "-z", `${mb}..${head}`]);
  } catch { return { error: "diff-unreadable" }; }
  const parts = raw.split("\0").filter(Boolean);
  if (parts.length % 2 !== 0) return { error: "diff-unreadable" };
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) {
    const status = parts[i]; const path = parts[i + 1];
    if (!CHANGED.has(status)) return { error: "unknown-status" };
    const ch = { status, path };
    if (status !== "D") {
      let d;
      try { d = git(root, ["diff", "--no-renames", "-U0", `${mb}..${head}`, "--", path]); } catch { return { error: "diff-unreadable" }; }
      if (status === "T" || /^Binary files /m.test(d) || /^GIT binary patch/m.test(d)) ch.binary = true;
      else ch.added = d.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1));
    }
    changes.push(ch);
  }
  return { changes };
}

function main(argv) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const base = arg("--base"); const head = arg("--head");
  if (!base || !head) { console.error("usage: node scripts/ci/ip-impact.mjs --base <sha> --head <sha> [--root <repo>] [--rules <file>]"); return 2; }
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(arg("--root") ?? process.cwd());
  const rulesPath = arg("--rules") ? resolve(arg("--rules")) : join(here, "ip-impact-rules.json");
  const evaluator = readFileSync(fileURLToPath(import.meta.url));
  let rulesRaw = Buffer.from(""); let rules = null; let rulesError = null;
  try {
    rulesRaw = readFileSync(rulesPath);
    rules = JSON.parse(rulesRaw.toString("utf8"));
    if (!rules || rules.schema !== RULES_SCHEMA || !Number.isInteger(rules.version) || rules.version < 1 || !Array.isArray(rules.pathRules) || !Array.isArray(rules.contentRules)) rulesError = "rules-unreadable";
  } catch { rulesError = "rules-unreadable"; }
  const policy_sha256 = createHash("sha256").update(rulesRaw).update(evaluator).digest("hex");
  const baseOut = { schema: SCHEMA, version: rules && Number.isInteger(rules.version) ? rules.version : 0, base_sha: base, head_sha: head, affected: true, rule_ids: [], path_classes: [], files: 0, policy_sha256, floor_hit: false };
  const emit = (j) => { process.stdout.write(JSON.stringify(j, null, 2) + "\n"); return 0; };
  if (rulesError) return emit({ ...baseOut, rule_ids: [rulesError] });
  let diff;
  try { diff = collectDiff(root, base, head); } catch { diff = { error: "evaluator-error" }; }
  if (diff.error) return emit({ ...baseOut, rule_ids: [diff.error] });
  if (diff.changes.length === 0) return emit({ ...baseOut, rule_ids: ["empty-diff"] });
  const c = classify(diff.changes, rules);
  return emit({ ...baseOut, affected: c.floorHit || c.ruleIds.length > 0, rule_ids: c.ruleIds, path_classes: c.pathClasses, files: diff.changes.length, floor_hit: c.floorHit });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exit(main(process.argv.slice(2))); }
  catch {
    // Never fail open: an unexpected evaluator error is affected=true with a fixed reason (no raw path/term in the message).
    process.stdout.write(JSON.stringify({ schema: SCHEMA, version: 0, base_sha: "", head_sha: "", affected: true, rule_ids: ["evaluator-error"], path_classes: [], files: 0, policy_sha256: "", floor_hit: false }, null, 2) + "\n");
    process.exit(0);
  }
}
