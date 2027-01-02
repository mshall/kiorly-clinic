// C14 registration-only class R: one strictly defined, independently testable rule set for review and evidence registration pushes.
// Positive shapes are representative (no private data); every negative control below must stay a violation (row stays in `violations`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as C from './c14-direct-push-classifier.mjs';
import * as G from './ci-gate-inventory.mjs';
import { c14ClassifierErrors } from './c14-classifier-evidence.mjs';
import { evaluateReviews } from '../ci/safe-merge-lib.mjs';

const H = (c) => c.repeat(40);
const HEADS = { clinic: H('a'), marketplace: H('b'), 'provider-services': H('c'), 'backend-components': H('d') };
const OPEN = H('e'); // an existing PR head (resolver says so)
const NAME = '20270102T0216Z-claude-review-worker-q1-to-deepseek-ANSWER-review-mp-pr9.md';
const fmText = (o, body = 'body\n') => `---\n${Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}`;
const verdict = (o = {}) => ({ type: 'ANSWER', from: 'claude-review-worker-q1', to: 'deepseek', 'review-repo': 'mshall/kiorly-marketplace', 'review-pr': '9', 'review-head': OPEN, 'review-verdict': 'APPROVE', 'review-reviewer': 'claude-review-worker-q1', 'review-session': 's1', 'review-independence': 'SAME_FAMILY_INDEPENDENT', ...o });
const add = (name, fm, extra = {}) => ({ path: `_docs/agent-mailbox/${name}`, status: 'A', oldMode: '000000', newMode: '100644', content: typeof fm === 'string' ? fm : fmText(fm), ...extra });
const reg = (open = new Set([`marketplace:${OPEN}:9`, `marketplace:${OPEN}:-`])) => ({ heads: HEADS, resolveHead: (k, sha, pr) => (HEADS[k] === sha ? { ok: true, via: 'candidate' } : { ok: open.has(`${k}:${sha}:${pr ?? '-'}`), via: 'test' }) });
const docRefs = C.buildDocRefs(['node x.mjs _docs/flags/FLAG_INVENTORY.json']);
function decide(changes, { subject = 'docs(mailbox): record', parentCount = 1, r = reg() } = {}) {
  const res = C.classifyCommit(changes, { docRefs });
  return { res, reg: C.registrationOfCommit({ parentCount, subject }, changes, res.perFile, r) };
}
const reasons = (d) => d.reg.reasons.join(' | ');

// ---- positive shapes ----------------------------------------------------------------------------------------------------------------
test('R+1: a verdict record for an existing PR head is class B by rule and registration-only by R', () => {
  const d = decide([add(NAME, verdict())]);
  assert.equal(d.res.cls, 'B'); assert.equal(d.res.topRule, 'B_MAILBOX_REVIEW_RECORD'); // the original class is never changed
  assert.equal(d.reg.ok, true, reasons(d)); assert.equal(d.reg.files[0].via, 'marketplace:test');
});
test('R+2: a verifier record bound to the manifest candidate of the named repo', () => {
  const n = '20270101T2333Z-claude-independent-reviewer-402-to-claude-kiorly-master-ANSWER-h3-verify-c04.md';
  const d = decide([add(n, verdict({ from: 'claude-independent-reviewer-402', 'review-reviewer': 'claude-independent-reviewer', 'review-repo': 'clinic', 'review-pr': 'none', 'review-head': HEADS.clinic, 'bound-head': HEADS.clinic, criterion: '4' }))]);
  assert.equal(d.reg.ok, true, reasons(d)); assert.equal(d.reg.files[0].via, 'clinic:candidate');
});
test('R+3: a review request naming a PR head (author-union shape) and an inert note with review-pr none', () => {
  const rq = add('20270102T0211Z-deepseek-to-claude-kiorly-master-REQUEST-review-mp-pr9.md', { type: 'REQUEST', from: 'deepseek', to: 'claude-kiorly-master', 'review-repo': 'kiorly-marketplace', 'review-pr': '9', 'review-head': OPEN });
  assert.equal(decide([rq]).reg.ok, true);
  const note = add('20270102T0229Z-deepseek-to-claude-kiorly-master-FYI-hold-ack.md', { type: 'FYI', from: 'deepseek', 'review-pr': 'none' });
  const d = decide([note]); assert.equal(d.res.topRule, 'B_MAILBOX_REVIEW_KEYS_UNCONSUMED'); assert.equal(d.reg.ok, true, reasons(d));
});
test('R+4: a record together with a class A queue update is still registration-only; two records in one commit too', () => {
  const q = { path: '_docs/agent-queue/WORK_QUEUE.md', status: 'M', oldMode: '100644', newMode: '100644', content: '| Q-1 |' };
  assert.equal(decide([add(NAME, verdict()), q]).reg.ok, true);
  assert.equal(decide([add(NAME, verdict()), add('20270102T0217Z-claude-review-worker-q1-to-deepseek-ANSWER-b.md', verdict())]).reg.ok, true);
});

