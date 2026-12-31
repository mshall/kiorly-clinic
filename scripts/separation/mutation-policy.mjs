#!/usr/bin/env node
/**
 * Q-938 — implementation of GLOBAL_AGENT_OPERATING_POLICY.md section 17 ("Expensive mutation suites") on one real suite:
 * the Clinic Q-522 mutation-check harness (`scripts/separation/ah-c2-q522-mutation-check.mjs`, 14 named mutants, 10 test
 * files). Additive orchestrator; it does not edit the harness, its mutants, its tests, any threshold, any required check
 * or the `ci-required` semantics. LOCAL tool over synthetic fixtures only: no network, no database, no AWS.
 *
 * Section 17, point by point:
 *  1. Changed code first  — default mode selects only the mutants whose edit-target lines intersect the lines a diff
 *     added/removed in the mutated files (`git diff -U0 <merge-base(base, HEAD)> -- <mutated files>`). `--full` is the
 *     full 14-mutant suite for the scheduled / release path. A diff that touches no mutant target runs nothing.
 *  2. Reuse valid prior evidence — the key is a sha256 over the tree hash of the mutated files and the test files, the
 *     policy + harness tool versions, the mutant catalogue/configuration and the unchanged threshold. Evidence found
 *     under the same key is reused per mutant and the reused run id is recorded (`reusedFromRunId`).
 *  3. No duplicate runs across agents — one claim file per key (`<key>.claim.json`, atomic `wx`) plus a mailbox/claim-row
 *     grep; a second run with the same key refuses to start (exit 4) and reads the evidence instead when present.
 *  4. Deterministic partitions — `--shard i/n` on the stable order (sorted target file path, then mutant id); evidence is
 *     per mutant under the same key, so a second shard merges into the same evidence file without losing results.
 *  5. Resource-aware scheduling — start only when 1-minute load < 40 and free disk on the repository volume >= 150 GiB
 *     (measured, recorded); the harness runs its mutants sequentially and removes its scratch copy. Refusal is NOT_RUN.
 *  6. Thresholds preserved — no threshold, required-check or ci-required change. `fullSuiteGateSatisfied` is true only
 *     for the full 14-mutant scope with all 14 killed by their required named test.
 *  7. Honest reporting — every mutant not executed is `NOT_RUN` with a reason, never passed/killed; a partial run states
 *     its scope in `summary.scope` and cannot satisfy the full-suite gate.
 *
 * Usage: node scripts/separation/mutation-policy.mjs [--changed | --full] [--base <ref>] [--shard <i/n>]
 *          [--evidence-dir <dir>] [--out <file>] [--json] [--list] [--self-check] [--help]
 * Exit: 0 all selected mutants killed by their required named test (or none selected: NOT_RUN), 1 baseline failure /
 *       surviving mutant / unexpected kill / restoration mismatch, 2 usage or setup error, 3 resource gate refused
 *       (NOT_RUN), 4 another run owns the same key (in-flight claim or mailbox/claim-row mention, no local evidence).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { availableParallelism, freemem, hostname, homedir, loadavg } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUTANTS, TEST_FILES, selfCheck as harnessSelfCheck } from './ah-c2-q522-mutation-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '..', '..');
export const POLICY_TOOL = 'kiorly-mutation-policy/1';
export const SUITE = 'q522';
export const HARNESS_REL = 'scripts/separation/ah-c2-q522-mutation-check.mjs';
export const THRESHOLD = 'all-selected-mutants-killed-by-required-named-test (Q-522 summary.ok semantics; unchanged)';
export const LOAD_GATE_MAX = 40; // start only when the 1-minute load average is below 40
export const DISK_FLOOR_GIB = 150; // free disk floor on the repository volume (GiB)
export const CLAIM_TTL_MS = 2 * 60 * 60 * 1000; // a claim older than 2 h is stale
export const EXIT = Object.freeze({ OK: 0, FAIL: 1, USAGE: 2, RESOURCE: 3, CLAIMED: 4 });
const SCHEMA_KEY = 'kiorly.mutation-key/2';
const SCHEMA_EVIDENCE = 'kiorly.mutation-evidence/1';

const sha256Hex = (v) => createHash('sha256').update(v).digest('hex');
const nowIso = (d) => new Date(d).toISOString();
/** Stable JSON (object keys sorted recursively) so the key does not depend on insertion order. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
export const sha256File = (p) => sha256Hex(readFileSync(p));
export const mutantFile = (m) => m.edits[0].file;
export const sortIds = (ids, mutants = MUTANTS) => {
  const byId = new Map(mutants.map((m) => [m.id, m]));
  return [...ids].sort((a, b) => {
    const fa = mutantFile(byId.get(a)); const fb = mutantFile(byId.get(b));
    return fa < fb ? -1 : fa > fb ? 1 : a < b ? -1 : a > b ? 1 : 0;
  });
};
/** Deterministic partition of a sorted id list: position % count === shard index (0-based). */
export function partitionIds(sortedIds, shardIndex, shardCount) {
  const out = [];
  sortedIds.forEach((id, i) => { if (i % shardCount === shardIndex) out.push(id); });
  return out;
}

