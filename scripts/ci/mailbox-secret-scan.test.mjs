import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, chmodSync, rmSync, existsSync, symlinkSync } from 'node:fs';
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
  const cleanFile = join(dir, 'clean.txt');
  writeFileSync(cleanFile, 'nothing sensitive here\n');
  const clean = runScanner(['--files', cleanFile]);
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

test('scanner, tests and hook contain no literal provider key matches (files present in the sparse ci-required checkout)', () => {
  const r = runScanner(['--files', SCANNER, join(HERE, 'mailbox-secret-scan.test.mjs'), HOOK]);
  assert.equal(r.status, 0, r.out);
});

const awsLong = () => ['AK', 'IA', 'Q7ZXM4TN2PLR8VBC'].join('');
const awsTemp = () => ['AS', 'IA', 'Y3KD9WQ5HF6ENXTP'].join('');
const pemHeader = (kind = 'RSA ') => ['-----', 'BEGIN ', kind, 'PRIVATE', ' KEY', '-----'].join('');
const entropyValue = () => ['Zk8', 'Pq3Vn', '7Rt2Mw', '9Xb4Hc', '6Ly1Df5Jg0Sa'].join('');

test('rules: AWS key id shape (AKIA and ASIA) is detected and masked', (t) => {
  const dir = tempDir(t);
  for (const secret of [awsLong(), awsTemp()]) {
    const f = join(dir, `aws-${secret.slice(0, 4)}.md`);
    writeFileSync(f, `note\naccess id ${secret} end\n`);
    const r = runScanner(['--files', f]);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /aws-key-id/);
    assert.match(r.out, /:2 /);
    assertNoLeak(r.out, secret);
  }
  const doc = join(dir, 'doc-example.md');
  writeFileSync(doc, `${['AK', 'IA'].join('')}IOSFODNN7EXAMPLE and secret_access_key=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY\n`);
  assert.equal(runScanner(['--files', doc]).status, 0);
  const near = join(dir, 'near.md');
  writeFileSync(near, `${['AK', 'IA'].join('')}SHORT and X${awsLong()}\n`);
  assert.equal(runScanner(['--files', near]).status, 0);
});

test('rules: PEM private key header is detected for plain, RSA and OpenSSH forms', (t) => {
  const dir = tempDir(t);
  for (const kind of ['', 'RSA ', 'EC ', 'OPENSSH ']) {
    const f = join(dir, `pem-${kind.trim() || 'plain'}.md`);
    writeFileSync(f, `before\n${pemHeader(kind)}\nbody\n`);
    const r = runScanner(['--files', f]);
    assert.equal(r.status, 1, `${kind}: ${r.out}`);
    assert.match(r.out, /private-key-header/);
    assert.match(r.out, /:2 /);
  }
  const prose = join(dir, 'prose.md');
  writeFileSync(prose, `the rule detects a private key header shape, quoted as \`${pemHeader('PGP ')}\` in prose\n`);
  assert.equal(runScanner(['--files', prose]).status, 0);
});

test('rules: bounded high-entropy rule flags assigned secret values but not hashes, placeholders or prose', (t) => {
  const dir = tempDir(t);
  const secret = entropyValue();
  const bad = join(dir, 'bad.md');
  writeFileSync(bad, `client_secret = "${secret}"\n`);
  const r = runScanner(['--files', bad]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /high-entropy-secret/);
  assertNoLeak(r.out, secret);

  const good = join(dir, 'good.md');
  writeFileSync(good, [
    `token: ${'a1b2c3d4'.repeat(8)}`,
    'secret = <REDACTED_KEY>',
    `commit sha ${'0123456789abcdef'.repeat(2)}0123456789abcdef01234567`,
    'password: correct-horse-battery-staple-is-just-prose-words',
    `unrelated = ${secret}`,
    '',
  ].join('\n'));
  const g = runScanner(['--files', good]);
  assert.equal(g.status, 0, g.out);
});

test('real mailbox and queue trees scan clean when present (skipped in sparse checkouts)', (t) => {
  if (!existsSync(join(REPO_ROOT, '_docs/agent-mailbox'))) { t.skip('no mailbox tree in this checkout'); return; }
  const r = runScanner(['--root', REPO_ROOT]);
  assert.equal(r.status, 0, r.out);
});

