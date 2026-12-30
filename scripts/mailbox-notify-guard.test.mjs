import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, chmodSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Hermetic: a local bare repo stands in for origin, gh is a stub that only logs. No network, no real GitHub.
const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = process.env.MAILBOX_NOTIFY_UNDER_TEST || join(HERE, 'mailbox-notify.sh');
const REL = '_docs/agent-mailbox/20261230T0000Z-claude-t-to-all-REQUEST-guard.md';
const BODY = '---\nfrom: t\nto: all\ntype: FYI\nsubject: hello\n---\nx\n';
const MSG = /^NOT SENT: the mailbox file must be under _docs\/agent-mailbox\/, be non-empty, and be pushed to origin\/main with identical content\. Push it first, then run this once more\.\n$/;
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' });

function fixture({ pushed = true, body = BODY, rel = REL, localBody = body } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'mbguard-'));
  const origin = join(root, 'origin.git'), work = join(root, 'work'), bin = join(root, 'bin'), log = join(root, 'gh.log');
  mkdirSync(bin); mkdirSync(join(work, 'scripts'), { recursive: true }); mkdirSync(join(work, dirname(rel)), { recursive: true });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: work });
  git(work, 'remote', 'add', 'origin', origin);
  copyFileSync(SCRIPT, join(work, 'scripts/mailbox-notify.sh')); chmodSync(join(work, 'scripts/mailbox-notify.sh'), 0o755);
  writeFileSync(join(work, 'README.md'), 'r\n'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'base'); git(work, 'push', '-q', 'origin', 'main');
  if (pushed) { writeFileSync(join(work, rel), body); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'mail'); git(work, 'push', '-q', 'origin', 'main'); }
  writeFileSync(join(work, rel), localBody);
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash\necho "$*" >> "${log}"\nexit 0\n`); chmodSync(join(bin, 'gh'), 0o755);
  const run = (...args) => spawnSync('bash', ['scripts/mailbox-notify.sh', ...args], { cwd: work, encoding: 'utf8', env: { ...process.env, KRIP_DENYLIST: join(root, 'none.txt'), PATH: `${bin}:${process.env.PATH}` } });
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []);
  return { run, calls, work, root };
}
const refused = (r, f) => { assert.equal(r.status, 4, r.stderr); assert.match(r.stderr, MSG); assert.equal(r.stdout, ''); assert.deepEqual(f.calls(), [], 'nothing posted'); };

test('happy path: pushed file with identical content dispatches the bot workflow once (default) and --direct posts one comment', () => {
  const f = fixture(); const r = f.run(REL); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /dispatched via bot/); assert.equal(f.calls().length, 1);
  const g = fixture(); assert.equal(g.run('--direct', REL, '419').status, 0); assert.match(g.calls()[0], /^issue comment 419 /);
});
test('refuses (exit 4, fixed message, no post) when the file is not on origin/main, for the bot and the direct path', () => {
  for (const flag of [[], ['--direct']]) { const f = fixture({ pushed: false }); refused(f.run(...flag, REL), f); }
});
test('refuses when the working file differs from the pushed content (edited or amended after the push)', () => {
  const f = fixture({ localBody: BODY + 'edited\n' }); refused(f.run(REL), f);
  const g = fixture({ localBody: BODY + 'edited\n' }); refused(g.run('--direct', REL), g);
});
test('refuses a path outside _docs/agent-mailbox even when it is pushed', () => {
  const rel = 'docs/20261230T0000Z-claude-t-to-all.md'; const f = fixture({ rel }); refused(f.run(rel), f);
  const rel2 = '_docs/agent-mailbox/sub/20261230T0000Z-claude-t-to-all.md'; const g = fixture({ rel: rel2 }); refused(g.run(rel2), g);
  const rel3 = '20261230T0000Z-claude-t-to-all.md'; const i = fixture({ rel: rel3 }); refused(i.run(rel3), i);
  const h = fixture(); refused(h.run(`_docs/agent-mailbox/../agent-mailbox/${REL.split('/')[2]}`), h);
});
test('refuses an empty file, but keeps accepting pushed files with bullet-style or no front matter (51 of the last 400 real files)', () => {
  const f = fixture({ body: '' }); refused(f.run(REL), f);
  for (const body of ['# T\n\n- from: a\n- to: b\n', 'no header at all\n']) { const g = fixture({ body }); assert.equal(g.run(REL).status, 0); assert.equal(g.calls().length, 1); }
});
test('MAILBOX_NOTIFY_SKIP_PUSH_CHECK=1 skips only the origin/main check, not path or content', () => {
  const f = fixture({ pushed: false }); process.env.MAILBOX_NOTIFY_SKIP_PUSH_CHECK = '1';
  try { assert.equal(f.run(REL).status, 0); const rel = 'x/a.md'; const g = fixture({ pushed: false, rel }); refused(g.run(rel), g); } finally { delete process.env.MAILBOX_NOTIFY_SKIP_PUSH_CHECK; }
});
test('fetches origin first: a file pushed by another clone (stale local origin/main) is accepted', () => {
  const f = fixture({ pushed: false }); const origin = join(f.root, 'origin.git'); const other = join(f.root, 'other');
  execFileSync('git', ['clone', '-q', origin, other]); mkdirSync(join(other, '_docs/agent-mailbox'), { recursive: true });
  writeFileSync(join(other, REL), BODY); git(other, 'add', '-A'); git(other, 'commit', '-qm', 'mail'); git(other, 'push', '-q', 'origin', 'main');
  const r = f.run(REL); assert.equal(r.status, 0, r.stderr); assert.equal(f.calls().length, 1);
});
