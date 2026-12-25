import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, chmodSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from './lib.mjs';
import { config, once, parseArgs } from './kimi-mailbox.mjs';
import { renderDashboard } from './dashboard.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = join(HERE, '..');
const sh = (cwd, cmd, args) => execFileSync(cmd, args, { cwd, stdio: 'pipe', encoding: 'utf8' });

// ---------------- pure logic ----------------
test('parseFrontMatter + parseName', () => {
  const { fm, body } = L.parseFrontMatter('---\nfrom: claude-coordinator\nto: kimi\ntype: REQUEST\ntask: BK-03\n---\n\nhello');
  assert.equal(fm.task, 'BK-03'); assert.equal(body.trim(), 'hello');
  assert.deepEqual(L.parseName('20261226T1300Z-claude-coordinator-to-kimi-ASSIGN-BK-03.md'), { ts: '20261226T1300Z', from: 'claude-coordinator', to: 'kimi', suffix: 'ASSIGN-BK-03' });
  assert.equal(L.parseName('README.md'), null);
});
test('addressing is exact-token (all inside a word never matches, cc never triggers work)', () => {
  assert.equal(L.isForAgent('20261226T1300Z-a-to-all.md', {}, 'kimi'), true);
  assert.equal(L.isForAgent('20261226T1300Z-a-to-smallkimi.md', { to: 'smallkimi' }, 'kimi'), false);
  assert.equal(L.isForAgent('20261226T1300Z-a-to-deepseek.md', { cc: 'kimi, claude' }, 'kimi'), true);
  assert.equal(L.isDirectTo('20261226T1300Z-a-to-deepseek.md', { cc: 'kimi' }, 'kimi'), false);
  assert.equal(L.classify('20261226T1300Z-a-to-all.md', { type: 'REQUEST', task: 'X1' }, 'kimi').kind, 'info');
});
test('classify: assign default, control commands, invalid ids, info without task', () => {
  const n = '20261226T1300Z-c-to-kimi.md';
  assert.deepEqual(L.classify(n, { type: 'REQUEST', task: 'BK-03' }, 'kimi'), { kind: 'assign', task: 'BK-03' });
  assert.equal(L.classify(n, { type: 'FYI', task: 'BK-03', command: 'steer' }, 'kimi').kind, 'steer');
  assert.equal(L.classify(n, { type: 'FYI', task: 'BK-03' }, 'kimi').kind, 'info');
  assert.equal(L.classify(n, { type: 'REQUEST', task: '../x' }, 'kimi').kind, 'invalid');
  assert.equal(L.classify(n, { type: 'FYI', task: 'BK-03', command: 'assign' }, 'kimi').kind, 'invalid');
  assert.equal(L.classify(n, { type: 'REQUEST' }, 'kimi').kind, 'info');
});
test('secret guard reports pattern names only, never the value', () => {
  const tok = 'ghp_' + 'a'.repeat(30);
  assert.deepEqual(L.scanSecrets(`x ${tok}`), ['github-token']);
  const s = L.scrub(`see ${tok}`); assert.equal(s.ok, false); assert.ok(!s.text.includes(tok));
  assert.deepEqual(L.scanSecrets('open http://127.0.0.1:58627/#token=abcdef123456'), ['url-token-fragment']);
  assert.deepEqual(L.scanSecrets('plain text with PR #42 and sha 1d713b0d'), []);
});
test('state: atomic save, mode 600, idempotent processed set', () => {
  const d = mkdtempSync(join(tmpdir(), 'kmst-')); const f = join(d, 's', 'state.json');
  const s = L.loadState(f); assert.deepEqual(s.processed, {});
  L.markProcessed(s, 'a.md', 'ok'); L.saveState(f, s);
  const r = L.loadState(f); assert.equal(L.alreadyProcessed(r, 'a.md'), true); assert.equal(L.alreadyProcessed(r, 'b.md'), false);
  assert.equal((statSync(f).mode & 0o777).toString(8), '600'); // portable (the BSD `stat -f` form fails on Linux CI)
  assert.deepEqual(readdirSync(join(d, 's')), ['state.json']); // no stray tmp file
});
test('claims row insert is idempotent and sits under the header', () => {
  const t = '## 0b\n| Agent | Area | Repos and paths | Branches | Migration prefix | Status |\n| Claude W1 | a | b | c | none | d |\n';
  const row = L.claimRow({ owner: 'Kimi BK-03 (runner kimi)', area: 'x | y', paths: 'p', branch: 'kimi/bk-03', status: 'ACTIVE' });
  const a = L.insertClaimRow(t, row, 'Kimi BK-03 (runner kimi)'); assert.equal(a.inserted, true);
  assert.ok(a.text.split('\n')[2].startsWith('| Kimi BK-03')); assert.ok(!row.slice(1).includes('x | y'));
  assert.equal(L.insertClaimRow(a.text, row, 'Kimi BK-03 (runner kimi)').inserted, false);
  assert.throws(() => L.insertClaimRow('no table', row, 'k'));
});
test('scope check and foreign-ack detection', () => {
  const r = L.scopeCheck(['_docs/i18n-fr-es/PARITY_X.md', 'scripts/i18n-parity-report.mjs', 'apps/api/x.ts', '_docs/LLM_HANDOFF.md'], ['_docs/i18n-fr-es/PARITY_*.md', 'scripts/i18n-parity-report.mjs']);
  assert.deepEqual(r.inside, ['_docs/i18n-fr-es/PARITY_X.md', 'scripts/i18n-parity-report.mjs']); assert.deepEqual(r.outside, ['apps/api/x.ts', '_docs/LLM_HANDOFF.md']);
  const ack = (from) => ({ name: `x-${from}`, text: `---\nfrom: ${from}\ntype: ANSWER\ntask: BK-03\ncommand: ack\n---\n` });
  assert.equal(L.findForeignAck([ack('kimi')], 'BK-03', 'kimi'), null);
  assert.equal(L.findForeignAck([ack('deepseek')], 'BK-03', 'kimi'), 'x-deepseek');
  assert.equal(L.findOwnAck([ack('kimi')], 'BK-03', 'kimi'), 'x-kimi');
});
test('prompt carries rules, owned paths, steer; never contains auto-approval flags; deny rules include force-push and merge', () => {
  const p = L.buildPrompt({ task: 'T1', branch: 'kimi/t1', paths: 'a.md', body: 'do it', steer: ['be brief'], redirect: 'new goal', worktree: '/w' });
  for (const s of ['Do not add Co-authored-by', 'KIORLY RULES', 'a.md', 'be brief', 'new goal', 'do it']) assert.ok(p.includes(s), s);
  const toml = L.renderLocalToml(); assert.ok(toml.includes('git push --force*')); assert.ok(toml.includes('gh pr merge*')); assert.ok(toml.includes('gh workflow run*'));
});
test('summarizeStream extracts session id, tool counts, final message', () => {
  const s = L.summarizeStream([{ type: 'system.version', version: '2.11.0' }, { role: 'assistant', tool_calls: [{ function: { name: 'Bash' } }, { function: { name: 'Bash' } }] }, { role: 'assistant', content: 'done' }, { type: 'session.resume_hint', session_id: 'session_x' }].map((o) => JSON.stringify(o)).join('\n'));
  assert.deepEqual([s.sessionId, s.toolCalls, s.tools.Bash, s.final, s.version], ['session_x', 2, 2, 'done', '2.11.0']);
});
test('dashboard is labelled MIRRORED, escapes HTML and withholds secrets', () => {
  const st = L.emptyState(); st.tasks.T1 = { status: 'UNDER_REVIEW', subject: '<script>x</script>', session: 'session_1', verified: { pr: { url: 'https://github.com/x/y/pull/1', number: 1, state: 'OPEN' }, commits: 1, changed: ['a'], outside: [] } };
  const h = renderDashboard({ agent: 'kimi', state: st, mailbox: [{ name: 'n.md', type: 'FYI', subject: `ghp_${'b'.repeat(30)}` }], paused: false, generatedAt: 'now' });
  assert.ok(h.includes('MIRRORED, not live')); assert.ok(!h.includes('<script>x')); assert.ok(!h.includes('ghp_')); assert.ok(h.includes('kimi vis session_1'));
});

