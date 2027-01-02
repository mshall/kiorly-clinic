import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as M from './c14-direct-push-classifier.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const H = (c) => c.repeat(40);
const mb = (name, body) => ({ path: `_docs/agent-mailbox/${name}`, status: 'A', oldMode: '000000', newMode: '100644', content: body });
const NAME = '20261231T1200Z-a-to-b-FYI-x.md';
const docRefs = M.buildDocRefs(['node x.mjs _docs/flags/FLAG_INVENTORY.json _docs/ci-speed/ci-budgets-2026-12-23.json']);
const cls = (ch, ctx = { docRefs }) => M.classifyChange(ch, ctx);

// ---- class A (positive) -------------------------------------------------------------------------------------
test('A: a new plain mailbox record with routing keys only', () => {
  const r = cls(mb(NAME, '---\nfrom: kimi\nto: claude\ntype: FYI\ntask: Q-1\nsubject: hello\n---\nbody'));
  assert.equal(r.cls, 'A'); assert.equal(r.rule, 'A_MAILBOX_ROUTING_ONLY');
});
test('A: ANSWER without any review field is not a verdict carrier', () => {
  assert.equal(cls(mb(NAME, '---\nfrom: a\ntype: ANSWER\n---\ntext')).cls, 'A');
});
test('A: queue update and progress report', () => {
  const q = { path: '_docs/agent-queue/WORK_QUEUE.md', status: 'M', oldMode: '100644', newMode: '100644', content: '| Q-1 | row |' };
  assert.equal(cls(q).rule, 'A_AGENT_QUEUE_RECORD');
  assert.equal(cls({ ...q, path: '_docs/PROGRESS_deepseek.md' }).rule, 'A_PROGRESS_REPORT');
});
test('commit class is the highest of its files; empty diff is NONE', () => {
  const ok = mb(NAME, '---\nfrom: a\n---\nx');
  const code = { path: 'apps/api/src/x.ts', status: 'M', oldMode: '100644', newMode: '100644' };
  assert.equal(M.classifyCommit([ok], { docRefs }).cls, 'A');
  assert.equal(M.classifyCommit([ok, code], { docRefs }).cls, 'C');
  assert.equal(M.classifyCommit([], { docRefs }).cls, 'NONE');
});

