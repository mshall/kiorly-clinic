import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, chmodSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const F = '_docs/agent-mailbox/20261223T0000Z-claude-t-to-all.md';

function fixture({ dispatchFails = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'mbnotify-'));
  const work = join(root, 'work'), bin = join(root, 'bin');
  mkdirSync(bin); mkdirSync(join(work, 'scripts'), { recursive: true }); mkdirSync(join(work, '_docs/agent-mailbox'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: work });
  copyFileSync(join(HERE, 'mailbox-notify.sh'), join(work, 'scripts/mailbox-notify.sh')); chmodSync(join(work, 'scripts/mailbox-notify.sh'), 0o755);
  writeFileSync(join(work, F), '---\nfrom: t\nto: all\ntype: FYI\nsubject: hello\n---\nx\n');
  const origin = join(root, 'origin.git'); execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd });
  g(work, 'remote', 'add', 'origin', origin); g(work, 'add', '-A'); g(work, 'commit', '-qm', 'init'); g(work, 'push', '-q', 'origin', 'main');
  const log = join(root, 'gh.log');
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash
echo "$*" >> "${log}"
case "$1 $2" in
  "workflow run") ${dispatchFails ? 'exit 1' : 'exit 0'};;
  "issue comment") exit 0;;
  *) echo "unexpected gh $*" >&2; exit 9;;