// ---------------- integration: local bare origin, fake agent binary ----------------
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'kmbox-'));
  const origin = join(root, 'origin.git'), work = join(root, 'work');
  sh(root, 'git', ['init', '-q', '--bare', '-b', 'main', origin]);
  mkdirSync(join(work, 'scripts'), { recursive: true }); mkdirSync(join(work, '_docs/agent-mailbox'), { recursive: true });
  sh(work, 'git', ['init', '-q', '-b', 'main']); sh(work, 'git', ['config', 'user.email', 't@t']); sh(work, 'git', ['config', 'user.name', 't']);
  for (const f of ['claims-check.sh', 'claims-check.mjs']) copyFileSync(join(SCRIPTS, f), join(work, 'scripts', f));
  chmodSync(join(work, 'scripts/claims-check.sh'), 0o755);
  writeFileSync(join(work, '_docs/LLM_HANDOFF.md'), '## 0b\n\n**Active claims (edit your own row only)**\n\n| Agent | Area | Repos and paths | Branches | Migration prefix | Status |\n|---|---|---|---|---|---|\n| Claude W1 | other | `elsewhere/**` | x | none | ACTIVE 26 Dec |\n');
  writeFileSync(join(work, '_docs/agent-mailbox/README.md'), 'r');
  sh(work, 'git', ['add', '-A']); sh(work, 'git', ['commit', '-q', '-m', 'init']);
  sh(work, 'git', ['remote', 'add', 'origin', origin]); sh(work, 'git', ['push', '-q', 'origin', 'main']);
  // fake agent: reads the prompt on stdin, writes docs/out.md (+ optionally an out-of-scope file), commits, prints stream-json
  const bin = join(root, 'fake-kimi.sh');
  writeFileSync(bin, `#!/bin/bash
cat > "$FAKE_PROMPT_OUT"
mkdir -p docs && echo "hello" > docs/out.md
if [ -n "$FAKE_OUT_OF_SCOPE" ]; then echo x > outside.txt; git add outside.txt; fi
git add docs/out.md && git -c user.name=k -c user.email=k@k commit -q -m "kimi work [skip ci]"
echo '{"role":"meta","type":"system.version","version":"fake"}'
echo '{"role":"assistant","tool_calls":[{"function":{"name":"Bash"}}]}'
echo '{"role":"assistant","content":"finished"}'
echo '{"role":"meta","type":"session.resume_hint","session_id":"session_fake1"}'
`); chmodSync(bin, 0o755);
  return { root, origin, work, bin };
}
const post = (fx, name, fm, body = 'handoff body') => {
  const w = join(fx.root, 'poster'); if (!existsSync(w)) sh(fx.root, 'git', ['clone', '-q', fx.origin, w]);
  sh(w, 'git', ['pull', '-q', 'origin', 'main']);
  writeFileSync(join(w, '_docs/agent-mailbox', name), `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n${body}\n`);
  sh(w, 'git', ['add', '-A']); sh(w, 'git', ['-c', 'user.name=p', '-c', 'user.email=p@p', 'commit', '-q', '-m', 'msg']); sh(w, 'git', ['push', '-q', 'origin', 'main']);
};
const cfg = (fx, extra = {}) => config({ repo: fx.work, 'worktrees-root': join(fx.root, 'wts'), 'state-dir': join(fx.root, 'state'), 'kimi-bin': fx.bin, 'no-notify': true, 'no-gh': true, ...extra });
const assign = (fx, extra = {}) => post(fx, '20261226T1400Z-claude-coordinator-to-kimi-ASSIGN-T1.md', { from: 'claude-coordinator', to: 'kimi', type: 'REQUEST', subject: 'demo task', task: 'T1', paths: 'docs/out.md', 'claims-reviewed': 'n/a', ...extra });
const mailboxOn = (fx) => { sh(fx.work, 'git', ['fetch', '-q', 'origin', 'main']); return sh(fx.work, 'git', ['ls-tree', '--name-only', 'origin/main', '_docs/agent-mailbox/']).split('\n').map((p) => p.split('/').pop()); };

