import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const SCANNER = join(HERE, 'mailbox-secret-scan.mjs');
const HOOK = join(REPO_ROOT, '.githooks', 'pre-push');
const ZERO = '0'.repeat(40);
const SK = ['s', 'k'].join('');

const projKey = () => [SK, '-proj-', 'K7q9mX2'.repeat(4)].join('');
const anthKey = () => [SK, '-ant-', 'api03-', 'B9mP4r'.repeat(5)].join('');
const ghKey = () => [['g', 'h'].join(''), 'p_', 'gH4k9mP2'.repeat(5)].join('');
const npmKey = () => [['n', 'p'].join(''), 'm_', 'N8pQ2rT5'.repeat(4) + 'abcd'].join('');
const envKey = () => [SK, '-inenv', '-', 'Q8zR3'.repeat(8)].join('');

function assertNoLeak(out, secret) {
  assert.ok(!out.includes(secret), 'output must not contain the full secret');
  for (let i = 8; i + 12 <= secret.length; i += 6) {
    assert.ok(!out.includes(secret.slice(i, i + 12)), 'output must not contain a long contiguous secret fragment');
  }
}

function runScanner(args, opts = {}) {
  const r = spawnSync(process.execPath, [SCANNER, ...args], { encoding: 'utf8', cwd: REPO_ROOT, ...opts });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function tempDir(t, prefix = 'q049-scan-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function git(cwd, args, input) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', input });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed (${r.status}): ${r.stderr}`);
  return (r.stdout ?? '').trim();
}

function initRepo(t) {
  const root = tempDir(t, 'q049-git-');
  const bare = join(root, 'origin.git');
  const work = join(root, 'work');
  git(root, ['init', '--bare', '-b', 'main', bare]);
  git(root, ['init', '-b', 'main', work]);
  git(work, ['config', 'user.email', 'q049@example.test']);
  git(work, ['config', 'user.name', 'Q049 Test']);
  git(work, ['config', 'commit.gpgsign', 'false']);
  git(work, ['config', 'core.hooksPath', join(work, '.githooks')]);
  mkdirSync(join(work, '_docs/agent-mailbox'), { recursive: true });
  mkdirSync(join(work, '_docs/agent-queue'), { recursive: true });
  mkdirSync(join(work, 'scripts/ci'), { recursive: true });
  mkdirSync(join(work, '.githooks'), { recursive: true });
  writeFileSync(join(work, '_docs/agent-mailbox/base.md'), 'clean base line\n');
  writeFileSync(join(work, '_docs/other.md'), 'outside base\n');
  copyFileSync(join(REPO_ROOT, 'scripts/ci/main-push-guard.sh'), join(work, 'scripts/ci/main-push-guard.sh'));
  if (existsSync(SCANNER)) copyFileSync(SCANNER, join(work, 'scripts/ci/mailbox-secret-scan.mjs'));
  copyFileSync(HOOK, join(work, '.githooks/pre-push'));
  chmodSync(join(work, '.githooks/pre-push'), 0o755);
  writeFileSync(join(work, 'package.json'), '{"name":"q049-fixture","private":true}\n');
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'base commit']);
  git(work, ['remote', 'add', 'origin', bare]);
  const baseSha = git(work, ['rev-parse', 'HEAD']);
  git(work, ['push', '-q', 'origin', 'main:refs/heads/seed-base']);
  git(bare, ['update-ref', 'refs/heads/main', baseSha]);
  git(bare, ['symbolic-ref', 'HEAD', 'refs/heads/main']);
  git(work, ['fetch', '-q', 'origin']);
  return { root, bare, work, baseSha };
}

test('default scan exits 0 on clean mailbox and queue markdown and ignores non-md and outside files', (t) => {
  const root = tempDir(t);
  mkdirSync(join(root, '_docs/agent-mailbox/sub'), { recursive: true });
  mkdirSync(join(root, '_docs/agent-queue'), { recursive: true });
  writeFileSync(join(root, '_docs/agent-mailbox/a.md'), 'clean report\nno keys here\n');
  writeFileSync(join(root, '_docs/agent-mailbox/sub/b.md'), 'nested clean\n');
  writeFileSync(join(root, '_docs/agent-queue/q.md'), 'queue clean\n');
  writeFileSync(join(root, '_docs/agent-mailbox/notes.txt'), projKey());
  writeFileSync(join(root, 'outside.md'), ghKey());
  const r = runScanner(['--root', root]);
  assert.equal(r.status, 0, r.out);
});

test('default scan flags every provider key shape with file:line, rule, mask and redaction hint without leaking', (t) => {
  const root = tempDir(t);
  mkdirSync(join(root, '_docs/agent-mailbox'), { recursive: true });
  const secrets = [projKey(), anthKey(), ghKey(), npmKey(), envKey()];
  const lines = ['report line 1', `key one ${secrets[0]}`, 'plain line', `key two ${secrets[1]}`, `gh ${secrets[2]}`, `npm ${secrets[3]}`, `${['OPENAI', '_API_KEY='].join('')}${secrets[4]}`];
  writeFileSync(join(root, '_docs/agent-mailbox/report.md'), lines.join('\n') + '\n');
  const r = runScanner(['--root', root]);
  assert.equal(r.status, 1, r.out);
  for (const [line, rule] of [[2, 'openai-project-key'], [4, 'anthropic-api-key'], [5, 'github-token'], [6, 'npm-token'], [7, 'openai-env-assignment']]) {
    assert.ok(r.out.includes(`_docs/agent-mailbox/report.md:${line}`), `missing line ${line} in ${r.out}`);
    assert.ok(r.out.includes(rule), `missing rule ${rule} in ${r.out}`);
  }
  assert.ok(r.out.includes('<redacted>') || r.out.includes('<REDACTED_KEY>'), r.out);
  assert.match(r.out, /<REDACTED_KEY>/);
  assert.match(r.out, /rotate/i);
  for (const s of secrets) assertNoLeak(r.out, s);
});

test('placeholder env values and short prefixes are not flagged', (t) => {
  const root = tempDir(t);
  mkdirSync(join(root, '_docs/agent-mailbox'), { recursive: true });
  const placeholder = ['OPENAI', '_API_KEY=', SK, '-your-key-here'].join('');
  writeFileSync(join(root, '_docs/agent-mailbox/ok.md'), `${placeholder}\n${[SK, '-proj-'].join('')} short\n`);
  const r = runScanner(['--root', root]);
  assert.equal(r.status, 0, r.out);
});

test('--files scans exactly the listed files (any extension, outside mailbox) with correct line numbers', (t) => {
  const dir = tempDir(t);
  const f1 = join(dir, 'one.txt');
  const f2 = join(dir, 'two.md');
  const secret = anthKey();
  writeFileSync(f1, `top\nsecret ${secret}\n`);
  writeFileSync(f2, ghKey());
  const r = runScanner(['--files', f1]);
  assert.equal(r.status, 1, r.out);
  assert.ok(r.out.includes(`${f1}:2`), r.out);
  assert.ok(!r.out.includes(f2), r.out);
  assertNoLeak(r.out, secret);
  assert.ok(!r.out.includes(ghKey()));
  const clean = runScanner(['--files', join(REPO_ROOT, 'README.md')]);
  assert.equal(clean.status, 0, clean.out);
});

test('--files fails closed with non-zero exit and no content leak on unreadable or missing file', (t) => {
  const dir = tempDir(t);
  const secret = projKey();
  const f1 = join(dir, 'has-secret.md');
  const missing = join(dir, 'missing.md');
  writeFileSync(f1, secret);
  const r = runScanner(['--files', f1, missing]);
  assert.notEqual(r.status, 0);
  assert.ok(r.out.includes(missing), r.out);
  assertNoLeak(r.out, secret);
  const dirArg = runScanner(['--files', dir]);
  assert.notEqual(dirArg.status, 0);
});

test('--diff <base> <head> and --range scan only added lines in mailbox/queue markdown at new line numbers', (t) => {
  const { work, baseSha } = initRepo(t);
  writeFileSync(join(work, '_docs/agent-mailbox/old-key.md'), `${projKey()}\nkeep\n`);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'seed old key into base']);
  const seededBase = git(work, ['rev-parse', 'HEAD']);
  const secret = ghKey();
  writeFileSync(join(work, '_docs/agent-mailbox/base.md'), 'clean base line\nadded clean\n\n' + secret + '\n');
  writeFileSync(join(work, '_docs/agent-queue/new.md'), `q line1\n${npmKey()}\n`);
  writeFileSync(join(work, '_docs/other.md'), `outside ${anthKey()}\n`);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'add lines']);
  const head = git(work, ['rev-parse', 'HEAD']);

  for (const args of [['--diff', seededBase, head], ['--range', `${seededBase}..${head}`]]) {
    const r = runScanner([...args, '--root', work]);
    assert.equal(r.status, 1, r.out);
    assert.ok(r.out.includes('_docs/agent-mailbox/base.md:4'), r.out);
    assert.ok(r.out.includes('_docs/agent-queue/new.md:2'), r.out);
    assert.ok(!r.out.includes('_docs/other.md'), r.out);
    assert.ok(!r.out.includes('old-key.md'), r.out);
    assertNoLeak(r.out, secret);
  }

  writeFileSync(join(work, '_docs/agent-mailbox/old-key.md'), `${projKey()}\nkeep\nnew clean line\n`);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'append clean line below old key']);
  const head2 = git(work, ['rev-parse', 'HEAD']);
  const incremental = runScanner(['--diff', head, head2, '--root', work]);
  assert.equal(incremental.status, 0, incremental.out);
  assert.notEqual(seededBase, baseSha);
});

test('diff and stdin-refs modes fail closed outside a git repo and on invalid refs without leaking secrets', (t) => {
  const dir = tempDir(t);
  const f = join(dir, '_docs');
  mkdirSync(join(f, 'agent-mailbox'), { recursive: true });
  const secret = projKey();
  writeFileSync(join(f, 'agent-mailbox', 'a.md'), secret);
  for (const args of [
    ['--diff', 'HEAD~1', 'HEAD', '--root', dir],
    ['--stdin-refs', '--root', dir],
    ['--stdin-refs', '--root', REPO_ROOT],
    ['--diff-base', 'not-a-sha', '--root', dir],
    ['--bogus-flag'],
  ]) {
    const input = args.includes('--stdin-refs') && args[args.length - 1] === REPO_ROOT
      ? `refs/heads/x ${secret} refs/heads/x ${ZERO}\n`
      : '';
    const r = runScanner(args, { input });
    assert.notEqual(r.status, 0, `expected non-zero for ${args.join(' ')}`);
    assertNoLeak(r.out, secret);
  }
});

test('--stdin-refs handles updates, new branches vs origin/main merge-base, and ignores branch deletes', (t) => {
  const { work, baseSha } = initRepo(t);
  git(work, ['update-ref', 'refs/remotes/origin/main', baseSha]);
  const secret = anthKey();
  git(work, ['checkout', '-q', '-b', 'topic']);
  writeFileSync(join(work, '_docs/agent-queue/t.md'), `intro\n${secret}\n`);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'topic key']);
  const lsha = git(work, ['rev-parse', 'HEAD']);

  const newBranch = runScanner(['--stdin-refs', '--root', work], { input: `refs/heads/topic ${lsha} refs/heads/topic ${ZERO}\n` });
  assert.equal(newBranch.status, 1, newBranch.out);
  assert.match(newBranch.out, /_docs\/agent-queue\/t\.md:2/);
  assertNoLeak(newBranch.out, secret);

  const del = runScanner(['--stdin-refs', '--root', work], { input: `(delete) ${ZERO} refs/heads/topic ${baseSha}\n` });
  assert.equal(del.status, 0, del.out);

  git(work, ['push', '-q', '--no-verify', 'origin', 'refs/heads/topic:refs/heads/topic']);
  git(work, ['fetch', '-q', 'origin']);
  writeFileSync(join(work, '_docs/agent-queue/t.md'), `intro\n${secret}\nmore clean\n`);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'append clean']);
  const nextSha = git(work, ['rev-parse', 'HEAD']);
  const updateClean = runScanner(['--stdin-refs', '--root', work], { input: `refs/heads/topic ${nextSha} refs/heads/topic ${lsha}\n` });
  assert.equal(updateClean.status, 0, updateClean.out);
  const updateBad = runScanner(['--stdin-refs', '--root', work], { input: `refs/heads/topic ${nextSha} refs/heads/topic ${baseSha}\n` });
  assert.equal(updateBad.status, 1, updateBad.out);
});

test('pre-push hook via real git push allows clean pushes and branch deletes and blocks key pushes with masked hint', (t) => {
  const { bare, work } = initRepo(t);
  git(work, ['checkout', '-q', '-b', 'kimi/clean-push']);
  writeFileSync(join(work, '_docs/agent-mailbox/clean.md'), 'clean message\n');
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'clean mailbox note']);
  const cleanPush = spawnSync('git', ['push', '-u', 'origin', 'kimi/clean-push'], { cwd: work, encoding: 'utf8' });
  assert.equal(cleanPush.status, 0, `${cleanPush.stdout}\n${cleanPush.stderr}`);

  git(work, ['checkout', '-q', '-b', 'kimi/dirty-new']);
  const secret1 = projKey();
  writeFileSync(join(work, '_docs/agent-mailbox/dirty.md'), `review key: ${secret1}\n`);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'dirty mailbox note']);
  const badNew = spawnSync('git', ['push', 'origin', 'kimi/dirty-new'], { cwd: work, encoding: 'utf8' });
  assert.notEqual(badNew.status, 0, 'push with key on new branch must be refused');
  const badNewOut = `${badNew.stdout}\n${badNew.stderr}`;
  assert.match(badNewOut, /<REDACTED_KEY>/);
  assertNoLeak(badNewOut, secret1);
  assert.equal(git(bare, ['for-each-ref', '--format=%(refname)', 'refs/heads/kimi/dirty-new']), '');

  git(work, ['checkout', '-q', 'kimi/clean-push']);
  git(work, ['merge', '-q', 'kimi/dirty-new', '--no-ff', '-m', 'merge dirty']);
  const updExisting = spawnSync('git', ['push', 'origin', 'kimi/clean-push'], { cwd: work, encoding: 'utf8' });
  assert.notEqual(updExisting.status, 0, 'push adding key to existing branch must be refused');
  assertNoLeak(`${updExisting.stdout}\n${updExisting.stderr}`, secret1);

  const del = spawnSync('git', ['push', 'origin', '--delete', 'kimi/clean-push'], { cwd: work, encoding: 'utf8' });
  assert.equal(del.status, 0, `${del.stdout}\n${del.stderr}`);
});

test('scanner and README and tests contain no literal provider key matches', () => {
  const r = runScanner(['--files', SCANNER, join(HERE, 'mailbox-secret-scan.test.mjs'), join(REPO_ROOT, '_docs/agent-mailbox/README.md')]);
  assert.equal(r.status, 0, r.out);
});
