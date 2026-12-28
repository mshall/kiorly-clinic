#!/usr/bin/env node
// Q-522 independent mutation check of the Q-476 tests (PR 948 at 7f679c793, plus the R7 registration follow-up PR 952 at dd17a5222).
// Non-author check. Read-only with respect to the checkout: it copies scripts/separation and _docs/separation into a fresh
// temp directory, injects one mutant at a time into the copy, runs the named test files there, restores the copy byte-for-byte
// and deletes the scratch directory. No threshold, manifest field, test or source file is changed in the repository.
// FIXTURE_TESTED only (Node's node:test runner on synthetic fixtures); no network, no AWS, no database, nothing VERIFIED.
//
// Usage: node scripts/separation/ah-c2-q522-mutation-check.mjs [--out results.json] [--only M01,M04] [--json]
//        node scripts/separation/ah-c2-q522-mutation-check.mjs --self-check [--out self-check.json] [--json]
//        node scripts/separation/ah-c2-q522-mutation-check.mjs --help
// Exit: 0 every selected mutant was killed by a named test and restored; 1 baseline red, a surviving mutant, a missing
// expected named-test failure or a restoration mismatch; 2 bad input, harness setup error or an unresolvable script path.
// --only runs a subset: summary.ok covers only the selected mutants and summary.partial is true; callers requiring the
// full Q-522 scope must run without --only (summary.fullScope true, summary.allRequiredMutantsKilled true).
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const TOOL = 'ah-c2-q522-mutation-check/1';
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

// The Q-476 PR test files (new or modified in 948, plus the R7 manifest file from 952) and the two pre-existing files that
// exercise the modules the PR changed (evidence class module and the evidence validator dry-run harness).
export const TEST_FILES = Object.freeze([
  'scripts/separation/ah-c2-verify-class.test.mjs',
  'scripts/separation/ah-c2-verify-r7-unclassed-snapshot.test.mjs',
  'scripts/separation/ah-c2-q476-mailbox-n2-fixtures.test.mjs',
  'scripts/separation/ah-c2-registration-chain.test.mjs',
  'scripts/separation/ah-c2-reviews-from-mailbox.test.mjs',
  'scripts/separation/ah-c2-closure-run.test.mjs',
  'scripts/separation/ah-c2-verify.test.mjs',
  'scripts/separation/ah-c2-evidence-record.test.mjs',
  'scripts/separation/ah-c2-evidence-class.test.mjs',
  'scripts/separation/ah-c2-validator-dry-run.test.mjs',
]);

const V = 'scripts/separation/ah-c2-verify.mjs';
const R = 'scripts/separation/ah-c2-registration-chain.mjs';
const C = 'scripts/separation/ah-c2-closure-run.mjs';
const M = 'scripts/separation/ah-c2-reviews-from-mailbox.mjs';
const lines = (...xs) => xs.join('\n');