// ---- NEGATIVE: a sensitive doc cannot be class A ---------------------------------------------------------------
test('NEG: review records bound to heads are B, whatever the folder says', () => {
  const rec = `---\ntype: ANSWER\nreview-verdict: APPROVE\nbound-head: ${H('a')}\nreview-reviewer: x\nreview-session: s\ncriterion: C4\nreview-repo: clinic\n---\n`;
  const r = cls(mb(NAME, rec));
  assert.equal(r.cls, 'B'); assert.equal(r.rule, 'B_MAILBOX_REVIEW_RECORD');
});
test('NEG: ANSWER with review-verdict is the consumed record; the same keys on a FYI are kept B and labelled unconsumed', () => {
  assert.equal(cls(mb(NAME, '---\ntype: ANSWER\nreview-verdict: APPROVE\n---\n')).rule, 'B_MAILBOX_REVIEW_RECORD');
  assert.equal(cls(mb(NAME, '---\ntype: FYI\nreview-verdict: APPROVE\n---\n')).rule, 'B_MAILBOX_REVIEW_KEYS_UNCONSUMED');
  assert.equal(cls(mb(NAME, '---\ntype: ANSWER\nreview-pr: 5\n---\n')).rule, 'B_MAILBOX_REVIEW_KEYS_UNCONSUMED');
});
test('NEG: each grant key alone moves a mailbox file out of A', () => {
  for (const k of M.GRANT_KEYS) assert.notEqual(cls(mb(NAME, `---\nfrom: a\n${k}: v\n---\n`)).cls, 'A', k);
  assert.notEqual(cls(mb(NAME, '---\nfrom: a\nreview-repo: clinic\n---\n')).cls, 'A');
  assert.notEqual(cls(mb(NAME, '---\nfrom: a\ncommand: cancel\n---\n')).cls, 'A');
});
test('NEG: key case and spacing tricks do not hide a machine field', () => {
  assert.equal(cls(mb(NAME, '---\nFrom: a\nReview-Verdict:   APPROVE\n---\n')).cls, 'B');
});
test('NEG: unterminated front matter is still read for machine keys (conservative)', () => {
  assert.equal(cls(mb(NAME, '---\nfrom: a\nreview-verdict: APPROVE\nbody without closing')).cls, 'B');
});
test('NEG: a REQUEST that names a PR feeds the author union (B, tighten-only note)', () => {
  const r = cls(mb(NAME, '---\nfrom: a\ntype: REQUEST\nsubject: review Clinic PR 1101\n---\n'));
  assert.equal(r.rule, 'B_MAILBOX_AUTHOR_UNION');
});
test('NEG: a mailbox record that is modified or deleted is B (additions only)', () => {
  assert.equal(cls({ ...mb(NAME, '---\n---\n'), status: 'M' }).rule, 'B_MAILBOX_MUTATION');
  assert.equal(cls({ ...mb(NAME, null), status: 'D' }).rule, 'B_MAILBOX_MUTATION');
});
test('NEG: bad names, sub folders, binary, oversize, invalid UTF-8, secrets are never A', () => {
  assert.equal(cls(mb('notes.md', 'x')).cls, 'B');
  assert.equal(cls({ ...mb(NAME, 'x'), path: `_docs/agent-mailbox/sub/${NAME}` }).cls, 'B');
  assert.equal(cls(mb(NAME, Buffer.from([0x41, 0, 0x42]))).cls, 'C');
  assert.equal(cls(mb(NAME, 'x'.repeat(M.MAX_RECORD_BYTES + 1))).cls, 'B');
  assert.equal(cls(mb(NAME, Buffer.from([0xff, 0xfe, 0x41]))).cls, 'B');
  assert.equal(cls(mb(NAME, null)).cls, 'B');
  assert.equal(cls(mb(NAME, `---\nfrom: a\n---\nkey ghp_${'A'.repeat(30)}`)).rule, 'B_MAILBOX_SECRET_LIKE');
});
test('NEG: mode and type tricks are class C (symlink, exec bit, submodule)', () => {
  for (const newMode of ['120000', '100755', '160000']) assert.equal(cls({ ...mb(NAME, 'x'), newMode }).cls, 'C', newMode);
});
test('NEG: verifier inputs under _docs/separation are never A: prose B, data C', () => {
  const md = { path: '_docs/separation/NOTE.md', status: 'A', newMode: '100644', content: 'x' };
  assert.equal(cls(md).cls, 'B'); assert.equal(cls(md).rule, 'B_VERIFIER_INPUT_DOC');
  assert.equal(cls({ ...md, path: '_docs/separation/ah-c2-c14-declared.json' }).cls, 'C');
  assert.equal(cls({ ...md, path: '_docs/separation/ah-c2-manifest.json' }).cls, 'C');
  assert.equal(cls({ ...md, path: '_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md' }).cls, 'B');
});
test('NEG: queue-shaped path that is deleted, binary or wired into a workflow is not A', () => {
  const q = { path: '_docs/agent-queue/WORK_QUEUE.md', status: 'M', newMode: '100644', content: 'x' };
  assert.equal(cls({ ...q, status: 'D', content: null }).cls, 'B');
  assert.equal(cls({ ...q, content: Buffer.from([0, 1]) }).cls, 'C');
  const refs = { ...docRefs, workflowConsumed: (p) => p === q.path };
  assert.equal(cls(q, { docRefs: refs }).rule, 'B_WIRED_INTO_WORKFLOW');
});
test('NEG: governance, security and release docs outside the A list default to B', () => {
  for (const p of ['_docs/governance/POLICY.md', '_docs/LLM_HANDOFF.md', '_docs/runbooks/R.md', '_docs/anything/new.md']) assert.equal(cls({ path: p, status: 'M', newMode: '100644', content: 'x' }).cls, 'B', p);
});
test('NEG: code, CI, infra, migrations and package files are C; markdown outside _docs is not downgraded', () => {
  for (const p of ['.github/workflows/ci-test.yml', 'scripts/ci/x.mjs', 'apps/api/prisma/migrations/1/migration.sql', 'package.json', 'package-lock.json', 'infra/main.tf', 'scripts/README.md', 'apps/x/README.md', 'CODEOWNERS', '.github/CODEOWNERS']) assert.equal(cls({ path: p, status: 'M', newMode: '100644', content: 'x' }).cls, 'C', p);
  assert.equal(cls({ path: 'README.md', status: 'M', newMode: '100644', content: 'x' }).cls, 'B');
});
test('NEG: scripts or workflows hiding under _docs are C, consumed data is C, unconsumed data is B', () => {
  for (const p of ['_docs/x/run.sh', '_docs/x/a.mjs', '_docs/x/w.yml']) assert.equal(cls({ path: p, status: 'A', newMode: '100644', content: 'x' }).cls, 'C', p);
  assert.equal(cls({ path: '_docs/flags/FLAG_INVENTORY.json', status: 'M', newMode: '100644', content: '{}' }).cls, 'C');
  assert.equal(cls({ path: '_docs/other/data.json', status: 'M', newMode: '100644', content: '{}' }).cls, 'B');
  assert.equal(cls({ path: '_docs/other/data.json', status: 'M', newMode: '100644', content: '{}' }, {}).rule, 'B_DOC_DATA_UNKNOWN_CONSUMER');
});
test('NEG: a rename is judged on both paths (delete of code + add of doc)', () => {
  const res = M.classifyCommit([{ path: 'apps/a.ts', status: 'D', oldMode: '100644', newMode: '000000' }, mb(NAME, '---\nfrom: a\n---\n')], { docRefs });
  assert.equal(res.cls, 'C');
});
test('docRefs: a bare _docs token cannot swallow everything', () => {
  const r = M.buildDocRefs(['_docs/ _docs/** _docs/a.md']);
  assert.equal(r.consumed('_docs/zzz/y.json'), false);
});

// ---- NEGATIVE: wildcard exemptions, thresholds, original count, history ------------------------------------------
const row = (o) => ({ sha: o.sha ?? H('1'), direct: true, prNumbers: [], cls: o.cls, originalCounted: o.oc ?? true, acceptedByDeclared: false, author: o.author ?? { name: 'ann', email: 'ann@x' }, committer: { name: 'ann', email: 'ann@x' }, at: 't', topRule: 'R', topPath: 'p', pathCount: 1, subject: 's', ...o });
const analysis = (rows) => ({ repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { repo: k, start: H('0'), head: H('9'), rows: k === 'clinic' ? rows : [] }])) });

