import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, chmodSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const D = '_docs/agent-mailbox';

// Bare origin + working clone + private HOME (cursor store). Returns helpers.
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'mbwatch-'));
  const origin = join(root, 'origin.git'), work = join(root, 'work'), home = join(root, 'home');
  mkdirSync(home);
  const git = (...a) => execFileSync('git', a, { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['clone', '-q', origin, work], { stdio: 'ignore' });
  git('config', 'user.email', 't@example.test'); git('config', 'user.name', 't');
  mkdirSync(join(work, 'scripts')); mkdirSync(join(work, D), { recursive: true });
  copyFileSync(join(HERE, 'mailbox-watch.sh'), join(work, 'scripts/mailbox-watch.sh')); chmodSync(join(work, 'scripts/mailbox-watch.sh'), 0o755);
  writeFileSync(join(work, D, 'README.md'), 'x\n');
  git('add', '-A'); git('commit', '-qm', 'base'); git('push', '-q', 'origin', 'HEAD:main'); git('fetch', '-q', 'origin');
  const base = git('rev-parse', 'origin/main').trim();
  const env = { ...process.env, HOME: home }; delete env.MAILBOX_ALIASES;
  const send = (name, { from = 'deepseek', to = 'x', cc, type = 'FYI', subject = 'hello', body = 'b' } = {}) => {
    writeFileSync(join(work, D, name), `---\nfrom: ${from}\nto: ${to}\n${cc ? `cc: ${cc}\n` : ''}type: ${type}\nsubject: ${subject}\n---\n${body}\n`);
    git('add', '-A'); git('commit', '-qm', name); git('push', '-q', 'origin', 'HEAD:main');
  };
  const run = (args, extraEnv = {}) => spawnSync('bash', ['scripts/mailbox-watch.sh', ...args], { cwd: work, encoding: 'utf8', env: { ...env, ...extraEnv } });
  const setCursor = (agent) => { mkdirSync(join(home, '.kiorly-mailbox'), { recursive: true }); writeFileSync(join(home, '.kiorly-mailbox', `${agent}.cursor`), base + '\n'); };
  const cursor = (agent) => readFileSync(join(home, '.kiorly-mailbox', `${agent}.cursor`), 'utf8').trim();
  return { run, send, setCursor, cursor, git, base, work, home };
}
const names = (r) => [...r.stdout.matchAll(/NEW for \S+: (\S+)/g)].map((m) => m[1]);
const A = ['claude-coordinator', '--alias', 'claude', '--alias', 'coordinator', '--once'];

test('legacy call unchanged: matches -to-<agent>, -to-all, cc; ignores others; cursor advances; exit 10', () => {
  const f = fixture(); f.setCursor('claude-coordinator');
  f.send('20261225T0001Z-a-to-claude-coordinator-X.md');
  f.send('20261225T0002Z-a-to-all.md');
  f.send('20261225T0003Z-a-to-kimi-X.md', { cc: 'claude-coordinator' });
  f.send('20261225T0004Z-a-to-claude-TEST-abc.md');
  const r = f.run(['claude-coordinator', '--once']);
  assert.equal(r.status, 10);
  assert.deepEqual(names(r), ['20261225T0001Z-a-to-claude-coordinator-X.md', '20261225T0002Z-a-to-all.md', '20261225T0003Z-a-to-kimi-X.md']);
  assert.equal(f.cursor('claude-coordinator'), f.git('rev-parse', 'origin/main').trim());
});

test('aliases: to-claude-TEST-... and to-claude-coordinator-... match; to-claude-w318-... does not', () => {
  const f = fixture(); f.setCursor('claude-coordinator');
  f.send('20261225T0001Z-deepseek-to-claude-TEST-abc123-preflight-G06-PARTIAL.md');
  f.send('20261225T0002Z-kimi-to-claude-coordinator-ACK.md');
  f.send('20261225T0003Z-deepseek-to-claude-w318-REQUEST.md');
  f.send('20261225T0004Z-deepseek-to-claude-w433-REQUEST.md');
  f.send('20261225T0005Z-deepseek-to-claude-kimi-REQUEST.md');
  f.send('20261225T0006Z-x-to-coordinator-X.md');
  const r = f.run(A);
  assert.deepEqual(names(r), ['20261225T0001Z-deepseek-to-claude-TEST-abc123-preflight-G06-PARTIAL.md', '20261225T0002Z-kimi-to-claude-coordinator-ACK.md', '20261225T0006Z-x-to-coordinator-X.md']);
});