// ---- negative controls: each one must stay a violation -------------------------------------------------------------------------------
const NEG = {
  'an existing mailbox file is edited': () => decide([add(NAME, verdict(), { status: 'M', oldMode: '100644' })]),
  'an existing mailbox file is deleted': () => decide([add(NAME, verdict(), { status: 'D', oldMode: '100644', newMode: '000000', content: null })]),
  'a script path rides along': () => decide([add(NAME, verdict()), { path: 'scripts/x.mjs', status: 'A', oldMode: '000000', newMode: '100644', content: 'x' }]),
  'a workflow path rides along': () => decide([add(NAME, verdict()), { path: '.github/workflows/x.yml', status: 'A', oldMode: '000000', newMode: '100644', content: 'on: push' }]),
  'a verifier input path rides along (_docs/separation)': () => decide([add(NAME, verdict()), { path: '_docs/separation/x.md', status: 'A', oldMode: '000000', newMode: '100644', content: 'x' }]),
  'the declared file is edited in the same commit': () => decide([add(NAME, verdict()), { path: '_docs/separation/ah-c2-c14-declared.json', status: 'M', oldMode: '100644', newMode: '100644', content: '{}' }]),
  'a non-mailbox governance doc rides along': () => decide([add(NAME, verdict()), { path: '_docs/governance/X.md', status: 'A', oldMode: '000000', newMode: '100644', content: 'x' }]),
  'secret-like token in the record': () => decide([add(NAME, fmText(verdict(), `token ${'ghp_'}${'a'.repeat(36)}\n`))]),
  'review-head does not resolve': () => decide([add(NAME, verdict({ 'review-head': H('f') }))]),
  'review-head is abbreviated': () => decide([add(NAME, verdict({ 'review-head': OPEN.slice(0, 12) }))]),
  'review-head missing on a verdict record': () => decide([add(NAME, fmText(Object.fromEntries(Object.entries(verdict()).filter(([k]) => k !== 'review-head'))))]),
  'review-head is the candidate of a different repo': () => decide([add(NAME, verdict({ 'review-head': HEADS.clinic }))]),
  'review-repo unknown (another workspace repo)': () => decide([add(NAME, verdict({ 'review-repo': 'mshall/kiorly-workspace' }))]),
  'author outside the reviewer pool (from)': () => decide([add('20270102T0216Z-mallory-to-deepseek-ANSWER-x.md', verdict({ from: 'mallory' }))]),
  'reviewer outside the pool (codex-style identity)': () => decide([add(NAME, verdict({ 'review-reviewer': 'codex-reviewer' }))]),
  'pool family with an excluded token': () => decide([add('20270102T0216Z-claude-chatgpt-1-to-deepseek-ANSWER-x.md', verdict({ from: 'claude-chatgpt-1' }))]),
  'from differs from the file name from-token': () => decide([add(NAME, verdict({ from: 'deepseek' }))]),
  'two parents': () => decide([add(NAME, verdict())], { parentCount: 2 }),
  'root commit (no parent)': () => decide([add(NAME, verdict())], { parentCount: 0 }),
  'subject without the docs token': () => decide([add(NAME, verdict())], { subject: 'chore: update' }),
  'subject that only mentions docs later': () => decide([add(NAME, verdict())], { subject: 'feat: docs(mailbox): x' }),
  'mode change to executable': () => decide([add(NAME, verdict(), { newMode: '100755' })]),
  'mode change on an existing file (T)': () => decide([add(NAME, verdict(), { status: 'T', oldMode: '100644', newMode: '100755' })]),
  'symlink': () => decide([add(NAME, verdict(), { newMode: '120000' })]),
  'plain text with a shebang line (no front matter; class A by the existing rule, never a registration record)': () => decide([add(NAME, `#!/bin/sh\n${fmText(verdict())}`)]),
  'a docs-looking file with a script extension': () => decide([add(NAME.replace(/\.md$/, '.sh'), verdict())]),
  'a machine command key': () => decide([add(NAME, verdict({ command: 'do something' }))]),
  'unclosed front matter': () => decide([add(NAME, '---\ntype: ANSWER\nfrom: claude-review-worker-q1\nreview-verdict: APPROVE\n')]),
  'bound-head differs from review-head': () => decide([add(NAME, verdict({ 'bound-head': H('9') }))]),
  'a sub-folder or non-conforming name': () => decide([add('sub/x.md', verdict())]),
  'binary content': () => decide([add(NAME, Buffer.from([0x2d, 0x2d, 0x2d, 0x0a, 0x00, 0x00]))]),
  'more files than the cap': () => decide(Array.from({ length: C.REGISTRATION_MAX_FILES + 1 }, (_, i) => add(`2027010${i}T0216Z-claude-review-worker-q1-to-deepseek-ANSWER-x${i}.md`, verdict()))),
  'an inert note that also carries a verdict': () => decide([add('20270102T0229Z-deepseek-to-claude-kiorly-master-FYI-x.md', { type: 'FYI', from: 'deepseek', 'review-verdict': 'APPROVE', 'review-pr': '9' })]),
  'an inert note with an extra grant key': () => decide([add('20270102T0229Z-deepseek-to-claude-kiorly-master-FYI-x.md', { type: 'FYI', from: 'deepseek', 'review-pr': 'none', 'review-session': 's' })]),
  'a request with a verdict key': () => decide([add('20270102T0211Z-deepseek-to-claude-kiorly-master-REQUEST-x.md', { type: 'REQUEST', from: 'deepseek', 'review-repo': 'marketplace', 'review-pr': '9', 'review-head': OPEN, 'review-verdict': 'APPROVE' })]),
  'a request with no head to bind': () => decide([add('20270102T0211Z-deepseek-to-claude-kiorly-master-REQUEST-x.md', { type: 'REQUEST', from: 'deepseek', 'review-pr': '9' })]),
  'a non-numeric review-pr list': () => decide([add(NAME, verdict({ 'review-pr': '9; rm' }))]),
  'application code only': () => decide([{ path: 'apps/x.ts', status: 'A', oldMode: '000000', newMode: '100644', content: 'x' }]),
};
for (const [name, run] of Object.entries(NEG)) test(`R-NEG: ${name} is never registration-only`, () => {
  const d = run();
  assert.notEqual(d.reg.ok, true, `expected refusal, got ${JSON.stringify(d.reg)}`);
  assert.ok(d.reg.reasons.length > 0);
});
test('R-NEG: the refusal reason is the intended one for the security-critical cases', () => {
  assert.match(reasons(NEG['review-head does not resolve']()), /R_HEAD_UNRESOLVED/);
  assert.match(reasons(NEG['review-head is the candidate of a different repo']()), /R_HEAD_IS_OTHER_REPO_CANDIDATE/);
  assert.match(reasons(NEG['secret-like token in the record']()), /R_SECRET_LIKE/);
  assert.match(reasons(NEG['a machine command key']()), /R_COMMAND_KEY/);
  assert.match(reasons(NEG['plain text with a shebang line (no front matter; class A by the existing rule, never a registration record)']()), /R_NO_ELIGIBLE_FILE/);
  assert.match(reasons(NEG['mode change to executable']()), /R_CHANGE_NOT_ELIGIBLE .*C\/C_MODE_EXEC/); // the really executable mailbox file is class C, counted
  assert.match(reasons(NEG['a docs-looking file with a script extension']()), /R_CHANGE_NOT_ELIGIBLE .*C\/C_EXECUTABLE_IN_DOCS/);
  assert.match(reasons(NEG['two parents']()), /R_PARENTS/);
  assert.match(reasons(NEG['subject without the docs token']()), /R_SUBJECT/);
  assert.match(reasons(NEG['author outside the reviewer pool (from)']()), /R_FROM_NOT_IN_POOL/);
  assert.match(reasons(NEG['a script path rides along']()), /R_FORBIDDEN_PATH/);
  assert.match(reasons(NEG['a verifier input path rides along (_docs/separation)']()), /R_FORBIDDEN_PATH/);
  assert.match(reasons(NEG['an existing mailbox file is edited']()), /R_CHANGE_NOT_ELIGIBLE/);
});
test('R: no resolver at all means every head-bound record is refused (fail closed)', () => {
  const d = decide([add(NAME, verdict())], { r: { heads: HEADS } });
  assert.equal(d.reg.ok, false); assert.match(reasons(d), /R_HEAD_UNRESOLVED/);
});
test('R: the reviewer pool rule equals the merge gate pool rule (parity with safe-merge-lib)', () => {
  const ids = ['claude', 'claude-independent-reviewer-250', 'claude-review-worker-B', 'deepseek', 'deepseek-1', 'kimi', 'kimi-bk-04', 'cursor', 'Cursor (non-Claude, non-author)', 'chatgpt', 'codex', 'openai-reviewer', 'gpt-5', 'claude-codex', 'chatgpt-reviewer-1', 'gemini', 'someone', 'w999', 'human-reviewer', '', 'claudeish', 'deepseeker', 'kimi2', 'cursors', 'kimi-openai-1', 'cursor-gpt-2', 'claude-chatgpt-3'];
  assert.equal(C.poolFamily(''), null); // the gate refuses an empty reviewer with a different message, the pool rule agrees it is not a member
  const REPO = 'mshall/kiorly-clinic';
  for (const id of ids.filter(Boolean)) {
    const rec = { path: 'p', repo: REPO, pr: '5', head: H('1'), verdict: 'APPROVE', reviewer: id.toLowerCase(), session: 's1', independence: 'SAME_FAMILY_INDEPENDENT', risk: 3 };
    const out = evaluateReviews({ records: [rec], repo: REPO, pr: '5', head: H('1'), risk: 3, agent: 'author-x', authors: [] });
    const gate = !/operational reviewer pool/.test(out.problems.join(' '));
    assert.equal(C.poolFamily(id) !== null, gate, `pool parity for "${id}" (${out.problems.join(';').slice(0, 120)})`);
  }
});