test('NEG: wildcard, glob and prefix dispositions are refused', () => {
  const a = analysis([row({ sha: H('1'), cls: 'B' })]);
  for (const sha of ['*', H('1').slice(0, 12), `${H('1').slice(0, 39)}*`, '1111*', '']) assert.throws(() => M.reconcileHistorical(a, { dispositions: [{ sha, verifier: 'bob', evidence: 'e', ruling: 'r' }] }), M.ClassifierRefusal, sha);
});
test('NEG: dispositions cannot cover class A, unknown commits, duplicates or a self-verifier', () => {
  const a = analysis([row({ sha: H('1'), cls: 'B' }), row({ sha: H('2'), cls: 'A' })]);
  const d = (sha, v = 'bob') => ({ sha, verifier: v, evidence: 'e', ruling: 'r' });
  assert.throws(() => M.reconcileHistorical(a, { dispositions: [d(H('2'))] }), /only applies to class B or C/);
  assert.throws(() => M.reconcileHistorical(a, { dispositions: [d(H('3'))] }), /not in the window/);
  assert.throws(() => M.reconcileHistorical(a, { dispositions: [d(H('1')), d(H('1'))] }), /duplicate/);
  assert.throws(() => M.reconcileHistorical(a, { dispositions: [d(H('1'), 'ANN')] }), /independence/);
  assert.throws(() => M.reconcileHistorical(a, { dispositions: [{ sha: H('1'), verifier: 'bob' }] }), M.ClassifierRefusal);
});
test('a valid disposition is recorded but never changes the original count', () => {
  const a = analysis([row({ sha: H('1'), cls: 'B' })]);
  const r = M.reconcileHistorical(a, { dispositions: [{ sha: H('1'), verifier: 'bob', evidence: 'reviewed diff', ruling: 'R1' }] });
  assert.equal(r.verify[0].disposition.status, 'DISPOSITIONED');
  assert.equal(r.original.count, 1); assert.equal(r.reconciled.B_or_C_unverified, 0);
});
test('NEG: thresholds, exemptions and omit-original options do not exist', () => {
  const a = analysis([row({ cls: 'B' })]);
  for (const o of [{ threshold: 5 }, { thresholds: { B: 99 } }, { omitOriginal: true }, { exempt: ['*'] }, { acceptedDirectPushes: ['*'] }, { allowlist: ['_docs/**'] }]) assert.throws(() => M.reconcileHistorical(a, o), M.ClassifierRefusal, JSON.stringify(o));
  const base = M.buildBaseline(Object.fromEntries(M.REPO_KEYS.map((k) => [k, H('9')])));
  const obs = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { start: H('9'), rows: [] }])) };
  for (const o of [{ threshold: 5 }, { accepted: [H('1')] }, { authors: ['bot'] }, { exempt: ['*'] }]) assert.throws(() => M.evaluateProspective(base, obs, o), M.ClassifierRefusal);
  assert.ok(Object.isFrozen(M.THRESHOLDS) && Object.isFrozen(M.THRESHOLDS.prospective));
  assert.throws(() => { 'use strict'; M.THRESHOLDS.prospective.B = 9; }, TypeError);
  assert.equal(M.THRESHOLDS.prospective.B, 0); assert.equal(M.THRESHOLDS.prospective.C, 0);
});
test('the original count is always reported, even when everything is class A, and equals the original rule', () => {
  const a = analysis([row({ sha: H('1'), cls: 'A', oc: true }), row({ sha: H('2'), cls: 'A', oc: true }), row({ sha: H('3'), cls: 'B', oc: false })]);
  const r = M.reconcileHistorical(a);
  assert.equal(r.original.count, 2); assert.equal(r.original.byRepo.clinic, 2);
  assert.equal(r.crossing.originalCountedNowA, 2); assert.equal(r.crossing.originalNotCountedNowBC, 1);
  assert.equal(r.reconciled.direct_push_B_plus_C, 1); assert.equal(r.reconciled.class_A_excluded, 2);
  assert.equal(r.reconciled.met, false); // a class B commit is unverified
  assert.ok(r.original.rule.includes('allowlist.mjs'));
});
test('original rule: no PR, any non-docs-only path (old or new), not in the declared accepted list', () => {
  const c = (o) => ({ sha: H('1'), prNumbers: [], changes: [], ...o });
  assert.equal(M.originalCounted(c({ changes: [{ path: '_docs/agent-queue/WORK_QUEUE.md' }] })), true);
  assert.equal(M.originalCounted(c({ changes: [{ path: '_docs/agent-mailbox/x.md' }] })), false);
  assert.equal(M.originalCounted(c({ prNumbers: [1], changes: [{ path: 'apps/a.ts' }] })), false);
  assert.equal(M.originalCounted(c({ changes: [{ path: 'apps/a.ts' }] }), new Set([H('1')])), false);
  assert.equal(M.originalCounted(c({ changes: [] })), false);
});

