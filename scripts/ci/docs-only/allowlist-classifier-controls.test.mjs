// V22.2 WS-E step 1 (design: _docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md sections 5.1 and 7).
// Negative controls for the REAL `final` step of .github/workflows/ci-test.yml. The step's bash is extracted from the workflow and run
// against throw-away git repositories, so the test exercises the code that decides `code=true|false` in CI, not a re-implementation.
// The pinned external `changes` action is emulated by its documented behaviour (default `git diff --name-only`, which reports only the
// NEW path of a rename, then the allowlist regex); that is exactly the behaviour that made the rename disguise possible.
// File name starts with `allowlist` so the code-reference scan in allowlist.test.mjs skips it (it only holds fixture strings).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCS_ONLY_REGEX } from './allowlist.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const workflow = readFileSync(join(root, '.github/workflows/ci-test.yml'), 'utf8');

/** Extract the `- id: final` step: its env map and its `run: |` script (text between the step header and the next step or job). */
function finalStep() {
  const lines = workflow.split('\n');
  const start = lines.findIndex((l) => /^\s*- id: final\s*$/.test(l));
  assert.ok(start >= 0, 'step `final` not found in ci-test.yml');
  const indent = lines[start].match(/^\s*/)[0].length;
  const body = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() !== '' && l.match(/^\s*/)[0].length <= indent) break;
    body.push(l);
  }
  const runAt = body.findIndex((l) => /^\s*run:\s*\|\s*$/.test(l));
  assert.ok(runAt >= 0, 'run: | not found in step `final`');
  const runIndent = body[runAt].match(/^\s*/)[0].length;
  const script = body.slice(runAt + 1).map((l) => l.slice(runIndent + 2)).join('\n');
  const env = {};
  for (const l of body.slice(0, runAt)) {
    const m = l.match(/^\s+([A-Z_]+):\s*(.*)$/);
    if (!m) continue;
    const v = m[2].trim();
    if (v.includes('${{')) continue; // supplied by the test (DETECTED, PR_BASE)
    env[m[1]] = v.replace(/^'(.*)'$/, '$1');
  }
  return { script: script.replaceAll('${{ github.event_name }}', 'pull_request'), env };
}

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
const put = (dir, p, c = '') => { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), c); };
const BODY = (n) => Array.from({ length: 30 }, (_, i) => `line ${n} ${i} with enough content for rename similarity`).join('\n') + '\n';

/**
 * @param {string[]} baseFiles tracked on the base commit (all with distinct BODY content unless a [path, content] pair)
 * @param {(dir: string) => void} change mutation applied for the head commit (git mv / add / rm ...)
 * @param {{ detected?: 'auto' | 'true' | 'false', base?: string, env?: Record<string,string>, mutate?: (script: string) => string }} [o]
 */
function runChain(baseFiles, change, o = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'docsci-'));
  try {
    git(dir, 'init', '-q', '-b', 'main');
    baseFiles.forEach((f, i) => (Array.isArray(f) ? put(dir, f[0], f[1]) : put(dir, f, BODY(i))));
    if (baseFiles.length === 0) put(dir, 'README.keep', 'x');
    git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'base');
    const base = git(dir, 'rev-parse', 'HEAD').trim();
    change(dir);
    git(dir, 'add', '-A'); git(dir, 'commit', '-q', '--allow-empty', '-m', 'head');
    // Emulated external action: default diff (renames collapsed to the new path) + docs regex.
    const files = git(dir, 'diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean);
    const re = new RegExp(DOCS_ONLY_REGEX);
    const auto = files.length > 0 && files.every((f) => re.test(f)) ? 'false' : 'true';
    const detected = !o.detected || o.detected === 'auto' ? auto : o.detected;
    const step = finalStep();
    const script = o.mutate ? o.mutate(step.script) : step.script;
    const env = { ...step.env, ...(o.env ?? {}) };
    const out = join(dir, '.gh-output');
    writeFileSync(out, '');
    // The script file lives outside the repo so it cannot show up in the diff.
    const sh = join(tmpdir(), `docsci-final-${process.pid}-${Math.random().toString(36).slice(2)}.sh`);
    writeFileSync(sh, script);
    const r = spawnSync('bash', [sh], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...env, DETECTED: detected, PR_BASE: o.base ?? base, GITHUB_OUTPUT: out } });
    rmSync(sh, { force: true });
    const m = readFileSync(out, 'utf8').match(/^code=(.*)$/m);
    return { code: m?.[1], detected, files, stdout: r.stdout, status: r.status };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const add = (...ps) => (d) => ps.forEach((p) => put(d, p, `added ${p}\n`));

