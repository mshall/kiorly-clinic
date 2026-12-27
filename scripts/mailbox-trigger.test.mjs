import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, chmodSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Trigger fix (27 Dec 2026): watch detects files by origin/main tree vs a local seen-list (no issue comments needed);
// notify refuses a file that is not on origin/main yet and refuses more than one file (glob expansion).
const HERE = dirname(fileURLToPath(import.meta.url));
const D = '_docs/agent-mailbox';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'mbtrig-'));
  const origin = join(root, 'origin.git'), work = join(root, 'work'), home = join(root, 'home'), bin = join(root, 'bin');
  mkdirSync(home); mkdirSync(bin);
  const git = (...a) => execFileSync('git', a, { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['clone', '-q', origin, work], { stdio: 'ignore' });
  git('config', 'user.email', 't@example.test'); git('config', 'user.name', 't');
  mkdirSync(join(work, 'scripts')); mkdirSync(join(work, D), { recursive: true });
  for (const s of ['mailbox-watch.sh', 'mailbox-notify.sh', 'mailbox-send.sh']) { copyFileSync(join(HERE, s), join(work, 'scripts', s)); chmodSync(join(work, 'scripts', s), 0o755); }
  writeFileSync(join(work, D, 'README.md'), 'x\n');
  git('add', '-A'); git('commit', '-qm', 'base'); git('push', '-q', 'origin', 'HEAD:main');
  const log = join(root, 'gh.log');
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash\necho "$*" >> "${log}"\nexit 0\n`); chmodSync(join(bin, 'gh'), 0o755);
  const env = { ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}`, MAILBOX_NOTIFY_RETRY_SECS: '0' }; delete env.MAILBOX_ALIASES;
  const write = (name, to = 'x') => writeFileSync(join(work, D, name), `---\nfrom: a\nto: ${to}\ntype: FYI\nsubject: s\n---\nb\n`);
  const send = (name, to) => { write(name, to); git('add', '-A'); git('commit', '-qm', name); git('push', '-q', 'origin', 'HEAD:main'); };
  const watch = (...a) => spawnSync('bash', ['scripts/mailbox-watch.sh', ...a], { cwd: work, encoding: 'utf8', env });
  const notify = (...a) => spawnSync('bash', ['scripts/mailbox-send.sh', ...a], { cwd: work, encoding: 'utf8', env });
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []);
  return { git, write, send, watch, notify, calls, home, work };
}
const names = (r) => [...r.stdout.matchAll(/NEW for \S+: (\S+)/g)].map((m) => m[1]);

test('watch: a file pushed without any notify is found; second run does not replay it; seen-list holds paths', () => {
  const f = fixture(); assert.equal(f.watch('cursor', '--once').status, 0);
  f.send('20261227T0001Z-a-to-cursor-X.md', 'cursor');
  const r = f.watch('cursor', '--once'); assert.equal(r.status, 10); assert.deepEqual(names(r), ['20261227T0001Z-a-to-cursor-X.md']);
  assert.equal(f.watch('cursor', '--once').status, 0);
  assert.match(readFileSync(join(f.home, '.kiorly-mailbox/cursor.seen'), 'utf8'), /_docs\/agent-mailbox\/20261227T0001Z-a-to-cursor-X\.md/);
});
test('watch: migrates from an old commit cursor (no replay of older files, newer ones found) and survives an unreachable cursor SHA', () => {
  const f = fixture(); f.send('20261227T0001Z-a-to-cursor-old.md', 'cursor');
  mkdirSync(join(f.home, '.kiorly-mailbox')); writeFileSync(join(f.home, '.kiorly-mailbox/cursor.cursor'), f.git('rev-parse', 'origin/main').trim() + '\n');
  f.send('20261227T0002Z-a-to-cursor-new.md', 'cursor');
  const r = f.watch('cursor', '--once'); assert.deepEqual(names(r), ['20261227T0002Z-a-to-cursor-new.md']);
  const g = fixture(); mkdirSync(join(g.home, '.kiorly-mailbox')); writeFileSync(join(g.home, '.kiorly-mailbox/cursor.cursor'), 'deadbeef'.repeat(5) + '\n');
  assert.equal(g.watch('cursor', '--once').status, 0); g.send('20261227T0003Z-a-to-cursor-z.md', 'cursor');
  assert.deepEqual(names(g.watch('cursor', '--once')), ['20261227T0003Z-a-to-cursor-z.md']);
});
test('watch: --peek does not mark files as seen', () => {
  const f = fixture(); f.watch('cursor', '--once'); f.send('20261227T0001Z-a-to-cursor-X.md', 'cursor');
  assert.equal(f.watch('cursor', '--once', '--peek').status, 10); assert.equal(f.watch('cursor', '--once').status, 10); assert.equal(f.watch('cursor', '--once').status, 0);
});
test('notify: a file not yet on origin/main is not sent (exit 4); after the push it is sent once', () => {
  const f = fixture(); const n = '20261227T0004Z-a-to-all.md'; f.write(n, 'all');
  const r = f.notify(`${D}/${n}`); assert.equal(r.status, 4); assert.match(r.stderr, /not on origin\/main/); assert.equal(f.calls().length, 0);
  f.git('add', '-A'); f.git('commit', '-qm', n); f.git('push', '-q', 'origin', 'HEAD:main');
  const ok = f.notify(`${D}/${n}`); assert.equal(ok.status, 0, ok.stderr); assert.equal(f.calls().length, 1);
});
test('notify: exactly one file (glob expansion rejected) and a numeric issue', () => {
  const f = fixture(); f.send('20261227T0005Z-a-to-all.md', 'all'); f.send('20261227T0006Z-b-to-all.md', 'all');
  const r = f.notify(`${D}/20261227T0005Z-a-to-all.md`, `${D}/20261227T0006Z-b-to-all.md`); assert.equal(r.status, 2); assert.equal(f.calls().length, 0);
  const g = f.notify(`${D}/20261227T0005Z-a-to-all.md`, '795'); assert.equal(g.status, 0, g.stderr);
  const h = f.notify(`${D}/README.md`); assert.equal(h.status, 2); assert.equal(f.calls().length, 1); // only the valid single-file call posted
});