test('aliases: front-matter to:/cc: naming an alias matches, but to: claude-w318 alone does not; cc naming me wins', () => {
  const f = fixture(); f.setCursor('claude-coordinator');
  f.send('20261225T0001Z-a-to-zzz-A.md', { to: 'claude', cc: 'all' });
  f.send('20261225T0002Z-a-to-zzz-B.md', { to: 'claude-w318', cc: 'kimi' });
  f.send('20261225T0003Z-a-to-zzz-C.md', { to: 'claude-w318', cc: 'claude-coordinator' });
  f.send('20261225T0004Z-a-to-zzz-D.md', { to: 'kimi', cc: 'coordinator, deepseek' });
  f.send('20261225T0005Z-a-to-zzz-E.md', { to: 'claudette', cc: 'wallace' });
  const r = f.run(A);
  assert.deepEqual(names(r).map((n) => n.replace(/^\d{8}T\d{4}Z-/, '')), ['a-to-zzz-A.md', 'a-to-zzz-C.md', 'a-to-zzz-D.md']);
});

test('MAILBOX_ALIASES env equals --alias flags; a single cursor serves all names', () => {
  const f = fixture(); f.setCursor('claude-coordinator');
  f.send('20261225T0001Z-deepseek-to-claude-TEST-abc.md');
  const r = f.run(['claude-coordinator', '--once'], { MAILBOX_ALIASES: 'claude,coordinator' });
  assert.deepEqual(names(r), ['20261225T0001Z-deepseek-to-claude-TEST-abc.md']);
  assert.equal(existsSync(join(f.home, '.kiorly-mailbox', 'claude.cursor')), false);
});

test('IDLE-AGENT: ask-next / READY_FOR_ASSIGNMENT / queue empty print the notice with the sender; no body leaks', () => {
  const f = fixture(); f.setCursor('claude-coordinator');
  f.send('20261225T0001Z-deepseek-to-claude-coordinator-FYI-DONE-ask-next.md', { from: 'deepseek', subject: 'done, ask next' , body: 'SECRET-BODY-LINE'});
  f.send('20261225T0002Z-kimi-to-claude-coordinator-FYI.md', { from: 'kimi', type: 'READY_FOR_ASSIGNMENT' });
  f.send('20261225T0003Z-aa724-to-claude-coordinator-FYI.md', { from: 'aa724', subject: 'Queue empty' });
  f.send('20261225T0004Z-w9-to-claude-coordinator-FYI.md', { from: 'w9', body: 'my queue-empty now' });
  f.send('20261225T0005Z-w8-to-claude-coordinator-FYI.md', { from: 'w8', subject: 'plain status' });
  const r = f.run(A);
  const idle = [...r.stdout.matchAll(/IDLE-AGENT (\S+): assign work/g)].map((m) => m[1]);
  assert.deepEqual(idle, ['deepseek', 'kimi', 'aa724', 'w9']);
  assert.doesNotMatch(r.stdout, /SECRET-BODY-LINE/);
});

test('IDLE-AGENT is not raised for my own message, nor for non-coordinator agents on unrelated mail', () => {
  const f = fixture(); f.setCursor('claude-coordinator'); f.setCursor('w1');
  f.send('20261225T0001Z-claude-coordinator-to-deepseek-ASSIGN.md', { from: 'claude-coordinator', to: 'deepseek', subject: 'ask next answered' });
  assert.doesNotMatch(f.run(A).stdout, /IDLE-AGENT/);
  f.send('20261225T0002Z-deepseek-to-claude-w9-FYI.md', { subject: 'ask next' });
  assert.doesNotMatch(f.run(['w1', '--once']).stdout, /IDLE-AGENT/);
});

test('--peek keeps the cursor; --alias without value and --watch fail', () => {
  const f = fixture(); f.setCursor('claude-coordinator');
  f.send('20261225T0001Z-a-to-claude-TEST-x.md');
  const r = f.run([...A, '--peek']);
  assert.equal(r.status, 10); assert.equal(f.cursor('claude-coordinator'), f.base);
  assert.equal(f.run(['claude-coordinator', '--alias']).status, 2);
  assert.equal(f.run(['claude-coordinator', '--watch']).status, 2);
});

test('IDLE-AGENT reaches a coordinator-named agent even when the idle FYI is addressed to another agent', () => {
  const f = fixture(); f.setCursor('claude-coordinator');
  f.send('20261225T0001Z-deepseek-to-claude-w318-FYI-ask-next.md', { from: 'deepseek', to: 'claude-w318', subject: 'ask next' });
  const r = f.run(A);
  assert.deepEqual(names(r), []);
  assert.match(r.stdout, /IDLE-AGENT deepseek: assign work/);
});
import './mailbox-trigger.test.mjs'; // trigger-fix tests (detect by tree, notify only for pushed single files)
