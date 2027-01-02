#!/usr/bin/env node
// SEP-N7-H0 (A6): mutation check of the N7 retire/restore tests. Copies the needed files to a temp tree, applies ONE mutation, runs the N7 test files and requires a non-zero exit (the mutant is KILLED).
// A mutant that survives means a guard is not really tested. Never touches the working tree. No AWS, no secrets; needs Docker + postgres:16 locally for the runtime tests (without it those are skipped and the run says so).
// Usage: node scripts/separation/n7-mutants.mjs [--list] [--only <id|short-prefix>] [--static-only]      Exit 0 every mutant killed, 1 a mutant survived, 2 usage / anchor error / unmutated control failed.
// --only accepts the full id or its short prefix (e.g. `--only R4` selects R4-runtime-connected-gate-always-passes).
// L1 (Q-1019 R2/R3/R4 low): an unmutated control run of the staged tree must pass first, and a mutant counts as KILLED only when the mutated run has a named
// failing test whose own failing-test block carries an assertion (ERR_ASSERTION). A non-zero exit whose only red entries are test FILE paths (loader/import
// failure) is reported as FILE_LEVEL_RED_ONLY; a named red whose failing block has no assertion failure (e.g. a throwing before/beforeEach hook) is reported as
// HOOK_OR_ENV_RED_ONLY. Both are reported and not counted as kills.
// Q-1257 (F2 Low of the Q-1019 review): the assertion must be a real `AssertionError [ERR_ASSERTION]` raised in the test body. The runner also
// consumes a structured node:test reporter (failureType + causeCode): only `testCodeFailure` with an ERR_ASSERTION cause is a kill, so async hooks,
// done(e) callback hooks, suite hooks (hookFailed / cancelledByParent), deep assertions without hook frames and Errors whose message happens to
// contain ERR_ASSERTION are classified correctly. Text parsing remains as a fallback for callers with stdout only (first error line must be the
// AssertionError headline; hook frames exclude it). Hook/environment failures are reported, not counted as kills.
// L2 (Q-1019 R3/R4/R5 low): the control label reports the skipped runtime-test count (`skipped tests: N; not all tests ran`) when tests were skipped without
// Docker, instead of claiming "runtime included".
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, cpSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const ROLES = 'infra/tofu/live/staging/frankfurt/agent-roles';
const sha = (s) => createHash('sha256').update(s).digest('hex');

// replace exactly one occurrence, or throw (an anchor that moved is an error, not a silent no-op)
export const once = (text, find, repl) => {
  const i = text.indexOf(find);
  if (i < 0 || text.indexOf(find, i + 1) >= 0) throw new Error(`anchor must occur exactly once: ${find.slice(0, 60)}`);
  return text.slice(0, i) + repl + text.slice(i + find.length);
};
const dropLine = (text, startsWith) => {
  const lines = text.split('\n'); const idx = lines.map((l, i) => (l.startsWith(startsWith) ? i : -1)).filter((i) => i >= 0);
  if (idx.length !== 1) throw new Error(`line anchor must occur exactly once: ${startsWith.slice(0, 60)}`);
  lines.splice(idx[0], 1); return lines.join('\n');
};
const repin = (tree, key, sqlFile) => {
  const tf = join(tree, ROLES, 'n7-legacy-login.tf');
  const h = sha(readFileSync(join(tree, ROLES, sqlFile), 'utf8'));
  writeFileSync(tf, readFileSync(tf, 'utf8').replace(new RegExp(`(${key}\\s*=\\s*")[0-9a-f]{64}`), `$1${h}`));
};