// At least the six required mutant classes from queue row Q-522 are covered by M01..M06; M07..M14 are extra probes of the
// same Q-476 invariants (each still has to make a named test fail).
export const MUTANTS = Object.freeze([
  {
    id: 'M01', requirement: 'required-1', category: 'unclassed TEST_SNAPSHOT accepted',
    summary: 'The rows 9/10 missing-class gate is removed and validateEvidenceClass runs only when evidenceClass is present, so an unclassed TEST_SNAPSHOT record (and an unclassed TEST record) on rows 9/10 is accepted.',
    edits: [{
      file: V,
      find: lines(
        "    if (CLASS_REQUIRED_ROWS.has(row.id) && !Object.hasOwn(ev, 'evidenceClass')) add('NOT_MET', 'EVIDENCE_CLASS_MISSING', `row ${row.id} evidence needs an evidenceClass (${Object.keys(EVIDENCE_CLASSES).join('|')}); a hand-written unclassed record is refused`);",
        '    else {',
        '      const classErrs = validateEvidenceClass(ev);',
        "      if (classErrs.length > 0) add('NOT_MET', 'EVIDENCE_CLASS_INVALID', classErrs.join('; '));",
        "      else if (Object.hasOwn(ev, 'evidenceClass') && !EVIDENCE_CLASSES[ev.evidenceClass].criterionEvidence) add('NOT_MET', 'EVIDENCE_CLASS_NOT_CRITERION', `evidenceClass ${ev.evidenceClass} is never criterion evidence`);",
        '    }',
      ),
      replace: lines(
        "    if (Object.hasOwn(ev, 'evidenceClass')) {",
        '      const classErrs = validateEvidenceClass(ev);',
        "      if (classErrs.length > 0) add('NOT_MET', 'EVIDENCE_CLASS_INVALID', classErrs.join('; '));",
        "      else if (!EVIDENCE_CLASSES[ev.evidenceClass].criterionEvidence) add('NOT_MET', 'EVIDENCE_CLASS_NOT_CRITERION', `evidenceClass ${ev.evidenceClass} is never criterion evidence`);",
        '    }',
      ),
    }],
    requiredNamedTest: /unclassed TEST_SNAPSHOT record is still refused|TEST_SNAPSHOT record with NO evidenceClass/,
  },
  {
    id: 'M02', requirement: 'required-2', category: 'class table drift between ah-c2-verify.mjs and ah-c2-evidence-record.mjs',
    summary: 'The verifier keeps its own drifted copy of the class table (LOCAL_VERIFIED is marked criterionEvidence) and a local validator wrapper, while the record tool imports the shared frozen module.',
    edits: [{
      file: V,
      find: "import { EVIDENCE_CLASSES, validateEvidenceClass } from './ah-c2-evidence-class.mjs';",
      replace: lines(
        "import { EVIDENCE_CLASSES as SHARED_CLASSES, validateEvidenceClass as sharedValidateEvidenceClass } from './ah-c2-evidence-class.mjs';",
        "const EVIDENCE_CLASSES = { ...SHARED_CLASSES, LOCAL_VERIFIED: { ...SHARED_CLASSES.LOCAL_VERIFIED, criterionEvidence: true } };",
        'const validateEvidenceClass = (ev) => sharedValidateEvidenceClass(ev);',
      ),
    }],
    requiredNamedTest: /the class table lives in one module that the record tool and the verifier share/,
  },
  {
    id: 'M03', requirement: 'required-3', category: 'ancestor rule inverted',
    summary: 'chainOk accepts a chain only when ancestor is not true (the H0-is-an-ancestor requirement is inverted).',
    edits: [{
      file: R,
      find: "  if (chain.ancestor !== true) return no('H0 is not an ancestor of the head');",
      replace: "  if (chain.ancestor === true) return no('H0 is not an ancestor of the head');",
    }],
    requiredNamedTest: /verifier accepts a registration-only clinic descendant with a valid chain/,
  },
  {
    id: 'M04', requirement: 'required-4', category: 'moved head accepted',
    summary: 'A moved remote head without a registration chain (or for a repo other than clinic) is accepted because the refusal fallback returns ok: true instead of ok: false.',
    edits: [{
      file: V,
      find: lines(
        '          ? clinicDescendantAccepted({ chain: ctx.registrationChain, candidateSha: want, remoteHead: ctx.remoteHeads[repo], manifest: ctx.manifest })',
        "          : { ok: false, message: '' };",
      ),
      replace: lines(
        '          ? clinicDescendantAccepted({ chain: ctx.registrationChain, candidateSha: want, remoteHead: ctx.remoteHeads[repo], manifest: ctx.manifest })',
        "          : { ok: true, message: '' };",
      ),
    }],
    requiredNamedTest: /verifier baseline: a moved clinic head without a chain is MOVED_REMOTE/,
  },
  {
    id: 'M05', requirement: 'required-5', category: 'mailbox N2 rule loosened to M/D only',
    summary: 'Both N2 mailboxes checks (offline chainOk and closure-run recorder) flag only M and D, so renames (R), copies (C) and type changes (T) of existing mailbox records pass.',
    edits: [
      {
        file: R,
        find: "  const mutated = ce.filter((e) => e.path.startsWith(MAILBOX_PREFIX) && e.status !== 'A').map((e) => e.path);",
        replace: "  const mutated = ce.filter((e) => e.path.startsWith(MAILBOX_PREFIX) && ['M', 'D'].includes(e.status)).map((e) => e.path);",
      },
      {
        file: C,
        find: "  for (let i = 0; i + 1 < parts.length; i += 2) if (parts[i] !== 'A') mutated.push(parts[i + 1]);",
        replace: "  for (let i = 0; i + 1 < parts.length; i += 2) if (['M', 'D'].includes(parts[i])) mutated.push(parts[i + 1]);",
      },
    ],
    requiredNamedTest: /N2 \(1\): an R entry \(three NUL fields\)|N2 \(2\): a type change|doctored chain that relabels M as A/,
  },
  {
    id: 'M06', requirement: 'required-6', category: '--source label trusted without origin/main',
    summary: 'The closure-run recorder trusts the --source origin/main label and skips git merge-base --is-ancestor <T> origin/main, so a pinned T outside origin/main is recorded as a valid trusted run.',
    edits: [{
      file: C,
      find: lines(
        "    const anc = git(['merge-base', '--is-ancestor', ref, 'origin/main']);",
        "    if (anc.status !== 0) return bad('R1_REF_NOT_ANCESTOR', `\${ref} is not an ancestor of origin/main (or git failed); a review record labelled origin/main must be read at a commit on origin/main`);",
      ),
      replace: '    // Q-522 M06: trust the --source origin/main label; the origin/main containment check is removed.',
    }],
    requiredNamedTest: /ref not an ancestor of origin\/main: INVALID with R1_REF_NOT_ANCESTOR/,
  },
  {
    id: 'M07', requirement: 'extra', category: 'ancestor rule inverted in git half',
    summary: 'buildChain asks git merge-base --is-ancestor with the two shas swapped (head H0 instead of H0 head), so a real docs-only descendant is reported as a non-ancestor.',
    edits: [{
      file: R,
      find: "  const ancestor = git(repoDir, ['merge-base', '--is-ancestor', h0, head], { allowFail: true }) !== null;",
      replace: "  const ancestor = git(repoDir, ['merge-base', '--is-ancestor', head, h0], { allowFail: true }) !== null;",
    }],
    requiredNamedTest: /docs-only descendant that only registers shas and evidence: chain ok/,
  },
  {
    id: 'M08', requirement: 'extra', category: 'changed threshold ignored by the skeleton hash',
    summary: 'manifestSkeleton also deletes rows[*].threshold before canonical hashing, so a descendant that changes a threshold is no longer refused by the skeleton equality check.',
    edits: [{
      file: R,
      find: '  if (Array.isArray(m.rows)) for (const row of m.rows) if (isObj(row)) delete row.evidence;',
      replace: '  if (Array.isArray(m.rows)) for (const row of m.rows) if (isObj(row)) { delete row.evidence; delete row.threshold; }',
    }],
    requiredNamedTest: /skeleton hash changes with a threshold, kind, environment|descendant with a changed threshold stays refused/,
  },
  {
    id: 'M09', requirement: 'extra', category: 'STALE_HEAD loosened to accept evidence bound to the live remote head',
    summary: 'The evidence-vs-candidate sha check is skipped when the evidence sha equals the supplied remote head, so descendant-bound evidence passes even with a chain.',
    edits: [{
      file: V,
      find: "      else if (/*mut:staleHead:begin*/ have !== want /*mut:staleHead:end*/) add('STALE', 'STALE_HEAD', `evidence sha for ${repo} differs from the candidate`);",
      replace: "      else if (/*mut:staleHead:begin*/ have !== want && !(ctx.remoteHeads && have === ctx.remoteHeads[repo]) /*mut:staleHead:end*/) add('STALE', 'STALE_HEAD', `evidence sha for ${repo} differs from the candidate`);",
    }],
    requiredNamedTest: /STALE_HEAD stays strict/,
  },
  {
    id: 'M10', requirement: 'extra', category: 'N4 registration-chain check skipped for T != H0',
    summary: 'The closure-run recorder skips the registration-chain check when T differs from H0, so a T that fails R1 point 2(b)-(d) is not refused there.',
    edits: [{
      file: C,
      find: '  if (ref !== h0) {',
      replace: '  if (false && ref !== h0) {',
    }],
    requiredNamedTest: /N4: T != H0 must pass the registration-chain check/,
  },
  {
    id: 'M11', requirement: 'extra', category: 'untrusted --source label accepted',
    summary: 'The closure-run recorder no longer refuses a source label other than origin/main; any label is returned as a valid trusted run.',
    edits: [{
      file: C,
      find: "  if (source !== 'origin/main') return bad('R1_SOURCE_UNTRUSTED', `source \${JSON.stringify(source)} is not origin/main; the run is recorded as NOT trusted`);",
      replace: '  // Q-522 M11: any --source label is accepted as trusted.',
    }],
    requiredNamedTest: /a source label other than origin\/main is recorded as NOT trusted/,
  },
  {
    id: 'M12', requirement: 'extra', category: 'R1 verifier input-path set ignored',
    summary: 'chainOk ignores inputPathHits, so a docs-only descendant that changes a verifier input (tools file, declared file, named evidence input) is accepted.',
    edits: [{
      file: R,
      find: '  const hits = inputPathHits(a, is);',
      replace: '  const hits = []; // Q-522 M12: verifier input-path set ignored',
    }],
    requiredNamedTest: /R1 input set: a tools script edit refuses with R1_INPUT_PATH_CHANGED/,
  },
  {
    id: 'M13', requirement: 'extra', category: 'collector --source default becomes origin/main',
    summary: 'ah-c2-reviews-from-mailbox.mjs labels a --ref read origin/main when --source is omitted (the default no longer equals the ref).',
    edits: [{
      file: M,
      find: "source = arg('--source') ?? ref;",
      replace: "source = arg('--source') ?? 'origin/main';",
    }],
    requiredNamedTest: /CLI --ref <sha> without --source keeps the ref as the label/,
  },
  {
    id: 'M14', requirement: 'extra', category: 'collector --source option ignored',
    summary: 'ah-c2-reviews-from-mailbox.mjs ignores --source and always labels records with the ref, so --ref <sha> --source origin/main is not labelled origin/main.',
    edits: [{
      file: M,
      find: "source = arg('--source') ?? ref;",
      replace: 'source = ref;',
    }],
    requiredNamedTest: /CLI --ref <sha> --source origin\/main labels records origin\/main/,
  },
]);