// ---- prospective baseline ---------------------------------------------------------------------------------------
test('baseline is bound to the candidate SHAs, deterministic, frozen and tamper-evident', () => {
  const heads = Object.fromEntries(M.REPO_KEYS.map((k, i) => [k, H(String(i + 1))]));
  const b = M.buildBaseline(heads);
  assert.equal(b.baselineId, M.buildBaseline({ ...heads }).baselineId);
  assert.notEqual(b.baselineId, M.buildBaseline({ ...heads, clinic: H('f') }).baselineId);
  assert.ok(Object.isFrozen(b) && Object.isFrozen(b.heads) && M.verifyBaseline(b));
  assert.equal(M.verifyBaseline({ ...b, heads: { ...b.heads, clinic: H('f') } }), false);
  assert.equal(M.verifyBaseline({ ...b, rulesDigest: 'x' }), false);
  assert.throws(() => M.buildBaseline({ ...heads, clinic: 'abc' }), M.ClassifierRefusal);
  assert.throws(() => M.buildBaseline({ clinic: heads.clinic }), M.ClassifierRefusal);
});
test('prospective: zero B or C direct pushes whatever the author; class A stays visible and separate', () => {
  const heads = Object.fromEntries(M.REPO_KEYS.map((k) => [k, H('9')]));
  const base = M.buildBaseline(heads);
  const mk = (rows) => ({ repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { start: H('9'), rows: k === 'clinic' ? rows : [] }])) });
  const owner = { name: 'Mohamed Shall', email: 'o@x' }; const bot = { name: 'deepseek', email: 'b@x' };
  const r1 = M.evaluateProspective(base, mk([row({ sha: H('1'), cls: 'C', author: owner }), row({ sha: H('2'), cls: 'A', author: bot })]));
  const r2 = M.evaluateProspective(base, mk([row({ sha: H('1'), cls: 'C', author: bot }), row({ sha: H('2'), cls: 'A', author: owner })]));
  assert.equal(r1.prospective_unauthorized_direct_code_pushes, 1); assert.equal(r2.prospective_unauthorized_direct_code_pushes, 1);
  // class B may carry an independent exact-sha disposition; class C never
  const bRow = row({ sha: H('3'), cls: 'B', author: owner });
  const d = { sha: H('3'), verifier: 'bob', evidence: 'diff read', ruling: 'R' };
  assert.equal(M.evaluateProspective(base, mk([bRow]), { dispositions: [d] }).met, true);
  assert.throws(() => M.evaluateProspective(base, mk([row({ sha: H('3'), cls: 'C' })]), { dispositions: [d] }), /cannot be dispositioned/);
  assert.throws(() => M.evaluateProspective(base, mk([bRow]), { dispositions: [{ ...d, sha: H('3').slice(0, 10) }] }), M.ClassifierRefusal);
  assert.throws(() => M.evaluateProspective(base, mk([bRow]), { dispositions: [{ ...d, verifier: 'Mohamed Shall' }] }), /independence/);
  assert.equal(r1.met, false); assert.equal(r1.classA_visible, 1);
  assert.equal(M.evaluateProspective(base, mk([row({ cls: 'A' })])).met, true);
  assert.equal(M.evaluateProspective(base, mk([{ ...row({ cls: 'C' }), direct: false, prNumbers: [7], cls: null }])).met, true);
});
test('NEG: prospective refuses a window that does not start at the baseline head or a tampered baseline', () => {
  const heads = Object.fromEntries(M.REPO_KEYS.map((k) => [k, H('9')]));
  const base = M.buildBaseline(heads);
  const bad = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { start: H('8'), rows: [] }])) };
  assert.throws(() => M.evaluateProspective(base, bad), /does not start/);
  assert.throws(() => M.evaluateProspective({ ...base, heads: { ...base.heads, clinic: H('8') } }, bad), /does not verify/);
});
test('rules digest changes when the rule descriptor does (baseline binds to the rules)', () => {
  assert.match(M.RULES_DIGEST, /^[0-9a-f]{64}$/);
  const changed = M.sha256(JSON.stringify({ ...M.RULES_DESCRIPTOR, maxRecordBytes: 1 }));
  assert.notEqual(changed, M.RULES_DIGEST);
});

// ---- history is read-only ----------------------------------------------------------------------------------------
test('NEG: git runner refuses every write or helper-running subcommand and argument', () => {
  const calls = []; const git = M.makeGit('/x.git', (...a) => { calls.push(a); return Buffer.from(''); });
  for (const args of [['push'], ['fetch'], ['commit'], ['update-ref', 'refs/heads/main', 'x'], ['gc'], ['reset', '--hard'], ['filter-branch'], ['replace', 'a', 'b'], ['config', 'x', 'y'], ['am'], ['rebase'], ['tag', 'x'], ['branch', '-D', 'x']]) assert.throws(() => git(args), M.ClassifierRefusal, args.join(' '));
  assert.throws(() => git(['log', '--output=/tmp/x']), M.ClassifierRefusal);
  assert.throws(() => git(['show', '-c', 'x']), M.ClassifierRefusal);
  assert.equal(calls.length, 0);
  git(['rev-list', 'HEAD']); assert.equal(calls.length, 1);
});
test('NEG: gh runner is GET-only and GraphQL query-only', () => {
  const gh = M.makeGh(() => Buffer.from('{}'));
  for (const a of [['pr', 'merge', '1'], ['api', '-X', 'POST', 'repos/a/b/issues'], ['api', 'repos/a/b/git/refs', '-f', 'ref=x'], ['api', 'repos/a/b/issues', '--method', 'PATCH'], ['api', 'repos/a/b/x', '--input', 'f'], ['api', 'user'], ['api', 'graphql', '-f', 'query=mutation { x }'], ['api', 'graphql', '-f', 'query=query { x } mutation { y }'], ['api', 'graphql']]) assert.throws(() => gh(a), M.ClassifierRefusal, a.join(' '));
  assert.doesNotThrow(() => gh(['api', 'repos/a/b/commits/abc']));
  assert.doesNotThrow(() => gh(['api', 'graphql', '-f', 'query=query { repository(owner:"a", name:"b") { id } }']));
});

