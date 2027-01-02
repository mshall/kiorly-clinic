import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, chmodSync, existsSync, symlinkSync } from 'node:fs';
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
const REAL_GIT = execFileSync('bash', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();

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
  // Q-894 L1: the fixture is hermetic — ambient MAILBOX_NOTIFY_* switches from the caller's shell must not leak into the child
  // (FETCH_TIMEOUT=30 would override timeoutdefault; SKIP_PUSH_CHECK=1 or ALLOW_DENYLIST=1 would weaken other guards).
  const cleanEnv = () => { const e = { ...process.env }; for (const k of Object.keys(e)) if (k.startsWith('MAILBOX_NOTIFY_')) delete e[k]; return e; };
  const runIn = (cwd, extraEnv, ...args) => spawnSync('bash', [join(work, 'scripts/mailbox-notify.sh'), ...args], { cwd, encoding: 'utf8', env: { ...cleanEnv(), KRIP_DENYLIST: join(root, 'none.txt'), PATH: `${bin}:${process.env.PATH}`, ...extraEnv } });
  const run = (...args) => runIn(work, {}, ...args);
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []);
  return { run, runIn, calls, work, root, origin };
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
  const f = fixture({ pushed: false });
  assert.equal(f.runIn(f.work, { MAILBOX_NOTIFY_SKIP_PUSH_CHECK: '1' }, REL).status, 0);
  const rel = 'x/a.md'; const g = fixture({ pushed: false, rel });
  refused(g.runIn(g.work, { MAILBOX_NOTIFY_SKIP_PUSH_CHECK: '1' }, rel), g);
});
test('fetches origin first: a file pushed by another clone (stale local origin/main) is accepted', () => {
  const f = fixture({ pushed: false }); const origin = join(f.root, 'origin.git'); const other = join(f.root, 'other');
  execFileSync('git', ['clone', '-q', origin, other]); mkdirSync(join(other, '_docs/agent-mailbox'), { recursive: true });
  writeFileSync(join(other, REL), BODY); git(other, 'add', '-A'); git(other, 'commit', '-qm', 'mail'); git(other, 'push', '-q', 'origin', 'main');
  const r = f.run(REL); assert.equal(r.status, 0, r.stderr); assert.equal(f.calls().length, 1);
});