function parseTap(stdout) {
  const pass = [];
  const fail = [];
  let summary = { tests: null, pass: null, fail: null, duration_ms: null };
  for (const line of String(stdout).split('\n')) {
    const m = line.match(/^(ok|not ok) (\d+) - (.+)$/);
    if (m) { (m[1] === 'ok' ? pass : fail).push(m[3].trim()); continue; }
    const s = line.match(/^# (tests|pass|fail|duration_ms) (.+)$/);
    if (s) summary[s[1]] = s[1] === 'duration_ms' ? Number(s[2]) : Number(s[2]);
  }
  return { pass, fail, summary };
}

function runSuite(scratch) {
  const started = Date.now();
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...TEST_FILES], {
    cwd: scratch, encoding: 'utf8', timeout: 600_000, maxBuffer: 128 * 1024 * 1024,
  });
  const parsed = parseTap(r.stdout);
  return {
    status: r.status, wallMs: Date.now() - started,
    tests: parsed.summary.tests, pass: parsed.summary.pass ?? parsed.pass.length, fail: parsed.summary.fail ?? parsed.fail.length,
    passNames: parsed.pass, failedTests: parsed.fail,
    stderrTail: r.stderr ? String(r.stderr).split('\n').slice(-8).join('\n') : '',
  };
}