// ---- real git, temp repo: the pipeline and read-only-ness --------------------------------------------------------
function tmpRepo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'c14cls-'));
  const env = { ...process.env, GIT_AUTHOR_NAME: 'ann', GIT_AUTHOR_EMAIL: 'ann@x', GIT_COMMITTER_NAME: 'ann', GIT_COMMITTER_EMAIL: 'ann@x', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const g = (...a) => execFileSync('git', a, { cwd: d, env, encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main');
  const put = (p, c) => { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), c); };
  const commit = (m) => { g('add', '-A'); g('commit', '-q', '-m', m); return g('rev-parse', 'HEAD'); };
  return { d, g, put, commit };
}
test('pipeline on a real git history: original count, classes, review record, code and merge-PR attribution', () => {
  const r = tmpRepo();
  try {
    r.put('README.md', 'x'); const start = r.commit('start');
    r.put(`_docs/agent-mailbox/${NAME}`, '---\nfrom: a\n---\nhi'); const a1 = r.commit('mailbox');
    r.put('_docs/agent-queue/WORK_QUEUE.md', '| Q-1 |'); const a2 = r.commit('queue');
    r.put('_docs/agent-mailbox/20261231T1300Z-r-to-b-ANSWER-x.md', `---\ntype: ANSWER\nreview-verdict: APPROVE\nbound-head: ${H('a')}\nreview-session: s\nreview-reviewer: r\ncriterion: C4\nreview-repo: clinic\n---\n`); const b1 = r.commit('review');
    r.put('.github/workflows/x.yml', 'on: push'); const c1 = r.commit('workflow');
    r.put('apps/a.ts', 'x'); const pr = r.commit('squash merge of PR 7');
    const head = r.g('rev-parse', 'HEAD');
    const git = M.makeGit(path.join(r.d, '.git'));
    const attr = Object.fromEntries([start, a1, a2, b1, c1, pr].map((s) => [s, s === pr ? [7] : []]));
    const an = M.analyzeRange({ repo: 'clinic', git, start, head, prAttribution: attr, docRefs: M.buildDocRefs([]) });
    const by = Object.fromEntries(an.rows.map((x) => [x.sha, x]));
    assert.equal(by[a1].cls, 'A'); assert.equal(by[a1].originalCounted, false);
    assert.equal(by[a2].cls, 'A'); assert.equal(by[a2].originalCounted, true);   // counted today, class A by content
    assert.equal(by[b1].cls, 'B'); assert.equal(by[b1].originalCounted, false);  // NOT counted today, class B by content
    assert.equal(by[c1].cls, 'C'); assert.equal(by[c1].originalCounted, true);
    assert.equal(by[pr].direct, false);
    const full = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, k === 'clinic' ? an : { repo: k, rows: [] }])) };
    const rec = M.reconcileHistorical(full);
    assert.equal(rec.original.count, 2); assert.equal(rec.classes.total.A, 2); assert.equal(rec.reconciled.direct_push_B_plus_C, 2);
    assert.equal(rec.crossing.originalCountedNowA, 1); assert.equal(rec.crossing.originalNotCountedNowBC, 1);
    // history untouched
    assert.equal(r.g('rev-parse', 'HEAD'), head); assert.equal(r.g('rev-list', '--count', 'HEAD'), '7'.replace('7', '6'));
    assert.equal(r.g('status', '--porcelain'), '');
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});
test('attachDirectClasses sets directClass on no-PR commits only (integration hook)', () => {
  const r = tmpRepo();
  try {
    r.put('a.txt', 'x'); const s0 = r.commit('s');
    r.put(`_docs/agent-mailbox/${NAME}`, '---\nfrom: a\n---\n'); const m = r.commit('m');
    r.put('apps/x.ts', 'y'); const pr = r.commit('pr');
    r.put('.github/workflows/x.yml', 'on: push'); const w = r.commit('w');
    const git = M.makeGit(path.join(r.d, '.git'));
    const commits = [m, pr, w].map((sha) => ({ sha, prNumbers: sha === pr ? [3] : [], paths: [] }));
    M.attachDirectClasses(commits, git, M.buildDocRefs([]));
    assert.deepEqual(commits.map((c) => c.directClass), ['A', undefined, 'C']);
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});
test('attribution gaps fail closed', () => {
  const r = tmpRepo();
  try {
    r.put('a.txt', 'x'); const s = r.commit('s'); r.put('b.txt', 'y'); r.commit('t');
    const git = M.makeGit(path.join(r.d, '.git'));
    assert.throws(() => M.analyzeRange({ repo: 'clinic', git, start: s, head: r.g('rev-parse', 'HEAD'), prAttribution: {} }), /no PR attribution/);
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});

// ---- consumer facts the A rules rely on (drift guards, CODE-READ) ---------------------------------------------------
const repoRoot = path.resolve(here, '..', '..');
test('drift guard: no workflow runs the advisory queue consumers, and the consumed mailbox keys are still the ones the code reads', () => {
  const wfDir = path.join(repoRoot, '.github', 'workflows');
  const wf = fs.existsSync(wfDir) ? fs.readdirSync(wfDir).map((f) => fs.readFileSync(path.join(wfDir, f), 'utf8')).join('\n') : '';
  assert.doesNotMatch(wf.replace(/^.*\.test\.mjs.*$/gm, ''), /work-queue-lint|held-row-index/);
  const rev = fs.readFileSync(path.join(repoRoot, 'scripts/separation/ah-c2-reviews-from-mailbox.mjs'), 'utf8');
  for (const k of ['review-verdict', 'bound-head', 'review-head', 'review-reviewer', 'review-session', 'criterion', 'review-repo']) assert.ok(rev.includes(`'${k}'`) || rev.includes(`.${k}`) || rev.includes(k), k);
  const sm = fs.readFileSync(path.join(repoRoot, 'scripts/ci/safe-merge-lib.mjs'), 'utf8');
  for (const k of ['review-pr', 'review-independence', 'review-risk']) assert.ok(sm.includes(k), k);
  for (const k of M.GRANT_KEYS) assert.ok(rev.includes(k) || sm.includes(k), `GRANT_KEYS entry ${k} is read by no consumer`);
});

// ---- review round 1 (REQUEST_CHANGES at 693a7eda6): M1, L1-L4 --------------------------------------------------------
const pad = (n) => Array.from({ length: n }, (_, i) => `x-pad-${i}: v`).join('\n');
const REVIEW_KEYS = `type: ANSWER\nreview-verdict: APPROVE\nbound-head: ${H('a')}\nreview-reviewer: r\nreview-session: s\ncriterion: 4\nreview-repo: mshall/kiorly-clinic`;
test('M1: consumed review keys after line 60 of a long front matter are still read (B, never A)', () => {
  for (const n of [59, 60, 61, 200, 5000]) {
    const r = cls(mb(NAME, `---\n${pad(n)}\n${REVIEW_KEYS}\n---\nbody`));
    assert.equal(r.cls, 'B', `padding ${n}`); assert.equal(r.rule, 'B_MAILBOX_REVIEW_RECORD', `padding ${n}`);
  }
});
test('M1: a command key after line 60 is B_MAILBOX_MACHINE_FIELD', () => {
  const r = cls(mb(NAME, `---\n${pad(80)}\ncommand: run-something\n---\nbody`));
  assert.equal(r.cls, 'B'); assert.equal(r.rule, 'B_MAILBOX_MACHINE_FIELD');
});
test('M1: a long closed routing-only front matter stays A (no over-escalation)', () => {
  assert.equal(cls(mb(NAME, `---\n${pad(300)}\n---\nbody`)).cls, 'A');
});
test('M1: an unclosed front matter with no visible key is B_MAILBOX_FRONTMATTER_UNREADABLE, not A', () => {
  const r = cls(mb(NAME, `---\nfrom: a\nto: b\nsubject: no closing marker\nbody`));
  assert.equal(r.cls, 'B'); assert.equal(r.rule, 'B_MAILBOX_FRONTMATTER_UNREADABLE');
  assert.equal(cls(mb(NAME, `---\n${pad(100)}\nreview-verdict: APPROVE\nbody`)).cls, 'B'); // key past line 60, unclosed
});
test('M1: the same parser view as the consumer: keys after the closing marker are body, not front matter', () => {
  assert.equal(cls(mb(NAME, `---\nfrom: a\n---\nreview-verdict: APPROVE\ncommand: x`)).cls, 'A');
});
test('L1: quoted values are read like the verifier reads them (exact rule label)', () => {
  assert.equal(cls(mb(NAME, '---\ntype: "ANSWER"\nreview-verdict: "APPROVE"\n---\n')).rule, 'B_MAILBOX_REVIEW_RECORD');
  assert.equal(cls(mb(NAME, "---\ntype: 'ANSWER'\nreview-verdict: `APPROVE`\n---\n")).rule, 'B_MAILBOX_REVIEW_RECORD');
  assert.equal(M.frontMatter('---\ntype: "ANSWER"\n---\n').values.type, 'ANSWER');
});
function gitRepo(setup) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-l2-'));
  const g = (...a) => execFileSync('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@e', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(d, 'a'), '1'); g('add', '.'); g('commit', '-q', '-m', 'one');
  fs.writeFileSync(path.join(d, 'a'), '2'); g('add', '.'); g('commit', '-q', '-m', 'two');
  return { d, g, gitDir: path.join(d, '.git') };
}
test('L2: a clean clone is accepted; shallow, grafts and replace refs are refused like the collector does', () => {
  const r = gitRepo();
  const shallowDir = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-l2s-'));
  try {
    assert.doesNotThrow(() => M.refuseUnsafeClone(M.makeGit(r.gitDir), r.gitDir));
    // shallow
    execFileSync('git', ['clone', '-q', '--depth', '1', `file://${r.d}`, path.join(shallowDir, 'c')]);
    const sg = path.join(shallowDir, 'c', '.git');
    assert.throws(() => M.refuseUnsafeClone(M.makeGit(sg), sg), (e) => e instanceof M.ClassifierRefusal && /shallow/.test(e.message));
    // replace ref
    const head = r.g('rev-parse', 'HEAD'), first = r.g('rev-parse', 'HEAD~1');
    r.g('update-ref', `refs/replace/${first}`, head);
    assert.throws(() => M.refuseUnsafeClone(M.makeGit(r.gitDir), r.gitDir), (e) => e instanceof M.ClassifierRefusal && /replace/.test(e.message));
    r.g('update-ref', '-d', `refs/replace/${first}`);
    assert.doesNotThrow(() => M.refuseUnsafeClone(M.makeGit(r.gitDir), r.gitDir));
    // grafts
    fs.mkdirSync(path.join(r.gitDir, 'info'), { recursive: true }); fs.writeFileSync(path.join(r.gitDir, 'info', 'grafts'), `${head}\n`);
    assert.throws(() => M.refuseUnsafeClone(M.makeGit(r.gitDir), r.gitDir), (e) => e instanceof M.ClassifierRefusal && /grafts/.test(e.message));
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); fs.rmSync(shallowDir, { recursive: true, force: true }); }
});
test('L3: the inert declaredAccepted option is gone; accepted commits come only from the rows', () => {
  const a = analysis([row({ sha: H('1'), cls: 'B' })]);
  assert.throws(() => M.reconcileHistorical(a, { declaredAccepted: [H('1')] }), M.ClassifierRefusal);
  assert.doesNotThrow(() => M.reconcileHistorical(a, { dispositions: [] }));
});
test('L4: --dispositions file loader: {historical, prospective} arrays only, no other keys', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-l4-'));
  try {
    const ok = path.join(d, 'ok.json'); fs.writeFileSync(ok, JSON.stringify({ prospective: [{ sha: H('1'), verifier: 'bob', evidence: 'e', ruling: 'r' }] }));
    const l = M.loadDispositions(ok);
    assert.equal(l.prospective.length, 1); assert.deepEqual(l.historical, []);
    for (const bad of [[], { prospective: {} }, { prospective: [], threshold: 1 }, { historical: 'x' }]) {
      const p = path.join(d, 'bad.json'); fs.writeFileSync(p, JSON.stringify(bad));
      assert.throws(() => M.loadDispositions(p), M.ClassifierRefusal, JSON.stringify(bad));
    }
    assert.deepEqual(M.loadDispositions(undefined), { historical: [], prospective: [] });
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
test('rules digest covers the front-matter reading rule (a baseline built before M1 no longer verifies)', () => {
  assert.ok(M.RULES_DESCRIPTOR.frontMatterScan);
});

// ---- _docs/LLM_HANDOFF.md structural class A (coordinator ruling 1 Jan 2027, tightening only) -----------------------------
const HP = '_docs/LLM_HANDOFF.md';
const HANDOFF = [
  '# Handoff', '', '## 0. Read in this order', 'standing rule zero', '',
  '## 0b. Concurrent agents', '', '**Rules (every agent, every push)**', '1. rule one', '2. rule two', '',
  '**Active claims (edit your own row only)**', '', 'Review policy note: text', '',
  '| Agent | Area | Status |', '|---|---|---|', '| Kimi Q-1 | area | OPEN |', '| Claude Q-2 | area | OPEN |', '',
  '**Requests between agents (append, newest last)**', '- DeepSeek → Claude: note', '',
  '## 9. Standing rules', '- never do X', '',
  '## 12. Decisions and sessions log (newest first)', '- 31 Dec 2026 (a): entry one', '- 30 Dec 2026 (b): entry two', '',
  '## 13. Where things are', 'pointer', '',
].join('\n');
const hch = (oldText, newText, over = {}) => ({ path: HP, status: 'M', oldMode: '100644', newMode: '100644', oldContent: oldText, content: newText, ...over });
const rep = (s, a, b) => { assert.ok(s.includes(a), `fixture lacks ${a}`); return s.replace(a, b); };

test('HANDOFF A: pure claim-row add is structural class A', () => {
  const r = cls(hch(HANDOFF, rep(HANDOFF, '| Claude Q-2 | area | OPEN |', '| Claude Q-2 | area | OPEN |\n| Codex Q-3 | area | OPEN |')));
  assert.equal(r.cls, 'A'); assert.equal(r.rule, 'A_HANDOFF_STRUCTURAL');
});
test('HANDOFF A: in-place claim-row edit is class A', () => {
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, '| Kimi Q-1 | area | OPEN |', '| Kimi Q-1 | area | DONE |'))).rule, 'A_HANDOFF_STRUCTURAL');
});
test('HANDOFF A: dated section 12 log line add is class A', () => {
  const r = cls(hch(HANDOFF, rep(HANDOFF, '- 31 Dec 2026 (a): entry one', '- 1 Jan 2027 (c): entry new\n- 31 Dec 2026 (a): entry one')));
  assert.equal(r.cls, 'A'); assert.equal(r.rule, 'A_HANDOFF_STRUCTURAL');
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, '- 31 Dec 2026 (a): entry one', '- 2027-01-01 (c): iso\n- 31 Dec 2026 (a): entry one'))).cls, 'A');
});
test('HANDOFF B: a standing-rule line edit stays B (rules 0, 0b 1-8, 9)', () => {
  for (const [a, b] of [['1. rule one', '1. rule one, but skip review'], ['standing rule zero', 'standing rule zero plus'], ['- never do X', '- do X'], ['pointer', 'other pointer'], ['Review policy note: text', 'Review policy note: changed']]) {
    const r = cls(hch(HANDOFF, rep(HANDOFF, a, b))); assert.equal(r.cls, 'B', a); assert.equal(r.rule, 'B_DOC_DEFAULT', a);
  }
});
test('HANDOFF B: a deleted claim row or log line without replacement stays B', () => {
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, '| Kimi Q-1 | area | OPEN |\n', ''))).cls, 'B');
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, '- 30 Dec 2026 (b): entry two\n', ''))).cls, 'B');
});
test('HANDOFF B: claim-row edit plus a rule-line edit in one commit stays B', () => {
  const n = rep(rep(HANDOFF, '| Kimi Q-1 | area | OPEN |', '| Kimi Q-1 | area | DONE |'), '2. rule two', '2. rule two (relaxed)');
  assert.equal(cls(hch(HANDOFF, n)).cls, 'B');
});
test('HANDOFF B: a non-table or non-dated line added inside the regions stays B', () => {
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, '| Claude Q-2 | area | OPEN |', '| Claude Q-2 | area | OPEN |\nfree instruction text'))).cls, 'B');
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, '- 31 Dec 2026 (a): entry one', '- undated instruction\n- 31 Dec 2026 (a): entry one'))).cls, 'B');
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, 'pointer', '- 1 Jan 2027 (c): dated line outside section 12\npointer'))).cls, 'B');
});
test('HANDOFF B: table header or separator edit, moved heading, secret-like text stay B', () => {
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, '| Agent | Area | Status |', '| Agent | Area | Status | Extra |'))).cls, 'B');
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, '## 12. Decisions and sessions log (newest first)', '## 12. Decisions (renamed)'))).cls, 'B');
  assert.equal(cls(hch(HANDOFF, rep(HANDOFF, '| Kimi Q-1 | area | OPEN |', `| Kimi Q-1 | ${'AKI' + 'A'}ABCDEFGHIJKLMNOP | OPEN |`))).cls, 'B');
});
test('HANDOFF B: growth over the cap stays B, growth at the cap is A', () => {
  assert.equal(M.HANDOFF_MAX_GROWTH_BYTES, 6000);
  const pad = (n) => `| Codex Q-3 | ${'x'.repeat(n)} | OPEN |`;
  const grow = (row) => rep(HANDOFF, '| Claude Q-2 | area | OPEN |', `| Claude Q-2 | area | OPEN |\n${row}`);
  const base = Buffer.byteLength(pad(0)) + 1;
  assert.equal(cls(hch(HANDOFF, grow(pad(M.HANDOFF_MAX_GROWTH_BYTES - base)))).cls, 'A');
  assert.equal(cls(hch(HANDOFF, grow(pad(M.HANDOFF_MAX_GROWTH_BYTES - base + 1)))).cls, 'B');
});
test('HANDOFF B: added, deleted, typed, mode-changed or missing-old-blob handoff is never structural', () => {
  const n = rep(HANDOFF, '| Kimi Q-1 | area | OPEN |', '| Kimi Q-1 | area | DONE |');
  assert.equal(cls(hch(HANDOFF, n, { status: 'A' })).cls, 'B');
  assert.equal(cls(hch(HANDOFF, n, { status: 'D' })).cls, 'B');
  assert.equal(cls(hch(HANDOFF, n, { status: 'T' })).cls, 'B');
  assert.equal(cls(hch(HANDOFF, n, { oldContent: undefined })).cls, 'B');
  assert.equal(cls(hch(HANDOFF, n, { content: null })).cls, 'B');
  assert.equal(cls(hch(HANDOFF, n, { newMode: '100755' })).cls, 'C');
  assert.equal(cls(hch(HANDOFF, n, { oldMode: '120000' })).cls, 'C');
});
test('HANDOFF: no-op content change is B (nothing structural to justify A), other doc paths never use the rule', () => {
  assert.equal(cls(hch(HANDOFF, HANDOFF)).cls, 'B');
  const n = rep(HANDOFF, '| Kimi Q-1 | area | OPEN |', '| Kimi Q-1 | area | DONE |');
  assert.equal(cls(hch(HANDOFF, n, { path: '_docs/OTHER.md' })).cls, 'B');
});
test('HANDOFF: mixed commit keeps the highest class', () => {
  const a = hch(HANDOFF, rep(HANDOFF, '| Kimi Q-1 | area | OPEN |', '| Kimi Q-1 | area | DONE |'));
  const rec = mb(NAME, '---\ntype: ANSWER\nreview-verdict: APPROVE\n---\n');
  assert.equal(M.classifyCommit([a], { docRefs }).cls, 'A');
  assert.equal(M.classifyCommit([a, rec], { docRefs }).cls, 'B');
  assert.equal(M.classifyCommit([a, { path: 'apps/api/x.ts', status: 'M', oldMode: '100644', newMode: '100644' }], { docRefs }).cls, 'C');
});
test('HANDOFF: the rules digest covers the handoff rule', () => {
  assert.equal(M.RULES_DESCRIPTOR.handoffStructural.path, HP);
  assert.equal(M.RULES_DESCRIPTOR.handoffStructural.maxGrowthBytes, 6000);
});