const abs = (f, rel = REL) => join(f.work, rel);
test('fail CLOSED: fetch failure (origin unreachable, stale origin/main still holds the file) refuses and posts nothing', () => {
  const f = fixture(); git(f.work, 'fetch', '-q', 'origin'); git(f.work, 'remote', 'set-url', 'origin', join(f.root, 'does-not-exist.git'));
  refused(f.run(REL), f); refused(f.run('--direct', REL), f);
});
test('fail CLOSED: fetch that hangs is killed after MAILBOX_NOTIFY_FETCH_TIMEOUT and refuses', () => {
  const f = fixture(); git(f.work, 'remote', 'set-url', 'origin', 'ext::sleep 30');
  const t0 = Date.now(); const r = f.runIn(f.work, { MAILBOX_NOTIFY_FETCH_TIMEOUT: '1', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'protocol.ext.allow', GIT_CONFIG_VALUE_0: 'always' }, REL);
  refused(r, f); assert.ok(Date.now() - t0 < 15000, 'did not wait for the hung fetch');
});
test('fail CLOSED: no origin remote refuses (an unpushed file is not posted)', () => {
  const f = fixture({ pushed: false }); git(f.work, 'remote', 'remove', 'origin'); refused(f.run(REL), f);
});
test('fail CLOSED: remote not named origin refuses', () => {
  const f = fixture({ pushed: false }); git(f.work, 'remote', 'rename', 'origin', 'upstream'); refused(f.run(REL), f);
});
test('fail CLOSED: cwd is not a git repo and the absolute path is an unpushed file in a clone: verified against its own clone and refused', () => {
  const f = fixture({ pushed: false }); const elsewhere = mkdtempSync(join(tmpdir(), 'mbguard-nogit-')); refused(f.runIn(elsewhere, {}, abs(f)), f);
});
test('fail CLOSED: file is not inside any git repo refuses', () => {
  const f = fixture(); const d = mkdtempSync(join(tmpdir(), 'mbguard-norepo-')); mkdirSync(join(d, '_docs/agent-mailbox'), { recursive: true });
  const p = join(d, REL); writeFileSync(p, BODY); refused(f.run(p), f);
});
test('fail CLOSED: unreadable file and symlink refuse', { skip: process.getuid && process.getuid() === 0 }, () => {
  const f = fixture(); chmodSync(abs(f), 0o000); try { refused(f.run(REL), f); } finally { chmodSync(abs(f), 0o644); }
  const g = fixture(); const link = join(g.work, '_docs/agent-mailbox/20261230T0001Z-claude-t-to-all-link.md'); symlinkSync(abs(g), link); refused(g.run(link), g);
});
test('absolute path from a clone in another cwd: accepted when pushed there, verified against that clone (not the cwd repo)', () => {
  const f = fixture(); const elsewhere = mkdtempSync(join(tmpdir(), 'mbguard-nogit-')); const r = f.runIn(elsewhere, {}, abs(f)); assert.equal(r.status, 0, r.stderr);
  assert.equal(f.calls()[0], `workflow run mailbox-event.yml -R mshall/kiorly-clinic --ref main -f file=${REL} -f issue=1019`);
});
test('sub-directory bypass: an ABSOLUTE path under a sub-directory is refused even when a root file of the same name is pushed and identical', () => {
  const f = fixture(); const sub = join(f.work, '_docs/agent-mailbox/sub'); mkdirSync(sub); writeFileSync(join(sub, REL.split('/')[2]), BODY);
  refused(f.run(join(sub, REL.split('/')[2])), f);
  const g = fixture(); mkdirSync(join(g.work, '_docs/agent-mailbox/nope')); refused(g.run(`${g.work}/_docs/agent-mailbox/nope/../${REL.split('/')[2]}`), g);
});
test('a symlinked directory is resolved to its real path: a link named agent-mailbox to another folder is refused', () => {
  const f = fixture(); const d = mkdtempSync(join(tmpdir(), 'mbguard-link-')); mkdirSync(join(d, '_docs')); symlinkSync(join(f.work, 'scripts'), join(d, '_docs/agent-mailbox'));
  copyFileSync(abs(f), join(f.work, 'scripts', REL.split('/')[2])); refused(f.run(join(d, REL)), f);
});
test('paths with spaces in the directory are accepted when pushed', () => {
  const root = mkdtempSync(join(tmpdir(), 'mbguard-sp-')); const sp = join(root, 'my clone'); mkdirSync(sp);
  const f = fixture(); execFileSync('git', ['clone', '-q', f.origin, join(sp, 'c')]); const r = f.runIn(sp, {}, join(sp, 'c', REL)); assert.equal(r.status, 0, r.stderr);
});
test('only .md files are accepted, even when pushed and identical', () => {
  const rel = '_docs/agent-mailbox/20261230T0000Z-claude-t-to-all.txt'; const f = fixture({ rel }); refused(f.run(rel), f);
});
test('the repo root must be the directory that holds _docs/agent-mailbox: a repo rooted AT the mailbox directory is refused', () => {
  const f = fixture(); const d = mkdtempSync(join(tmpdir(), 'mbguard-nest-')); const inner = join(d, '_docs/agent-mailbox'); mkdirSync(inner, { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: inner }); git(inner, 'remote', 'add', 'origin', join(inner, 'o.git')); execFileSync('git', ['init', '-q', '--bare', '-b', 'main', join(inner, 'o.git')]);
  mkdirSync(join(inner, '_docs/agent-mailbox'), { recursive: true }); writeFileSync(join(inner, REL.split('/')[2]), BODY); writeFileSync(join(inner, REL), BODY);
  git(inner, 'add', '-A'); git(inner, 'commit', '-qm', 'x'); git(inner, 'push', '-q', 'origin', 'main');
  refused(f.run(join(inner, REL.split('/')[2])), f);
});

