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
const awsKey = () => ['A', 'K', 'I', 'A'].join('') + 'Z9X8V7T6R5P4N3M2';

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

function tryGit(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function initRepo(t, { withScanner = true, rootPackageJson = true } = {}) {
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
  if (withScanner && existsSync(SCANNER)) copyFileSync(SCANNER, join(work, 'scripts/ci/mailbox-secret-scan.mjs'));
  copyFileSync(HOOK, join(work, '.githooks/pre-push'));
  chmodSync(join(work, '.githooks/pre-push'), 0o755);
  if (rootPackageJson) writeFileSync(join(work, 'package.json'), '{"name":"q049-fixture","private":true}\n');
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

function commitPaths(work, paths, msg) {
  for (const p of paths) git(work, ['add', '-A', '--', p]);
  git(work, ['commit', '-q', '-m', msg]);
  return git(work, ['rev-parse', 'HEAD']);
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

test('wider repo-hygiene shapes are flagged while public EXAMPLE placeholders are ignored', (t) => {
  const root = tempDir(t);
  mkdirSync(join(root, '_docs/agent-mailbox'), { recursive: true });
  const aws = awsKey();
  const gkey = ['A', 'I', 'z', 'a'].join('') + 'B7c9D2eF5'.repeat(3) + 'abcdefgh';
  writeFileSync(join(root, '_docs/agent-mailbox/tokens.md'), `aws=${aws}\nplaceholder=${['A', 'K', 'I', 'A'].join('')}IOSFODNN7EXAMPLE\ngoogle=${gkey}\n`);
  const r = runScanner(['--root', root]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /aws-access-key/);
  assertNoLeak(r.out, aws);
  assertNoLeak(r.out, gkey);
  writeFileSync(join(root, '_docs/agent-mailbox/tokens.md'), `placeholder=${['A', 'K', 'I', 'A'].join('')}IOSFODNN7EXAMPLE\n`);
  assert.equal(runScanner(['--root', root]).status, 0);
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
  const fClean = join(dir, 'clean.md');
  const secret = anthKey();
  writeFileSync(f1, `top\nsecret ${secret}\n`);
  writeFileSync(f2, ghKey());
  writeFileSync(fClean, 'clean note for --files\nno credentials here\n');
  const r = runScanner(['--files', f1]);
  assert.equal(r.status, 1, r.out);
  assert.ok(r.out.includes(`${f1}:2`), r.out);
  assert.ok(!r.out.includes(f2), r.out);
  assertNoLeak(r.out, secret);
  assert.ok(!r.out.includes(ghKey()));
  const clean = runScanner(['--files', fClean]);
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
  const { work } = initRepo(t);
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

test('F2a add-then-redact across two commits in one push is refused per-commit, not net-diffed away', (t) => {
  const { bare, work, baseSha } = initRepo(t);
  git(work, ['checkout', '-q', '-b', 'topic/redact']);
  const secret = projKey();
  const rel = '_docs/agent-mailbox/a.md';
  writeFileSync(join(work, rel), `synthetic value ${secret}\n`);
  commitPaths(work, [rel], 'commit A adds key');
  writeFileSync(join(work, rel), 'synthetic value <REDACTED_KEY>\n');
  commitPaths(work, [rel], 'commit B redacts line');
  const head = git(work, ['rev-parse', 'HEAD']);

  const refs = runScanner(['--stdin-refs', '--root', work], { input: `refs/heads/topic/redact ${head} refs/heads/topic/redact ${baseSha}\n` });
  assert.equal(refs.status, 1, refs.out);
  assertNoLeak(refs.out, secret);

  const push = tryGit(work, ['push', 'origin', 'topic/redact']);
  assert.notEqual(push.status, 0, `add-then-redact push must be refused: ${push.out}`);
  assertNoLeak(push.out, secret);
  assert.equal(git(bare, ['for-each-ref', '--format=%(refname)', 'refs/heads/topic/redact']), '');
});

test('F2b add-then-delete file in one push is refused and clean multi-commit push is allowed', (t) => {
  const { bare, work, baseSha } = initRepo(t);
  git(work, ['checkout', '-q', '-b', 'topic/del']);
  const secret = anthKey();
  const rel = '_docs/agent-queue/leak.md';
  writeFileSync(join(work, rel), `${secret}\n`);
  commitPaths(work, [rel], 'add key file');
  git(work, ['rm', '-q', '--', rel]);
  git(work, ['commit', '-q', '-m', 'delete key file']);
  const head = git(work, ['rev-parse', 'HEAD']);
  const refs = runScanner(['--stdin-refs', '--root', work], { input: `refs/heads/topic/del ${head} refs/heads/topic/del ${baseSha}\n` });
  assert.equal(refs.status, 1, refs.out);
  assertNoLeak(refs.out, secret);
  const push = tryGit(work, ['push', 'origin', 'topic/del']);
  assert.notEqual(push.status, 0, `add-then-delete push must be refused: ${push.out}`);
  assertNoLeak(push.out, secret);

  git(work, ['checkout', '-q', '-b', 'topic/clean-chain', baseSha]);
  writeFileSync(join(work, '_docs/agent-mailbox/c1.md'), 'first clean note\n');
  commitPaths(work, ['_docs/agent-mailbox/c1.md'], 'clean commit 1');
  writeFileSync(join(work, '_docs/agent-queue/c2.md'), 'second clean note\n');
  commitPaths(work, ['_docs/agent-queue/c2.md'], 'clean commit 2');
  const cleanPush = tryGit(work, ['push', 'origin', 'topic/clean-chain']);
  assert.equal(cleanPush.status, 0, cleanPush.out);
});

test('F2d merge commit resolution introducing a key line is scanned against its first parent', (t) => {
  const { work, baseSha } = initRepo(t);
  writeFileSync(join(work, '_docs/agent-mailbox/merge.md'), 'base\n');
  commitPaths(work, ['_docs/agent-mailbox/merge.md'], 'seed merge file');
  const seedSha = git(work, ['rev-parse', 'HEAD']);
  git(work, ['checkout', '-q', '-b', 'm-side', seedSha]);
  writeFileSync(join(work, '_docs/agent-mailbox/merge.md'), 'side change\n');
  commitPaths(work, ['_docs/agent-mailbox/merge.md'], 'side edit');
  git(work, ['checkout', '-q', '-b', 'm-main', seedSha]);
  writeFileSync(join(work, '_docs/agent-mailbox/merge.md'), 'main change\n');
  commitPaths(work, ['_docs/agent-mailbox/merge.md'], 'main edit');
  const firstParent = git(work, ['rev-parse', 'HEAD']);
  const conflict = tryGit(work, ['merge', 'm-side']);
  assert.notEqual(conflict.status, 0, 'merge should conflict for deterministic resolution');
  const secret = ghKey();
  writeFileSync(join(work, '_docs/agent-mailbox/merge.md'), `resolved ${secret}\n`);
  git(work, ['add', '_docs/agent-mailbox/merge.md']);
  git(work, ['commit', '-q', '--no-edit']);
  const mergeSha = git(work, ['rev-parse', 'HEAD']);
  assert.ok(git(work, ['rev-parse', `${mergeSha}^1`]) === firstParent);
  const r = runScanner(['--diff', firstParent, mergeSha, '--root', work]);
  assert.equal(r.status, 1, r.out);
  assertNoLeak(r.out, secret);
  assert.notEqual(seedSha, baseSha);
});

test('F3 repo with root package.json fails closed on missing or git-rm-removed scanner; minimal fixture keeps note fallback', (t) => {
  const missingInit = initRepo(t, { withScanner: false, rootPackageJson: true });
  writeFileSync(join(missingInit.work, '_docs/agent-mailbox/clean.md'), 'clean\n');
  commitPaths(missingInit.work, ['_docs/agent-mailbox/clean.md'], 'clean note');
  const cleanPush = tryGit(missingInit.work, ['push', 'origin', 'HEAD:refs/heads/missing-scanner']);
  assert.notEqual(cleanPush.status, 0, `push without scanner in package.json repo must be refused: ${cleanPush.out}`);
  assert.match(cleanPush.out, /pre-push REFUSED/);
  assert.match(cleanPush.out, /mailbox-secret-scan\.mjs/);

  const removedInit = initRepo(t, { withScanner: true, rootPackageJson: true });
  const scannerPath = 'scripts/ci/mailbox-secret-scan.mjs';
  const rmOut = tryGit(removedInit.work, ['rm', '-q', '--', scannerPath]);
  assert.equal(rmOut.status, 0, rmOut.out);
  const secret = projKey();
  writeFileSync(join(removedInit.work, '_docs/agent-mailbox/leak.md'), `${secret}\n`);
  git(removedInit.work, ['add', '_docs/agent-mailbox/leak.md']);
  git(removedInit.work, ['commit', '-q', '-m', 'remove scanner and add key']);
  const leakPush = tryGit(removedInit.work, ['push', 'origin', 'HEAD:refs/heads/remove-scanner']);
  assert.notEqual(leakPush.status, 0, `scanner-deleting push must be refused: ${leakPush.out}`);
  assertNoLeak(leakPush.out, secret);
  assert.equal(git(removedInit.bare, ['for-each-ref', '--format=%(refname)', 'refs/heads/remove-scanner']), '');

  const minimal = initRepo(t, { withScanner: false, rootPackageJson: false });
  const sha = minimal.baseSha;
  const hookRun = spawnSync('bash', [HOOK], { cwd: minimal.work, input: `refs/heads/x ${sha} refs/heads/x ${ZERO}\n`, encoding: 'utf8' });
  assert.equal(hookRun.status, 0, `${hookRun.stdout}\n${hookRun.stderr}`);
});

test('F4 git diff prefix and mnemonic/noprefix config overrides cannot hide added keys', (t) => {
  const { work, baseSha } = initRepo(t);
  git(work, ['checkout', '-q', '-b', 'cfg']);
  const secret = projKey();
  writeFileSync(join(work, '_docs/agent-mailbox/cfg.md'), `${secret}\n`);
  commitPaths(work, ['_docs/agent-mailbox/cfg.md'], 'key commit');
  const head = git(work, ['rev-parse', 'HEAD']);
  const keys = ['diff.dstPrefix', 'diff.srcPrefix', 'diff.mnemonicPrefix', 'diff.noprefix'];
  const cases = [
    [['diff.dstPrefix', 'zz/']],
    [['diff.dstPrefix', 'zz/'], ['diff.srcPrefix', 'yy/'], ['diff.mnemonicPrefix', 'true']],
    [['diff.mnemonicPrefix', 'true']],
    [['diff.noprefix', 'true']],
  ];
  for (const kv of cases) {
    for (const k of keys) tryGit(work, ['config', '--unset-all', k]);
    for (const [k, v] of kv) git(work, ['config', k, v]);
    for (const args of [['--diff', baseSha, head], ['--stdin-refs']]) {
      const r = runScanner([...args, '--root', work], { input: `refs/heads/cfg ${head} refs/heads/cfg ${baseSha}\n` });
      assert.equal(r.status, 1, `config override ${JSON.stringify(kv)} must not bypass scan: ${r.out}`);
      assertNoLeak(r.out, secret);
    }
  }
});

test('F5 pure rename into mailbox or queue markdown is refused by real push and diff modes', (t) => {
  const { bare, work, baseSha } = initRepo(t);
  git(work, ['checkout', '-q', '-b', 'renamer']);
  const secret = projKey();
  const from = '_docs/notes-secret.md';
  writeFileSync(join(work, from), `${secret}\n`);
  const outsideSha = commitPaths(work, [from], 'outside key file');
  const outsidePush = tryGit(work, ['push', 'origin', 'renamer']);
  assert.equal(outsidePush.status, 0, outsidePush.out);

  const to = '_docs/agent-mailbox/notes.md';
  git(work, ['mv', from, to]);
  git(work, ['commit', '-q', '-m', 'pure rename into mailbox']);
  const renamePush = tryGit(work, ['push', 'origin', 'renamer']);
  assert.notEqual(renamePush.status, 0, `rename into mailbox must be refused: ${renamePush.out}`);
  assertNoLeak(renamePush.out, secret);

  const r = runScanner(['--diff', baseSha, git(work, ['rev-parse', 'HEAD']), '--root', work]);
  assert.equal(r.status, 1, r.out);
  assertNoLeak(r.out, secret);
  assert.equal(git(bare, ['show', 'refs/heads/renamer:' + from]), secret, 'remote branch must remain at clean-before-rename commit');

  git(work, ['reset', '-q', '--hard', outsideSha]);
  const toQueue = '_docs/agent-queue/qnotes.md';
  git(work, ['mv', from, toQueue]);
  git(work, ['commit', '-q', '-m', 'pure rename into queue']);
  const queuePush = tryGit(work, ['push', 'origin', 'renamer']);
  assert.notEqual(queuePush.status, 0, `rename into queue must be refused: ${queuePush.out}`);
  assertNoLeak(queuePush.out, secret);
});

test('scanner, pre-push hook and tests contain no literal provider key matches (sparse-safe, README also when present)', () => {
  const files = [SCANNER, join(HERE, 'mailbox-secret-scan.test.mjs'), HOOK];
  const readme = join(REPO_ROOT, '_docs/agent-mailbox/README.md');
  if (existsSync(readme)) files.push(readme);
  const r = runScanner(['--files', ...files]);
  assert.equal(r.status, 0, r.out);
});