test('end to end: assign -> ack+claim pushed -> executed in worktree -> verified report -> replay is a no-op', async () => {
  const fx = fixture(); process.env.FAKE_PROMPT_OUT = join(fx.root, 'prompt.txt'); delete process.env.FAKE_OUT_OF_SCOPE;
  assign(fx);
  const c = cfg(fx);
  const r = await once(c);
  assert.equal(r.handled, 1);
  const names = mailboxOn(fx);
  assert.ok(names.some((n) => /-kimi-to-claude-coordinator-ACK-T1\.md$/.test(n)), 'ack file');
  assert.ok(names.some((n) => /-kimi-to-claude-coordinator-REPORT-T1\.md$/.test(n)), 'report file');
  const handoff = sh(fx.work, 'git', ['show', 'origin/main:_docs/LLM_HANDOFF.md']);
  assert.ok(handoff.includes('| Kimi T1 (runner kimi) |'), 'claims row on origin/main');
  const rep = sh(fx.work, 'git', ['show', `origin/main:_docs/agent-mailbox/${names.find((n) => /REPORT-T1/.test(n))}`]);
  assert.ok(rep.includes('UNDER_REVIEW') === false && rep.includes('IMPLEMENTED_NO_PR'), 'no PR found -> honest status');
  assert.ok(rep.includes('docs/out.md') && rep.includes('outside owned paths: none') && rep.includes('session_fake1'));
  const prompt = readFileSync(process.env.FAKE_PROMPT_OUT, 'utf8');
  assert.ok(prompt.includes('Task id: T1') && prompt.includes('handoff body') && !/--auto|--yolo/.test(prompt));
  assert.ok(existsSync(join(fx.root, 'wts/kimi-t1/.kimi-code/local.toml')));
  const st = JSON.parse(readFileSync(c.stateFile, 'utf8')); assert.equal(st.tasks.T1.session, 'session_fake1'); assert.equal((statSync(c.stateFile).mode & 0o777).toString(8), '600');
  // replay: nothing new happens, no extra files
  const before = mailboxOn(fx).length; const r2 = await once(c); assert.equal(r2.handled, 0); assert.equal(mailboxOn(fx).length, before);
  // lost state file (crash): ack exists, claim not duplicated, no second ack
  writeFileSync(c.stateFile, JSON.stringify(L.emptyState())); await once(c);
  assert.equal(mailboxOn(fx).filter((n) => /ACK-T1/.test(n)).length, 1);
  assert.equal((sh(fx.work, 'git', ['show', 'origin/main:_docs/LLM_HANDOFF.md']).match(/Kimi T1 \(runner kimi\)/g) || []).length, 1);
});