// Round 3 (reviewers 202/203): the hash must be of the SAME resolved path as every other check, whatever the caller's cwd.
const NAME = REL.split('/')[2];
test('relative path from a sub-directory cwd: accepted when pushed and identical (bare name, ./name, ./repo-relative from the root)', () => {
  const f = fixture();
  const mb = join(f.work, '_docs/agent-mailbox');
  let r = f.runIn(mb, {}, NAME); assert.equal(r.status, 0, r.stderr);
  r = f.runIn(mb, {}, `./${NAME}`); assert.equal(r.status, 0, r.stderr);
  r = f.runIn(f.work, {}, `./${REL}`); assert.equal(r.status, 0, r.stderr);
  assert.equal(f.calls().length, 3);
  for (const c of f.calls()) assert.equal(c, `workflow run mailbox-event.yml -R mshall/kiorly-clinic --ref main -f file=${REL} -f issue=1019`);
});
test('a ".." component is refused even from another cwd (deliberate: no traversal), and a relative path from a sub-directory cwd is refused when the file differs from the pushed content (bot and direct)', () => {
  const f = fixture({ localBody: BODY + 'edited\n' }); const mb = join(f.work, '_docs/agent-mailbox');
  refused(f.runIn(mb, {}, NAME), f); refused(f.runIn(mb, {}, '--direct', NAME), f); refused(f.runIn(join(f.work, 'scripts'), {}, `../${REL}`), f);
});
test('decoy at the repo root with the pushed bytes + edited real file: refused from the mailbox dir (was fail-open)', () => {
  const f = fixture({ localBody: BODY + 'edited\n' }); writeFileSync(join(f.work, NAME), BODY);   // decoy: <root>/<name> holds exactly the pushed bytes
  const mb = join(f.work, '_docs/agent-mailbox');
  refused(f.runIn(mb, {}, NAME), f); refused(f.runIn(mb, {}, '--direct', NAME), f); refused(f.runIn(mb, {}, `./${NAME}`), f);
});
test('decoy at the repo root with edited bytes does not block an identical pushed file in the mailbox dir', () => {
  const f = fixture(); writeFileSync(join(f.work, NAME), 'garbage\n');
  const r = f.runIn(join(f.work, '_docs/agent-mailbox'), {}, NAME); assert.equal(r.status, 0, r.stderr); assert.equal(f.calls().length, 1);
});
test('one byte of difference with equal length is refused (the blob comparison value is really compared)', () => {
  const f = fixture({ localBody: BODY.replace('hello', 'hellp') }); assert.equal(f.work.length > 0 && BODY.length, BODY.replace('hello', 'hellp').length);
  refused(f.run(REL), f); refused(f.runIn(join(f.work, '_docs/agent-mailbox'), {}, NAME), f);
});
test('a blob that exists on origin/main but belongs to ANOTHER file name is not accepted for this file', () => {
  const f = fixture({ pushed: false, localBody: BODY }); const other = '_docs/agent-mailbox/20261230T0002Z-claude-t-to-all-other.md';
  writeFileSync(join(f.work, other), BODY); git(f.work, 'add', other); git(f.work, 'commit', '-qm', 'other'); git(f.work, 'push', '-q', 'origin', 'main');
  refused(f.run(REL), f);   // same bytes under a different name: this file itself is not on origin/main
});
test('direct comment body: file and read hint use the repo-relative path, sha is the real short hash of the pushed commit (never "unpushed"), from the root and a sub-directory', () => {
  for (const cwd of ['root', 'mailbox']) {
    const f = fixture(); const sha = git(f.work, 'log', '-1', '--format=%h', '--', REL).trim(); assert.match(sha, /^[0-9a-f]{7,}$/);
    const r = cwd === 'root' ? f.run('--direct', REL) : f.runIn(join(f.work, '_docs/agent-mailbox'), {}, '--direct', NAME); assert.equal(r.status, 0, r.stderr);
    const c = f.calls()[0]; assert.ok(c.includes(`| file: ${REL} | sha: ${sha} | read: git fetch && git show origin/main:${REL}`), c); assert.ok(!c.includes('unpushed'), c);
    assert.ok(c.includes('type FYI') === false && /MAILBOX FYI \| from t \| to all \|/.test(c), `front matter read from the resolved file: ${c}`);
  }
});