// L1 (Q-1019 R2): classify the failing entries of a node:test spec run. A file-level entry is a path ending in .test/.spec;
// only named tests are attributable kills (a file-level failure under load is an environment failure, not a mutant kill).
export const parseRed = (stdout) => [...new Set([...(stdout ?? '').matchAll(/^✖ (.+?) \(\d/gm)].map((x) => x[1]))];
export const isFileLevelFailure = (name) => /(?:^|\/)[\w.-]+\.(?:test|spec)\.[cm]?[jt]sx?$/.test(name);
export const classifyRed = (stdout) => { const red = parseRed(stdout); return { red, named: red.filter((n) => !isFileLevelFailure(n)), fileLevel: red.filter(isFileLevelFailure) }; };
// Q-1257: only the error headline of a real AssertionError counts; ERR_ASSERTION inside an Error message or only as a `code` field does not.
export const ASSERTION_FAILURE_RE = /^\s*AssertionError \[ERR_ASSERTION\](?::|$)/;
// node:test prints these stack frames when the assertion was thrown from a before/beforeEach/after hook rather than the test body (async hooks print `at async TestHook.run`).
export const HOOK_ORIGIN_RE = /^\s+at (?:async )?(?:TestHook\.run(?:InAsyncScope)?|Test\.createHook)\b/m;
// Q-1257 round 2: structured reporter. Node's test events carry details.error.failureType (testCodeFailure / hookFailed / cancelledByParent / ...) and
// the underlying cause code; text alone cannot separate an async/deep/done(e) hook from a test body. The reporter is written into the staged tree at run time.
export const REPORTER_SOURCE = `export default async function* reporter(source) {
  for await (const event of source) {
    if (event.type !== 'test:fail') continue;
    const d = event.data || {};
    const err = d.details?.error || {};
    const cause = err.cause && typeof err.cause === 'object' ? err.cause : null;
    const todo = d.todo !== undefined && d.todo !== false;
    const skip = d.skip !== undefined && d.skip !== false;
    yield JSON.stringify({ type: event.type, name: d.name ?? null, file: d.file ?? null, nesting: d.nesting ?? null, kind: d.details?.type ?? null, todo, skip, failureType: err.failureType ?? null, code: err.code ?? null, causeCode: cause ? cause.code ?? null : null }) + '\\n';
  }
}
`;
export const parseReporterReport = (text) => String(text ?? '').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((e) => e && typeof e === 'object');
// L1 (Q-1019 R4 low): tie the assertion failure to a NAMED failing test block. The node spec reporter lists one
// `test at <file>:<line>:<col>` block per failing test under "failing tests:"; a hook/environment failure has a plain
// `Error: ...` in that block while an assertion failure carries `AssertionError [ERR_ASSERTION]` (or `code: 'ERR_ASSERTION'`).
// An ERR_ASSERTION string elsewhere in the output (a stray log line, another test's block) does not make a hook failure a kill; an assertion thrown
// from a hook is excluded by its TestHook/Test.createHook stack frames (Q-1257 F2).
export const parseFailureBlocks = (stdout) => {
  const text = stdout ?? '';
  const starts = [...text.matchAll(/^test at (.+)$/gm)];
  const blocks = [];
  for (let i = 0; i < starts.length; i += 1) {
    const start = starts[i].index;
    const end = i + 1 < starts.length ? starts[i + 1].index : text.length;
    const block = text.slice(start, end);
    const m = /^✖ (.+?) \(\d/gm.exec(block);
    if (!m) continue;
    // Text fallback (structured reporter is used in the runner, this keeps stdout-only callers sensible): the first non-empty line after the
    // failing test title must be the AssertionError headline (an Error whose multi-line message contains an AssertionError line does not count),
    // and the block must not carry hook frames.
    const nl = block.indexOf('\n', m.index);
    const afterTitle = block.slice(nl < 0 ? block.length : nl + 1).split('\n').find((l) => l.trim() !== '');
    const headline = !!afterTitle && ASSERTION_FAILURE_RE.test(afterTitle) && !HOOK_ORIGIN_RE.test(block);
    blocks.push({ name: m[1], fileLevel: isFileLevelFailure(m[1]), assertion: headline });
  }
  return blocks;
};
export const killVerdict = (r) => {
  const stdout = r?.stdout ?? '';
  const c = classifyRed(stdout);
  if (Array.isArray(r?.report)) {
    // Structured path (Q-1257 round 2): only a named test-body failure (failureType testCodeFailure) whose underlying cause is ERR_ASSERTION is a kill.
    // Q-1259 Low follow-ups (round 2): a failing `todo` test (boolean true OR a reason string, including the empty string) is a known-failing
    // placeholder; a test that called t.skip() and then failed carries skip true/reason; and an assertion thrown while a `describe` body is collected
    // emits a `suite` event. None is a kill. A missing/empty report with a non-zero exit is flagged REPORT_MISSING by the CLI (never a kill).
    const assertedNamed = r.report
      .filter((e) => e && e.type === 'test:fail' && e.kind !== 'suite' && e.todo !== true && e.skip !== true && e.failureType === 'testCodeFailure' && e.causeCode === 'ERR_ASSERTION' && !isFileLevelFailure(String(e.name ?? '')))
      .map((e) => String(e.name));
    const assertionFailure = assertedNamed.length > 0;
    const reportMissing = r?.reportMissing === true || (r.report.length === 0 && Number.isInteger(r?.status) && r.status !== 0);
    return { killed: Number.isInteger(r?.status) && r.status !== 0 && assertionFailure, assertionFailure, assertedNamed, status: r?.status, structured: true, reportMissing, ...c };
  }
  const assertedNamed = parseFailureBlocks(stdout).filter((b) => !b.fileLevel && b.assertion).map((b) => b.name);
  const assertionFailure = assertedNamed.length > 0;
  return { killed: Number.isInteger(r?.status) && r.status !== 0 && assertionFailure, assertionFailure, assertedNamed, status: r?.status, ...c };
};

// L2 (Q-1019 R3/R4 low follow-up): parse the node:test summary and report skipped tests honestly in the control label (`skipped` counts every skipped test, not only runtime ones).
export const parseSummary = (stdout) => {
  const n = (key) => { const m = new RegExp(`^ℹ ${key} (\\d+)$`, 'm').exec(stdout ?? ''); return m ? Number(m[1]) : null; };
  return { tests: n('tests'), pass: n('pass'), fail: n('fail'), skipped: n('skipped') };
};
// Q-1259 Info follow-up: label a mutant outcome once, so a run whose structured reporter never wrote a report is reported as
// REPORT_MISSING instead of being lumped in with HOOK_OR_ENV_RED_ONLY. Never a kill.
export const classifyMutantResult = (r) => {
  if (r.killed) return 'KILLED';
  if (r.status === 0 || r.status == null) return 'SURVIVED';
  if (r.red.length > 0 && r.named.length === 0) return 'FILE_LEVEL_RED_ONLY';
  if (r.reportMissing === true) return 'REPORT_MISSING';
  if (r.named.length > 0 && !r.assertionFailure) return 'HOOK_OR_ENV_RED_ONLY';
  return 'SURVIVED';
};
export const controlLabel = (staticOnly, result) => {
  if (staticOnly) return 'static-only';
  const skipped = result?.skipped ?? parseSummary(result?.stdout ?? '').skipped ?? 0;
  return skipped > 0 ? `skipped tests: ${skipped}; not all tests ran` : 'runtime included';
};

export const MUTANTS = [
  { id: 'M1-remove-pinned-hash-check', file: `${ROLES}/n7-legacy-login-retire.sh`, why: 'the retire document no longer refuses a SQL whose hash differs from the pinned constant',
    apply: (t) => dropLine(t, '[ "$(sha256sum "$S/retire.sql"') },
  { id: 'M2-nologin-replaced-by-drop', file: `${ROLES}/n7-legacy-login-retire.sql`, why: 'the retire SQL drops the legacy role instead of NOLOGIN (re-pinned, so only the content assertions can catch it)',
    apply: (t) => once(t, 'ALTER ROLE platform NOLOGIN;', 'DROP ROLE platform;'), after: (tree) => repin(tree, 'n7_retire_sql_sha', 'n7-legacy-login-retire.sql') },
  { id: 'M3-drop-terminate-step', file: `${ROLES}/n7-legacy-login-retire.sh`, why: 'apply no longer ends the legacy sessions after NOLOGIN',
    apply: (t) => dropLine(t, '    "$DK" exec -i "$C" psql -U postgres -d postgres -X -q -A -t -F \'|\' -v ON_ERROR_STOP=1 < "$S/terminate.sql" 2>&1') },
  { id: 'M4-dry-run-commits', file: `${ROLES}/n7-legacy-login-retire.sh`, why: 'the dry run commits instead of rolling back',
    apply: (t) => once(t, '    run_txn "$S/retire.sql" rollback', '    run_txn "$S/retire.sql" commit') },
  { id: 'M5-invert-verifier-negative-login', file: `${ROLES}/n7-verify.sh`, why: 'the verifier treats a successful legacy login as the pass and the refusal as the failure',
    apply: (t) => once(once(t, '        28000) ok "legacy_$leg negative_login" "(SQLSTATE 28000 not permitted to log in)";;', '        28000) bad "legacy_$leg negative_login" "(SQLSTATE 28000 not permitted to log in)";;'),
      '        ok) bad "legacy_$leg negative_login" "(the legacy login AUTHENTICATED)";;', '        ok) ok "legacy_$leg negative_login" "(the legacy login AUTHENTICATED)";;') },
  { id: 'M6-evaluator-accepts-future-dated-record', file: 'scripts/separation/ah-c2-verify.mjs', why: 'the N7 evaluator no longer refuses a future-dated record',
    apply: (t) => once(t, "if (executed > now.getTime()) bad('N7_FUTURE_TIMESTAMP', 'N7 record timestamp is in the future');", '') },
  { id: 'M7-provider-check-exits-0-on-fail', file: `${ROLES}/providersplit-roles-check.sh`, why: 'the Provider check prints RESULT FAIL and exits 0 again',
    apply: (t) => once(t, 'else echo "RESULT FAIL"; exit 1; fi', 'else echo "RESULT FAIL"; exit 0; fi') },
  // R4 (Q-1019, the surviving mutant of the independent PR 1116 review): the runtime-session gate is made always-pass while its name
  // stays in the lib, so the static docs guard still passes and only a runtime test that removes a runtime session can kill it.
  { id: 'R4-runtime-connected-gate-always-passes', file: `${ROLES}/n7-legacy-login-lib.sh`, why: 'the retire gate service_runtime_connected_$db always reports connected (the static name check still passes; only a runtime test that removes a runtime session can catch it)',
    apply: (t) => once(t, 'if [ "${!sr}" -ge 1 ]; then gate "service_runtime_connected_$db" PASS', 'if true; then gate "service_runtime_connected_$db" PASS') },
  // ---- A11 (Q-1004 review fixes): one killing test per fix ----
  { id: 'M8-retire-requires-provider-jobs-session', file: `${ROLES}/n7-legacy-login-lib.sh`, why: 'H1 reverted: the retire gates require a kiorly_provider_jobs session that no service creates',
    apply: (t) => once(t, 'kiorly_provider_jobs:0 kiorly_marketplace:kiorly_marketplace', 'kiorly_provider_jobs:1 kiorly_marketplace:kiorly_marketplace') },
  { id: 'M9-container-gate-removed', file: `${ROLES}/n7-legacy-login-lib.sh`, why: 'H2: the retire gates no longer look at the database login of running containers',
    apply: (t) => once(t, 'c="$(ctr_legacy_count)"', 'c=0') },
  { id: 'M10-zero-window-gate-removed', file: `${ROLES}/n7-legacy-login-lib.sh`, why: 'H2: a legacy session in a window sample no longer counts',
    apply: (t) => once(t, 'if [ "$l" != 0 ]; then nz=$((nz + 1)); fi', 'if false; then nz=$((nz + 1)); fi') },
  { id: 'M11-verifier-container-check-passes-always', file: `${ROLES}/n7-verify.sh`, why: 'H2: --expect retired passes although a container still names a legacy login',
    apply: (t) => once(t, 'if [ "$cn" = 0 ]; then ok "containers no_legacy_login_named"', 'if true; then ok "containers no_legacy_login_named"') },
  { id: 'M12-provider-remove-env-no-nologin-guard', file: `${ROLES}/providersplit-switch2-remove-env.sh`, why: 'M2: the Provider rollback no longer refuses a NOLOGIN old login',
    apply: (t) => once(t, 'case "$cl" in t) ;; f) nl="$nl $lg";; *) unk="$unk $lg";; esac', 'case "$cl" in *) ;; esac'), tests: ['n7-rollback-guards.test.mjs'] },
  { id: 'M13-marketplace-remove-env-no-nologin-guard', file: `${ROLES}/marketplacesplit-switch-remove-env.sh`, why: 'M2: the Marketplace rollback no longer refuses a NOLOGIN old login',
    apply: (t) => once(t, 'case "$cl" in t) ;; f) nl="$nl $lg";; *) unk="$unk $lg";; esac', 'case "$cl" in *) ;; esac'), tests: ['n7-rollback-guards.test.mjs'] },
  { id: 'M14-restore-gated-on-independent-roles-again', file: `${ROLES}/n7-legacy-login-restore.sh`, why: 'M3 reverted: restore refuses when an independent role is broken',
    apply: (t) => once(t, '\nrestore_gates\n', '\ncommon_gates\n') },
  { id: 'M15-verifier-header-removed', file: `${ROLES}/n7-verify.sh`, why: 'M6: the output no longer records the script hash and the candidate head',
    apply: (t) => dropLine(t, 'echo "n7-verify script_sha256=') },
  { id: 'M16-hand-opened-session-counts', file: `${ROLES}/n7-legacy-login-lib.sh`, why: 'H1: a psql session opened by hand satisfies the runtime gate',
    apply: (t) => once(t, " and application_name <> 'psql'\"; }", '"; }') },
  { id: 'M17-service-must-be-seen-in-every-sample', file: `${ROLES}/n7-legacy-login-lib.sh`, why: 'L1 reverted: a pooled service that is not connected in every sample is a false refusal',
    apply: (t) => once(t, 'if [ "${!sr}" -ge 1 ]; then gate "service_runtime_connected_$db" PASS', 'if [ "${!sr}" -ge "$total" ]; then gate "service_runtime_connected_$db" PASS') },
  { id: 'M18-verifier-requires-provider-jobs-session', file: `${ROLES}/n7-verify.sh`, why: 'H1 reverted in the verifier: it requires a kiorly_provider_jobs session',
    apply: (t) => once(t, 'kiorly_provider_jobs:0 kiorly_marketplace:kiorly_marketplace', 'kiorly_provider_jobs:1 kiorly_marketplace:kiorly_marketplace') },];

const TEST_FILES = ['n7-legacy-login-docs.test.mjs', 'n7-legacy-login-runtime.test.mjs', 'n7-bypass-negatives.test.mjs', 'rolecheck-phase.test.mjs', 'n7-rollback-guards.test.mjs'];

function stage() {
  const tree = mkdtempSync(join(tmpdir(), 'n7-mutant-'));
  mkdirSync(join(tree, 'scripts'), { recursive: true });
  cpSync(join(ROOT, 'scripts/separation'), join(tree, 'scripts/separation'), { recursive: true });
  // Q-1210 rehearsal repair: main's n7-bypass-negatives test imports c14-direct-push-classifier -> ../ci/docs-only/allowlist.mjs and
  // ../ci/mailbox-secret-scan.mjs; copy scripts/ci into the staged tree so the unmutated control can pass (pre-existing main-side gap,
  // also fails on origin/main 66eaee6e9 with the same file-level red).
  mkdirSync(join(tree, 'scripts/ci'), { recursive: true });
  cpSync(join(ROOT, 'scripts/ci'), join(tree, 'scripts/ci'), { recursive: true });
  mkdirSync(join(tree, '_docs/separation'), { recursive: true });
  cpSync(join(ROOT, '_docs/separation/ah-c2-manifest.json'), join(tree, '_docs/separation/ah-c2-manifest.json'));
  mkdirSync(join(tree, ROLES), { recursive: true });
  cpSync(join(ROOT, ROLES), join(tree, ROLES), { recursive: true });
  return tree;
}

const testFiles = (staticOnly, tests = TEST_FILES) => tests.filter((t) => !(staticOnly && t.includes('runtime'))).map((t) => join('scripts/separation', t));
// Node sets NODE_TEST_CONTEXT for test-worker processes; a nested `node --test` that inherits it skips running files. Strip it so the
// runner and its tests behave the same whether they run standalone or from inside `node --test`.
export const childEnv = () => { const e = { ...process.env, N7_ROLES_DIR: '' }; delete e.NODE_TEST_CONTEXT; return e; };
const N7_REPORTER_FILE = '.n7-mutant-reporter.mjs';
const N7_REPORT_FILE = '.n7-mutant-report.ndjson';
// Q-1257 round 2: run the same tests with the spec reporter (for human-readable stdout) AND the structured reporter above, so killVerdict can use
// failureType/causeCode instead of text heuristics. The report file lives inside the throwaway staged tree.
const runTests = (tree, staticOnly, tests = TEST_FILES) => {
  const reporterPath = join(tree, N7_REPORTER_FILE);
  const reportPath = join(tree, N7_REPORT_FILE);
  writeFileSync(reporterPath, REPORTER_SOURCE);
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-reporter-destination=stdout', `--test-reporter=${reporterPath}`, `--test-reporter-destination=${reportPath}`, ...testFiles(staticOnly, tests)], { cwd: tree, encoding: 'utf8', timeout: 900000, env: childEnv() });
  const reportExists = existsSync(reportPath);
  const report = reportExists ? parseReporterReport(readFileSync(reportPath, 'utf8')) : [];
  return { ...r, report, reportMissing: !reportExists };
};

const CONTROL_CACHE = new Map();
/** Unmutated control: same staged tree and test files, no mutation. A mutant is only scored when this passes (exit 0, no red). */
export function controlRun(staticOnly = false) {
  const key = staticOnly ? 'static' : 'full';
  if (CONTROL_CACHE.has(key)) return CONTROL_CACHE.get(key);
  const tree = stage();
  try {
    const r = runTests(tree, staticOnly);
    const v = killVerdict(r);
    const res = { ok: r.status === 0 && v.red.length === 0, status: r.status, red: v.red, named: v.named, fileLevel: v.fileLevel, skipped: parseSummary(r.stdout).skipped ?? 0 };
    CONTROL_CACHE.set(key, res);
    return res;
  } finally { rmSync(tree, { recursive: true, force: true }); }
}

export function runMutant(m, { staticOnly = false } = {}) {
  const ctl = controlRun(staticOnly);
  if (!ctl.ok) return { killed: false, controlFailed: true, status: ctl.status, red: ctl.red, named: ctl.named, fileLevel: ctl.fileLevel, assertionFailure: false };
  const tree = stage();
  try {
    const f = join(tree, m.file);
    const before = readFileSync(f, 'utf8');
    const after = m.apply(before);
    if (after === before) throw new Error('mutation changed nothing');
    writeFileSync(f, after);
    if (m.after) m.after(tree);
    const r = runTests(tree, staticOnly, m.tests ?? TEST_FILES);
    const v = killVerdict(r);
    return { killed: v.killed, controlFailed: false, status: r.status, red: v.red, named: v.named, fileLevel: v.fileLevel, assertionFailure: v.assertionFailure, reportMissing: v.reportMissing === true };  } finally { rmSync(tree, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  if (a.includes('--list')) { for (const m of MUTANTS) console.log(`${m.id}: ${m.why}`); process.exit(0); }
  const oi = a.indexOf('--only');
  const only = oi >= 0 ? a[oi + 1] : null;
  const list = only ? MUTANTS.filter((m) => m.id === only || m.id.startsWith(`${only}-`)) : MUTANTS;
  if (list.length === 0) { console.error('unknown mutant'); process.exit(2); }
  const staticOnly = a.includes('--static-only');
  const ctl = controlRun(staticOnly);
  if (!ctl.ok) {
    console.error(`CONTROL_FAILED unmutated staged tree exit=${ctl.status} red_tests=${ctl.red.length} named_red=${ctl.named.length} file_level_red=${ctl.fileLevel.length}; no mutant is scored without a passing control`);
    for (const t of ctl.red.slice(0, 6)) console.error(`           control red${isFileLevelFailure(t) ? ' (file-level)' : ''}: ${t.slice(0, 150)}`);
    process.exit(2);
  }
  console.log(`CONTROL PASS unmutated staged tree exit=0 red_tests=0 (${controlLabel(staticOnly, ctl)})`);
  let survived = 0;
  for (const m of list) {
    const r = runMutant(m, { staticOnly });
    console.log(`${classifyMutantResult(r).padEnd(8)} ${m.id}  exit=${r.status}  named_red=${r.named.length}  red_tests=${r.red.length}  assertion_fail=${r.assertionFailure ? 1 : 0}`);
    for (const t of r.red.slice(0, 6)) console.log(`           red${isFileLevelFailure(t) ? ' (file-level, not counted)' : ''}: ${t.slice(0, 150)}`);
    if (!r.killed) survived += 1;
  }
  console.log(survived === 0 ? `RESULT ALL_KILLED (${list.length})` : `RESULT SURVIVED ${survived} of ${list.length}`);
  process.exit(survived === 0 ? 0 : 1);
}