/** Line spans of each mutant's edit target in the current tree (edit `find` text; must occur exactly once). */
export function computeMutantSpans(root, mutants = MUTANTS) {
  const spans = new Map();
  for (const m of mutants) {
    const arr = [];
    for (const e of m.edits) {
      const p = join(root, e.file);
      if (!existsSync(p)) throw new Error(`${m.id}: missing mutated file ${e.file}`);
      const t = readFileSync(p, 'utf8');
      const first = t.indexOf(e.find);
      if (first < 0 || first !== t.lastIndexOf(e.find)) throw new Error(`${m.id}: target text must occur exactly once in ${e.file}`);
      const start = t.slice(0, first).split('\n').length;
      arr.push({ file: e.file, start, end: start + e.find.split('\n').length - 1 });
    }
    spans.set(m.id, arr);
  }
  return spans;
}

/** Pure diff-scoped selection: mutants whose target line spans intersect a changed line in the same file. */
export function diffSelection(mutants, spans, changedByFile) {
  return mutants.filter((m) => (spans.get(m.id) ?? []).some((s) => {
    const lines = changedByFile.get(s.file);
    if (!lines) return false;
    for (const l of lines) if (l >= s.start && l <= s.end) return true;
    return false;
  })).map((m) => m.id);
}

/** Changed new-side line numbers per file from git (merge-base(base, HEAD) -> working tree, uncommitted included). */
export function gitChangedLines(root, base, files) {
  const mb = spawnSync('git', ['merge-base', base, 'HEAD'], { cwd: root, encoding: 'utf8' });
  if (mb.status !== 0) throw new Error(`git merge-base ${base} HEAD failed: ${(mb.stderr || '').trim()}`);
  const mergeBase = mb.stdout.trim();
  const changedByFile = new Map();
  for (const f of files) {
    const d = spawnSync('git', ['diff', '-U0', mergeBase, '--', f], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (d.status !== 0) throw new Error(`git diff failed for ${f}: ${(d.stderr || '').trim()}`);
    const lines = new Set();
    for (const mm of d.stdout.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
      const start = Number(mm[1]); const n = mm[2] === undefined ? 1 : Number(mm[2]);
      if (n === 0) { lines.add(start); if (start > 1) lines.add(start - 1); } else for (let i = 0; i < n; i += 1) lines.add(start + i);
    }
    changedByFile.set(f, lines);
  }
  return { mergeBase, changedByFile };
}

/** Resource snapshot and gate: 1-minute load < 40 and free disk >= 150 GiB on the repository volume. */
export function measureResources(root) {
  const ncpu = availableParallelism();
  const load1 = loadavg()[0];
  let freeGiB = 0;
  try {
    const st = statfsSync(root);
    freeGiB = (Number(st.bavail) * Number(st.bsize)) / 1024 ** 3;
  } catch { freeGiB = 0; }
  const memFreeGiB = freemem() / 1024 ** 3;
  const reasons = [];
  if (!(load1 < LOAD_GATE_MAX)) reasons.push(`load1 ${load1.toFixed(2)} >= ${LOAD_GATE_MAX}`);
  if (!(freeGiB >= DISK_FLOOR_GIB)) reasons.push(`free disk ${freeGiB.toFixed(2)} GiB < ${DISK_FLOOR_GIB} GiB`);
  return { load1, freeGiB, memFreeGiB, ncpu, gate: { ok: reasons.length === 0, reasons } };
}

/** Sorted regular files under a directory with their sha256 and a digest of the sorted list (symlinks/scratch excluded). */
export function treeDigest(root, relDir) {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const p = join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.isFile()) files.push({ file: p.slice(root.length + 1).split(String.fromCharCode(92)).join('/'), sha256: sha256File(p) });
    }
  };
  if (existsSync(join(root, relDir))) walk(join(root, relDir));
  files.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return { dir: relDir, files: files.length, sha256: sha256Hex(canonicalJson(files)) };
}