esac
`);
  chmodSync(join(bin, 'gh'), 0o755);
  const run = (...args) => spawnSync('bash', ['scripts/mailbox-notify.sh', ...args], { cwd: work, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []);
  return { run, calls, work };
}

test('default behaviour: dispatch the bot workflow and post no direct comment', () => {
  const f = fixture(); const r = f.run(F);
  assert.equal(r.status, 0); assert.match(r.stdout, /dispatched via bot/);
  const c = f.calls(); assert.equal(c.length, 1);
  assert.equal(c[0], `workflow run mailbox-event.yml -R mshall/kiorly-clinic --ref main -f file=${F} -f issue=1019`);
});
test('--direct posts one issue comment and does not dispatch the workflow', () => {
  const f = fixture(); const r = f.run('--direct', F);
  assert.equal(r.status, 0); const c = f.calls();
  assert.equal(c.length, 1); assert.match(c[0], /^issue comment 1019 -R mshall\/kiorly-clinic -b MAILBOX FYI \| from t \| to all .*subject: hello \| file: _docs\/agent-mailbox\//);
});
test('--via-bot dispatches the workflow and posts no direct comment', () => {
  const f = fixture(); const r = f.run('--via-bot', F, '419');
  assert.equal(r.status, 0); assert.match(r.stdout, /dispatched via bot/);
  const c = f.calls(); assert.equal(c.length, 1);
  assert.equal(c[0], `workflow run mailbox-event.yml -R mshall/kiorly-clinic --ref main -f file=${F} -f issue=419`);
});
test('--via-bot works after the path and with an absolute path (sent repo-relative)', () => {
  const f = fixture(); const abs = join(execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: f.work, encoding: 'utf8' }).trim(), F);
  const r = f.run(abs, '--via-bot'); assert.equal(r.status, 0, r.stderr);
  assert.match(f.calls()[0], new RegExp(`-f file=${F} -f issue=1019$`));
});
test('absolute path to a mailbox file OUTSIDE the checkout (temp clone) is sent as the canonical repo-relative path', () => {
  const f = fixture(); const other = join(mkdtempSync(join(tmpdir(), 'kmbox-other-')), 'clone');
  execFileSync('git', ['clone', '-q', join(f.work, '..', 'origin.git'), other]); mkdirSync(join(other, '_docs/agent-mailbox'), { recursive: true });
  const abs = join(other, '_docs/agent-mailbox/20261230T0000Z-claude-t-to-all.md'); writeFileSync(abs, '---\nfrom: t\nto: all\ntype: FYI\nsubject: hello\n---\nx\n');
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: other }); g('add', '-A'); g('commit', '-qm', 'mail'); g('push', '-q', 'origin', 'main');
  const r = f.run(abs); assert.equal(r.status, 0, r.stderr);
  assert.equal(f.calls()[0], 'workflow run mailbox-event.yml -R mshall/kiorly-clinic --ref main -f file=_docs/agent-mailbox/20261230T0000Z-claude-t-to-all.md -f issue=1019');
});
test('absolute path that is NOT under an _docs/agent-mailbox directory is refused before any post (guard, exit 4)', () => {
  const f = fixture(); const other = mkdtempSync(join(tmpdir(), 'kmbox-other-')); const abs = join(other, 'notes.md'); writeFileSync(abs, '---\nfrom: t\n---\n');
  const r = f.run(abs); assert.equal(r.status, 4, r.stderr); assert.deepEqual(f.calls(), []);
});
test('--via-bot falls back to the direct comment when dispatch fails', () => {
  const f = fixture({ dispatchFails: true }); const r = f.run(F, '--via-bot');
  assert.equal(r.status, 0); assert.match(r.stderr, /falling back/);
  const c = f.calls(); assert.equal(c.length, 2); assert.match(c[0], /^workflow run/); assert.match(c[1], /^issue comment 1019/);
});
test('missing path still fails as before', () => { assert.notEqual(fixture().run().status, 0); assert.equal(fixture().run('--via-bot', 'nope.md').status, 2); });
test('workflow file: dispatch only, issues:write only, no secrets, no checkout', () => {
  const y = readFileSync(join(HERE, '../.github/workflows/mailbox-event.yml'), 'utf8');
  assert.match(y, /^on:\n  workflow_dispatch:/m); assert.doesNotMatch(y, /pull_request|push:|schedule:/);
  assert.match(y, /permissions:\n  issues: write\n/); assert.doesNotMatch(y, /secrets\.|actions\/checkout|contents:/);
  assert.match(y, /\^_docs\/agent-mailbox\//);
});

test('denylist guard (D-V): absent file changes nothing; a match blocks before any gh call; override and non-match pass', () => {
  const f = fixture(); const deny = join(f.work, '..', 'deny.txt');
  const env = (extra) => ({ ...process.env, KRIP_DENYLIST: deny, ...extra });
  const runWith = (extra, ...args) => spawnSync('bash', ['scripts/mailbox-notify.sh', ...args], { cwd: f.work, encoding: 'utf8', env: { ...env(extra), PATH: `${join(f.work, '..', 'bin')}:${process.env.PATH}` } });
  let r = runWith({}, F); assert.equal(r.status, 0, 'missing denylist file: unchanged'); assert.equal(f.calls().length, 1);
  writeFileSync(deny, '# comment\n\nunlisted-term\nHELLO\n');
  r = runWith({}, F); assert.equal(r.status, 3); assert.match(r.stderr, /line 4/); assert.doesNotMatch(r.stderr + r.stdout, /hello/i); assert.equal(f.calls().length, 1, 'no new gh call');
  r = runWith({ MAILBOX_NOTIFY_ALLOW_DENYLIST: '1' }, F); assert.equal(r.status, 0); assert.equal(f.calls().length, 2);
  writeFileSync(deny, 'nomatch-xyz\n'); r = runWith({}, F); assert.equal(r.status, 0);
});
test('default events issue is 1019 and an explicit issue number still overrides it (795 and 418 are read-only history)', () => {
  const f = fixture(); assert.equal(f.run(F).status, 0); assert.match(f.calls()[0], /-f issue=1019$/);
  const g = fixture(); assert.equal(g.run(F, '418').status, 0); assert.match(g.calls()[0], /-f issue=418$/);
  const h = fixture(); assert.equal(h.run('--direct', F, '418').status, 0); assert.match(h.calls()[0], /^issue comment 418 /);
  assert.match(readFileSync(join(HERE, '../.github/workflows/mailbox-event.yml'), 'utf8'), /default: "1019"/);
});