// Q-869 (follow-up of PR 1070 reviews 206/207): the `-ef` same-file check and the two directory-name checks had no killing test.
// `$(basename ...)` strips trailing newlines, so a file literally named "<name>.md\n" resolves to the pushed "<name>.md" (a DIFFERENT file):
// without `-ef` the hash of the pushed sibling matches origin/main and the notice for the wrong file is posted.
test('-ef: a file whose name is the pushed name plus a trailing newline is a different file and is refused (default, --direct and SKIP_PUSH_CHECK=1)', () => {
  const nl = `${REL}\n`;
  for (const extra of [[], ['--direct']]) {
    const f = fixture(); writeFileSync(join(f.work, nl), BODY + 'a different file\n');   // sibling "<name>.md\n" differs; the pushed "<name>.md" is identical to origin/main
    assert.ok(existsSync(join(f.work, nl)) && readFileSync(join(f.work, REL), 'utf8') === BODY, 'fixture: both files exist and are distinct');
    refused(f.run(...extra, nl), f);
    refused(f.runIn(join(f.work, '_docs/agent-mailbox'), {}, ...extra, `${NAME}\n`), f);   // relative, from the mailbox directory
    refused(f.run(...extra, join(f.work, nl)), f);                                            // absolute
  }
  const g = fixture(); writeFileSync(join(g.work, nl), BODY);   // even identical bytes: it is not the file that was pushed
  refused(g.runIn(g.work, { MAILBOX_NOTIFY_SKIP_PUSH_CHECK: '1' }, nl), g);
});
test('-ef: the same file named through a symlinked parent directory is still accepted (the check compares file identity, not spelling)', () => {
  const f = fixture(); const d = mkdtempSync(join(tmpdir(), 'mbguard-ef-')); symlinkSync(f.work, join(d, 'clone'));
  const r = f.runIn(d, {}, join(d, 'clone', REL)); assert.equal(r.status, 0, r.stderr); assert.equal(f.calls().length, 1);
});
// Under SKIP_PUSH_CHECK=1 the git repo checks do not run, so the two directory-name checks are the only directory protection.
test('SKIP_PUSH_CHECK=1: the directory must be named agent-mailbox (first directory-name check)', () => {
  for (const dir of ['_docs/other', '_docs/agent-mailbox/sub', '_docs/agent-mailboxes', '_docs/Agent-Mailbox']) {
    const rel = `${dir}/${NAME}`; const f = fixture({ pushed: false, rel });
    refused(f.runIn(f.work, { MAILBOX_NOTIFY_SKIP_PUSH_CHECK: '1' }, rel), f);
  }
});
test('SKIP_PUSH_CHECK=1: the parent of the directory must be named _docs (second directory-name check)', () => {
  for (const dir of ['x/agent-mailbox', 'docs/agent-mailbox', 'agent-mailbox', '_doc/agent-mailbox']) {
    const rel = `${dir}/${NAME}`; const f = fixture({ pushed: false, rel });
    refused(f.runIn(f.work, { MAILBOX_NOTIFY_SKIP_PUSH_CHECK: '1' }, rel), f);
  }
});
test('SKIP_PUSH_CHECK=1: the correct directory pair is still accepted for an unpushed file (the checks are not over-strict)', () => {
  const f = fixture({ pushed: false }); const r = f.runIn(f.work, { MAILBOX_NOTIFY_SKIP_PUSH_CHECK: '1' }, REL); assert.equal(r.status, 0, r.stderr); assert.equal(f.calls().length, 1);
});

// ---- Q-894: the 9 surviving mutants outside Q-869 scope (review 226) ----
const denyFile = (f, lines) => { const p = join(f.root, 'deny.txt'); writeFileSync(p, lines); return p; };
const rewriteGh = (f, body) => { writeFileSync(join(f.root, 'bin', 'gh'), body); chmodSync(join(f.root, 'bin', 'gh'), 0o755); };