// ---- positive controls: the fast path still works (the allowlist is not accidentally empty) ----
test('P1 positive: a mailbox file, a runbook and a doc-to-doc rename stay docs-only (code=false)', () => {
  assert.equal(runChain([], add('_docs/agent-mailbox/20261226T0000Z-x-to-all-FYI.md', '_docs/runbooks/R.md')).code, 'false');
  const r = runChain([['_docs/runbooks/OLD.md', BODY(1)]], (d) => { mkdirSync(join(d, '_docs/agent-knowledge'), { recursive: true }); git(d, 'mv', '_docs/runbooks/OLD.md', '_docs/agent-knowledge/NEW.md'); });
  assert.equal(r.code, 'false', r.stdout);
});

// ---- N1 unknown path, N14 look-alikes ----
test('N1 unknown _docs folders take the full path', () => {
  for (const p of ['_docs/other-new-folder/a.md', '_docs/brand-new/a.md', 'newtop/a.md']) assert.equal(runChain([], add(p)).code, 'true', p);
});
test('N14 path look-alikes take the full path', () => {
  for (const p of ['_docs/separation-evil/a.md', '_docs/Separation/a.md', 'x/_docs/agent-knowledge/a.md', '_docs/agent-knowledge/a.md.bak', '_docs/agent-knowledge/sub/a.json', '_docs/agent-mailbox-evil/a.md', '_docs/LLM_HANDOFF.md.bak']) {
    assert.equal(runChain([], add(p)).code, 'true', p);
  }
});

// ---- N2 workflow / action / CODEOWNERS, N3 classifier and aggregates ----
test('N2 any workflow, action or CODEOWNERS change takes the full path (also when the detector wrongly said docs)', () => {
  for (const p of ['.github/workflows/ci-test.yml', '.github/workflows/new.yml', '.github/CODEOWNERS', '.github/actions/x/action.yml']) {
    assert.equal(runChain([], add(p)).code, 'true', p);
    assert.equal(runChain([], add(p), { detected: 'false' }).code, 'true', `${p} with detector=false`);
  }
});
test('N3 classifier and aggregate script changes take the full path (also when the detector wrongly said docs)', () => {
  for (const p of ['scripts/ci/docs-only/allowlist.mjs', 'scripts/ci/ci-required-aggregate.mjs', 'scripts/ci/ci-test-aggregate.mjs', 'scripts/ci/exact-head-gate.mjs']) {
    assert.equal(runChain([], add(p), { detected: 'false' }).code, 'true', p);
  }
});