// ---- the report: rows are never dropped, class B stays on the row, counts and lists agree ------------------------------------------------
const mkRow = (o) => ({ sha: H('1'), direct: true, prNumbers: [], cls: 'B', originalCounted: false, acceptedByDeclared: false, author: { name: 'ann', email: 'ann@x' }, committer: { name: 'ann', email: 'ann@x' }, at: 't', topRule: 'B_MAILBOX_REVIEW_RECORD', topPath: `_docs/agent-mailbox/${NAME}`, pathCount: 1, subject: 'docs(mailbox): s', parents: 1, ...o });
const okReg = { ok: true, reasons: [], files: [{ path: `_docs/agent-mailbox/${NAME}`, rule: 'B_MAILBOX_REVIEW_RECORD', from: 'claude-review-worker-q1', reviewer: 'claude-review-worker-q1', head: OPEN, repos: ['marketplace'], via: 'marketplace:github', ok: true, reasons: [] }] };
const window = (rows) => ({ repos: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { repo: k, start: HEADS[k], head: HEADS[k], rows: k === 'clinic' ? rows : [] }])) });
test('RP-1: every direct row lands in exactly one list; class B stays on the row; R is counted apart from B', () => {
  const base = C.buildBaseline(HEADS);
  const rows = [mkRow({ sha: H('1'), registration: okReg }), mkRow({ sha: H('2'), registration: { ok: false, reasons: ['R_HEAD_UNRESOLVED x'], files: [] } }), mkRow({ sha: H('3'), cls: 'A', topRule: 'A_MAILBOX_ROUTING_ONLY', registration: null }), mkRow({ sha: H('4'), registration: okReg })];
  const p = C.evaluateProspective(base, window(rows), { dispositions: [{ sha: H('4'), verifier: 'bob', evidence: 'read', ruling: 'R' }] });
  assert.deepEqual(p.registrationRecords.map((x) => x.sha), [H('1')]); assert.equal(p.registrationRecords[0].cls, 'B');
  assert.deepEqual(p.violations.map((x) => x.sha), [H('2')]); assert.deepEqual(p.violations[0].registrationRefused, ['R_HEAD_UNRESOLVED x']);
  assert.deepEqual(p.dispositionedB.map((x) => x.sha), [H('4')]);
  assert.equal(p.classA.length, 1);
  assert.equal(p.per.clinic.R, 1); assert.equal(p.per.clinic.B, 2); assert.equal(p.per.clinic.A, 1); assert.equal(p.per.clinic.direct, 4);
  assert.equal(p.prospective_unauthorized_direct_code_pushes, 1); assert.equal(p.met, false); assert.equal(p.registration_records, 1);
  assert.equal(p.violations.length + p.dispositionedB.length + p.registrationRecords.length + p.classA.length, 4);
});
test('RP-2: a class C row can never be registration-only even if a registration field is forged onto it', () => {
  const p = C.evaluateProspective(C.buildBaseline(HEADS), window([mkRow({ cls: 'C', topRule: 'C_NON_DOCS_PATH', registration: okReg })]));
  assert.equal(p.registrationRecords.length, 0); assert.equal(p.violations.length, 1); assert.equal(p.per.clinic.C, 1);
});
test('RP-3: the rules digest and baseline id cover the registration rules, and the version moved', () => {
  assert.equal(C.CLASSIFIER_VERSION, 'c14-direct-push-classifier/0.2.0');
  assert.ok(C.RULES_DESCRIPTOR.registration);
  assert.equal(C.RULES_DESCRIPTOR.registration.window, 'prospective only; the historical window is never reclassified');
  const b1 = C.buildBaseline(HEADS);
  assert.equal(b1.rulesDigest, C.RULES_DIGEST);
  const without = { ...C.RULES_DESCRIPTOR }; delete without.registration;
  const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
  assert.notEqual(C.sha256(stable(without)), C.RULES_DIGEST, 'dropping the registration rules changes the digest, so a baseline built without them does not verify');
});

