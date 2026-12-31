#!/usr/bin/env node
/**
 * Q-938 — implementation of GLOBAL_AGENT_OPERATING_POLICY.md section 17 ("Expensive mutation suites") on one real suite:
 * the Clinic Q-522 mutation-check harness (`scripts/separation/ah-c2-q522-mutation-check.mjs`, 14 named mutants, 10 test
 * files). Additive orchestrator; it does not edit the harness, its mutants, its tests, any threshold, any required check
 * or the `ci-required` semantics. LOCAL tool over synthetic fixtures only: no network, no database, no AWS.
 *
 * Section 17, point by point:
 *  1. Changed code first — default `--changed` mode looks at the diff (merge-base(base, HEAD) -> working tree) of the
 *     suite input tree. If the diff touches a test file, a helper module, the harness or a fixture/doc the tests read
 *     (the suite oracle), all 14 mutants are selected; if it touches only mutated source files, every mutant targeting a
 *     changed file is selected (file-level, never a subset of a changed file); if it touches none, nothing runs and the
 *     result is NOT_RUN (exit 5, never a pass). `--full` is the full 14-mutant scope for scheduled/release.
 *  2. Reuse valid prior evidence — the key (`kiorly.mutation-key/3`) is a sha256 over the tree hash of the mutated files +
 *     the 10 test files, the whole suite input tree (every file under scripts/separation and _docs/separation except this
 *     tool's own two files, which are hashed into the tool version), the policy + harness tool version + sha256, runtime
 *     platform/arch/Node/NODE_OPTIONS, the mutant catalogue/configuration and the unchanged threshold. Per-run evidence
 *     files are validated (run id, baseline green, required named-test failure, integrity flags); a minimal/forged
 *     evidence entry is ignored and the mutants run. Reuse records `reusedFromRunId`.
 *  3. No duplicate runs across agents — per-mutant atomic claim files (`<key>.claim.<mutant-id>.json`, `wx`; corrupt and
 *     stale claims are taken over via atomic rename) plus a `git grep` of `_docs/agent-mailbox` and `_docs/LLM_HANDOFF.md`
 *     for the key. Identical/overlapping runs are refused (exit 4); disjoint shards can run in parallel and merge.
 *  4. Deterministic partitions — `--shard i/n` on the stable order (sorted target file path, then mutant id); evidence is
 *     per run / per mutant under the same key, so shards merge without losing results.
 *  5. Resource-aware scheduling — start only when 1-minute load < 40 and free disk on the repository volume >= 150 GiB
 *     (measured and recorded); refusal is NOT_RUN (exit 3), no claim, no run. The harness runs sequentially and removes
 *     its scratch copy; suite inputs are re-hashed after the run, so a mid-run edit invalidates the run (no evidence).
 *  6. Thresholds preserved — no threshold, required-check or ci-required change. `fullSuiteGateSatisfied` is true only
 *     when the full 14-mutant scope is covered by validated runs with every mutant killed by its required named test.
 *  7. Honest reporting — every mutant not executed is `NOT_RUN` with a reason, never passed/killed; harness ok/restoration
 *     /root-unchanged flags, exit status and baseline are checked; a partial run states its scope and cannot satisfy the
 *     full-suite gate.
 *
 * Usage: node scripts/separation/mutation-policy.mjs [--changed | --full] [--base <ref>] [--shard <i/n>]
 *          [--evidence-dir <dir>] [--out <file>] [--json] [--list] [--self-check] [--help]
 * Exit: 0 all selected mutants killed by their required named test; 1 baseline failure / surviving mutant / unexpected
 *       kill / harness integrity failure; 2 usage or setup error (incl. suite inputs changed mid-run); 3 resource gate
 *       refused (NOT_RUN); 4 another run owns a selected mutant or the key is claimed in the mailbox; 5 nothing selected
 *       (NOT_RUN — never a pass).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statfsSync, statSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { availableParallelism, freemem, hostname, homedir, loadavg } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUTANTS, TEST_FILES, selfCheck as harnessSelfCheck } from './ah-c2-q522-mutation-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '..', '..');
export const POLICY_TOOL = 'kiorly-mutation-policy/3';
export const SUITE = 'q522';
export const HARNESS_REL = 'scripts/separation/ah-c2-q522-mutation-check.mjs';
export const SELF_FILES = Object.freeze(['scripts/separation/mutation-policy.mjs', 'scripts/separation/mutation-policy.test.mjs']);
export const THRESHOLD = 'all-selected-mutants-killed-by-required-named-test (Q-522 summary.ok semantics; unchanged)';
export const LOAD_GATE_MAX = 40; // start only when the 1-minute load average is below 40
export const DISK_FLOOR_GIB = 150; // free disk floor on the repository volume (GiB)
export const CLAIM_TTL_MS = 2 * 60 * 60 * 1000; // a claim older than 2 h is stale
export const EXIT = Object.freeze({ OK: 0, FAIL: 1, USAGE: 2, RESOURCE: 3, CLAIMED: 4, NOT_RUN: 5 });
const SCHEMA_KEY = 'kiorly.mutation-key/4';
const SCHEMA_RUN = 'kiorly.mutation-evidence/2';
const VALID_STATUSES = new Set(['KILLED', 'SURVIVED', 'NOT_KILLED']);

const sha256Hex = (v) => createHash('sha256').update(v).digest('hex');
const nowIso = (d) => new Date(d).toISOString();
const BS = String.fromCharCode(92);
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

/** Sorted regular files under a directory with their sha256 and a digest of the sorted list. */
export function treeDigest(root, relDir, exclude = []) {
  const excl = new Set(exclude);
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const p = join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.isFile()) {
        const rel = p.slice(root.length + 1).split(BS).join('/');
        if (!excl.has(rel)) files.push({ file: rel, sha256: sha256File(p) });
      }
    }
  };
  if (existsSync(join(root, relDir))) walk(join(root, relDir));
  files.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return { dir: relDir, files: files.length, sha256: sha256Hex(canonicalJson(files)) };
}

