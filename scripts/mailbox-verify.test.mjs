import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, chmodSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const sh = (cwd, cmd, args) => execFileSync(cmd, args, { cwd, stdio: 'pipe', encoding: 'utf8' });

// Temp repo with a bare origin, N mailbox files, and a stub `gh` backed by a comments file.
function fixture(n, preCommented = 0) {
  const root = mkdtempSync(join(tmpdir(), 'mbverify-'));
  const origin = join(root, 'origin.git'), work = join(root, 'work'), bin = join(root, 'bin');
  mkdirSync(bin); mkdirSync(join(work, 'scripts'), { recursive: true }); mkdirSync(join(work, '_docs/agent-mailbox'), { recursive: true });
  sh(root, 'git', ['init', '-q', '--bare', '-b', 'main', origin]);
  sh(work, 'git', ['init', '-q', '-b', 'main']);
  sh(work, 'git', ['config', 'user.email', 't@t']); sh(work, 'git', ['config', 'user.name', 't']);
  for (const f of ['mailbox-verify.sh', 'mailbox-notify.sh']) { copyFileSync(join(HERE, f), join(work, 'scripts', f)); chmodSync(join(work, 'scripts', f), 0o755); }
  const names = [];
  for (let i = 0; i < n; i++) {
    const name = `20261228T${String(i).padStart(4, '0')}Z-claude-t-to-all.md`; names.push(name);
    writeFileSync(join(work, '_docs/agent-mailbox', name), `---\nfrom: t\nto: all\ntype: FYI\nsubject: s${i}\n---\nx\n`);
  }
  writeFileSync(join(work, '_docs/agent-mailbox/README.md'), 'r');
  sh(work, 'git', ['add', '-A']); sh(work, 'git', ['commit', '-q', '-m', 'init']);
  sh(work, 'git', ['remote', 'add', 'origin', origin]); sh(work, 'git', ['push', '-q', 'origin', 'main']);
  const comments = join(root, 'comments.txt');
  writeFileSync(comments, names.slice(0, preCommented).map((x) => `MAILBOX FYI | file: _docs/agent-mailbox/${x} | sha: abc`).join('\n') + '\n');
  const log = join(root, 'gh.log');
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash
echo "$*" >> "${log}"
case "$*" in
  "api repos/mshall/kiorly-clinic/issues/795 "*|"api repos/mshall/kiorly-clinic/issues/418 "*) echo "open 1";;
  "api --paginate "*) cat "${comments}";;
  "issue comment "*) while [ $# -gt 0 ]; do [ "$1" = -b ] && echo "$2" >> "${comments}"; shift; done;;
  *) echo "unexpected gh $*" >&2; exit 9;;