function git(repo, args) {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  return r.status === 0 ? String(r.stdout).trim() : null;
}

export function runCheck({ only = null, log = () => {} } = {}) {
  if (!existsSync(join(ROOT, 'scripts', 'separation', 'ah-c2-verify.mjs')) || !existsSync(join(ROOT, '_docs', 'separation', 'ah-c2-manifest.json'))) {
    throw new Error(`cannot find the Q-476 sources under ${ROOT}`);
  }
  const selected = only ? MUTANTS.filter((m) => only.includes(m.id)) : MUTANTS;
  if (selected.length === 0) throw new Error('no mutant selected');
  const editedFiles = [...new Set(selected.flatMap((m) => m.edits.map((e) => e.file)))].sort();
  const rootBefore = Object.fromEntries(editedFiles.map((f) => [f, sha256(readFileSync(join(ROOT, f)))]));
  const rootManifestBefore = sha256(readFileSync(join(ROOT, '_docs', 'separation', 'ah-c2-manifest.json')));

  const scratch = mkdtempSync(join(tmpdir(), 'q522-mutation-'));
  try {
    cpSync(join(ROOT, 'scripts', 'separation'), join(scratch, 'scripts', 'separation'), { recursive: true });
    cpSync(join(ROOT, '_docs', 'separation'), join(scratch, '_docs', 'separation'), { recursive: true });
    const manifestSha256 = sha256(readFileSync(join(scratch, '_docs', 'separation', 'ah-c2-manifest.json')));
    const scratchBefore = Object.fromEntries(TEST_FILES.concat(editedFiles).filter((f) => existsSync(join(scratch, f))).map((f) => [f, sha256(readFileSync(join(scratch, f)))]));

    log(`baseline: ${TEST_FILES.length} test files`);
    const baseline = runSuite(scratch);
    log(`baseline: tests=${baseline.tests} pass=${baseline.pass} fail=${baseline.fail} (${baseline.wallMs} ms)`);
    const results = [];
    let setupError = null;
    let baselineFailure = null;
    if (baseline.fail !== 0 || baseline.status !== 0) {
      baselineFailure = `baseline is not green (status ${baseline.status}, failed ${baseline.fail}): ${baseline.failedTests.slice(0, 5).join(' | ')}`;
    } else {
      for (const m of selected) {
        const originals = new Map();
        let applied = false;
        try {
          for (const e of m.edits) {
            const p = join(scratch, e.file);
            if (!originals.has(p)) originals.set(p, readFileSync(p, 'utf8'));
            const cur = readFileSync(p, 'utf8');
            const count = cur.split(e.find).length - 1;
            if (count !== 1) throw new Error(`${m.id}: target text must occur exactly once in ${e.file}, found ${count}`);
            writeFileSync(p, cur.replace(e.find, () => e.replace));
          }
          applied = true;
          log(`${m.id} (${m.category}) ...`);
          const r = runSuite(scratch);
          const restored = [];
          for (const [p, text] of originals) {
            writeFileSync(p, text);
            restored.push({ file: p.slice(scratch.length + 1), restored: sha256(readFileSync(p, 'utf8')) === sha256(text) });
          }
          const allRestored = restored.every((x) => x.restored);
          const namedHit = r.failedTests.filter((t) => m.requiredNamedTest.test(t));
          const killed = r.fail > 0 && r.status !== 0;
          const rec = {
            id: m.id, requirement: m.requirement, category: m.category, summary: m.summary,
            edits: m.edits.map((e) => ({ file: e.file, beforeBytes: Buffer.byteLength(e.find), afterBytes: Buffer.byteLength(e.replace), beforeSha256: sha256(e.find), afterSha256: sha256(e.replace) })),
            killed, expectedNamedTestFailed: namedHit.length > 0, requiredNamedTest: String(m.requiredNamedTest),
            namedTests: namedHit, failedTests: r.failedTests, failCount: r.fail, passCount: r.pass, tests: r.tests,
            status: r.status, wallMs: r.wallMs, scratchRestoredByteIdentical: allRestored,
          };
          results.push(rec);
          log(`${m.id} ${killed && namedHit.length > 0 ? 'KILLED' : 'NOT-KILLED'} fail=${r.fail}/${r.tests} namedHit=${namedHit.length}${namedHit.length ? ` (${namedHit[0]})` : ''}`);
        } catch (e) {
          setupError = setupError ?? `${m.id}: ${e.message}`;
          for (const [p, text] of originals) writeFileSync(p, text);
          results.push({ id: m.id, requirement: m.requirement, category: m.category, summary: m.summary, error: e.message, killed: false, expectedNamedTestFailed: false, failedTests: [] });
        } finally {
          void applied;
        }
      }
    }
    // Whole-scratch restoration check: every copied file that existed before is byte-identical again.
    const scratchAfter = Object.fromEntries(Object.keys(scratchBefore).map((f) => [f, existsSync(join(scratch, f)) ? sha256(readFileSync(join(scratch, f))) : null]));
    const allScratchRestored = Object.keys(scratchBefore).every((f) => scratchAfter[f] === scratchBefore[f]);
    const manifestAfter = existsSync(join(scratch, '_docs', 'separation', 'ah-c2-manifest.json')) ? sha256(readFileSync(join(scratch, '_docs', 'separation', 'ah-c2-manifest.json'))) : null;
    const rootAfter = Object.fromEntries(editedFiles.map((f) => [f, sha256(readFileSync(join(ROOT, f)))]));
    const rootManifestAfter = sha256(readFileSync(join(ROOT, '_docs', 'separation', 'ah-c2-manifest.json')));
    const allKilled = results.length === selected.length && results.every((r) => r.killed && r.expectedNamedTestFailed);
    const requiredMutants = MUTANTS.filter((m) => m.requirement.startsWith('required'));
    const allRequiredSelected = requiredMutants.every((m) => selected.some((s) => s.id === m.id));
    const evidence = {
      tool: TOOL, generatedAtUtc: new Date().toISOString(), node: process.version,
      repo: 'mshall/kiorly-clinic', root: ROOT,
      base: {
        head: git(ROOT, ['rev-parse', 'HEAD']), branch: git(ROOT, ['branch', '--show-current']),
        q476Merge: '7f679c79311bed659419f65ebb47d8c6b92f9b09', r7FollowUp: 'dd17a522248edcd5d76b7aa5b01276882ad98152',
      },
      scope: { testFiles: TEST_FILES, manifestSha256, editedFiles: editedFiles.map((f) => ({ file: f, sha256: rootBefore[f] })) },
      baseline: { status: baseline.status, tests: baseline.tests, pass: baseline.pass, fail: baseline.fail, wallMs: baseline.wallMs, failedTests: baseline.failedTests },
      mutants: results,
      summary: {
        requested: selected.length, run: results.length, killed: results.filter((r) => r.killed).length,
        expectedNamedTestFailed: results.filter((r) => r.expectedNamedTestFailed).length,
        survived: results.filter((r) => !r.killed).map((r) => r.id),
        partial: selected.length !== MUTANTS.length, fullScope: selected.length === MUTANTS.length, allRequiredSelected,
        allScratchRestored, manifestUnchangedInScratch: manifestSha256 === manifestAfter,
        rootFilesUnchanged: editedFiles.every((f) => rootBefore[f] === rootAfter[f]) && rootManifestBefore === rootManifestAfter,
        allRequiredMutantsKilled: allRequiredSelected && requiredMutants.every((m) => results.some((r) => r.id === m.id && r.killed && r.expectedNamedTestFailed)),
        ok: setupError === null && baselineFailure === null && allScratchRestored && manifestSha256 === manifestAfter && allKilled && editedFiles.every((f) => rootBefore[f] === rootAfter[f]) && rootManifestBefore === rootManifestAfter,
      },
      setupError,
      baselineFailure,
    };
    return evidence;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const USAGE = 'usage: node scripts/separation/ah-c2-q522-mutation-check.mjs [--out results.json] [--only M01,M04] [--json] [--self-check] [--help]';

// Strict argument parser: a flag value that is missing, empty or flag-like, an unknown flag or an unknown mutant id is
// a usage refusal (exit 2); nothing is run and no --out file is written.
export function parseArgs(argv) {
  const out = { only: null, out: null, json: false, selfCheck: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') { out.json = true; continue; }
    if (a === '--self-check') { out.selfCheck = true; continue; }
    if (a === '--help' || a === '-h') { out.help = true; continue; }
    if (a === '--out' || a === '--only') {
      const v = argv[i + 1];
      if (v === undefined || v === '' || v.startsWith('--')) return { ok: false, message: `missing value for ${a}` };
      i += 1;
      if (a === '--out') out.out = v;
      else out.only = v.split(',').map((s) => s.trim()).filter(Boolean);
      continue;
    }
    return { ok: false, message: `unknown argument: ${a}` };
  }
  if (out.only !== null) {
    if (out.only.length === 0) return { ok: false, message: '--only needs at least one mutant id' };
    const unknown = out.only.filter((id) => !MUTANTS.some((m) => m.id === id));
    if (unknown.length) return { ok: false, message: `unknown mutant id(s): ${unknown.join(', ')}` };
  }
  return { ok: true, ...out };
}

// Fast prerequisite check (no tests run): every test file exists and every mutant's `find` text occurs exactly once.
export function selfCheck() {
  const failures = [];
  let editTargets = 0;
  for (const f of TEST_FILES) if (!existsSync(join(ROOT, f))) failures.push(`missing test file: ${f}`);
  for (const m of MUTANTS) for (const e of m.edits) {
    editTargets += 1;
    const p = join(ROOT, e.file);
    if (!existsSync(p)) { failures.push(`${m.id}: missing mutated file ${e.file}`); continue; }
    const count = readFileSync(p, 'utf8').split(e.find).length - 1;
    if (count !== 1) failures.push(`${m.id}: target text must occur exactly once in ${e.file}, found ${count}`);
  }
  const manifest = join(ROOT, '_docs', 'separation', 'ah-c2-manifest.json');
  if (!existsSync(manifest)) failures.push('missing _docs/separation/ah-c2-manifest.json');
  return { ok: failures.length === 0, mutants: MUTANTS.length, editTargets, testFiles: TEST_FILES.length, failures, manifestSha256: existsSync(manifest) ? sha256(readFileSync(manifest)) : null };
}

// Exit code mapping: a recorded setupError (bad harness setup / mutant target mismatch) is 2; everything else that is
// not ok (baseline red, surviving mutant, missing expected named-test failure, restoration mismatch) is 1.
export function exitCodeFor(evidence) {
  if (evidence?.setupError) return 2;
  return evidence?.summary?.ok ? 0 : 1;
}

function writeOut(pathArg, payload) {
  const outPath = resolve(pathArg);
  if (!existsSync(dirname(outPath))) { console.error(`cannot write --out ${pathArg}: directory does not exist`); return false; }
  try { writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n'); } catch (e) { console.error(`cannot write --out ${pathArg}: ${e.message}`); return false; }
  return true;
}

export function main(argv = process.argv.slice(2)) {
  const parsed = parseArgs(argv);
  if (!parsed.ok) { console.error(`usage error: ${parsed.message}`); console.error(USAGE); return 2; }
  if (parsed.help) { console.log(USAGE); return 0; }
  if (parsed.selfCheck) {
    const r = selfCheck();
    const payload = { tool: TOOL, mode: 'self-check', ...r };
    if (parsed.out && !writeOut(parsed.out, payload)) return 2;
    if (!r.ok) { for (const f of r.failures) console.error(`self-check FAILED: ${f}`); return 2; }
    if (parsed.json) process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    else console.log(`self-check OK: ${r.mutants} mutants, ${r.editTargets} edit targets unique, ${r.testFiles} test files present`);
    return 0;
  }
  if (parsed.out) {
    const outPath = resolve(parsed.out);
    if (!existsSync(dirname(outPath))) { console.error(`cannot write --out ${parsed.out}: directory does not exist`); return 2; }
    try { if (existsSync(outPath) && !statSync(outPath).isFile()) { console.error(`cannot write --out ${parsed.out}: not a regular file`); return 2; } } catch { console.error(`cannot write --out ${parsed.out}: path is not usable`); return 2; }
  }
  let evidence;
  try {
    evidence = runCheck({ only: parsed.only, log: (s) => console.error(`[q522] ${s}`) });
  } catch (e) {
    console.error(`q522 mutation check failed to set up: ${e.message}`);
    return 2;
  }
  if (parsed.out && !writeOut(parsed.out, evidence)) return 2;
  if (parsed.json) process.stdout.write(JSON.stringify(evidence, null, 2) + '\n');
  else {
    console.log(`${evidence.tool}: baseline ${evidence.baseline.pass}/${evidence.baseline.tests} pass; ${evidence.summary.killed}/${evidence.summary.requested} mutants killed; expected named test failed for ${evidence.summary.expectedNamedTestFailed}/${evidence.summary.requested}; restored=${evidence.summary.allScratchRestored}; manifest unchanged=${evidence.summary.manifestUnchangedInScratch}; root files unchanged=${evidence.summary.rootFilesUnchanged}; partial=${evidence.summary.partial}`);
    for (const r of evidence.mutants) console.log(`  ${r.id} ${r.killed && r.expectedNamedTestFailed ? 'KILLED' : 'SURVIVED/UNEXPECTED'} [${r.category}] fail=${r.failCount ?? '?'} named: ${(r.namedTests ?? []).slice(0, 2).join(' | ') || '(none)'}`);
    if (evidence.setupError) console.log(`  setupError: ${evidence.setupError}`);
    if (evidence.baselineFailure) console.log(`  baselineFailure: ${evidence.baselineFailure}`);
  }
  return exitCodeFor(evidence);
}

// Realpaths on both sides: Node resolves symlinks in import.meta.url but not in process.argv[1] (macOS /tmp, symlinked checkouts).
// A path that cannot be resolved is exit 2, never a skipped run with exit 0.
function isEntrypoint() {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return null; }
}
const entry = isEntrypoint();
if (entry === null) { process.stderr.write('refused: the invoked script path cannot be resolved; the mutation check did not run\n'); process.exitCode = 2; }
else if (entry) process.exitCode = main(process.argv.slice(2));