/**
 * The key (section 17 point 2). Over-invalidating (any helper, fixture, test doc, harness, policy tool, runtime change
 * makes a new key) is intentional: evidence is reused only when what it proved is exactly the same.
 */
export function computeKey(root, mutants = MUTANTS) {
  const harnessPath = join(root, HARNESS_REL);
  const harnessSrc = readFileSync(harnessPath, 'utf8');
  const toolMatch = /const TOOL = '([^']+)'/.exec(harnessSrc);
  const mutatedFiles = [...new Set(mutants.flatMap((m) => m.edits.map((e) => e.file)))].sort().map((file) => ({ file, sha256: sha256File(join(root, file)) }));
  const testFiles = [...TEST_FILES].sort().map((file) => ({ file, sha256: sha256File(join(root, file)) }));
  const suiteTrees = {
    scriptsSeparation: treeDigest(root, 'scripts/separation', SELF_FILES),
    docsSeparation: treeDigest(root, '_docs/separation', []),
  };
  const tool = {
    policy: POLICY_TOOL,
    policySha256: sha256File(join(root, SELF_FILES[0])),
    policyTestSha256: existsSync(join(root, SELF_FILES[1])) ? sha256File(join(root, SELF_FILES[1])) : null,
    harness: { tool: toolMatch ? toolMatch[1] : null, sha256: sha256Hex(harnessSrc) },
  };
  const runtime = { node: process.version, platform: process.platform, arch: process.arch, nodeOptions: process.env.NODE_OPTIONS ?? null };
  const configuration = {
    suite: SUITE,
    mutantCatalog: mutants.map((m) => ({
      id: m.id, requirement: m.requirement, category: m.category,
      edits: m.edits.map((e) => ({ file: e.file, findSha256: sha256Hex(e.find), replaceSha256: sha256Hex(e.replace) })),
    })),
    requiredMutants: mutants.filter((m) => m.requirement.startsWith('required')).map((m) => m.id),
    threshold: THRESHOLD,
  };
  const payload = { schema: SCHEMA_KEY, runtime, tool, mutatedFiles, testFiles, suiteTrees, configuration, threshold: THRESHOLD };
  return { key: sha256Hex(canonicalJson(payload)), payload, harnessTool: tool.harness.tool, harnessSha256: tool.harness.sha256 };
}