test('atomic ownership: two agents race for one task, exactly one wins (git compare-and-swap)', async () => {
  const fx = fixture(); process.env.FAKE_PROMPT_OUT = join(fx.root, 'prompt.txt');
  post(fx, '20261226T1400Z-claude-coordinator-to-kimi-ASSIGN-T1.md', { from: 'claude-coordinator', to: 'kimi', type: 'REQUEST', subject: 'demo', task: 'T1', paths: 'docs/out.md', 'claims-reviewed': 'n/a' });
  post(fx, '20261226T1401Z-claude-coordinator-to-deepseek-ASSIGN-T1.md', { from: 'claude-coordinator', to: 'deepseek', type: 'REQUEST', subject: 'demo', task: 'T1', paths: 'docs/out.md', 'claims-reviewed': 'n/a' });
  const a = cfg(fx, { agent: 'kimi', 'no-exec': true }), b = cfg(fx, { agent: 'deepseek', 'no-exec': true, 'state-dir': join(fx.root, 'state-ds') });
  await Promise.all([once(a), once(b)]);
  const acks = mailboxOn(fx).filter((n) => /-ACK-T1\.md$/.test(n));
  assert.equal(acks.length, 1, `exactly one ack, got ${acks.join(',')}`);
  const loser = JSON.parse(readFileSync(acks[0].includes('-kimi-to-') ? b.stateFile : a.stateFile, 'utf8'));
  assert.equal(loser.tasks.T1.status, 'LOST_CLAIM');
});

