import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintFilename, isValidUtcStamp, runCli, MAILBOX_DIR, EXEMPT_NAMES } from './mailbox-filename-lint.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const LINT = join(HERE, 'mailbox-filename-lint.mjs');
const test = nodeTest;

const GOOD_1 = '20261229T0100Z-deepseek-to-kimi-REQUEST-review-pr-1.md';
const GOOD_2 = '20261229T0115Z-claude-independent-reviewer-to-kimi-deepseek-ANSWER-review-clinic-pr-846-0754cacc-CHANGES_REQUESTED.md';
const BAD_NEGATIVE = '20261229T0100Z-deepseek-to-kimi.md';

/** Run the CLI as a child process (no shell); returns { status, stdout, stderr }. */
function cli(args, cwd) {
  const r = spawnSync(process.execPath, [LINT, ...args], { cwd, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Temp repo root with a `_docs/agent-mailbox/` directory and the given file names. */
function mailboxFixture(t, names) {
  const root = mkdtempSync(join(tmpdir(), 'q538-mailbox-lint-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, MAILBOX_DIR);
  mkdirSync(dir, { recursive: true });
  for (const name of names) writeFileSync(join(dir, name), '# fixture\n');
  return { root, dir };
}

// --- Unit: the accepted <UTC>-<from>-to-<to>-<TYPE>-<slug>.md shape ---

test('accepts the canonical <UTC>-<from>-to-<to>-<TYPE>-<slug>.md name and reports its fields', () => {
  const res = lintFilename(GOOD_1);
  assert.equal(res.ok, true, res.reason);
  assert.deepEqual(res.fields, {
    stamp: '20261229T0100Z',
    from: 'deepseek',
    to: 'kimi',
    type: 'REQUEST',
    slug: 'review-pr-1',
  });
});

test('accepts several hyphenated recipients, hyphenated agents and an uppercase review verdict appended to the slug', () => {
  const res = lintFilename(GOOD_2);
  assert.equal(res.ok, true, res.reason);
  assert.equal(res.fields.from, 'claude-independent-reviewer');
  assert.equal(res.fields.to, 'kimi-deepseek');
  assert.equal(res.fields.type, 'ANSWER');
  assert.equal(res.fields.slug, 'review-clinic-pr-846-0754cacc-CHANGES_REQUESTED');
});

test('accepts numeric agent tokens (claude-w130, sequence-prefixed senders) and digits in a slug', () => {
  for (const name of [
    '20261225T0000Z-claude-w130-to-deepseek-FYI-AH-C1e-owner-reconcile.md',
    '20261227T0939Z-01-kimi-to-claude-coordinator-ANSWER-wave12-item3-split-and-c2-design.md',
  ]) {
    assert.equal(lintFilename(name).ok, true, `${name} should be on-pattern: ${lintFilename(name).reason}`);
  }
});

test('accepts an underscore inside an uppercase TYPE (CHANGES_REQUESTED) and a single-token recipient (all)', () => {
  const res = lintFilename('20261229T0100Z-kimi-to-all-CHANGES_REQUESTED-merger-note.md');
  assert.equal(res.ok, true, res.reason);
  assert.equal(res.fields.type, 'CHANGES_REQUESTED');
  assert.equal(res.fields.to, 'all');
});

// --- Unit: negative shapes ---

test('rejects the legacy name with no TYPE and slug', () => {
  const res = lintFilename('20261229T0100Z-deepseek-to-kimi.md');
  assert.equal(res.ok, false);
  assert.match(res.reason, /TYPE/);
});

test('rejects a name without the -to- delimiter', () => {
  const res = lintFilename('20261229T0100Z-deepseek-REQUEST-review-pr-1.md');
  assert.equal(res.ok, false);
  assert.match(res.reason, /-to-/);
});

test('rejects an uppercase from agent', () => {
  const res = lintFilename('20261229T0100Z-DeepSeek-to-kimi-ANSWER-review-pr-1.md');
  assert.equal(res.ok, false);
  assert.match(res.reason, /invalid from/);
});

test('rejects a missing recipient after -to-', () => {
  const res = lintFilename('20261229T0100Z-deepseek-to-ANSWER-review-pr-1.md');
  assert.equal(res.ok, false);
  assert.match(res.reason, /missing <to> recipient/);
});

test('rejects a missing slug after TYPE', () => {
  const res = lintFilename('20261229T0100Z-deepseek-to-kimi-ANSWER.md');
  assert.equal(res.ok, false);
  assert.match(res.reason, /missing <slug>/);
});

test('rejects invalid slug characters (trailing dash, dot, at-sign, uppercase-only recipient)', () => {
  for (const name of [
    '20261227T0440Z-kimi-to-claude-coordinator-ANSWER-pr-637-changes-requested-.md',
    '20261227T1526Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-bc-pr-220-delta-0.71.0.md',
    '20261228T1955Z-kimi-to-claude-independent-reviewer-REQUEST-review-q504-pr@PR@.md',
    '20261229T0100Z-deepseek-to-Kimi-ANSWER-review-pr-1.md',
  ]) {
    assert.equal(lintFilename(name).ok, false, `${name} should be off-pattern`);
  }
});

test('rejects an invalid UTC timestamp', () => {
  assert.equal(isValidUtcStamp('20261229T0100Z'), true);
  assert.equal(isValidUtcStamp('20261329T0100Z'), false);
  assert.equal(isValidUtcStamp('20261229T2500Z'), false);
  assert.equal(isValidUtcStamp('20261229T0100'), false);
  for (const name of [
    '20261329T0100Z-deepseek-to-kimi-ANSWER-review-pr-1.md',
    '20261229T2500Z-deepseek-to-kimi-ANSWER-review-pr-1.md',
    '20261223T0730Z2-deepseek-to-claude-ANSWER-fix-merged.md',
  ]) {
    assert.equal(lintFilename(name).ok, false, `${name} should be off-pattern`);
  }
});

test('rejects a name that does not end with .md', () => {
  assert.equal(lintFilename('20261229T0100Z-deepseek-to-kimi-ANSWER-review-pr-1.txt').ok, false);
  assert.equal(lintFilename('README.md').ok, false);
});

// --- CLI: directory run, negative fixture, reporting ---

test('CLI reports the negative fixture under _docs/agent-mailbox/ and exits 1 without renaming or rewriting anything', (t) => {
  const { root, dir } = mailboxFixture(t, [GOOD_1, GOOD_2, BAD_NEGATIVE]);
  const r = cli(['--root', root], root);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /OFF-PATTERN _docs\/agent-mailbox\/20261229T0100Z-deepseek-to-kimi\.md /);
  assert.doesNotMatch(r.stdout, new RegExp(`OFF-PATTERN [^\\n]*${GOOD_1}`));
  assert.doesNotMatch(r.stdout, new RegExp(`OFF-PATTERN [^\\n]*${GOOD_2}`));
  assert.match(r.stdout, /mailbox-filename-lint: checked 3 name\(s\), on-pattern 2, off-pattern 1, exempt 0/);
  // Report only: the off-pattern file is left exactly as it was.
  assert.deepEqual(readdirSync(dir).sort(), [BAD_NEGATIVE, GOOD_1, GOOD_2].sort());
  assert.equal(existsSync(join(dir, BAD_NEGATIVE)), true);
});

test('CLI exits 0 on a clean mailbox directory', (t) => {
  const { root } = mailboxFixture(t, [GOOD_1, GOOD_2]);
  const r = cli(['--root', root], root);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.includes('OFF-PATTERN'), false);
  assert.match(r.stdout, /mailbox-filename-lint: checked 2 name\(s\), on-pattern 2, off-pattern 0, exempt 0/);
});

test('CLI --warn reports the same off-pattern names but exits 0; --quiet keeps only the summary', (t) => {
  const { root } = mailboxFixture(t, [GOOD_1, BAD_NEGATIVE]);
  const warn = cli(['--root', root, '--warn'], root);
  assert.equal(warn.status, 0, warn.stderr);
  assert.match(warn.stdout, /OFF-PATTERN _docs\/agent-mailbox\/20261229T0100Z-deepseek-to-kimi\.md /);
  assert.match(warn.stdout, /off-pattern 1/);
  const quiet = cli(['--root', root, '--quiet'], root);
  assert.equal(quiet.status, 1, quiet.stderr);
  assert.equal(quiet.stdout.includes('OFF-PATTERN'), false);
  assert.match(quiet.stdout, /off-pattern 1/);
});

test('CLI exempts the three known non-message mailbox documents on a directory scan, but checks them when passed explicitly with --files', (t) => {
  const { root } = mailboxFixture(t, [...EXEMPT_NAMES, GOOD_1]);
  const scan = cli(['--root', root], root);
  assert.equal(scan.status, 0, scan.stderr);
  for (const name of EXEMPT_NAMES) assert.match(scan.stdout, new RegExp(`EXEMPT _docs/agent-mailbox/${name.replace('.', '\\.')} `));
  assert.match(scan.stdout, /checked 1 name\(s\), on-pattern 1, off-pattern 0, exempt 3/);
  const explicit = cli(['--root', root, '--files', `${MAILBOX_DIR}/README.md`], root);
  assert.equal(explicit.status, 1, explicit.stderr);
  assert.match(explicit.stdout, /OFF-PATTERN _docs\/agent-mailbox\/README\.md /);
});

test('CLI --files resolves paths against --root and exits 2 on a missing file or a missing value', (t) => {
  const { root } = mailboxFixture(t, [GOOD_1, BAD_NEGATIVE]);
  const bad = cli(['--root', root, '--files', `${MAILBOX_DIR}/${BAD_NEGATIVE}`], root);
  assert.equal(bad.status, 1, bad.stderr);
  assert.match(bad.stdout, /OFF-PATTERN _docs\/agent-mailbox\/20261229T0100Z-deepseek-to-kimi\.md /);
  assert.match(bad.stdout, /checked 1 name\(s\), on-pattern 0, off-pattern 1/);
  const missing = cli(['--root', root, '--files', `${MAILBOX_DIR}/does-not-exist.md`], root);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /ERROR/);
  const noValue = cli(['--root', root, '--files'], root);
  assert.equal(noValue.status, 2);
  assert.match(noValue.stderr, /--files needs at least one path/);
});

test('CLI fails closed with exit 2 when _docs/agent-mailbox/ is missing, and --help prints usage and exits 0', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'q538-empty-root-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const missing = cli(['--root', root], root);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /mailbox directory not found/);
  const help = cli(['--help'], root);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /usage: mailbox-filename-lint\.mjs/);
  const unknown = cli(['--nope'], root);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown argument --nope/);
});

test('runCli is callable in-process and writes to the supplied io streams', (t) => {
  const { root } = mailboxFixture(t, [GOOD_1, BAD_NEGATIVE]);
  const out = [];
  const err = [];
  const code = runCli(['--root', root, '--quiet'], { stdout: (s) => out.push(s), stderr: (s) => err.push(s) });
  assert.equal(code, 1);
  assert.equal(err.join(''), '');
  assert.match(out.join(''), /checked 2 name\(s\), on-pattern 1, off-pattern 1, exempt 0/);
});