esac
`);
  chmodSync(join(bin, 'gh'), 0o755);
  const run = (...args) => spawnSync('bash', ['scripts/mailbox-verify.sh', ...args], { cwd: work, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  const posts = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((l) => l.startsWith('issue comment')).length : 0);
  return { run, posts, names };
}

test('without --fix it only reports and never posts', () => {
  const f = fixture(3, 1);
  const r = f.run('--since', '20261223T0000Z');
  assert.equal(r.status, 1); assert.equal((r.stdout.match(/^MISSING/gm) || []).length, 2); assert.equal(f.posts(), 0);
});
test('--fix --dry-run prints what it would post and posts nothing', () => {
  const f = fixture(3, 1);
  const r = f.run('--fix', '--dry-run');
  assert.match(r.stdout, /DRY-RUN/); assert.equal(f.posts(), 0);
});
test('--dry-run alone is a usage error', () => { assert.equal(fixture(1).run('--dry-run').status, 2); });
test('--fix posts via mailbox-notify.sh once per missing file and is idempotent', () => {
  const f = fixture(4, 1);
  const r1 = f.run('--fix');
  assert.equal(r1.status, 0, r1.stdout + r1.stderr); assert.equal(f.posts(), 3);
  const r2 = f.run('--fix');
  assert.equal(r2.status, 0); assert.equal(f.posts(), 3); assert.match(r2.stdout, /0 missing/);
});
test('--fix refuses to post more than 30 comments per run', () => {
  const f = fixture(35, 0);
  const r1 = f.run('--fix');
  assert.equal(f.posts(), 30); assert.equal(r1.status, 1); assert.equal((r1.stdout.match(/^SKIPPED/gm) || []).length, 5);
  f.run('--fix'); assert.equal(f.posts(), 35);
});
test('default audits issue 795; --issue 418 still reads the old events issue', () => {
  const f = fixture(1, 0);
  assert.equal(f.run().status, 1);
  assert.equal(f.run('--issue', '418', '--since', '20261222T1600Z').status, 1);
  const g = readFileSync(join(HERE, 'mailbox-verify.sh'), 'utf8');
  assert.match(g, /ISSUE=795/);
});

// Q-049 additive pre-push secret-scan tests (pure insertions; nothing above changed).
const Q049_HOOK = join(HERE, '..', '.githooks', 'pre-push');
const Q049_SCANNER = join(HERE, 'ci', 'mailbox-secret-scan.mjs');
const Q049_ZERO = '0'.repeat(40);

function q049Secret() {
  return [['s', 'k'].join(''), '-proj-', 'Z3pQ9m'.repeat(5)].join('');
}

function q049Git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function q049Repo(t, { withGuard = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'mbverify-q049-'));
  t.after(async () => {
    const { rmSync } = await import('node:fs');
    rmSync(root, { recursive: true, force: true });
  });
  const work = join(root, 'work');
  mkdirSync(join(work, 'scripts', 'ci'), { recursive: true });
  mkdirSync(join(work, '_docs', 'agent-mailbox'), { recursive: true });
  q049Git(root, ['init', '-q', '-b', 'agent/topic', work]);
  q049Git(work, ['config', 'user.email', 'q049@example.test']);
  q049Git(work, ['config', 'user.name', 'Q049 Hook Test']);
  q049Git(work, ['config', 'commit.gpgsign', 'false']);
  if (withGuard) copyFileSync(join(HERE, 'ci', 'main-push-guard.sh'), join(work, 'scripts', 'ci', 'main-push-guard.sh'));
  if (existsSync(Q049_SCANNER)) copyFileSync(Q049_SCANNER, join(work, 'scripts', 'ci', 'mailbox-secret-scan.mjs'));
  writeFileSync(join(work, '_docs', 'agent-mailbox', 'note.md'), 'clean note\n');
  q049Git(work, ['add', '-A']);
  q049Git(work, ['commit', '-q', '-m', 'clean base']);
  const baseSha = q049Git(work, ['rev-parse', 'HEAD']);
  const runHook = (stdin) => {
    const r = spawnSync('bash', [Q049_HOOK], { cwd: work, input: stdin, encoding: 'utf8' });
    return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  };
  return { work, baseSha, runHook };
}

test('Q-049 pre-push runs main-push-guard first, feeds it stdin, and runs mailbox secret scan before local CI exits', () => {
  const h = readFileSync(Q049_HOOK, 'utf8');
  const guardIdx = h.indexOf('bash "$_guard" "$@"');
  const scanIdx = h.indexOf('mailbox-secret-scan.mjs');
  const skipIdx = h.indexOf('SKIP_CI_TEST');
  assert.ok(guardIdx > 0, 'main-push-guard invocation must remain');
  assert.ok(scanIdx > guardIdx, 'mailbox secret scan must run after main-push-guard');
  assert.ok(scanIdx < skipIdx, 'mailbox secret scan must run before SKIP_CI_TEST early exit');
  assert.ok(h.indexOf('cat >') > 0 && h.indexOf('cat >') < guardIdx, 'stdin must be staged before main-push-guard consumes it');
});

test('Q-049 pre-push stdin refs allow clean push and block newly added mailbox key without printing it', (t) => {
  const { work, baseSha, runHook } = q049Repo(t);
  const lref = 'refs/heads/agent/topic', rref = 'refs/heads/agent/topic';
  const clean = runHook(`${lref} ${baseSha} ${rref} ${Q049_ZERO}\n`);
  assert.equal(clean.status, 0, clean.out);

  const secret = q049Secret();
  writeFileSync(join(work, '_docs', 'agent-mailbox', 'leak.md'), `report key: ${secret}\n`);
  q049Git(work, ['add', '-A']);
  q049Git(work, ['commit', '-q', '-m', 'add synthetic key']);
  const headSha = q049Git(work, ['rev-parse', 'HEAD']);
  const blocked = runHook(`${lref} ${headSha} ${rref} ${baseSha}\n`);
  assert.notEqual(blocked.status, 0, 'push carrying a provider-key shape must fail');
  assert.match(blocked.out, /<REDACTED_KEY>/);
  assert.ok(!blocked.out.includes(secret), 'hook output must never print raw secret');
});

test('Q-049 pre-push ignores branch deletes but blocks pushing the same key commit as an update', (t) => {
  const { work, baseSha, runHook } = q049Repo(t);
  const secret = q049Secret();
  writeFileSync(join(work, '_docs', 'agent-mailbox', 'branch.md'), `${secret}\n`);
  q049Git(work, ['add', '-A']);
  q049Git(work, ['commit', '-q', '-m', 'branch key commit']);
  const headSha = q049Git(work, ['rev-parse', 'HEAD']);
  const del = runHook(`refs/heads/agent/gone ${Q049_ZERO} refs/heads/agent/gone ${headSha}\n`);
  assert.equal(del.status, 0, del.out);
  const upd = runHook(`refs/heads/agent/gone ${headSha} refs/heads/agent/gone ${baseSha}\n`);
  assert.notEqual(upd.status, 0);
});

test('Q-049 pre-push still fails closed when main-push-guard.sh is missing', (t) => {
  const { baseSha, runHook } = q049Repo(t, { withGuard: false });
  const r = runHook(`refs/heads/agent/topic ${baseSha} refs/heads/agent/topic ${Q049_ZERO}\n`);
  assert.notEqual(r.status, 0);
  assert.match(r.out, /main-push-guard\.sh is missing/);
});

// Q-049 revision 2 additive tests (F3 fail-closed scanner policy and F6 real-tree CI coverage).
const Q049_REPO_ROOT = join(HERE, '..');

function q049HookFixture(t, { withScanner, withPackageJson }) {
  const root = mkdtempSync(join(tmpdir(), 'mbverify-f3-'));
  t.after(async () => {
    const { rmSync } = await import('node:fs');
    rmSync(root, { recursive: true, force: true });
  });
  const work = join(root, 'work');
  mkdirSync(join(work, 'scripts', 'ci'), { recursive: true });
  mkdirSync(join(work, '_docs', 'agent-mailbox'), { recursive: true });
  q049Git(root, ['init', '-q', '-b', 'agent/topic', work]);
  q049Git(work, ['config', 'user.email', 'q049@example.test']);
  q049Git(work, ['config', 'user.name', 'Q049 F3 Test']);
  q049Git(work, ['config', 'commit.gpgsign', 'false']);
  copyFileSync(join(HERE, 'ci', 'main-push-guard.sh'), join(work, 'scripts', 'ci', 'main-push-guard.sh'));
  if (withScanner) copyFileSync(Q049_SCANNER, join(work, 'scripts', 'ci', 'mailbox-secret-scan.mjs'));
  if (withPackageJson) writeFileSync(join(work, 'package.json'), '{"name":"f3-fixture","private":true}\n');
  writeFileSync(join(work, '_docs', 'agent-mailbox', 'note.md'), 'clean note\n');
  q049Git(work, ['add', '-A']);
  q049Git(work, ['commit', '-q', '-m', 'clean base']);
  const sha = q049Git(work, ['rev-parse', 'HEAD']);
  return { status: (spawnSync('bash', [Q049_HOOK], { cwd: work, input: `refs/heads/agent/topic ${sha} refs/heads/agent/topic ${Q049_ZERO}\n`, encoding: 'utf8' })) };
}

test('Q-049 F3 hook fails closed when scanner missing in package.json repo and runs when present', (t) => {
  const missing = q049HookFixture(t, { withScanner: false, withPackageJson: true });
  assert.notEqual(missing.status, 0, 'missing scanner in repo with package.json must block push');
  const present = q049HookFixture(t, { withScanner: true, withPackageJson: true });
  assert.equal(present.status, 0, `${present.stdout}\n${present.stderr}`);
});

test('Q-049 F6 default scanner run against real mailbox and queue trees exits 0 (full checkout job)', () => {
  const mbDir = join(Q049_REPO_ROOT, '_docs', 'agent-mailbox');
  const qDir = join(Q049_REPO_ROOT, '_docs', 'agent-queue');
  assert.ok(existsSync(mbDir) && existsSync(qDir), 'expected real _docs/agent-mailbox and _docs/agent-queue in full checkout');
  const r = spawnSync(process.execPath, [Q049_SCANNER, '--root', Q049_REPO_ROOT], { encoding: 'utf8' });
  assert.equal(r.status, 0, `${r.stdout ?? ''}${r.stderr ?? ''}`);
});