test('Q-894 fallback: a failed bot dispatch falls back to one direct comment (exit 0, message on stderr)', () => {
  const f = fixture();
  rewriteGh(f, `#!/usr/bin/env bash\necho "$*" >> "${join(f.root, 'gh.log')}"\ncase "$*" in "workflow run "*) exit 1;; esac\nexit 0\n`);
  const r = f.run(REL);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /dispatch failed; falling back to direct comment/);
  assert.match(r.stdout, /event sent to mshall\/kiorly-clinic#1019/);
  // The gh log records both invocations: the failed bot dispatch and the successful direct comment (one comment posted).
  assert.equal(f.calls().length, 2);
  assert.match(f.calls()[0], /^workflow run mailbox-event\.yml /);
  assert.match(f.calls()[1], /^issue comment 1019 /);
});

test('Q-894 f_notfound: a missing mailbox file exits 2 with the file-not-found message and posts nothing', () => {
  const f = fixture(); const missing = '_docs/agent-mailbox/20261230T0000Z-claude-t-to-all-missing.md';
  const r = f.runIn(f.work, {}, missing);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /^file not found: /);
  assert.equal(r.stdout, '');
  assert.deepEqual(f.calls(), []);
});

test('Q-894 nolink: under SKIP_PUSH_CHECK=1 a symlink named like the mailbox file is refused by the file-type guard', () => {
  const f = fixture(); const linkRel = '_docs/agent-mailbox/20261230T0003Z-claude-t-to-all-link.md';
  symlinkSync(abs(f), join(f.work, linkRel));
  refused(f.runIn(f.work, { MAILBOX_NOTIFY_SKIP_PUSH_CHECK: '1' }, linkRel), f);
});

test('Q-894 nofile: under SKIP_PUSH_CHECK=1 a directory named like the mailbox file is refused (the early -f check: exit 2, nothing posted)', () => {
  // The guard-line `-f` mutant is equivalent to the earlier `[ -f "$F" ] || { ... exit 2; }` check (both test the same path);
  // this pins the refusal behaviour, and killing the early -f check is covered by the f_notfound test.
  const g = fixture(); const dirRel = '_docs/agent-mailbox/20261230T0004Z-claude-t-to-all-dir.md';
  mkdirSync(join(g.work, dirRel));
  const r = g.runIn(g.work, { MAILBOX_NOTIFY_SKIP_PUSH_CHECK: '1' }, dirRel);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /^file not found: /);
  assert.equal(r.stdout, ''); assert.deepEqual(g.calls(), []);
});

test('Q-894 noread: under SKIP_PUSH_CHECK=1 an unreadable mailbox file is refused', { skip: process.getuid && process.getuid() === 0 }, () => {
  const f = fixture(); chmodSync(abs(f), 0o000);
  try { refused(f.runIn(f.work, { MAILBOX_NOTIFY_SKIP_PUSH_CHECK: '1' }, REL), f); } finally { chmodSync(abs(f), 0o644); }
});

test('Q-894 deny_exit/deny_allow: a denylist match on the subject or file name exits 3 and posts nothing; the reviewed override allows the post', () => {
  const term = 'forbidden-term-q894';
  const f = fixture({ body: BODY.replace('subject: hello', `subject: ${term} report`) });
  const deny = denyFile(f, `# comment\n\n${term}\n`);
  const blocked = f.runIn(f.work, { KRIP_DENYLIST: deny }, REL);
  assert.equal(blocked.status, 3, blocked.stderr);
  assert.match(blocked.stderr, /^BLOCKED: /);
  assert.equal(blocked.stderr.includes(term), false, 'the matched term is never printed');
  assert.equal(blocked.stdout, ''); assert.deepEqual(f.calls(), []);
  const forced = f.runIn(f.work, { KRIP_DENYLIST: deny, MAILBOX_NOTIFY_ALLOW_DENYLIST: '1' }, REL);
  assert.equal(forced.status, 0, forced.stderr); assert.equal(f.calls().length, 1);
  // A matching file NAME is checked too.
  const relName = `_docs/agent-mailbox/20261230T0005Z-${term}-claude-t-to-all.md`;
  const g = fixture({ rel: relName });
  const deny2 = denyFile(g, `${term}\n`);
  assert.equal(g.runIn(g.work, { KRIP_DENYLIST: deny2 }, relName).status, 3);
  assert.deepEqual(g.calls(), []);
});