test('F2: key added in one pushed commit and redacted in the next is refused by the hook', (t) => {
  const { bare, work } = initRepo(t);
  git(work, ['checkout', '-q', '-b', 'topic']);
  const secret = projKey();
  writeFileSync(join(work, '_docs/agent-mailbox/leak.md'), `key ${secret}\n`);
  git(work, ['add', '-A']); git(work, ['commit', '-q', '-m', 'add key']);
  writeFileSync(join(work, '_docs/agent-mailbox/leak.md'), 'key <REDACTED_KEY>\n');
  git(work, ['add', '-A']); git(work, ['commit', '-q', '-m', 'redact key']);
  const p = spawnSync('git', ['push', '-u', 'origin', 'topic'], { cwd: work, encoding: 'utf8' });
  assert.notEqual(p.status, 0, `${p.stdout}${p.stderr}`);
  assertNoLeak(`${p.stdout}${p.stderr}`, secret);
  assert.equal(git(bare, ['for-each-ref', '--format=%(refname)', 'refs/heads/topic']), '');
});

test('F2: key added then file deleted within one push is refused (update of existing branch)', (t) => {
  const { work } = initRepo(t);
  git(work, ['checkout', '-q', '-b', 'topic']);
  writeFileSync(join(work, '_docs/agent-mailbox/ok.md'), 'fine\n');
  git(work, ['add', '-A']); git(work, ['commit', '-q', '-m', 'ok']);
  assert.equal(spawnSync('git', ['push', '-u', 'origin', 'topic'], { cwd: work, encoding: 'utf8' }).status, 0);
  writeFileSync(join(work, '_docs/agent-mailbox/tmp.md'), `${anthKey()}\n`);
  git(work, ['add', '-A']); git(work, ['commit', '-q', '-m', 'add']);
  git(work, ['rm', '-q', '_docs/agent-mailbox/tmp.md']); git(work, ['commit', '-q', '-m', 'remove']);
  const p = spawnSync('git', ['push', 'origin', 'topic'], { cwd: work, encoding: 'utf8' });
  assert.notEqual(p.status, 0, `${p.stdout}${p.stderr}`);
});

test('F3: hook refuses the push when the scanner is missing in a repo checkout and still runs for fixtures without package.json', (t) => {
  const { work } = initRepo(t);
  git(work, ['checkout', '-q', '-b', 'topic']);
  git(work, ['rm', '-q', 'scripts/ci/mailbox-secret-scan.mjs']);
  git(work, ['commit', '-q', '-m', 'remove scanner']);
  const p = spawnSync('git', ['push', '-u', 'origin', 'topic'], { cwd: work, encoding: 'utf8' });
  assert.notEqual(p.status, 0, `${p.stdout}${p.stderr}`);
  assert.match(`${p.stdout}${p.stderr}`, /pre-push REFUSED: .*mailbox-secret-scan\.mjs is missing/);
});

test('F4: custom diff.dstPrefix config cannot hide an added key', (t) => {
  const { work, baseSha } = initRepo(t);
  git(work, ['config', 'diff.dstPrefix', 'zz/']);
  writeFileSync(join(work, '_docs/agent-mailbox/a.md'), `${projKey()}\n`);
  git(work, ['add', '-A']); git(work, ['commit', '-q', '-m', 'k']);
  const r = runScanner(['--diff', baseSha, 'HEAD', '--root', work]);
  assert.equal(r.status, 1, r.out);
});

test('F5: pure rename of a key-bearing file into the mailbox is scanned', (t) => {
  const { work } = initRepo(t);
  writeFileSync(join(work, '_docs/notes.md'), `${projKey()}\n`);
  git(work, ['add', '-A']); git(work, ['commit', '-q', '-m', 'outside']);
  const mid = git(work, ['rev-parse', 'HEAD']);
  git(work, ['mv', '_docs/notes.md', '_docs/agent-mailbox/notes.md']);
  git(work, ['commit', '-q', '-m', 'rename']);
  const r = runScanner(['--diff', mid, 'HEAD', '--root', work]);
  assert.equal(r.status, 1, r.out);
});