/**
 * The key (section 17 point 2): sha256 over the tree hash of the mutated files and the test files, the whole suite
 * input tree (every file under scripts/separation and _docs/separation, because the tests import helper modules and
 * read manifest/fixture/markdown inputs from there), the policy + harness tool versions, the mutant catalogue /
 * configuration and the unchanged threshold. Over-invalidating (a helper, fixture or test-doc change makes a new key)
 * is intentional: evidence is only reused when what it proved is exactly the same.
 */
export function computeKey(root, mutants = MUTANTS) {
  const harnessPath = join(root, HARNESS_REL);
  const harnessSrc = readFileSync(harnessPath, 'utf8');
  const toolMatch = /const TOOL = '([^']+)'/.exec(harnessSrc);
  const mutatedFiles = [...new Set(mutants.flatMap((m) => m.edits.map((e) => e.file)))].sort().map((file) => ({ file, sha256: sha256File(join(root, file)) }));
  const testFiles = [...TEST_FILES].sort().map((file) => ({ file, sha256: sha256File(join(root, file)) }));
  const suiteTrees = { scriptsSeparation: treeDigest(root, 'scripts/separation'), docsSeparation: treeDigest(root, '_docs/separation') };
  const configuration = {
    suite: SUITE,
    policyTool: POLICY_TOOL,
    harness: { tool: toolMatch ? toolMatch[1] : null, sha256: sha256Hex(harnessSrc) },
    mutantCatalog: mutants.map((m) => ({
      id: m.id, requirement: m.requirement, category: m.category,
      edits: m.edits.map((e) => ({ file: e.file, findSha256: sha256Hex(e.find), replaceSha256: sha256Hex(e.replace) })),
    })),
    requiredMutants: mutants.filter((m) => m.requirement.startsWith('required')).map((m) => m.id),
    threshold: THRESHOLD,
  };
  const payload = { schema: SCHEMA_KEY, node: process.version, mutatedFiles, testFiles, suiteTrees, configuration, threshold: THRESHOLD };
  return { key: sha256Hex(canonicalJson(payload)), payload, harnessTool: configuration.harness.tool, harnessSha256: configuration.harness.sha256 };
}

export function parseArgs(argv) {
  const out = { mode: 'changed', base: 'origin/main', shard: null, evidenceDir: null, out: null, json: false, list: false, selfCheck: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--changed') { out.mode = 'changed'; continue; }
    if (a === '--full') { out.mode = 'full'; continue; }
    if (a === '--json') { out.json = true; continue; }
    if (a === '--list') { out.list = true; continue; }
    if (a === '--self-check') { out.selfCheck = true; continue; }
    if (a === '--help' || a === '-h') { out.help = true; continue; }
    if (a === '--base' || a === '--shard' || a === '--evidence-dir' || a === '--out') {
      const v = argv[i + 1];
      if (v === undefined || v === '' || v.startsWith('--')) return { ok: false, message: `missing value for ${a}` };
      i += 1;
      if (a === '--base') out.base = v;
      else if (a === '--evidence-dir') out.evidenceDir = v;
      else if (a === '--out') out.out = v;
      else {
        const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(v);
        if (!m) return { ok: false, message: `--shard must be <index>/<count>, got ${v}` };
        const index = Number(m[1]); const count = Number(m[2]);
        if (index > count) return { ok: false, message: `--shard index ${index} exceeds count ${count}` };
        out.shard = { index: index - 1, count };
      }
      continue;
    }
    return { ok: false, message: `unknown argument: ${a}` };
  }
  return { ok: true, ...out };
}