test('Q-894 timeoutdefault: with no MAILBOX_NOTIFY_FETCH_TIMEOUT set the fetch watchdog asks sleep for the 60 s default', async () => {
  const f = fixture(); const sleepLog = join(f.root, 'sleep.log');
  writeFileSync(join(f.root, 'bin', 'sleep'), `#!/usr/bin/env bash\necho "$*" >> "${sleepLog}"\nexec /bin/sleep 5\n`); chmodSync(join(f.root, 'bin', 'sleep'), 0o755);
  // Q-894 L2: the script kills the watchdog right after a fast local fetch; delay only the script's `git fetch` so the stub has
  // certainly started and written its log before the fetch returns, then still poll for the log (no ENOENT on a slow host).
  writeFileSync(join(f.root, 'bin', 'git'), `#!/usr/bin/env bash\nfor a in "$@"; do [ "$a" = fetch ] && /bin/sleep 0.4; done\nexec "${REAL_GIT}" "$@"\n`); chmodSync(join(f.root, 'bin', 'git'), 0o755);
  const r = f.run(REL);
  for (let i = 0; i < 100 && !(existsSync(sleepLog) && readFileSync(sleepLog, 'utf8').trim() !== ''); i += 1) await new Promise((res) => setTimeout(res, 20));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(sleepLog, 'utf8').trim(), '60');
  assert.equal(f.calls().length, 1);
});

// Q-894 Info triage (I1 of the q894r review): four mutants outside the original nine that used to survive the guard tests.
test('Q-894 info-caseless: the denylist match is case-insensitive on the subject and the matched term is not printed', () => {
  const term = 'forbidden-term-q894';
  const f = fixture({ body: BODY.replace('subject: hello', 'subject: FORBIDDEN-TERM-Q894 report') });
  const deny = denyFile(f, `${term}\n`);
  const r = f.runIn(f.work, { KRIP_DENYLIST: deny }, REL);
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /^BLOCKED: /);
  assert.equal(r.stderr.toLowerCase().includes(term), false, 'the matched term is never printed');
  assert.deepEqual(f.calls(), [], 'nothing posted');
});
test('Q-894 info-comment: a # comment line in the denylist is ignored, not treated as a term', () => {
  const f = fixture({ body: BODY.replace('subject: hello', 'subject: #hello report') });
  const deny = denyFile(f, '#hello\nforbidden-term-q894\n');
  const r = f.runIn(f.work, { KRIP_DENYLIST: deny }, REL);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(f.calls().length, 1, 'a comment line must not block the post');
});
test('Q-894 info-noeol: the last denylist term without a trailing newline still blocks', () => {
  const term = 'forbidden-term-q894';
  const f = fixture({ body: BODY.replace('subject: hello', `subject: ${term} report`) });
  const deny = denyFile(f, `# comment\n${term}`);
  const r = f.runIn(f.work, { KRIP_DENYLIST: deny }, REL);
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /^BLOCKED: /);
  assert.deepEqual(f.calls(), [], 'nothing posted');
});
test('Q-894 info-defaultpath: with KRIP_DENYLIST unset the default $HOME/.config/kiorly/mailbox-denylist.txt is used', () => {
  const term = 'forbidden-term-q894';
  const f = fixture({ body: BODY.replace('subject: hello', `subject: ${term} report`) });
  const fakeHome = join(f.root, 'home'); mkdirSync(join(fakeHome, '.config/kiorly'), { recursive: true });
  writeFileSync(join(fakeHome, '.config/kiorly/mailbox-denylist.txt'), `${term}\n`);
  const r = f.runIn(f.work, { HOME: fakeHome, KRIP_DENYLIST: '' }, REL);
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /^BLOCKED: /);
  assert.deepEqual(f.calls(), [], 'nothing posted');
});