function runHook(work, bare, input, env = process.env) {
  const r = spawnSync('bash', [join(work, '.githooks/pre-push'), 'origin', bare], { cwd: work, encoding: 'utf8', input, env });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

test('Q-095 note 2: an operational scanner error (exit 2) refuses the push without claiming a key hit', (t) => {
  const { bare, work } = initRepo(t);
  const lsha = git(work, ['rev-parse', 'HEAD']);
  const unknownRemote = '1'.repeat(40);
  const r = runHook(work, bare, `refs/heads/topic ${lsha} refs/heads/topic ${unknownRemote}\n`);
  assert.notEqual(r.status, 0, r.out);
  assert.match(r.out, /mailbox-secret-scan: git cat-file failed/);
  assert.match(r.out, /pre-push REFUSED: mailbox key scan could not run \(scanner exit 2\)/);
  assert.doesNotMatch(r.out, /provider-key-shaped value/);
});

test('Q-095 note 2: node missing from PATH refuses the push as an operational error, not a key hit', (t) => {
  const { bare, work } = initRepo(t);
  const bin = tempDir(t, 'q095-bin-');
  for (const tool of ['git', 'mktemp', 'cat', 'rm', 'bash']) {
    const p = spawnSync('bash', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).stdout.trim();
    assert.ok(p, `${tool} not found`);
    symlinkSync(p, join(bin, tool));
  }
  const lsha = git(work, ['rev-parse', 'HEAD']);
  const r = runHook(work, bare, `refs/heads/topic ${lsha} refs/heads/topic ${ZERO}\n`, { ...process.env, PATH: bin });
  assert.notEqual(r.status, 0, r.out);
  assert.match(r.out, /pre-push REFUSED: mailbox key scan could not run \(scanner exit 127\)/);
  assert.doesNotMatch(r.out, /provider-key-shaped value/);
});

test('Q-095 note 2: a real key hit still prints the key-shaped refusal', (t) => {
  const { bare, work, baseSha } = initRepo(t);
  writeFileSync(join(work, '_docs/agent-mailbox/k.md'), `${projKey()}\n`);
  git(work, ['add', '-A']); git(work, ['commit', '-q', '-m', 'k']);
  const lsha = git(work, ['rev-parse', 'HEAD']);
  const r = runHook(work, bare, `refs/heads/topic ${lsha} refs/heads/topic ${baseSha}\n`);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /provider-key-shaped value/);
  assert.doesNotMatch(r.out, /could not run/);
});

const quotedNames = process.platform === 'win32' ? [] : ['quo"te.md', 'back\\slash.md', 'tab\tname.md', 'new\nline.md'];

test('Q-095 note 3: mailbox files whose names git C-quotes are still scanned (diff and real push)', (t) => {
  for (const name of quotedNames) {
    const { bare, work, baseSha } = initRepo(t);
    git(work, ['checkout', '-q', '-b', 'topic']);
    writeFileSync(join(work, '_docs/agent-mailbox', name), `intro\n${projKey()}\n`);
    git(work, ['add', '-A']); git(work, ['commit', '-q', '-m', 'k']);
    const r = runScanner(['--diff', baseSha, 'HEAD', '--root', work]);
    assert.equal(r.status, 1, `${JSON.stringify(name)}: ${r.out}`);
    assert.ok(r.out.includes(`_docs/agent-mailbox/${name}:2`), `${JSON.stringify(name)}: ${r.out}`);
    const p = spawnSync('git', ['push', '-u', 'origin', 'topic'], { cwd: work, encoding: 'utf8' });
    assert.notEqual(p.status, 0, `${JSON.stringify(name)}: ${p.stdout}${p.stderr}`);
    assert.equal(git(bare, ['for-each-ref', '--format=%(refname)', 'refs/heads/topic']), '');
  }
});

test('Q-095 note 3: quoted diff headers with escapes and octal bytes resolve to the real path', async () => {
  const { parseAddedLines } = await import(SCANNER);
  const diff = (header) => ['diff --git x y', '--- /dev/null', header, '@@ -0,0 +1 @@', '+line'].join('\n');
  assert.deepEqual(parseAddedLines(diff('+++ "b/_docs/agent-mailbox/q\\"t\\\\b\\tc.md"')).map((r) => r.file), ['_docs/agent-mailbox/q"t\\b\tc.md']);
  assert.deepEqual(parseAddedLines(diff('+++ "b/_docs/agent-queue/\\303\\274.md"')).map((r) => r.file), ['_docs/agent-queue/\u00fc.md']);
  assert.deepEqual(parseAddedLines(diff('+++ b/_docs/agent-mailbox/sp ace.md\t')).map((r) => r.file), ['_docs/agent-mailbox/sp ace.md']);
  assert.deepEqual(parseAddedLines(diff('+++ "b/outside/\\"x.md"')), []);
});
