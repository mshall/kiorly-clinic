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