// ---- N10 mixed, N12 delete / mode change, N13 empty / failure ----
test('N10 one code file taints a PR that also has allowlisted markdown', () => {
  assert.equal(runChain([], add('_docs/agent-knowledge/a.md', 'apps/api/src/x.ts')).code, 'true');
});
test('N12 deleting or changing the mode of a code file next to an inert md takes the full path', () => {
  const del = runChain(['apps/api/src/x.test.ts'], (d) => { git(d, 'rm', '-q', 'apps/api/src/x.test.ts'); put(d, '_docs/agent-knowledge/a.md', 'a\n'); });
  assert.equal(del.code, 'true', 'delete');
  const mode = runChain(['scripts/run.sh'], (d) => { chmodSync(join(d, 'scripts/run.sh'), 0o755); put(d, '_docs/agent-knowledge/a.md', 'a\n'); });
  assert.equal(mode.code, 'true', 'mode change');
});
test('N13 empty diff and an unreadable diff are code (fail-safe), even when the detector said docs', () => {
  assert.equal(runChain([], () => {}, { detected: 'false' }).code, 'true', 'empty');
  assert.equal(runChain([], add('_docs/agent-knowledge/a.md'), { detected: 'false', base: '0000000000000000000000000000000000000000' }).code, 'true', 'bad base');
});
test('final never downgrades: detector=true stays code=true', () => {
  assert.equal(runChain([], add('_docs/agent-knowledge/a.md'), { detected: 'true' }).code, 'true');
});

// ---- N11 rename disguise (defect 5.1): RED against the pre-fix `final`, GREEN after ----
test('N11 a code or test file renamed INTO an allowlisted markdown path is NOT docs-only', () => {
  const r = runChain([['apps/api/src/x.test.ts', BODY(7)]], (d) => { mkdirSync(join(d, '_docs/agent-knowledge'), { recursive: true }); git(d, 'mv', 'apps/api/src/x.test.ts', '_docs/agent-knowledge/x.md'); });
  assert.equal(r.detected, 'false', 'precondition: the emulated detector (default diff) is fooled by the rename');
  assert.deepEqual(r.files, ['_docs/agent-knowledge/x.md'], 'precondition: default diff hides the old path');
  assert.equal(r.code, 'true', `rename disguise: ${r.stdout}`);
});
test('N11b a CI script or workflow renamed into an allowlisted path is NOT docs-only', () => {
  for (const old of ['scripts/ci/docs-only/allowlist.mjs', '.github/workflows/ci-test.yml', '.github/CODEOWNERS']) {
    const r = runChain([[old, BODY(3)]], (d) => { mkdirSync(join(d, '_docs/runbooks'), { recursive: true }); git(d, 'mv', old, '_docs/runbooks/disguise.md'); });
    assert.equal(r.code, 'true', `${old}: ${r.stdout}`);
  }
});
test('N11c a rename of a code file into the allowlisted mailbox folder is NOT docs-only', () => {
  const r = runChain([['packages/shared/src/y.ts', BODY(9)]], (d) => { mkdirSync(join(d, '_docs/agent-mailbox'), { recursive: true }); git(d, 'mv', 'packages/shared/src/y.ts', '_docs/agent-mailbox/y.md'); });
  assert.equal(r.code, 'true', r.stdout);
});

// ---- the final step carries the same regex as the script and the action input (no drift) ----
test('the `final` step regex copy equals DOCS_ONLY_REGEX', () => {
  assert.equal(finalStep().env.DOCS_REGEX, DOCS_ONLY_REGEX);
});

// ---- review W872 F1: a changed-file list above the 64 KB pipe buffer must not defeat the guard (SIGPIPE under `set -o pipefail`) ----
test('F1 large list: a rename disguise hidden among ~4000 docs files is still code (no SIGPIPE fail-open)', () => {
  const longName = (i) => `_docs/agent-mailbox/${'x'.repeat(60)}-${String(i).padStart(5, '0')}.md`;
  // `Docs/` sorts BEFORE `_docs/`, so the offending old path is the FIRST line and a `grep -q` pipe would exit early while the writer still has data.
  const r = runChain([['Docs/old-test.ts', BODY(5)]], (d) => {
    for (let i = 0; i < 4000; i++) put(d, longName(i), 'a\n');
    mkdirSync(join(d, '_docs/agent-knowledge'), { recursive: true });
    git(d, 'mv', 'Docs/old-test.ts', '_docs/agent-knowledge/x.md');
  });
  assert.ok(r.files.join('\n').length > 256 * 1024, 'precondition: list is far above the 64 KB pipe buffer');
  assert.equal(r.detected, 'false', 'precondition: emulated detector is fooled');
  assert.equal(r.code, 'true', r.stdout);
  // same size, with a .github/ path first (exercises the ci-paths guard under the same condition)
  const g = runChain([['.github/CODEOWNERS', BODY(6)]], (d) => {
    for (let i = 0; i < 4000; i++) put(d, longName(i), 'a\n');
    mkdirSync(join(d, '_docs/runbooks'), { recursive: true });
    git(d, 'mv', '.github/CODEOWNERS', '_docs/runbooks/x.md');
  });
  assert.equal(g.code, 'true', g.stdout);
});