const USAGE = 'usage: node scripts/separation/mutation-policy.mjs [--changed | --full] [--base <ref>] [--shard <i/n>] [--evidence-dir <dir>] [--out <file>] [--json] [--list] [--self-check] [--help]';

function defaultEvidenceDir() { return join(homedir(), '.kiorly', 'mutation-evidence'); }
function ensureDir(dir) { mkdirSync(dir, { recursive: true }); }
function readEvidence(path, key) {
  try {
    if (!existsSync(path)) return null;
    const ev = JSON.parse(readFileSync(path, 'utf8'));
    if (!ev || ev.schema !== SCHEMA_EVIDENCE || ev.key !== key || typeof ev.mutants !== 'object') return null;
    return ev;
  } catch { return null; }
}
function writeEvidenceAtomic(path, ev) {
  const tmp = `${path}.tmp-${process.pid}-${randomBytes(3).toString('hex')}`;
  writeFileSync(tmp, JSON.stringify(ev, null, 2) + '\n');
  renameSync(tmp, path);
}
function readClaim(path) { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; } }
export function claimIsActive(claim, nowMs, host = hostname()) {
  if (!claim || claim.host !== host || typeof claim.pid !== 'number') return false;
  if (!(nowMs - Number(claim.startedAtMs) < CLAIM_TTL_MS)) return false;
  try { process.kill(claim.pid, 0); return true; } catch { return false; }
}

