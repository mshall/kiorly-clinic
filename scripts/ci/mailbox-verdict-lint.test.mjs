import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, statSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LINT = join(HERE, 'mailbox-verdict-lint.mjs');
const PARSER = join(HERE, '..', 'separation', 'ah-c2-reviews-from-mailbox.mjs');
const SPARSE_OK = existsSync(PARSER);
const test = (name, fn) => nodeTest(name, { skip: !SPARSE_OK && 'parser outside sparse scripts/ci checkout' }, fn);
const HEAD = '0123456789abcdef'.repeat(3).slice(0, 40);
const NOW = '20261228T1300Z';
const BASE = {
  from: 'deepseek',
  to: 'cursor',
  type: 'ANSWER',
  criterion: 'C4',
  'review-repo': 'clinic',
  'review-session': 'deepseek-s1',
  'review-head': HEAD,
  'review-verdict': 'APPROVE',
};

/** Front matter from BASE plus overrides; a null override omits the key. */
function doc(overrides = {}, body = 'Review body.\n') {
  const fields = { ...BASE, ...overrides };
  const lines = Object.entries(fields).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}`);
  return ['---', ...lines, '---', body].join('\n');
}

function tempRoot(t) {
  const root = mkdtempSync(join(tmpdir(), 'q429-lint-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '_docs/agent-mailbox'), { recursive: true });
  return root;
}

function put(root, name, text) {
  const abs = join(root, '_docs/agent-mailbox', name);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, text);
  return abs;
}

function run(args, opts = {}) {
  const r = spawnSync(process.execPath, [LINT, ...args], { encoding: 'utf8', cwd: opts.cwd ?? tmpdir() });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

const lintRoot = (root, extra = []) => run(['--root', root, '--now', NOW, ...extra]);
const warnLines = (out) => out.split('\n').filter((l) => l.startsWith('WARN '));
const noteLines = (out) => out.split('\n').filter((l) => l.startsWith('NOTE '));

async function lintText(file, text, opts = { now: NOW }) {
  const mod = await import(pathToFileURL(LINT).href);
  return mod.lintText(file, text, opts);
}

test('a compliant APPROVE verdict produces no WARN and exits 0', (t) => {
  const root = tempRoot(t);
  put(root, '20261228T1200Z-deepseek-to-cursor-ANSWER-ok.md', doc());
  const r = lintRoot(root);
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(warnLines(r.out), []);
  assert.match(r.stdout, /mailbox-verdict-lint: 1 verdict file\(s\) checked since 20261228T0000Z, 0 warning\(s\)/);
});

test('missing criterion is reported as WARN <file> missing criterion', (t) => {
  const root = tempRoot(t);
  put(root, '20261228T1200Z-a-ANSWER.md', doc({ criterion: null }));
  const r = lintRoot(root);
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(warnLines(r.out), ['WARN _docs/agent-mailbox/20261228T1200Z-a-ANSWER.md missing criterion']);
});

test('several missing fields are listed together in a fixed order', (t) => {
  const root = tempRoot(t);
  put(root, '20261228T1200Z-b-ANSWER.md', doc({ 'review-session': null, 'review-repo': null, criterion: null, 'review-head': null }));
  const r = lintRoot(root);
  assert.deepEqual(warnLines(r.out), [
    'WARN _docs/agent-mailbox/20261228T1200Z-b-ANSWER.md missing criterion, review-repo, review-session, review-head/bound-head',
  ]);
});

test('empty values count as missing', (t) => {
  const root = tempRoot(t);
  put(root, '20261228T1200Z-c-ANSWER.md', doc({ 'review-repo': '', 'review-session': '""' }));
  const r = lintRoot(root);
  assert.deepEqual(warnLines(r.out), ['WARN _docs/agent-mailbox/20261228T1200Z-c-ANSWER.md missing review-repo, review-session']);
});

test('a short head is reported as missing review-head/bound-head', async () => {
  const res = await lintText('20261228T1200Z-x.md', doc({ 'review-head': HEAD.slice(0, 8) }));
  assert.equal(res.checked, true);
  assert.deepEqual(res.missing, ['review-head/bound-head']);
});

test('bound-head alone satisfies the head check', async () => {
  const res = await lintText('20261228T1200Z-x.md', doc({ 'review-head': null, 'bound-head': HEAD }));
  assert.deepEqual(res.missing, []);
});

test('bound-head is read first, so an invalid bound-head hides a valid review-head (parser order)', async () => {
  const res = await lintText('20261228T1200Z-x.md', doc({ 'bound-head': 'abc1234' }));
  assert.deepEqual(res.missing, ['review-head/bound-head']);
});

test('an uppercase 40-hex head is accepted because the parser lowercases it', async () => {
  const res = await lintText('20261228T1200Z-x.md', doc({ 'review-head': HEAD.toUpperCase() }));
  assert.deepEqual(res.missing, []);
});

test('criterion forms the parser accepts: 4, C4, c14, quoted "C4", C999', async () => {
  for (const c of ['4', 'C4', 'c14', '"C4"', '`C14`', 'C999']) {
    const res = await lintText('20261228T1200Z-x.md', doc({ criterion: c }));
    assert.deepEqual(res.missing, [], `criterion ${c} should pass`);
  }
});

test('criterion forms the parser rejects: C 4, C0, C13-8, C9, C10 list, C14x, C1000, none, Q-334', async () => {
  for (const c of ['C 4', 'C0', 'C13-8', 'C9, C10', 'C14x', 'C1000', 'none', 'Q-334', 'four']) {
    const res = await lintText('20261228T1200Z-x.md', doc({ criterion: c }));
    assert.deepEqual(res.missing, ['criterion'], `criterion ${c} should warn`);
  }
});

test('review-repo accepts any non-empty value, including the manifest key form clinic', async () => {
  for (const repo of ['clinic', 'kiorly-clinic', 'mshall/kiorly-clinic', 'marketplace']) {
    const res = await lintText('20261228T1200Z-x.md', doc({ 'review-repo': repo }));
    assert.deepEqual(res.missing, [], `review-repo ${repo}`);
  }
});

test('reviewer falls back to from; missing both is reported', async () => {
  assert.deepEqual((await lintText('20261228T1200Z-x.md', doc({ from: null, 'review-reviewer': 'kimi' }))).missing, []);
  assert.deepEqual((await lintText('20261228T1200Z-x.md', doc({ from: null }))).missing, ['review-reviewer/from']);
});

test('verdict values: APPROVE, CHANGES_REQUESTED and COMMENT are legal; other spellings warn review-verdict', async () => {
  for (const v of ['APPROVE', 'CHANGES_REQUESTED', 'COMMENT']) {
    assert.deepEqual((await lintText('20261228T1200Z-x.md', doc({ 'review-verdict': v }))).missing, [], v);
  }
  for (const v of ['approve', 'APPROVED', '', 'REQUEST_CHANGES']) {
    assert.deepEqual((await lintText('20261228T1200Z-x.md', doc({ 'review-verdict': v }))).missing, ['review-verdict'], `verdict '${v}'`);
  }
});

test('a COMMENT verdict missing fields still warns', async () => {
  const res = await lintText('20261228T1200Z-x.md', doc({ 'review-verdict': 'COMMENT', criterion: null }));
  assert.deepEqual(res.missing, ['criterion']);
});

test('files before the 20261228T0000Z cutoff are never checked; the cutoff minute itself is checked', (t) => {
  const root = tempRoot(t);
  put(root, '20261227T2359Z-old-ANSWER.md', doc({ criterion: null, 'review-session': null }));
  put(root, '20261228T0000Z-edge-ANSWER.md', doc({ criterion: null }));
  const r = lintRoot(root);
  assert.deepEqual(warnLines(r.out), ['WARN _docs/agent-mailbox/20261228T0000Z-edge-ANSWER.md missing criterion']);
  assert.match(r.stdout, /1 verdict file\(s\) checked/);
});

test('only type ANSWER (any case) with a review-verdict key is checked', (t) => {
  const root = tempRoot(t);
  put(root, '20261228T1200Z-req.md', doc({ type: 'REQUEST', criterion: null }));
  put(root, '20261228T1201Z-fyi.md', doc({ type: null, criterion: null }));
  put(root, '20261228T1202Z-noverdict.md', doc({ 'review-verdict': null, criterion: null }));
  put(root, '20261228T1203Z-lower.md', doc({ type: 'answer', criterion: null }));
  put(root, '20261228T1204Z-nofm.md', 'type: ANSWER\nreview-verdict: APPROVE\n');
  const r = lintRoot(root);
  assert.deepEqual(warnLines(r.out), ['WARN _docs/agent-mailbox/20261228T1203Z-lower.md missing criterion']);
});

test('an unterminated front matter on a verdict ANSWER warns (the parser would skip it silently)', (t) => {
  const root = tempRoot(t);
  put(root, '20261228T1200Z-open.md', doc().replace(/\n---\nReview body\.\n$/, '\nReview body.\n'));
  const r = lintRoot(root);
  assert.deepEqual(warnLines(r.out), ['WARN _docs/agent-mailbox/20261228T1200Z-open.md missing front-matter-end']);
});

test('a future-dated file is still checked and reported as a NOTE', (t) => {
  const root = tempRoot(t);
  put(root, '20271231T2359Z-future-ANSWER.md', doc({ 'review-session': null }));
  const r = lintRoot(root);
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(warnLines(r.out), ['WARN _docs/agent-mailbox/20271231T2359Z-future-ANSWER.md missing review-session']);
  assert.deepEqual(noteLines(r.out), ['NOTE _docs/agent-mailbox/20271231T2359Z-future-ANSWER.md timestamp 20271231T2359Z is in the future']);
});

test('an impossible timestamp at or after the cutoff is still checked and reported as a NOTE', (t) => {
  const root = tempRoot(t);
  put(root, '20261299T2599Z-bad-ANSWER.md', doc());
  const r = lintRoot(root);
  assert.deepEqual(warnLines(r.out), []);
  assert.ok(noteLines(r.out).includes('NOTE _docs/agent-mailbox/20261299T2599Z-bad-ANSWER.md timestamp 20261299T2599Z is not a valid UTC time'), r.out);
  assert.match(r.stdout, /1 verdict file\(s\) checked/);
});

test('a verdict ANSWER without a timestamp name prefix gets a NOTE, not a WARN', (t) => {
  const root = tempRoot(t);
  put(root, 'loose-answer.md', doc({ criterion: null }));
  const r = lintRoot(root);
  assert.deepEqual(warnLines(r.out), []);
  assert.deepEqual(noteLines(r.out), ['NOTE _docs/agent-mailbox/loose-answer.md has no YYYYMMDDTHHMMZ name prefix: not checked (the parser skips it as NO_TIMESTAMP_IN_NAME)']);
});

test('subdirectories are scanned and non-markdown files ignored', (t) => {
  const root = tempRoot(t);
  put(root, 'archive/20261228T1200Z-nested-ANSWER.md', doc({ criterion: null }));
  put(root, '20261228T1200Z-notes.txt', doc({ criterion: null }));
  const r = lintRoot(root);
  assert.deepEqual(warnLines(r.out), ['WARN _docs/agent-mailbox/archive/20261228T1200Z-nested-ANSWER.md missing criterion']);
});

test('default mode exits 0 with warnings; --strict exits 1 with warnings and 0 when clean', (t) => {
  const bad = tempRoot(t);
  put(bad, '20261228T1200Z-bad-ANSWER.md', doc({ criterion: null }));
  assert.equal(lintRoot(bad).status, 0);
  assert.equal(lintRoot(bad, ['--strict']).status, 1);
  const good = tempRoot(t);
  put(good, '20261228T1200Z-good-ANSWER.md', doc());
  assert.equal(lintRoot(good, ['--strict']).status, 0);
});

test('NOTE lines alone never fail --strict', (t) => {
  const root = tempRoot(t);
  put(root, '20271231T2359Z-future-ANSWER.md', doc());
  put(root, 'loose.md', doc({ criterion: null }));
  assert.equal(lintRoot(root, ['--strict']).status, 0);
});

test('--files checks exactly the listed files with the same rules', (t) => {
  const root = tempRoot(t);
  const a = put(root, '20261228T1200Z-a-ANSWER.md', doc({ criterion: null }));
  put(root, '20261228T1201Z-b-ANSWER.md', doc({ criterion: null }));
  const r = run(['--now', NOW, '--files', a]);
  assert.deepEqual(warnLines(r.out), [`WARN ${a} missing criterion`]);
});

test('a missing mailbox directory exits 0 with zero files checked', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'q429-empty-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const r = run(['--root', root, '--now', NOW]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /0 verdict file\(s\) checked/);
});

test('operational and usage errors exit 0 by default and 2 under --strict', (t) => {
  const root = tempRoot(t);
  const missing = join(root, 'nope.md');
  const r = run(['--files', missing]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.stderr, /mailbox-verdict-lint: ERROR /);
  assert.equal(run(['--strict', '--files', missing]).status, 2);
  assert.equal(run(['--bogus']).status, 0);
  assert.equal(run(['--strict', '--bogus']).status, 2);
  assert.equal(run(['--strict', '--now', '2026-12-28']).status, 2);
});

test('the lint never rewrites a file (old or new)', (t) => {
  const root = tempRoot(t);
  const files = [
    put(root, '20261227T1200Z-old-ANSWER.md', doc({ criterion: null })),
    put(root, '20261228T1200Z-new-ANSWER.md', doc({ criterion: null })),
  ];
  const before = files.map((f) => [readFileSync(f, 'utf8'), statSync(f).mtimeMs]);
  lintRoot(root, ['--strict']);
  assert.deepEqual(files.map((f) => [readFileSync(f, 'utf8'), statSync(f).mtimeMs]), before);
});

test('the lint agrees with the parser: no WARN on an APPROVE/CHANGES_REQUESTED file <=> the parser yields a record', async () => {
  const { buildRecords } = await import(pathToFileURL(PARSER).href);
  const cases = [
    {}, { criterion: null }, { criterion: 'C13-8' }, { criterion: 'c14' }, { 'review-repo': '' }, { 'review-session': null },
    { 'review-head': HEAD.slice(0, 39) }, { 'review-head': HEAD.toUpperCase() }, { 'bound-head': 'abc' }, { 'review-head': null, 'bound-head': HEAD },
    { from: null }, { from: null, 'review-reviewer': 'kimi' }, { 'review-verdict': 'CHANGES_REQUESTED' }, { 'review-verdict': 'approve' },
  ];
  for (const [i, o] of cases.entries()) {
    const file = `20261228T12${String(i).padStart(2, '0')}Z-case-${i}.md`;
    const text = doc(o);
    const lint = await lintText(file, text);
    const parsed = buildRecords([{ file, text }], { source: 'test' });
    assert.equal(lint.missing.length === 0, parsed.records.length === 1, `case ${JSON.stringify(o)}: lint ${lint.missing} vs parser ${JSON.stringify(parsed.skipped)}`);
  }
});