// ---- evidence record: the registration list is bound in the notes and re-checked ---------------------------------------------------------
const DECL = { repos: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { historicalStart: H('7') }])) };
const HIST = { original: { count: 0, byRepo: Object.fromEntries(C.REPO_KEYS.map((k) => [k, 0])) }, classes: { byRepo: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { A: 0, B: 0, C: 0, NONE: 0 }])) }, reconciled: { direct_push_B_plus_C: 0, B_or_C_unverified: 0, met: true }, verify: [] };
function world() {
  const declared = { repos: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: 15368, exclusions: [], acceptedDirectPushes: [] }])), negativeControls: C.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: `d ${k}`, workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })) };
  const observed = { collectedAtUtc: '2026-12-27T19:00:00Z', source: 'collect', repos: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { sha: HEADS[k], startCommit: H('7'), complete: true, checkRuns: [{ name: 'ci-required', conclusion: 'success', headSha: HEADS[k], appId: 15368 }], exclusions: [], commits: [] }])), negativeControlRuns: C.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 100 + i, headSha: HEADS[k], conclusion: 'failure', workflow: 'nc.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] })) };
  return { declared, observed };
}
function record(rows, dispositions) {
  const baseline = C.buildBaseline(HEADS);
  const prospective = C.evaluateProspective(baseline, window(rows), dispositions ? { dispositions } : {});
  const refs = Object.fromEntries(C.REPO_KEYS.map((k) => [k, { candidate: HEADS[k], start: H('7'), current: HEADS[k] }]));
  const rep = JSON.parse(JSON.stringify({ generatedBy: C.CLASSIFIER_VERSION, baseline, meta: { refs }, historical: HIST, prospective }));
  const w = world(); const s = G.classifierSection(rep, w.observed, { declared: DECL, reportSha256: 'f'.repeat(64) });
  return { rep, rec: G.toRegistrableRecord(G.measure({ declared: w.declared, observed: w.observed, now: new Date('2026-12-27T20:00:00Z'), environment: 'LOCAL', classifier: s, requireClassifier: true }).evidence) };
}
test('RE-1: a record with registration-only rows lists each one, counts it, and is not a violation', () => {
  const { rec } = record([mkRow({ registration: okReg }), mkRow({ sha: H('2'), cls: 'A', topRule: 'A_MAILBOX_ROUTING_ONLY' })]);
  assert.equal(rec.measured.direct_push_class_r, 1); assert.equal(rec.measured.direct_push_class_b, 0); assert.equal(rec.measured.new_direct_code_pushes, 0);
  assert.match(rec.notes, new RegExp(` \\| registration-only \\(repo:sha:rule:path, not violations, each listed\\): clinic:${H('1')}:B_MAILBOX_REVIEW_RECORD:_docs/agent-mailbox/`));
  assert.deepEqual(c14ClassifierErrors(rec), []);
});
test('RE-2: tampering with the registration part of the record is refused', () => {
  const { rec } = record([mkRow({ registration: okReg })]);
  const t = (f) => { const r = JSON.parse(JSON.stringify(rec)); f(r); return c14ClassifierErrors(r); };
  assert.ok(t((r) => { r.measured.direct_push_class_r = 0; }).length > 0, 'count lowered');
  assert.ok(t((r) => { r.measured.direct_push_class_r = 2; }).length > 0, 'count raised');
  assert.ok(t((r) => { delete r.measured.direct_push_class_r; }).length > 0, 'count removed while the list stays');
  assert.ok(t((r) => { r.notes = r.notes.replace(/B_MAILBOX_REVIEW_RECORD:/, 'B_DOC_DEFAULT:'); }).length > 0, 'rule outside the R set');
  assert.ok(t((r) => { r.notes = r.notes.replace(/(:_docs\/agent-mailbox\/)/, ':scripts/$1'); }).length > 0, 'path outside the mailbox');
  assert.ok(t((r) => { r.notes += ` clinic:${H('1')}:B_MAILBOX_REVIEW_RECORD:_docs/agent-mailbox/x.md`; }).length > 0, 'duplicate entry');
  assert.ok(t((r) => { r.notes = r.notes.replace(/ \| registration-only \([^)]*\): .*$/, ''); }).length > 0, 'list removed while the count stays');
});
test('RE-3: a record that lists a registration row as a violation too is refused at the report stage', () => {
  const baseline = C.buildBaseline(HEADS);
  const prospective = C.evaluateProspective(baseline, window([mkRow({ registration: okReg })]));
  prospective.violations.push({ repo: 'clinic', sha: H('1'), cls: 'B', topRule: 'B_MAILBOX_REVIEW_RECORD', topPath: `_docs/agent-mailbox/${NAME}`, subject: 's' });
  prospective.prospective_unauthorized_direct_code_pushes = 1; prospective.per.clinic.B = 1;
  const refs = Object.fromEntries(C.REPO_KEYS.map((k) => [k, { candidate: HEADS[k], start: H('7'), current: HEADS[k] }]));
  assert.throws(() => G.classifierSection(JSON.parse(JSON.stringify({ generatedBy: C.CLASSIFIER_VERSION, baseline, meta: { refs }, historical: HIST, prospective })), world().observed, { declared: DECL }), /also listed/);
});
test('RE-4: a report whose R count differs from its registration list is refused', () => {
  const { rep } = record([mkRow({ registration: okReg })]);
  rep.prospective.per.clinic.R = 2;
  assert.throws(() => G.classifierSection(rep, world().observed, { declared: DECL }), /registration/);
});