/** Mailbox / claim-row check for the same key (section 17 point 3). */
export function findMailboxClaim(root, key) {
  const r = spawnSync('git', ['grep', '-l', '-F', key, '--', '_docs/agent-mailbox', '_docs/LLM_HANDOFF.md'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) return [];
  return r.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
}

/** Run the real Q-522 harness on the selected ids (only `--only`, `--json`; logs go to stderr). */
export function runQ522Harness(root, ids) {
  const started = Date.now();
  const r = spawnSync(process.execPath, [join(root, HARNESS_REL), '--only', ids.join(','), '--json'], { cwd: root, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
  const wallMs = Date.now() - started;
  let evidence = null;
  try { evidence = JSON.parse(r.stdout); } catch { evidence = null; }
  return { status: r.status, signal: r.signal, wallMs, stdout: r.stdout, stderr: r.stderr, evidence };
}

/** Map the harness output for the requested ids to verdicts; unexecuted/errored = NOT_RUN (never killed/passed). */
function verdictsFromHarness(h, ids, runId, atUtc, mutants = MUTANTS) {
  const byId = new Map(mutants.map((m) => [m.id, m]));
  const verdicts = {};
  const ev = h?.evidence;
  if (!ev || !Array.isArray(ev.mutants)) {
    for (const id of ids) verdicts[id] = { id, requirement: byId.get(id)?.requirement, category: byId.get(id)?.category, status: 'NOT_RUN', killed: false, expectedNamedTestFailed: false, reason: `harness produced no JSON (exit ${h?.status})`, runId, executedAtUtc: atUtc };
    return { verdicts, setupError: `harness produced no JSON (exit ${h?.status})`, baselineFailure: null, baseline: null };
  }
  const setupError = ev.setupError ?? null;
  const baselineFailure = ev.baselineFailure ?? null;
  for (const id of ids) {
    const rec = (ev.mutants ?? []).find((r) => r.id === id);
    if (!rec) { verdicts[id] = { id, requirement: byId.get(id)?.requirement, category: byId.get(id)?.category, status: 'NOT_RUN', killed: false, expectedNamedTestFailed: false, reason: setupError ? `setup error: ${setupError}` : baselineFailure ? `baseline failed: ${baselineFailure}` : 'mutant not present in harness output', runId, executedAtUtc: atUtc }; continue; }
    if (rec.error) { verdicts[id] = { id, requirement: rec.requirement, category: rec.category, status: 'NOT_RUN', killed: false, expectedNamedTestFailed: false, reason: `setup error: ${rec.error}`, runId, executedAtUtc: atUtc }; continue; }
    const killed = rec.killed === true;
    const named = rec.expectedNamedTestFailed === true;
    const status = killed && named ? 'KILLED' : killed ? 'NOT_KILLED' : 'SURVIVED';
    verdicts[id] = {
      id, requirement: rec.requirement, category: rec.category, status, killed: status === 'KILLED', testsFailed: killed, expectedNamedTestFailed: named, runId, executedAtUtc: atUtc,
      namedTests: rec.namedTests ?? [], failedTests: (rec.failedTests ?? []).slice(0, 20), failCount: rec.failCount ?? null, passCount: rec.passCount ?? null, tests: rec.tests ?? null, wallMs: rec.wallMs ?? null, scratchRestoredByteIdentical: rec.scratchRestoredByteIdentical ?? null,
    };
  }
  return { verdicts, setupError, baselineFailure, baseline: ev.baseline ?? null };
}

/** Core policy runner. `deps` exists for tests (fake harness, injected resources, temp evidence dir). */
export function runPolicy(opts, deps = {}) {
  const root = deps.root ?? ROOT;
  const mutants = deps.mutants ?? MUTANTS;
  const now = deps.now ?? (() => new Date());
  const runId = deps.runId ?? (() => `q938-${now().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${randomBytes(3).toString('hex')}`);
  const rid = runId();
  const allSorted = sortIds(mutants.map((m) => m.id), mutants);
  const mode = opts.mode === 'full' ? 'full' : 'changed';
  const base = opts.base ?? 'origin/main';
  const evidenceDir = resolve(opts.evidenceDir ?? defaultEvidenceDir());
  let spans; let keyInfo;
  try {
    spans = computeMutantSpans(root, mutants);
    keyInfo = computeKey(root, mutants);
  } catch (e) {
    return { tool: POLICY_TOOL, suite: SUITE, generatedAtUtc: nowIso(now()), runId: rid, mode, base, exitCode: EXIT.USAGE, setupError: e.message, summary: { outcome: 'SETUP_ERROR', fullSuiteGateSatisfied: false, thresholdsUnchanged: true, scope: { selected: [], executed: [], reused: [], notRun: allSorted } }, mutants: allSorted.map((id) => ({ id, status: 'NOT_RUN', reason: `setup error: ${e.message}` })) };
  }
  const key = keyInfo.key;
  const evidencePath = join(evidenceDir, `${key}.json`);
  // 1) changed-code-first selection (or the full scheduled/release scope), then optional deterministic shard
  let selected; let changed = null; let diffError = null;
  if (mode === 'full') selected = allSorted;
  else {
    try {
      const mutatedFiles = [...new Set(mutants.flatMap((m) => m.edits.map((e) => e.file)))].sort();
      const g = deps.changedByFile ? deps.changedByFile(root, base, mutatedFiles) : gitChangedLines(root, base, mutatedFiles);
      changed = { mergeBase: g.mergeBase ?? null, files: Object.fromEntries([...g.changedByFile].map(([f, s]) => [f, [...s].sort((a, b) => a - b)])) };
      selected = sortIds(diffSelection(mutants, spans, g.changedByFile), mutants);
    } catch (e) { diffError = e.message; selected = []; }
  }
  if (diffError) return { tool: POLICY_TOOL, suite: SUITE, generatedAtUtc: nowIso(now()), runId: rid, key, mode, base, exitCode: EXIT.USAGE, setupError: diffError, summary: { outcome: 'SETUP_ERROR', fullSuiteGateSatisfied: false, thresholdsUnchanged: true, scope: { selected: [], executed: [], reused: [], notRun: allSorted } }, mutants: allSorted.map((id) => ({ id, status: 'NOT_RUN', reason: `setup error: ${diffError}` })) };
  const shard = opts.shard ?? null;
  if (shard) selected = partitionIds(selected, shard.index, shard.count);
  const selectedSet = new Set(selected);
  // 2) prior evidence under the exact key (per mutant reuse; record the run id)
  const prior = deps.evidence ? deps.evidence : readEvidence(evidencePath, key);
  const priorMutants = prior?.mutants ?? {};
  const reused = selected.filter((id) => priorMutants[id] && ['KILLED', 'SURVIVED', 'NOT_KILLED'].includes(priorMutants[id].status));
  const toExecute = selected.filter((id) => !reused.includes(id));
  // 3) resource gate (section 17 point 5) before any run/claim
  const resources = deps.resources ? deps.resources(root) : measureResources(root);
  let claim = null; let mailboxMatches = [];
  let outcome = 'NOT_RUN'; let harnessRun = null; let newVerdicts = {}; let setupError = null; let baselineFailure = null; let baseline = null;
  let exitCode = EXIT.OK;
  if (selected.length === 0) {
    outcome = 'NOT_RUN';
  } else if (toExecute.length > 0 && !resources.gate.ok) {
    outcome = 'NOT_RUN';
    exitCode = EXIT.RESOURCE;
  } else if (toExecute.length > 0 && !(deps.skipMailboxCheck ?? false) && (mailboxMatches = deps.findMailboxClaim ? deps.findMailboxClaim(root, key) : findMailboxClaim(root, key)).length > 0) {
    outcome = 'CLAIMED_IN_MAILBOX';
    exitCode = EXIT.CLAIMED;
  } else {
    if (toExecute.length > 0) {
      ensureDir(evidenceDir);
      const claimPath = join(evidenceDir, `${key}.claim.json`);
      const existing = readClaim(claimPath);
      if (existing && claimIsActive(existing, now().getTime(), deps.host ?? hostname())) {
        outcome = 'IN_FLIGHT';
        exitCode = EXIT.CLAIMED;
        claim = existing;
      } else {
        if (existing) rmSync(claimPath, { force: true }); // stale claim: take over
        claim = { runId: rid, pid: process.pid, host: hostname(), startedAtMs: now().getTime(), startedAtUtc: nowIso(now()), scope: toExecute };
        writeFileSync(claimPath, JSON.stringify(claim, null, 2) + '\n', { flag: 'wx' });
        try {
          const atUtc = nowIso(now());
          const raw = deps.runHarness ? deps.runHarness({ root, ids: toExecute, key }) : runQ522Harness(root, toExecute);
          harnessRun = { status: raw.status ?? null, wallMs: raw.wallMs ?? null };
          const mapped = verdictsFromHarness(raw, toExecute, claim.runId, atUtc);
          newVerdicts = mapped.verdicts; setupError = mapped.setupError; baselineFailure = mapped.baselineFailure; baseline = mapped.baseline;
          const all = { ...priorMutants, ...newVerdicts };
          const ev = {
            schema: SCHEMA_EVIDENCE, key, suite: SUITE, tool: POLICY_TOOL, harness: { tool: keyInfo.harnessTool, sha256: keyInfo.harnessSha256 },
            createdAtUtc: prior?.createdAtUtc ?? atUtc, updatedAtUtc: atUtc, threshold: THRESHOLD,
            mutants: all,
            runs: [...(prior?.runs ?? []), { runId: claim.runId, mode, base, mergeBase: changed?.mergeBase ?? null, shard, executed: toExecute, reused, startedAtUtc: atUtc, finishedAtUtc: nowIso(now()), wallMs: harnessRun.wallMs, harnessExit: harnessRun.status, baseline }],
          };
          writeEvidenceAtomic(evidencePath, ev);
        } catch (e) {
          setupError = e.message;
        } finally {
          try { const c = readClaim(join(evidenceDir, `${key}.claim.json`)); if (c && c.runId === claim?.runId) rmSync(join(evidenceDir, `${key}.claim.json`), { force: true }); } catch { /* best effort */ }
        }
      }
    }
  }
  // 4) assemble honest per-mutant statuses for the whole catalogue
  const allVerdicts = { ...priorMutants, ...newVerdicts };
  const reasonFor = (id) => {
    if (!selectedSet.has(id)) return mode === 'changed' ? 'outside-changed-code-scope' : shard ? 'outside-shard' : 'not-selected';
    if (outcome === 'NOT_RUN' && toExecute.length > 0) return `resource gate: ${resources.gate.reasons.join('; ')}`;
    if (outcome === 'CLAIMED_IN_MAILBOX') return `claimed in mailbox: ${mailboxMatches.join(', ')}`;
    if (outcome === 'IN_FLIGHT') return 'in flight (claim held by another run)';
    if (setupError) return `setup error: ${setupError}`;
    if (baselineFailure) return `baseline failed: ${baselineFailure}`;
    return 'not executed';
  };
  const rows = allSorted.map((id) => {
    const m = mutants.find((x) => x.id === id);
    if (selectedSet.has(id) && allVerdicts[id] && !newVerdicts[id]) {
      const v = allVerdicts[id];
      return { id, requirement: m.requirement, category: m.category, targetFiles: [...new Set(m.edits.map((e) => e.file))], status: v.status, killed: v.status === 'KILLED', expectedNamedTestFailed: v.status === 'KILLED', reusedFromRunId: v.runId ?? prior?.runs?.at(-1)?.runId ?? null, ...(v.namedTests ? { namedTests: v.namedTests } : {}) };
    }
    if (selectedSet.has(id) && newVerdicts[id]) {
      const v = newVerdicts[id];
      return { id, requirement: m.requirement, category: m.category, targetFiles: [...new Set(m.edits.map((e) => e.file))], ...v, reusedFromRunId: null };
    }
    return { id, requirement: m.requirement, category: m.category, targetFiles: [...new Set(m.edits.map((e) => e.file))], status: 'NOT_RUN', killed: false, expectedNamedTestFailed: false, reason: reasonFor(id) };
  });
  const killedIds = rows.filter((r) => r.status === 'KILLED').map((r) => r.id);
  const survivedIds = rows.filter((r) => r.status === 'SURVIVED' || r.status === 'NOT_KILLED').map((r) => r.id);
  const notRunIds = rows.filter((r) => r.status === 'NOT_RUN').map((r) => r.id);
  const executedIds = Object.keys(newVerdicts);
  const fullScope = selected.length === mutants.length;
  const fullSuiteGateSatisfied = fullScope && killedIds.length === mutants.length && !setupError && !baselineFailure;
  // Outcome derivation: blocked states keep their label; otherwise derive from the assembled per-mutant statuses.
  if (outcome === 'IN_FLIGHT' || outcome === 'CLAIMED_IN_MAILBOX') {
    // keep
  } else if (selected.length === 0) outcome = 'NOT_RUN';
  else if (exitCode === EXIT.RESOURCE) outcome = 'NOT_RUN';
  else if (setupError) { outcome = 'SETUP_ERROR'; exitCode = EXIT.USAGE; }
  else if (baselineFailure || survivedIds.length > 0 || notRunIds.some((id) => selectedSet.has(id))) outcome = 'FAILED';
  else outcome = 'KILLED_ALL';
  if (exitCode === EXIT.OK) exitCode = outcome === 'KILLED_ALL' || outcome === 'NOT_RUN' ? EXIT.OK : EXIT.FAIL;
  const report = {
    tool: POLICY_TOOL, suite: SUITE, generatedAtUtc: nowIso(now()), runId: rid, key,
    policySection: 'GLOBAL_AGENT_OPERATING_POLICY.md section 17',
    mode, base, changed, shard,
    resources,
    harness: { rel: HARNESS_REL, tool: keyInfo.harnessTool, sha256: keyInfo.harnessSha256, run: harnessRun, baseline },
    evidence: { dir: evidenceDir, path: evidencePath, keyMatchFound: !!prior, reused: reused.length > 0, reusedMutants: reused, reusedRunIds: [...new Set(reused.map((id) => priorMutants[id]?.runId).filter(Boolean))], mailboxMatches },
    mutants: rows,
    summary: {
      outcome, requested: selected.length, executed: executedIds.length, reused: reused.length, killed: killedIds.length, survived: survivedIds, notRun: notRunIds,
      fullScope, partialScope: !fullScope, fullSuiteGateSatisfied, thresholdsUnchanged: true,
      scope: { mode, base, shard, selected, executed: executedIds, reused, notRun: notRunIds },
      setupError, baselineFailure,
    },
    exitCode,
  };
  return report;
}

function writeOut(pathArg, payload) {
  try { mkdirSync(dirname(resolve(pathArg)), { recursive: true }); writeFileSync(resolve(pathArg), JSON.stringify(payload, null, 2) + '\n'); return true; } catch (e) { console.error(`cannot write --out ${pathArg}: ${e.message}`); return false; }
}

export function main(argv = process.argv.slice(2)) {
  const parsed = parseArgs(argv);
  if (!parsed.ok) { console.error(`usage error: ${parsed.message}`); console.error(USAGE); return EXIT.USAGE; }
  if (parsed.help) { console.log(USAGE); return EXIT.OK; }
  if (parsed.selfCheck) {
    const r = harnessSelfCheck();
    if (parsed.json) process.stdout.write(JSON.stringify({ tool: POLICY_TOOL, mode: 'self-check', ...r }, null, 2) + '\n');
    else console.log(`self-check ${r.ok ? 'OK' : 'FAILED'}: ${r.mutants} mutants, ${r.editTargets} edit targets unique, ${r.testFiles} test files present`);
    return r.ok ? EXIT.OK : EXIT.USAGE;
  }
  if (parsed.list) {
    const root = ROOT;
    const keyInfo = computeKey(root);
    const spans = computeMutantSpans(root);
    const allSorted = sortIds(MUTANTS.map((m) => m.id));
    let selected; let changed = null;
    if (parsed.mode === 'full') selected = allSorted;
    else {
      const mutatedFiles = [...new Set(MUTANTS.flatMap((m) => m.edits.map((e) => e.file)))].sort();
      const g = gitChangedLines(root, parsed.base, mutatedFiles);
      changed = { mergeBase: g.mergeBase, files: Object.fromEntries([...g.changedByFile].map(([f, s]) => [f, [...s].sort((a, b) => a - b)])) };
      selected = sortIds(diffSelection(MUTANTS, spans, g.changedByFile));
    }
    const listShard = parsed.shard ? partitionIds(selected, parsed.shard.index, parsed.shard.count) : selected;
    const payload = { tool: POLICY_TOOL, mode: parsed.mode, base: parsed.base, key: keyInfo.key, changed, mutantOrder: allSorted, selected, shard: parsed.shard, willRun: listShard, targetSpans: Object.fromEntries([...spans].map(([id, arr]) => [id, arr])), resources: measureResources(root) };
    if (parsed.out && !writeOut(parsed.out, payload)) return EXIT.USAGE;
    if (parsed.json) process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    else console.log(`${POLICY_TOOL}: mode=${parsed.mode} base=${parsed.base} key=${keyInfo.key.slice(0, 12)}… selected=${listShard.join(',') || 'none'} (of ${allSorted.length})`);
    return EXIT.OK;
  }
  const report = runPolicy(parsed);
  if (parsed.out && !writeOut(parsed.out, report)) return EXIT.USAGE;
  if (parsed.json) process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  else {
    console.log(`${POLICY_TOOL} [${report.mode}] key=${String(report.key ?? '').slice(0, 12)}… outcome=${report.summary.outcome} killed=${report.summary.killed}/${report.summary.requested} executed=${report.summary.executed} reused=${report.summary.reused} notRun=${report.summary.notRun.length} fullSuiteGateSatisfied=${report.summary.fullSuiteGateSatisfied} exit=${report.exitCode}`);
    for (const r of report.mutants) console.log(`  ${r.id} ${r.status}${r.reusedFromRunId ? ` (reused ${r.reusedFromRunId})` : ''}${r.reason ? ` — ${r.reason}` : ''}`);
  }
  return report.exitCode;
}

let invokedDirectly = false;
try { invokedDirectly = !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { invokedDirectly = false; }
if (invokedDirectly) process.exit(main());