export function parseArgs(argv) {
  const out = { mode: 'changed', base: 'origin/main', shard: null, evidenceDir: null, out: null, json: false, list: false, selfCheck: false, help: false, requireFresh: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--changed') { out.mode = 'changed'; continue; }
    if (a === '--full') { out.mode = 'full'; continue; }
    if (a === '--json') { out.json = true; continue; }
    if (a === '--list') { out.list = true; continue; }
    if (a === '--require-fresh') { out.requireFresh = true; continue; }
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

const USAGE = 'usage: node scripts/separation/mutation-policy.mjs [--changed | --full] [--require-fresh] [--base <ref>] [--shard <i/n>] [--evidence-dir <dir>] [--out <file>] [--json] [--list] [--self-check] [--help]';

function defaultEvidenceDir() { return join(homedir(), '.kiorly', 'mutation-evidence'); }
function ensureDir(dir) { mkdirSync(dir, { recursive: true }); }
function readJsonFile(p) { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } }
function writeAtomic(path, text) { const tmp = `${path}.tmp-${process.pid}-${randomBytes(3).toString('hex')}`; writeFileSync(tmp, text); renameSync(tmp, path); }
function readClaim(path) { return readJsonFile(path); }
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

/** Changed suite input files (scripts/separation + _docs/separation, excluding this tool's own files). */
export function changedSuiteFiles(root, base) {
  const mb = spawnSync('git', ['merge-base', base, 'HEAD'], { cwd: root, encoding: 'utf8' });
  if (mb.status !== 0) throw new Error(`git merge-base ${base} HEAD failed: ${(mb.stderr || '').trim()}`);
  const mergeBase = mb.stdout.trim();
  const d = spawnSync('git', ['diff', '--name-only', mergeBase, '--', 'scripts/separation', '_docs/separation'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (d.status !== 0) throw new Error(`git diff --name-only failed: ${(d.stderr || '').trim()}`);
  const all = d.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  const u = spawnSync('git', ['ls-files', '--others', '--exclude-standard', '--', 'scripts/separation', '_docs/separation'], { cwd: root, encoding: 'utf8' });
  const untracked = u.status === 0 ? u.stdout.split('\n').map((s) => s.trim()).filter(Boolean) : [];
  const merged = [...new Set([...all, ...untracked])];
  const suite = merged.filter((f) => !SELF_FILES.includes(f));
  return { mergeBase, changedSuiteFiles: suite, selfChanged: merged.filter((f) => SELF_FILES.includes(f)), untracked: untracked.filter((f) => !SELF_FILES.includes(f)) };
}

/**
 * File-level changed-code scope: a test/helper/fixture/harness edit (the suite oracle) selects all 14; a change to a
 * mutated source file selects every mutant targeting that file; no suite change selects nothing (NOT_RUN).
 */
export function scopeFor(mutants, changedFiles, mode) {
  const all = sortIds(mutants.map((m) => m.id), mutants);
  if (mode === 'full') return { selected: all, scopeReason: 'full' };
  const mutatedFiles = new Set(mutants.flatMap((m) => m.edits.map((e) => e.file)));
  const changedMutated = changedFiles.filter((f) => mutatedFiles.has(f));
  const changedOther = changedFiles.filter((f) => !mutatedFiles.has(f));
  if (changedFiles.length === 0) return { selected: [], scopeReason: 'no-suite-input-changed' };
  if (changedOther.length > 0) return { selected: all, scopeReason: 'oracle-or-suite-input-changed' };
  const selected = all.filter((id) => { const m = mutants.find((x) => x.id === id); return m.edits.some((e) => changedMutated.includes(e.file)); });
  return { selected: sortIds(selected, mutants), scopeReason: 'changed-mutated-files' };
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

/** Map the harness output for the requested ids to validated verdicts; any integrity failure = NOT_RUN, never KILLED. */
function verdictsFromHarness(h, ids, runId, atUtc, mutants = MUTANTS) {
  const byId = new Map(mutants.map((m) => [m.id, m]));
  const ev = h?.evidence;
  const base = { runId, executedAtUtc: atUtc };
  const notRun = (id, reason) => ({ verdicts: { [id]: { id, requirement: byId.get(id)?.requirement, category: byId.get(id)?.category, status: 'NOT_RUN', killed: false, expectedNamedTestFailed: false, reason, ...base } } });
  if (!ev || !Array.isArray(ev.mutants)) {
    const verdicts = {}; for (const id of ids) Object.assign(verdicts, notRun(id, `harness produced no JSON (exit ${h?.status})`).verdicts);
    return { verdicts, setupError: 'harness produced no JSON / invalid output', baselineFailure: null, baseline: null, integrity: null, harnessExit: h?.status ?? null };
  }
  const summary = ev.summary ?? {};
  const baseline = ev.baseline ?? null;
  const integrity = {
    allScratchRestored: summary.allScratchRestored === true,
    rootFilesUnchanged: summary.rootFilesUnchanged === true,
    manifestUnchangedInScratch: summary.manifestUnchangedInScratch === true,
    harnessOk: summary.ok === true,
    setupError: ev.setupError ?? null,
    baselineFailure: ev.baselineFailure ?? null,
    harnessExit: h?.status ?? null,
  };
  let setupError = ev.setupError ?? null;
  let baselineFailure = ev.baselineFailure ?? null;
  if (!setupError && h?.status !== 0 && h?.status !== 1) setupError = `harness exit status ${h?.status}`;
  if (!setupError && !integrity.allScratchRestored) setupError = 'harness integrity: scratch files were not restored byte-identically';
  if (!setupError && !integrity.rootFilesUnchanged) setupError = 'harness integrity: repository files changed during the run';
  if (!setupError && !integrity.manifestUnchangedInScratch) setupError = 'harness integrity: manifest changed in the scratch copy';
  if (!setupError && (!baseline || !(Number(baseline.tests) > 0) || baseline.pass !== baseline.tests || baseline.fail !== 0)) baselineFailure = baselineFailure ?? 'baseline is not green or missing';
  const verdicts = {};
  for (const id of ids) {
    const rec = (ev.mutants ?? []).find((r) => r.id === id);
    if (setupError) { Object.assign(verdicts, notRun(id, `setup error: ${setupError}`).verdicts); continue; }
    if (baselineFailure) { Object.assign(verdicts, notRun(id, `baseline failed: ${baselineFailure}`).verdicts); continue; }
    if (!rec) { Object.assign(verdicts, notRun(id, 'mutant not present in harness output').verdicts); continue; }
    if (rec.error) { Object.assign(verdicts, notRun(id, `setup error: ${rec.error}`).verdicts); continue; }
    if (typeof rec.status !== 'number' || !(Number(rec.tests) > 0) || typeof rec.failCount !== 'number') { Object.assign(verdicts, notRun(id, 'incomplete harness result (timeout/crash: status/tests/failCount missing)').verdicts); continue; }
    const testsFailed = rec.killed === true;
    const named = rec.expectedNamedTestFailed === true;
    const namedTests = Array.isArray(rec.namedTests) ? rec.namedTests : [];
    const status = testsFailed && named && namedTests.length > 0 && Number(rec.failCount) > 0 ? 'KILLED' : testsFailed && !(named && namedTests.length > 0) ? 'NOT_KILLED' : 'SURVIVED';
    if (status === 'KILLED' && !(Number(rec.failCount) > 0)) { Object.assign(verdicts, notRun(id, 'inconsistent harness verdict (killed without failing tests)').verdicts); continue; }
    verdicts[id] = {
      id, requirement: rec.requirement, category: rec.category, status, killed: status === 'KILLED', testsFailed, expectedNamedTestFailed: named, ...base,
      namedTests, failedTests: (rec.failedTests ?? []).slice(0, 20), failCount: rec.failCount ?? null, passCount: rec.passCount ?? null, tests: rec.tests ?? null, wallMs: rec.wallMs ?? null,
    };
  }
  const ranIds = ids.filter((id) => VALID_STATUSES.has(verdicts[id]?.status));
  const allKilled = ranIds.length === ids.length && ids.every((id) => verdicts[id].status === 'KILLED');
  const anyFailed = ranIds.some((id) => verdicts[id].status !== 'KILLED');
  if (!setupError && !baselineFailure) {
    if (ranIds.length < ids.length) setupError = `harness result incomplete for: ${ids.filter((id) => !ranIds.includes(id)).join(',')}`;
    else if (allKilled && (summary.ok !== true || h?.status !== 0)) setupError = `harness summary.ok/exit disagrees with all-killed rows (ok=${summary.ok}, exit=${h?.status})`;
    else if (anyFailed && h?.status !== 1) setupError = `harness exit ${h?.status} disagrees with failed rows`;
  }
  return { verdicts, setupError, baselineFailure, baseline, integrity, harnessExit: h?.status ?? null };
}

/** Validate one stored run-evidence file; a forged/minimal entry is rejected (never reused). */
export function validateRunRecord(rec, key, mutants = MUTANTS) {
  const known = new Set(mutants.map((m) => m.id));
  if (!rec || rec.schema !== SCHEMA_RUN) return { valid: false, reason: 'schema' };
  if (rec.key !== key) return { valid: false, reason: 'key' };
  const run = rec.run;
  if (!run || typeof run !== 'object' || typeof run.runId !== 'string' || run.runId !== rec.runId || run.runId.length < 8) return { valid: false, reason: 'run-id' };
  if (!Array.isArray(run.selected) || !Array.isArray(run.executed)) return { valid: false, reason: 'scope' };
  if (run.selected.some((id) => !known.has(id)) || run.executed.some((id) => !run.selected.includes(id))) return { valid: false, reason: 'scope-ids' };
  const b = run.baseline;
  if (!b || !(Number(b.tests) > 0) || b.pass !== b.tests || b.fail !== 0) return { valid: false, reason: 'baseline' };
  if (![0, 1].includes(run.harnessExit)) return { valid: false, reason: 'harness-exit' };
  if (!run.integrity || run.integrity.allScratchRestored !== true || run.integrity.rootFilesUnchanged !== true || run.integrity.manifestUnchangedInScratch !== true) return { valid: false, reason: 'integrity' };
  if (run.integrity.setupError != null || run.integrity.baselineFailure != null) return { valid: false, reason: 'integrity-error' };
  const m = rec.mutants;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { valid: false, reason: 'mutants' };
  const mKeys = Object.keys(m).sort(); const eKeys = [...run.executed].sort();
  if (mKeys.length !== eKeys.length || mKeys.some((k, i) => k !== eKeys[i])) return { valid: false, reason: 'mutant-keys-not-executed' };
  for (const id of run.executed) {
    const v = m[id];
    const mu = mutants.find((x) => x.id === id);
    if (!v || v.id !== id || !VALID_STATUSES.has(v.status) || v.runId !== rec.runId) return { valid: false, reason: `verdict:${id}` };
    if (!mu || !(mu.requiredNamedTest instanceof RegExp)) return { valid: false, reason: `mutant-unknown:${id}` };
    if (!(Number(v.tests) > 0) || typeof v.failCount !== 'number' || !Array.isArray(v.namedTests)) return { valid: false, reason: `shape:${id}` };
    if (v.status === 'KILLED') {
      if (v.killed !== true || v.expectedNamedTestFailed !== true || !(Number(v.failCount) > 0)) return { valid: false, reason: `named-test:${id}` };
      if (!v.namedTests.some((t) => typeof t === 'string' && mu.requiredNamedTest.test(t))) return { valid: false, reason: `required-named-test:${id}` };
    } else if (v.killed !== false) return { valid: false, reason: `killed-flag:${id}` };
  }
  const allKilled = run.executed.every((id) => m[id].status === 'KILLED');
  if (allKilled && (run.harnessExit !== 0 || run.integrity.harnessOk !== true)) return { valid: false, reason: 'harness-exit-all-killed' };
  if (!allKilled && run.harnessExit !== 1) return { valid: false, reason: 'harness-exit-failed-rows' };
  return { valid: true };
}

export function measureResources(root) {
  const ncpu = availableParallelism();
  const load1 = loadavg()[0];
  let freeGiB = 0;
  try { const st = statfsSync(root); freeGiB = (Number(st.bavail) * Number(st.bsize)) / 1024 ** 3; } catch { freeGiB = 0; }
  const memFreeGiB = freemem() / 1024 ** 3;
  const reasons = [];
  if (!(load1 < LOAD_GATE_MAX)) reasons.push(`load1 ${load1.toFixed(2)} >= ${LOAD_GATE_MAX}`);
  if (!(freeGiB >= DISK_FLOOR_GIB)) reasons.push(`free disk ${freeGiB.toFixed(2)} GiB < ${DISK_FLOOR_GIB} GiB`);
  return { load1, freeGiB, memFreeGiB, ncpu, gate: { ok: reasons.length === 0, reasons } };
}

/** Load + validate all run-evidence files for a key; returns valid runs and merged per-mutant verdicts. */
export function loadEvidence(evidenceDir, key, mutants = MUTANTS) {
  const validRuns = []; const invalidRuns = [];
  let names = [];
  try { names = readdirSync(evidenceDir).filter((n) => n.startsWith(`${key}.run-`) && n.endsWith('.json')).sort(); } catch { names = []; }
  for (const name of names) {
    const rec = readJsonFile(join(evidenceDir, name));
    const v = validateRunRecord(rec, key, mutants);
    if (!v.valid) { invalidRuns.push({ file: name, reason: v.reason }); continue; }
    validRuns.push({ file: name, rec });
  }
  const byMutant = new Map();
  for (const { rec } of validRuns) for (const id of rec.run.executed) {
    const verdict = rec.mutants[id];
    if (!byMutant.has(id)) byMutant.set(id, []);
    byMutant.get(id).push(verdict);
  }
  const verdicts = {}; const conflicts = [];
  for (const [id, list] of byMutant) {
    const statuses = new Set(list.map((v) => v.status));
    if (statuses.size === 1) verdicts[id] = list[list.length - 1];
    else conflicts.push(id);
  }
  const executedCoverage = [...new Set(validRuns.flatMap(({ rec }) => rec.run.executed))].sort();
  return { validRuns, invalidRuns, verdicts, conflicts, executedCoverage };
}

const SLEEP_SAB = new Int32Array(new SharedArrayBuffer(4));
const sleepMs = (ms) => { try { Atomics.wait(SLEEP_SAB, 0, 0, ms); } catch { /* best effort */ } };
export const CLAIM_LOCK_STALE_MS = 10000; // a claim lock directory older than this is abandoned (crashed holder)
/** Q-938 L-b: reclaim a stale lock without the stat-then-rm race. Only one taker holds the `<lock>.reclaim` token; under it the lock is re-checked and
 *  removed only when it is still the exact stale directory observed (same inode and mtime). A fresh lock another taker created in the meantime is left alone.
 *  A token left by a crashed reclaimer is itself abandoned after the stale timeout. Returns true only when this caller removed the observed stale lock. */
export function reclaimStaleLock(lockDir, observed, staleMs = CLAIM_LOCK_STALE_MS) {
  const reclaimDir = `${lockDir}.reclaim`;
  try { mkdirSync(reclaimDir); }
  catch (e) {
    if (e.code !== 'EEXIST') throw e;
    try { if (Date.now() - statSync(reclaimDir).mtimeMs > staleMs) rmSync(reclaimDir, { recursive: true, force: true }); } catch { /* token vanished; retry next loop */ }
    return false; // another taker is reclaiming (or just finished); never remove the lock without the token
  }
  try {
    let cur;
    try { cur = statSync(lockDir); } catch { return false; } // vanished or unreadable; nothing to remove here
    if (cur.ino !== observed.ino || cur.mtimeMs !== observed.mtimeMs || Date.now() - cur.mtimeMs <= staleMs) return false; // replaced by a fresh lock (or not stale any more): leave it
    try { rmSync(lockDir, { recursive: true, force: true }); } catch { return false; }
    return true;
  } finally { try { rmSync(reclaimDir, { recursive: true, force: true }); } catch { /* best effort */ } }
}
/** Short per-mutant critical section (atomic mkdir lock; stale after 10 s) so takeover/read/create cannot race. */
export function withClaimLock(claimPath, fn, waitMs = 2000) {
  const lockDir = `${claimPath}.lock`;
  const deadline = Date.now() + waitMs;
  let held = false;
  while (Date.now() < deadline) {
    try { mkdirSync(lockDir); held = true; break; }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let observed;
      try { observed = statSync(lockDir); } catch { continue; } // lock vanished; retry the mkdir
      if (Date.now() - observed.mtimeMs > CLAIM_LOCK_STALE_MS) { reclaimStaleLock(lockDir, observed); continue; } // retry: either it was reclaimed or another taker won
      sleepMs(20);
    }
  }
  if (!held) return { locked: false };
  try { return { locked: true, value: fn() }; } finally { try { rmSync(lockDir, { recursive: true, force: true }); } catch { /* best effort */ } }
}
/** Atomic per-mutant claim (wx) under the lock: an active claim blocks, a stale/corrupt claim is removed and replaced. */
export function acquireOneClaim(claimPath, claim, nowMs, host, waitMs = 2000) {
  const r = withClaimLock(claimPath, () => {
    try { writeFileSync(claimPath, JSON.stringify(claim, null, 2) + '\n', { flag: 'wx' }); return { ok: true }; }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const existing = readClaim(claimPath);
      if (existing && claimIsActive(existing, nowMs, host)) return { ok: false, active: true, claim: existing };
      let target = `${claimPath}.stale-${randomBytes(3).toString('hex')}`;
      try { renameSync(claimPath, target); rmSync(target, { force: true }); } catch { target = null; }
      try { writeFileSync(claimPath, JSON.stringify(claim, null, 2) + '\n', { flag: 'wx' }); return { ok: true }; }
      catch (e2) { if (e2.code === 'EEXIST') { const cur = readClaim(claimPath); return { ok: false, active: true, claim: cur || { runId: 'unknown', note: 'claim race' } }; } throw e2; }
    }
  }, waitMs);
  if (!r.locked) { const cur = readClaim(claimPath); return { ok: false, active: true, claim: cur || { runId: 'unknown', note: 'claim lock busy' } }; }
  return r.value;
}
function acquireClaims(evidenceDir, key, ids, claim, nowMs, host) {
  const acquired = [];
  for (const id of ids) {
    const r = acquireOneClaim(join(evidenceDir, `${key}.claim.${id}.json`), claim, nowMs, host);
    if (!r.ok) { for (const a of acquired) { const p = join(evidenceDir, `${key}.claim.${a}.json`); const c = readClaim(p); if (c && c.runId === claim.runId) rmSync(p, { force: true }); } return { ok: false, claim: r.claim, heldBy: id }; }
    acquired.push(id);
  }
  return { ok: true, acquired };
}
function releaseClaims(evidenceDir, key, ids, runId) {
  for (const id of ids) { const p = join(evidenceDir, `${key}.claim.${id}.json`); const c = readClaim(p); if (c && c.runId === runId) { try { rmSync(p, { force: true }); } catch { /* best effort */ } } }
}

/** Core policy runner. `deps` exists for tests (fake harness, injected resources, temp evidence dir, copied root). */
export function runPolicy(opts, deps = {}) {
  const root = deps.root ?? ROOT;
  const mutants = deps.mutants ?? MUTANTS;
  const now = deps.now ?? (() => new Date());
  const runIdFn = deps.runId ?? (() => `q938-${now().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${randomBytes(3).toString('hex')}`);
  const rid = runIdFn();
  const allSorted = sortIds(mutants.map((m) => m.id), mutants);
  const requireFresh = opts.requireFresh === true;
  const mode = opts.mode === 'full' ? 'full' : 'changed';
  const base = opts.base ?? 'origin/main';
  const evidenceDir = resolve(opts.evidenceDir ?? defaultEvidenceDir());
  let keyInfo;
  try { keyInfo = computeKey(root, mutants); } catch (e) {
    return { tool: POLICY_TOOL, suite: SUITE, generatedAtUtc: nowIso(now()), runId: rid, mode, base, exitCode: EXIT.USAGE, setupError: e.message, summary: { outcome: 'SETUP_ERROR', fullSuiteGateSatisfied: false, thresholdsUnchanged: true, scope: { selected: [], executed: [], reused: [], notRun: allSorted } }, mutants: allSorted.map((id) => ({ id, status: 'NOT_RUN', reason: `setup error: ${e.message}` })) };
  }
  const key = keyInfo.key;
  let changed = null; let scope; let changedError = null;
  if (mode === 'full') scope = scopeFor(mutants, [], 'full');
  else {
    try { changed = deps.changedSuiteFiles ? deps.changedSuiteFiles(root, base) : changedSuiteFiles(root, base); scope = scopeFor(mutants, changed.changedSuiteFiles, 'changed'); } catch (e) { changedError = e.message; scope = { selected: [], scopeReason: 'diff-error' }; }
  }
  if (changedError) return { tool: POLICY_TOOL, suite: SUITE, generatedAtUtc: nowIso(now()), runId: rid, key, mode, base, exitCode: EXIT.USAGE, setupError: changedError, summary: { outcome: 'SETUP_ERROR', fullSuiteGateSatisfied: false, thresholdsUnchanged: true, scope: { selected: [], executed: [], reused: [], notRun: allSorted } }, mutants: allSorted.map((id) => ({ id, status: 'NOT_RUN', reason: `setup error: ${changedError}` })) };
  let selected = scope.selected;
  const shard = opts.shard ?? null;
  if (shard) selected = partitionIds(selected, shard.index, shard.count);
  const selectedSet = new Set(selected);
  // 2) validated prior evidence under the exact key
  const ev = deps.evidence ? deps.evidence : loadEvidence(evidenceDir, key, mutants);
  const priorVerdicts = ev.verdicts ?? {};
  // Q-938 L-a: --require-fresh means the selected mutants must be executed in THIS run; prior evidence is never reused under it (a cached run no
  // longer exits 0 with executed 0, and a failed fresh run never reports cached verdicts as reused). Non-fresh runs keep per-mutant reuse.
  const reused = requireFresh ? [] : selected.filter((id) => priorVerdicts[id] && VALID_STATUSES.has(priorVerdicts[id].status));
  const toExecute = selected.filter((id) => !reused.includes(id));
  // 3) resources (measured always; gate only matters when something must run)
  const resources = deps.resources ? deps.resources(root) : measureResources(root);
  let outcome = 'NOT_RUN'; let exitCode = EXIT.OK; let newVerdicts = {}; let setupError = null; let baselineFailure = null; let baseline = null; let integrity = null; let harnessRun = null; let claimHolder = null; let mailboxMatches = []; let runWallMs = null; let wroteRun = false;
  if (selected.length === 0) { outcome = 'NOT_RUN'; exitCode = EXIT.NOT_RUN; }
  else if (toExecute.length > 0 && !resources.gate.ok) { outcome = 'NOT_RUN'; exitCode = EXIT.RESOURCE; }
  else if (toExecute.length > 0 && !(deps.skipMailboxCheck ?? false) && (mailboxMatches = deps.findMailboxClaim ? deps.findMailboxClaim(root, key) : findMailboxClaim(root, key)).length > 0) { outcome = 'CLAIMED_IN_MAILBOX'; exitCode = EXIT.CLAIMED; }
  else if (toExecute.length > 0) {
    ensureDir(evidenceDir);
    const claim = { runId: rid, pid: process.pid, host: hostname(), startedAtMs: now().getTime(), startedAtUtc: nowIso(now()), scope: toExecute };
    const acq = acquireClaims(evidenceDir, key, toExecute, claim, claim.startedAtMs, claim.host);
    if (!acq.ok) { claimHolder = { ...acq.claim, heldBy: acq.heldBy }; outcome = 'IN_FLIGHT'; exitCode = EXIT.CLAIMED; }
    else {
      const started = Date.now();
      try {
        const atUtc = nowIso(now());
        const raw = deps.runHarness ? deps.runHarness({ root, ids: toExecute, key }) : runQ522Harness(root, toExecute);
        runWallMs = raw.wallMs ?? (Date.now() - started);
        harnessRun = { status: raw.status ?? null, wallMs: runWallMs };
        const mapped = verdictsFromHarness(raw, toExecute, rid, atUtc, mutants);
        newVerdicts = mapped.verdicts; setupError = mapped.setupError; baselineFailure = mapped.baselineFailure; baseline = mapped.baseline; integrity = mapped.integrity;
        // 5) suite inputs must be identical after the run (mid-run edit = no evidence)
        let keyAfter = null;
        try { keyAfter = computeKey(root, mutants).key; } catch (e) { setupError = setupError ?? `post-run key failed: ${e.message}`; }
        if (!setupError && keyAfter !== key) { setupError = 'suite inputs changed during the run (key mismatch): evidence discarded'; newVerdicts = {}; }
        if (!setupError && !baselineFailure) {
          const runRec = {
            schema: SCHEMA_RUN, key, suite: SUITE, tool: POLICY_TOOL, harness: { tool: keyInfo.harnessTool, sha256: keyInfo.harnessSha256 }, runId: rid, createdAtUtc: atUtc, finishedAtUtc: nowIso(now()),
            run: { runId: rid, mode, base, mergeBase: changed?.mergeBase ?? null, scopeReason: scope.scopeReason, shard, selected, executed: toExecute, reused, baseline, harnessExit: raw.status ?? null, wallMs: runWallMs, integrity },
            mutants: newVerdicts,
          };
          writeAtomic(join(evidenceDir, `${key}.run-${rid}.json`), JSON.stringify(runRec, null, 2) + '\n'); wroteRun = true;
        }
      } catch (e) { setupError = e.message; } finally {
        releaseClaims(evidenceDir, key, acq.acquired, rid);
      }
      if (setupError || baselineFailure) newVerdicts = {};
    }
  }
  // 4) assemble honest per-mutant statuses for the whole catalogue
  const reasonFor = (id) => {
    if (!selectedSet.has(id)) return mode === 'full' && shard ? 'outside-shard' : mode === 'full' ? 'not-selected' : 'outside-changed-scope';
    // Q-938 L-a: a setup/baseline failure during a fresh run is reported with its real cause, not as a resource-gate refusal (outcome is still NOT_RUN here).
    if (setupError) return `setup error: ${setupError}`;
    if (baselineFailure) return `baseline failed: ${baselineFailure}`;
    if (outcome === 'NOT_RUN' && toExecute.length > 0) return `resource gate: ${resources.gate.reasons.join('; ')}`;
    if (outcome === 'CLAIMED_IN_MAILBOX') return `claimed in mailbox: ${mailboxMatches.join(', ')}`;
    if (outcome === 'IN_FLIGHT') return `in flight (claim held by ${claimHolder?.runId ?? 'another run'} for ${claimHolder?.heldBy ?? '?'})`;
    return 'not executed';
  };
  const rows = allSorted.map((id) => {
    const m = mutants.find((x) => x.id === id);
    const baseRow = { id, requirement: m.requirement, category: m.category, targetFiles: [...new Set(m.edits.map((e) => e.file))] };
    if (selectedSet.has(id) && newVerdicts[id] && VALID_STATUSES.has(newVerdicts[id].status)) return { ...baseRow, ...newVerdicts[id], reusedFromRunId: null };
    if (selectedSet.has(id) && reused.includes(id) && priorVerdicts[id] && VALID_STATUSES.has(priorVerdicts[id].status)) {
      const v = priorVerdicts[id];
      return { ...baseRow, id, requirement: m.requirement, category: m.category, targetFiles: baseRow.targetFiles, ...v, reusedFromRunId: v.runId ?? null };
    }
    return { ...baseRow, status: 'NOT_RUN', killed: false, expectedNamedTestFailed: false, reason: reasonFor(id) };
  });
  const killedIds = rows.filter((r) => r.status === 'KILLED').map((r) => r.id);
  const survivedIds = rows.filter((r) => r.status === 'SURVIVED' || r.status === 'NOT_KILLED').map((r) => r.id);
  const notRunIds = rows.filter((r) => r.status === 'NOT_RUN').map((r) => r.id);
  const executedIds = Object.keys(newVerdicts).filter((id) => VALID_STATUSES.has(newVerdicts[id].status));
  // coverage for the full gate: validated runs that executed all 14 mutants (this run + prior valid runs)
  const priorCov = new Set(ev.executedCoverage ?? []);
  for (const id of executedIds) priorCov.add(id);
  const coverageComplete = allSorted.every((id) => priorCov.has(id));
  const fullScope = selected.length === mutants.length;
  const freshExecution = executedIds.length === mutants.length;
  const fullSuiteGateSatisfied = fullScope && killedIds.length === mutants.length && coverageComplete && !setupError && !baselineFailure && survivedIds.length === 0 && (!requireFresh || freshExecution);
  const blocked = outcome === 'IN_FLIGHT' || outcome === 'CLAIMED_IN_MAILBOX';
  if (blocked) { /* keep */ }
  else if (selected.length === 0) { outcome = 'NOT_RUN'; exitCode = EXIT.NOT_RUN; }
  else if (setupError) { outcome = 'SETUP_ERROR'; exitCode = EXIT.USAGE; }
  else if (exitCode === EXIT.RESOURCE) outcome = 'NOT_RUN';
  else if (baselineFailure || survivedIds.length > 0 || notRunIds.some((id) => selectedSet.has(id))) { outcome = 'FAILED'; exitCode = EXIT.FAIL; }
  else { outcome = 'KILLED_ALL'; exitCode = EXIT.OK; }
  // --full must not exit 0 unless the full-suite gate is actually satisfied (e.g. --require-fresh with reused-only evidence).
  if (mode === 'full' && selected.length === mutants.length && !blocked && !setupError && exitCode === EXIT.OK && !fullSuiteGateSatisfied) { outcome = 'FAILED'; exitCode = EXIT.FAIL; }
  const report = {
    tool: POLICY_TOOL, suite: SUITE, generatedAtUtc: nowIso(now()), runId: rid, key,
    policySection: 'GLOBAL_AGENT_OPERATING_POLICY.md section 17',
    mode, base, changed, scopeReason: scope.scopeReason, shard,
    resources,
    harness: { rel: HARNESS_REL, tool: keyInfo.harnessTool, sha256: keyInfo.harnessSha256, run: harnessRun, baseline, integrity },
    evidence: {
      dir: evidenceDir, keyMatchFound: (ev.validRuns ?? []).length > 0, validRuns: [...(ev.validRuns ?? []).map(({ rec }) => rec.runId), ...(wroteRun ? [rid] : [])], invalidRuns: ev.invalidRuns ?? [],
      reused: reused.length > 0, reusedMutants: reused, reusedRunIds: [...new Set(reused.map((id) => priorVerdicts[id]?.runId).filter(Boolean))],
      conflicts: ev.conflicts ?? [], executedCoverage: [...priorCov].sort(), mailboxMatches,
    },
    mutants: rows,
    summary: {
      outcome, requested: selected.length, executed: executedIds.length, reused: reused.length, killed: killedIds.length, survived: survivedIds, notRun: notRunIds,
      fullScope, partialScope: !fullScope, fullSuiteGateSatisfied, thresholdsUnchanged: true, requireFresh, freshExecution,
      scope: { mode, base, shard, selected, executed: executedIds, reused, notRun: notRunIds, reason: scope.scopeReason },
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
    let keyInfo; let changed; let scope;
    try { keyInfo = computeKey(root); changed = parsed.mode === 'full' ? { mergeBase: null, changedSuiteFiles: [] } : changedSuiteFiles(root, parsed.base); scope = scopeFor(MUTANTS, changed.changedSuiteFiles, parsed.mode); } catch (e) { console.error(`list failed: ${e.message}`); return EXIT.USAGE; }
    const listShard = parsed.shard ? partitionIds(scope.selected, parsed.shard.index, parsed.shard.count) : scope.selected;
    const payload = { tool: POLICY_TOOL, mode: parsed.mode, base: parsed.base, key: keyInfo.key, changed, scopeReason: scope.scopeReason, selected: scope.selected, shard: parsed.shard, willRun: listShard, resources: measureResources(root) };
    if (parsed.out && !writeOut(parsed.out, payload)) return EXIT.USAGE;
    if (parsed.json) process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    else console.log(`${POLICY_TOOL}: mode=${parsed.mode} base=${parsed.base} key=${keyInfo.key.slice(0, 12)}… selected=${listShard.join(',') || 'none'} (${scope.scopeReason})`);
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