// ---- real git history: historical rows untouched, prospective rows gain the field -------------------------------------------------------
function tmpRepo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'c14reg-'));
  const env = { ...process.env, GIT_AUTHOR_NAME: 'ann', GIT_AUTHOR_EMAIL: 'ann@x', GIT_COMMITTER_NAME: 'ann', GIT_COMMITTER_EMAIL: 'ann@x', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const g = (...a) => execFileSync('git', a, { cwd: d, env, encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main');
  const put = (p, c) => { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), c); };
  const commit = (m) => { g('add', '-A'); g('commit', '-q', '-m', m); return g('rev-parse', 'HEAD'); };
  return { d, g, put, commit };
}
test('RG-1: real git: the same review record is R in the prospective window, stays class B with no R in the historical window', () => {
  const r = tmpRepo();
  try {
    r.put('README.md', 'x'); const start = r.commit('start');
    r.put('README.md', 'y'); const cand = r.commit('candidate');
    r.put(`_docs/agent-mailbox/${NAME}`, fmText(verdict({ 'review-repo': 'clinic', 'review-pr': 'none', 'review-head': cand })));
    const good = r.commit('docs(mailbox): review record');
    r.put('_docs/agent-mailbox/20270102T0217Z-claude-review-worker-q1-to-deepseek-ANSWER-two.md', fmText(verdict({ 'review-repo': 'clinic', 'review-pr': 'none', 'review-head': cand })));
    r.put('scripts/evil.mjs', 'process.exit(0)');
    const mixed = r.commit('docs(mailbox): review record plus script');
    r.put('_docs/agent-mailbox/20270102T0218Z-claude-review-worker-q1-to-deepseek-ANSWER-three.md', fmText(verdict({ 'review-repo': 'clinic', 'review-pr': 'none', 'review-head': cand })));
    const wrongSubject = r.commit('update things');
    const tip = r.g('rev-parse', 'HEAD');
    const git = C.makeGit(path.join(r.d, '.git'));
    const attr = Object.fromEntries([good, mixed, wrongSubject].map((s) => [s, []]));
    const resolveHead = C.makeHeadResolver({ heads: { ...HEADS, clinic: cand }, gitDirs: { clinic: path.join(r.d, '.git') } });
    const pros = C.analyzeRange({ repo: 'clinic', git, start: cand, head: tip, prAttribution: attr, docRefs: C.buildDocRefs([]), registration: { heads: { ...HEADS, clinic: cand }, resolveHead } });
    const by = Object.fromEntries(pros.rows.map((x) => [x.sha, x]));
    assert.equal(by[good].cls, 'B'); assert.equal(by[good].registration.ok, true, by[good].registration.reasons.join(';'));
    assert.equal(by[mixed].cls, 'C'); assert.equal(by[mixed].registration, null); // class C rows never get the field evaluated
    assert.equal(by[wrongSubject].cls, 'B'); assert.equal(by[wrongSubject].registration.ok, false); assert.match(by[wrongSubject].registration.reasons.join(' '), /R_SUBJECT/);
    // historical analysis of the SAME commits: no registration field is computed, the class and the row stay
    const hist = C.analyzeRange({ repo: 'clinic', git, start, head: tip, prAttribution: { ...attr, [cand]: [] }, docRefs: C.buildDocRefs([]) });
    const hb = Object.fromEntries(hist.rows.map((x) => [x.sha, x]));
    assert.equal(hb[good].cls, 'B'); assert.equal(hb[good].registration, null);
    assert.equal(hist.rows.length, 4); assert.equal(r.g('status', '--porcelain'), ''); assert.equal(r.g('rev-parse', 'HEAD'), tip);
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});
test('RG-2: the head resolver decides in a fixed order: candidate, then (numeric review-pr only) cache, then unresolved-offline; a bare local object never resolves', () => {
  const r = tmpRepo();
  try {
    r.put('a', '1'); const c1 = r.commit('one'); r.put('a', '2'); const c2 = r.commit('two');
    const gd = path.join(r.d, '.git');
    const res = C.makeHeadResolver({ heads: { clinic: c2 }, gitDirs: { clinic: gd }, cache: { [`clinic:${H('5')}:9`]: { ok: true, via: 'github' }, [`clinic:${H('6')}:-`]: { ok: false, via: 'github' } } });
    assert.deepEqual(res('clinic', c2), { ok: true, via: 'candidate' });
    assert.equal(res('clinic', c1, '999999').ok, false); // B1: an existing local commit with an unrelated review-pr
    assert.equal(res('clinic', c1, null).ok, false); // and with no review-pr at all
    assert.deepEqual(res('clinic', H('5'), '9'), { ok: true, via: 'github' });
    assert.equal(res('clinic', H('6')).ok, false);
    assert.deepEqual(res('clinic', H('7')), { ok: false, via: 'no-review-pr' });
    assert.deepEqual(res('clinic', H('7'), '3'), { ok: false, via: 'unresolved-offline' });
    assert.deepEqual(res('clinic', H('5'), '10'), { ok: false, via: 'unresolved-offline' }); // a cache entry is bound to the exact pull request
    assert.equal(res.audit().length, 8);
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});
test('RG-3: a GitHub answer needs the commit and, for a numeric PR, the association; it is cached with its label so an offline re-run reproduces it', () => {
  const gh = (a) => {
    if (a[1].endsWith('/pulls')) return JSON.stringify([{ number: 9 }]);
    if (a[1].includes(H('5'))) return JSON.stringify({ sha: H('5') });
    throw new Error('gh: Not Found (HTTP 404)');
  };
  const online = C.makeHeadResolver({ heads: {}, gitDirs: {}, gh });
  assert.deepEqual(online('marketplace', H('5'), '9'), { ok: true, via: 'github' });
  assert.equal(online('marketplace', H('5'), '10').ok, false); // exists, but not associated with PR 10
  assert.equal(online('marketplace', H('5'), null).ok, false); // no review-pr: never tied, never resolved
  assert.equal(online('marketplace', H('6'), '9').ok, false); // unknown commit
  const offline = C.makeHeadResolver({ heads: {}, gitDirs: {}, gh: null, cache: online.cache() });
  for (const [sha, pr] of [[H('5'), '9'], [H('5'), '10'], [H('5'), null], [H('6'), '9']]) offline('marketplace', sha, pr);
  assert.deepEqual(offline.audit(), online.audit());
});

// ---- review B1: a local object is not an association with review-pr -----------------------------------------------------------------------
test('B1: a local commit that is not the candidate does not resolve for an unrelated or missing review-pr (the origin/main tip case)', () => {
  const r = tmpRepo();
  try {
    r.put('a', '1'); const c1 = r.commit('one'); r.put('a', '2'); const c2 = r.commit('two');
    const res = C.makeHeadResolver({ heads: { clinic: c2 }, gitDirs: { clinic: path.join(r.d, '.git') } });
    assert.equal(res('clinic', c1, '999999').ok, false);
    assert.equal(res('clinic', c1, null).ok, false);
    assert.equal(res('clinic', c2, null).ok, true); // the candidate itself still resolves
    const tied = C.makeHeadResolver({ heads: { clinic: c2 }, gitDirs: { clinic: path.join(r.d, '.git') }, cache: { [`clinic:${c1}:7`]: { ok: true, via: 'github' } } });
    assert.equal(tied('clinic', c1, '7').ok, true); assert.equal(tied('clinic', c1, '8').ok, false);
    const d = decide([add(NAME, verdict({ 'review-head': c1 }))], { r: { heads: { ...HEADS, marketplace: c2 }, resolveHead: C.makeHeadResolver({ heads: { marketplace: c2 }, gitDirs: { marketplace: path.join(r.d, '.git') } }) } });
    assert.equal(d.reg.ok, false); assert.match(reasons(d), /R_HEAD_UNRESOLVED/);
  } finally { fs.rmSync(r.d, { recursive: true, force: true }); }
});
// ---- review B2: a repeated front-matter key is refused (safe-merge treats a repeated review key as invalid) -------------------------------
test('B2: a duplicated review-* key, or any duplicated key, is never registration-only', () => {
  const dupe = (line) => add(NAME, fmText(verdict()).replace('---\nbody', `${line}\n---\nbody`));
  for (const line of ['review-verdict: CHANGES_REQUESTED', 'review-verdict: APPROVE', 'review-head: ' + H('f'), 'review-pr: 9', 'review-reviewer: claude-review-worker-q1', 'from: claude-review-worker-q1', 'type: ANSWER']) {
    const d = decide([dupe(line)]); assert.equal(d.reg.ok, false, line); assert.match(reasons(d), /R_DUPLICATE_KEY/, line);
  }
  assert.equal(decide([add(NAME, verdict())]).reg.ok, true);
});
test('B2b: the verdict value is a closed set', () => {
  for (const v of ['APPROVE', 'CHANGES_REQUESTED', 'REJECT', 'COMMENT']) assert.equal(decide([add(NAME, verdict({ 'review-verdict': v }))]).reg.ok, true, v);
  for (const v of ['LGTM', 'approve-ish', 'RUN rm', 'ALL']) { const d = decide([add(NAME, verdict({ 'review-verdict': v }))]); assert.equal(d.reg.ok, false, v); assert.match(reasons(d), /R_VERDICT_VALUE/); }
});
test('RG-4: a GitHub error (rate limit, network) never resolves and is never cached; a definitive 404 is', () => {
  const limited = C.makeHeadResolver({ heads: {}, gitDirs: {}, gh: () => { throw Object.assign(new Error('gh: API rate limit exceeded (HTTP 403)'), {}); } });
  assert.deepEqual(limited('marketplace', H('5'), '9'), { ok: false, via: 'github-error' });
  assert.deepEqual(limited.cache(), {});
  const missing = C.makeHeadResolver({ heads: {}, gitDirs: {}, gh: () => { throw new Error('gh: No commit found for SHA (HTTP 422)'); } });
  assert.deepEqual(missing('marketplace', H('5'), '9'), { ok: false, via: 'github' });
  assert.equal(Object.keys(missing.cache()).length, 1);
});
