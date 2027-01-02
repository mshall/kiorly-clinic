// C14 recheck of registration-only class R, on a real git fixture: the honest record passes, each tamper fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { main as classify, REPO_KEYS } from './c14-direct-push-classifier.mjs';
import { c14RecheckErrors } from './c14-recheck.mjs';

const env = { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@x', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@x', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const sha256 = (t) => createHash('sha256').update(t).digest('hex');
const NAME = '20270102T0216Z-claude-review-worker-q1-to-deepseek-ANSWER-review.md';
function world() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'c14rr-'));
  const heads = {}; const current = {}; const gitDirs = {}; let rSha;
  for (const k of REPO_KEYS) {
    const d = path.join(root, k); fs.mkdirSync(d);
    const g = (...a) => execFileSync('git', a, { cwd: d, env, encoding: 'utf8' }).trim();
    g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(d, 'README.md'), k); g('add', '-A'); g('commit', '-q', '-m', 'start');
    heads[k] = g('rev-parse', 'HEAD'); current[k] = heads[k]; gitDirs[k] = path.join(d, '.git');
    if (k === 'clinic') {
      fs.mkdirSync(path.join(d, '_docs/agent-mailbox'), { recursive: true });
      fs.writeFileSync(path.join(d, '_docs/agent-mailbox', NAME), `---\ntype: ANSWER\nfrom: claude-review-worker-q1\nto: deepseek\nreview-repo: clinic\nreview-pr: none\nreview-head: ${heads.clinic}\nreview-verdict: APPROVE\nreview-reviewer: claude-review-worker-q1\nreview-session: s1\nreview-independence: SAME_FAMILY_INDEPENDENT\n---\nbody\n`);
      g('add', '-A'); g('commit', '-q', '-m', 'docs(mailbox): review record'); rSha = g('rev-parse', 'HEAD'); current[k] = rSha;
    }
  }
  const cache = path.join(root, 'cache'); fs.mkdirSync(cache);
  fs.writeFileSync(path.join(cache, `attr-clinic-${heads.clinic.slice(0, 12)}-${rSha.slice(0, 12)}.json`), JSON.stringify({ [rSha]: [] }));
  const f = (n, v) => { const p = path.join(root, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const inputs = { heads: f('heads.json', heads), starts: f('starts.json', heads), gitDirs: f('gitdirs.json', gitDirs), current: f('current.json', current), attrCache: cache };
  const bind = { candidate: { repos: Object.fromEntries(REPO_KEYS.map((k) => [k, { sha: heads[k] }])) }, remoteHeads: current };
  return { root, inputs, bind, rSha };
}
function realReport(w) {
  const out = path.join(w.root, 'real.json'); const q = console.error; console.error = () => {};
  try { assert.equal(classify(['--heads', w.inputs.heads, '--starts', w.inputs.starts, '--git-dirs', w.inputs.gitDirs, '--current', w.inputs.current, '--attr-cache', w.inputs.attrCache, '--no-gh', '--out', out]), 0); } finally { console.error = q; }
  return fs.readFileSync(out, 'utf8');
}
function honest(w) {
  const text = realReport(w); const j = JSON.parse(text); const p = j.prospective; const s = (c) => REPO_KEYS.reduce((n, k) => n + (p.per[k][c] ?? 0), 0);
  const list = p.registrationRecords.map((v) => `${v.repo}:${v.sha}:${v.topRule}:${v.topPath}`).join(' ') || 'none';
  return { j, ev: { measured: { direct_push_class_a: s('A'), direct_push_class_b: s('B'), direct_push_class_c: s('C'), direct_push_class_r: s('R') }, notes: `classifier baseline ${j.baseline.baselineId} rules ${j.baseline.rulesDigest} report ${sha256(text)}; x | registration-only (repo:sha:rule:path, not violations, each listed): ${list}` } };
}
const errs = (w, ev) => c14RecheckErrors(ev, w.inputs, undefined, w.bind);
const clone = (o) => JSON.parse(JSON.stringify(o));

test('RR-0 control: the fixture is registration-only (R=1, B=0, violations 0) and the honest record rechecks clean', () => {
  const w = world(); const { j, ev } = honest(w);
  assert.equal(ev.measured.direct_push_class_r, 1); assert.equal(ev.measured.direct_push_class_b, 0); assert.equal(j.prospective.violations.length, 0);
  assert.equal(j.prospective.registrationRecords[0].cls, 'B'); assert.equal(j.prospective.registrationRecords[0].sha, w.rSha);
  assert.deepEqual(errs(w, ev), []);
});
test('RR-1: hiding the R rows (count field removed, list says none) fails', () => {
  const w = world(); const { ev } = honest(w); const t = clone(ev); delete t.measured.direct_push_class_r; t.notes = t.notes.replace(/: clinic:.*$/, ': none');
  const e = errs(w, t); assert.ok(e.some((m) => /class R recomputed 1 differs/.test(m)) && e.some((m) => /registration-only list/.test(m)), e.join(';'));
});
test('RR-2: lowering the R count (list kept) fails', () => {
  const w = world(); const { ev } = honest(w); const t = clone(ev); t.measured.direct_push_class_r = 0;
  assert.ok(errs(w, t).some((m) => /class R recomputed 1 differs from the recorded 0/.test(m)));
});
test('RR-3: swapping the rule (or the path) of a listed R row fails', () => {
  const w = world(); const { ev } = honest(w);
  const a = clone(ev); a.notes = a.notes.replace('B_MAILBOX_REVIEW_RECORD', 'B_MAILBOX_AUTHOR_UNION');
  assert.ok(errs(w, a).some((m) => /registration-only list/.test(m)));
  const b = clone(ev); b.notes = b.notes.replace(NAME, `x-${NAME}`);
  assert.ok(errs(w, b).some((m) => /registration-only list/.test(m)));
});
test('RR-4: moving R into B (class B = 1, R = 0, no list) fails', () => {
  const w = world(); const { ev } = honest(w); const t = clone(ev); t.measured.direct_push_class_b = 1; t.measured.direct_push_class_r = 0; t.notes = t.notes.replace(/: clinic:.*$/, ': none');
  const e = errs(w, t); assert.ok(e.some((m) => /class B recomputed 0 differs from the recorded 1/.test(m)) && e.some((m) => /class R recomputed 1/.test(m)), e.join(';'));
});
test('RR-5: a tampered rules digest fails', () => {
  const w = world(); const { ev } = honest(w); const t = clone(ev); t.notes = t.notes.replace(/rules [0-9a-f]{64}/, `rules ${'1'.repeat(64)}`);
  assert.ok(errs(w, t).some((m) => /rules digest/.test(m)));
});
test('RR-6: a tampered baseline id fails', () => {
  const w = world(); const { ev } = honest(w); const t = clone(ev); t.notes = t.notes.replace(/baseline [0-9a-f]{64}/, `baseline ${'2'.repeat(64)}`);
  assert.ok(errs(w, t).some((m) => /baseline/.test(m)));
});
test('RR-7: an extra unrelated sha listed as registration-only fails', () => {
  const w = world(); const { ev } = honest(w); const t = clone(ev); t.notes += ` clinic:${'3'.repeat(40)}:B_MAILBOX_REVIEW_RECORD:_docs/agent-mailbox/${NAME}`;
  assert.ok(errs(w, t).some((m) => /registration-only list/.test(m)));
});