// ---- review W872 F2: an empty allowlist regex makes `grep -v ''` match nothing, which would read as docs-only: it must force code ----
test('F2 an empty or unset DOCS_REGEX forces code=true', () => {
  const rename = (d) => { mkdirSync(join(d, '_docs/agent-knowledge'), { recursive: true }); git(d, 'mv', 'apps/x.ts', '_docs/agent-knowledge/x.md'); };
  assert.equal(runChain([['apps/x.ts', BODY(1)]], rename, { env: { DOCS_REGEX: '' } }).code, 'true', 'empty');
  assert.equal(runChain([['apps/x.ts', BODY(1)]], (d) => { put(d, 'apps/y.ts', 'y\n'); }, { detected: 'false', env: { DOCS_REGEX: '' } }).code, 'true', 'empty, plain code file');
});

// ---- review W872 F3: every guard must be individually live (a case that goes red when ONLY that guard is removed) ----
const guard = (name) => (script) => {
  const re = new RegExp(`^[ \\t]*# guard:${name} begin\\n[\\s\\S]*?^[ \\t]*# guard:${name} end\\n`, 'm');
  assert.ok(re.test(script), `guard marker ${name} not found in step final`);
  return script.replace(re, '');
};
const WIDE = '\\.md$|^\\.github/|^scripts/ci/'; // a (wrongly) widened allowlist: only the hard ci-paths guard can still protect
const widenedCase = (o) => runChain([], add('.github/workflows/ci-test.yml', '_docs/agent-knowledge/a.md'), { detected: 'false', env: { DOCS_REGEX: WIDE }, ...o });
const emptyCase = (o) => runChain([], () => {}, { detected: 'false', ...o });
const renameCase = (o) => runChain([['apps/x.ts', BODY(1)]], (d) => { mkdirSync(join(d, '_docs/agent-knowledge'), { recursive: true }); git(d, 'mv', 'apps/x.ts', '_docs/agent-knowledge/x.md'); }, o);
const emptyRegexCase = (o) => runChain([], add('_docs/agent-knowledge/a.md'), { detected: 'false', env: { DOCS_REGEX: '' }, ...o });

test('F3 each guard in `final` is individually live: removing ONLY that guard turns exactly its case into code=false', () => {
  assert.equal(widenedCase().code, 'true'); assert.equal(widenedCase({ mutate: guard('ci-paths') }).code, 'false', 'ci-paths guard is not live');
  assert.equal(emptyCase().code, 'true'); assert.equal(emptyCase({ mutate: guard('empty-list') }).code, 'false', 'empty-list guard is not live');
  assert.equal(renameCase().code, 'true'); assert.equal(renameCase({ mutate: guard('allowlist') }).code, 'false', 'allowlist guard is not live');
  assert.equal(emptyRegexCase().code, 'true'); assert.equal(emptyRegexCase({ mutate: guard('empty-regex') }).code, 'false', 'empty-regex guard is not live');
});
test('F3b removing one guard never disturbs the other guards` cases (guards are independent)', () => {
  assert.equal(widenedCase({ mutate: guard('empty-list') }).code, 'true');
  assert.equal(emptyCase({ mutate: guard('ci-paths') }).code, 'true');
  assert.equal(renameCase({ mutate: guard('ci-paths') }).code, 'true');
});