test('scope violation is detected by the runner and reported honestly', async () => {
  const fx = fixture(); process.env.FAKE_PROMPT_OUT = join(fx.root, 'prompt.txt'); process.env.FAKE_OUT_OF_SCOPE = '1';
  assign(fx); const c = cfg(fx); await once(c);
  assert.equal(JSON.parse(readFileSync(c.stateFile, 'utf8')).tasks.T1.status, 'SCOPE_VIOLATION'); delete process.env.FAKE_OUT_OF_SCOPE;
});

test('claims overlap blocks the task unless the assigner reviewed it', async () => {
  const fx = fixture(); process.env.FAKE_PROMPT_OUT = join(fx.root, 'prompt.txt');
  post(fx, '20261226T1400Z-claude-coordinator-to-kimi-ASSIGN-T2.md', { from: 'claude-coordinator', to: 'kimi', type: 'REQUEST', subject: 'overlap', task: 'T2', paths: 'elsewhere/a.md' });
  const c = cfg(fx); await once(c);
  assert.equal(JSON.parse(readFileSync(c.stateFile, 'utf8')).tasks.T2.status, 'BLOCKED');
  assert.ok(mailboxOn(fx).some((n) => /BLOCKER-T2/.test(n)) && !mailboxOn(fx).some((n) => /ACK-T2/.test(n)));
});

test('secrets in an assignment block it; PAUSE file defers; steer is queued; cancel stops later assign', async () => {
  const fx = fixture(); process.env.FAKE_PROMPT_OUT = join(fx.root, 'prompt.txt');
  post(fx, '20261226T1400Z-claude-coordinator-to-kimi-ASSIGN-S1.md', { from: 'claude-coordinator', to: 'kimi', type: 'REQUEST', subject: 's', task: 'S1', paths: 'docs/out.md', 'claims-reviewed': 'n/a' }, `use token ghp_${'c'.repeat(30)}`);
  const c = cfg(fx); await once(c);
  assert.equal(JSON.parse(readFileSync(c.stateFile, 'utf8')).tasks.S1.status, 'BLOCKED'); assert.ok(!mailboxOn(fx).some((n) => /ACK-S1/.test(n)));
  // pause defers an assignment and leaves it unprocessed
  post(fx, '20261226T1410Z-claude-coordinator-to-kimi-ASSIGN-P1.md', { from: 'claude-coordinator', to: 'kimi', type: 'REQUEST', subject: 'p', task: 'P1', paths: 'docs/out.md', 'claims-reviewed': 'n/a' });
  writeFileSync(c.pauseFile, 'manual\n'); const rp = await once(c); assert.equal(rp.handled, 0); assert.ok(!mailboxOn(fx).some((n) => /ACK-P1/.test(n)));
  rmSync0(c.pauseFile); const ru = await once(c); assert.equal(ru.handled, 1); assert.ok(mailboxOn(fx).some((n) => /ACK-P1/.test(n)));
  // steer before claim is queued, cancel prevents a later assign
  post(fx, '20261226T1420Z-claude-coordinator-to-kimi-CANCEL-C1.md', { from: 'claude-coordinator', to: 'kimi', type: 'FYI', subject: 'c', task: 'C1', command: 'cancel' });
  post(fx, '20261226T1421Z-claude-coordinator-to-kimi-ASSIGN-C1.md', { from: 'claude-coordinator', to: 'kimi', type: 'REQUEST', subject: 'c', task: 'C1', paths: 'docs/out.md', 'claims-reviewed': 'n/a' });
  await once(c); assert.ok(!mailboxOn(fx).some((n) => /ACK-C1/.test(n)));
});

test('parseArgs', () => { assert.deepEqual(parseArgs(['once', '--repo', 'x', '--no-exec']), { _: ['once'], repo: 'x', 'no-exec': true }); });

import { rmSync } from 'node:fs';
function rmSync0(f) { rmSync(f, { force: true }); }