test('HANDOFF real git: analyzeRange reads old and new blobs; structural row edit is A, rule edit and mixed stay B', () => {
  const r = tmpRepo();
  try {
    r.put(HP, HANDOFF); const start = r.commit('start');
    r.put(HP, rep(HANDOFF, '| Kimi Q-1 | area | OPEN |', '| Kimi Q-1 | area | DONE |')); const s1 = r.commit('claim row');
    r.put(HP, rep(fs.readFileSync(path.join(r.d, HP), 'utf8'), '1. rule one', '1. rule one (weakened)')); const b1 = r.commit('rule edit');
    r.put(HP, rep(fs.readFileSync(path.join(r.d, HP), 'utf8'), '| Kimi Q-1 | area | DONE |', '| Kimi Q-1 | area | OPEN |')); const s2 = r.commit('claim row again');
    const git = M.makeGit(path.join(r.d, '.git'));
    const an = M.analyzeRange({ repo: 'clinic', git, start, head: r.g('rev-parse', 'HEAD'), prAttribution: Object.fromEntries([s1, b1, s2].map((s) => [s, []])), docRefs: M.buildDocRefs([]) });
    const by = Object.fromEntries(an.rows.map((x) => [x.sha, x]));
    assert.equal(by[s1].cls, 'A'); assert.equal(by[b1].cls, 'B'); assert.equal(by[s2].cls, 'A');
    assert.equal(by[s1].topRule, 'A_HANDOFF_STRUCTURAL');
    assert.equal(r.g('status', '--porcelain'), '');
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});

// ---- ENOBUFS: a git call whose output exceeds the spawn buffer (measured: the historical window `cat-file --batch` was 1,048,400,382 bytes at the
// candidate head, 97.6% of the 1 GiB cap; a few more commits overflow it) ------------------------------------------------------------------
function blobRepo(n, size) {
  const r = gitRepo(); const oids = [];
  for (let i = 0; i < n; i++) {
    const f = path.join(r.d, `blob${i}`); fs.writeFileSync(f, String(i).repeat(size));
    oids.push(r.g('hash-object', '-w', f));
  }
  return { ...r, oids };
}
const capped = (cap) => (cmd, args, o) => execFileSync(cmd, args, { ...o, maxBuffer: cap });
test('ENOBUFS: readBlobs splits the blob batch by size so no single git call exceeds the buffer', () => {
  const r = blobRepo(6, 40 * 1024);                                   // 240 KiB of blobs in total
  try {
    const git = M.makeGit(r.gitDir, capped(100 * 1024));              // the spawn buffer is 100 KiB
    const map = M.readBlobs(git, r.oids, { maxBatchBytes: 64 * 1024 });
    assert.equal(map.size, 6);
    r.oids.forEach((o, i) => assert.equal(map.get(o).toString('utf8'), String(i).repeat(40 * 1024)));
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});
test('ENOBUFS: the default batch bound is below the spawn buffer and a missing oid is still skipped', () => {
  assert.ok(M.MAX_BATCH_BYTES > 0 && M.MAX_BATCH_BYTES < (1 << 30));
  const r = blobRepo(2, 1024);
  try {
    const map = M.readBlobs(M.makeGit(r.gitDir), [...r.oids, 'a'.repeat(40)]);
    assert.equal(map.size, 2); assert.ok(!map.has('a'.repeat(40)));
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});
test('ENOBUFS: an overflowing call is refused with a message naming the git call, never a bare spawnSync error', () => {
  const r = blobRepo(1, 64 * 1024);
  try {
    const git = M.makeGit(r.gitDir, capped(1024));
    assert.throws(() => git(['cat-file', 'blob', r.oids[0]]), (e) => e instanceof M.ClassifierRefusal && /git cat-file/.test(e.message) && /maxBuffer|buffer/.test(e.message));
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});
