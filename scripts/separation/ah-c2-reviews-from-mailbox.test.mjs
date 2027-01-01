// Q-248 tests (written against the producer contract; FIXTURE_TESTED only, no network, no writes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRecords, parseFrontMatter, parseCriterion } from './ah-c2-reviews-from-mailbox.mjs';
import * as verifier from './ah-c2-verify.mjs';
import { buildPositive } from './ah-c2-verify.fixtures.mjs';

const H1 = 'a'.repeat(40), H2 = 'b'.repeat(40);
const fm = (o) => `---\n${Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\nbody\n`;
const base = { from: 'kimi', type: 'ANSWER', subject: 'x', criterion: '4', 'review-repo': 'mshall/kiorly-clinic', 'review-verdict': 'APPROVE', 'bound-head': H1, 'review-session': 'S1' };
const f = (name, o) => ({ file: `20261228T1100Z-${name}.md`, text: fm({ ...base, ...o }) });
const run = (files, opts = { source: 'origin/main' }) => buildRecords(files, opts);

test('valid APPROVE becomes a record in the verifier schema', () => {
  const { records } = run([f('kimi-to-claude-ANSWER-a', {})]);
  assert.deepEqual(records, [{ criterion: 4, 'review-repo': 'mshall/kiorly-clinic', 'review-head': H1, 'review-verdict': 'APPROVE', 'review-reviewer': 'kimi', 'review-session': 'S1', source: 'origin/main', at: '2026-12-28T11:00:00Z', file: '20261228T1100Z-kimi-to-claude-ANSWER-a.md' }]);
});
test('review-head is accepted when bound-head is absent; reviewer falls back to from', () => {
  const { records } = run([f('a', { 'bound-head': undefined, 'review-head': H2, 'review-reviewer': undefined })].map((x) => ({ ...x, text: x.text.replace(/^bound-head: undefined\n|^review-reviewer: undefined\n/gm, '').replace('review-session', `review-head: ${H2}\nreview-session`) })));
  assert.equal(records[0]['review-head'], H2);
  assert.equal(records[0]['review-reviewer'], 'kimi');
});
test('only APPROVE and CHANGES_REQUESTED verdicts are recorded', () => {
  for (const v of ['CONDITIONAL', 'APPROVE-CONDITIONAL', 'REQUEST_CHANGES', 'PENDING_CI', 'approve', 'REJECT']) {
    const r = run([f('a', { 'review-verdict': v })]);
    assert.equal(r.records.length, 0, v); assert.equal(r.skipped[0].reason, 'VERDICT_NOT_RECORDED');
  }
  assert.equal(run([f('a', { 'review-verdict': 'CHANGES_REQUESTED' })]).records.length, 1);
});
test('malformed front matter is ignored, never thrown', () => {
  const cases = ['', 'no front matter', '---\nfrom: kimi\ntype: ANSWER\n', '---\n: broken\n---\n', '---\r\nfrom: kimi\r\n---'];
  const r = run(cases.map((text, i) => ({ file: `20261228T1100Z-m${i}.md`, text })));
  assert.equal(r.records.length, 0);
  assert.equal(parseFrontMatter('---\na: "q"\n---').a, 'q');
});
test('missing or invalid bound head is ignored', () => {
  for (const h of ['', 'abc123', H1.toUpperCase().slice(1), `${H1}0`, 'g'.repeat(40)]) {
    const r = run([f('a', { 'bound-head': h })]);
    assert.equal(r.records.length, 0, h); assert.equal(r.skipped[0].reason, 'NO_VALID_BOUND_HEAD');
  }
});
test('non-ANSWER types and files without a verdict are not records', () => {
  assert.equal(run([f('a', { type: 'REQUEST' }), f('b', { 'review-verdict': undefined })].map((x) => ({ ...x, text: x.text.replace('review-verdict: undefined\n', '') }))).records.length, 0);
});
test('missing criterion, repo, session or reviewer is skipped with a reason', () => {
  const r = run([f('b', { 'review-repo': '' }), f('c', { 'review-session': '' }), f('d', { from: '' })]);
  assert.equal(r.records.length, 0);
  assert.deepEqual(r.skipped.map((s) => s.reason).sort(), ['NO_REPO', 'NO_REVIEWER', 'NO_SESSION']);
});
test('criterion accepts 4, C4, c4; rejects "C 4", empty and garbage; C14 is not C1', () => {
  assert.deepEqual(['4', 'C4', 'c4', ' C4 ', 'C14', 'c1', '14'].map(parseCriterion), [4, 4, 4, 4, 14, 1, 14]);
  for (const bad of ['C 4', '', undefined, 'C', 'C4x', 'C0', '0', 'CC4', '-4', '4.0']) assert.equal(parseCriterion(bad), null, String(bad));
  const r = run(['4', 'C4', 'c4', 'C 4', ''].map((c, i) => f(`n${i}`, { criterion: c, 'review-session': `S${i}` })));
  assert.deepEqual(r.records.map((x) => x.criterion), [4, 4, 4]);
  assert.equal(r.skipped.filter((s) => s.reason === 'NO_CRITERION').length, 2);
  assert.equal(run([f('a', { criterion: 'C14' })]).records[0].criterion, 14);
});
test('duplicate verdicts: exact duplicates collapse, a later different verdict is kept and sorted last', () => {
  const a = { file: '20261228T1000Z-a.md', text: fm({ ...base }) };
  const a2 = { file: '20261228T1000Z-b.md', text: fm({ ...base }) };
  const later = { file: '20261228T1200Z-c.md', text: fm({ ...base, 'review-verdict': 'CHANGES_REQUESTED' }) };
  const r = run([later, a2, a]); // input order must not matter
  assert.equal(r.records.length, 2);
  assert.equal(r.records[0].file, '20261228T1000Z-b.md');
  assert.equal(r.records[1]['review-verdict'], 'CHANGES_REQUESTED');
  assert.ok(r.skipped.some((s) => s.reason === 'DUPLICATE_SUPERSEDED'));
  assert.deepEqual(run([a, a2, later]), r); // deterministic
});
test('head mismatch: --expect-head drops records bound to another head', () => {
  const files = [f('a', { 'bound-head': H1 }), f('b', { 'bound-head': H2, 'review-session': 'S2' })];
  const r = run(files, { source: 'origin/main', expectHead: H2.toUpperCase() });
  assert.deepEqual(r.records.map((x) => x['review-head']), [H2]);
  assert.equal(r.skipped[0].reason, 'HEAD_MISMATCH');
});
test('end to end: producer output makes the verifier agree with the hand-built reviews; old head and wrong source stay red', () => {
  const c = buildPositive();
  const toFile = (r, i) => ({ file: `20261228T11${String(i % 60).padStart(2, '0')}Z-r${i}.md`, text: fm({ from: r['review-reviewer'], type: 'ANSWER', criterion: r.criterion, 'review-repo': r['review-repo'], 'review-verdict': r['review-verdict'], 'bound-head': r['review-head'], 'review-session': r['review-session'] }) });
  const mk = (reviews) => buildRecords(reviews.map(toFile), { source: c.manifest.policy.trustedReviewSource }).records; // N7 records go through the producer too
  const direct = verifier.evaluate(c.manifest, { now: c.now, reviews: c.reviews.map((r) => ({ ...r })), remoteHeads: c.remoteHeads, readEvidence: (x) => c.files[x] ?? null, manifestSha256: 'f'.repeat(64), c14Recheck: () => [] });
  const viaProducer = verifier.evaluate(c.manifest, { now: c.now, reviews: mk(c.reviews), remoteHeads: c.remoteHeads, readEvidence: (x) => c.files[x] ?? null, manifestSha256: 'f'.repeat(64), c14Recheck: () => [] });
  assert.deepEqual(viaProducer.rows.map((r) => [r.id, r.state]), direct.rows.map((r) => [r.id, r.state]));
  assert.equal(viaProducer.summary.MET, direct.summary.MET);
  assert.ok(viaProducer.summary.MET >= 14);
  const old = c.reviews.map((r) => (r.criterion === 4 ? { ...r, 'review-head': 'c'.repeat(40) } : r));
  const rOld = verifier.evaluate(c.manifest, { now: c.now, reviews: mk(old), remoteHeads: c.remoteHeads, readEvidence: (x) => c.files[x] ?? null, manifestSha256: 'f'.repeat(64), c14Recheck: () => [] });
  assert.ok(rOld.rows.find((r) => r.id === 4).reasons.some((x) => x.code === 'OLD_REVIEW_HEAD'));
  const bad = buildRecords(c.reviews.map(toFile), { source: 'local-dir' }).records;
  const rBad = verifier.evaluate(c.manifest, { now: c.now, reviews: bad, remoteHeads: c.remoteHeads, readEvidence: (x) => c.files[x] ?? null, manifestSha256: 'f'.repeat(64), c14Recheck: () => [] });
  assert.ok(rBad.rows.some((r) => r.reasons.some((x) => x.code === 'UNTRUSTED_REVIEW_SOURCE')));
});
test('CLI: --dir output is deterministic, labelled local-dir, and reads nothing but files', () => {
  const d = mkdtempSync(join(tmpdir(), 'q248-'));
  try {
    writeFileSync(join(d, '20261228T1100Z-a.md'), fm(base));
    writeFileSync(join(d, '20261228T1100Z-bad.md'), '---\nbroken');
    const script = join(dirname(fileURLToPath(import.meta.url)), 'ah-c2-reviews-from-mailbox.mjs');
    const o1 = spawnSync(process.execPath, [script, '--dir', d], { encoding: 'utf8' });
    const o2 = spawnSync(process.execPath, [script, '--dir', d], { encoding: 'utf8' });
    assert.equal(o1.status, 0); assert.equal(o1.stdout, o2.stdout);
    const j = JSON.parse(o1.stdout); assert.equal(j.records.length, 1); assert.equal(j.records[0].source, 'local-dir');
    assert.match(o1.stderr, /records 1, skipped 1/);
    assert.equal(spawnSync(process.execPath, [script, '--dir', d, '--expect-head', 'zz'], { encoding: 'utf8' }).status, 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- B1: --source label (additive; default stays the --ref value)
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
function gitRepoWithAnswer() {
  const d = mkdtempSync(join(tmpdir(), 'q476-src-'));
  const g = (...a) => execFileSync('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main'); mkdirSync(join(d, '_docs/agent-mailbox'), { recursive: true });
  writeFileSync(join(d, '_docs/agent-mailbox/20261228T1100Z-a.md'), fm(base));
  g('add', '-A'); g('commit', '-q', '-m', 'a');
  return { d, sha: g('rev-parse', 'HEAD') };
}
const RSCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'ah-c2-reviews-from-mailbox.mjs');
test('CLI --ref <sha> --source origin/main labels records origin/main (B1)', () => {
  const { d, sha } = gitRepoWithAnswer();
  try {
    const o = spawnSync(process.execPath, [RSCRIPT, '--ref', sha, '--source', 'origin/main', '--repo-root', d], { encoding: 'utf8' });
    assert.equal(o.status, 0, o.stderr); assert.equal(JSON.parse(o.stdout).records[0].source, 'origin/main');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('CLI --ref <sha> without --source keeps the ref as the label (existing behaviour)', () => {
  const { d, sha } = gitRepoWithAnswer();
  try {
    const o = spawnSync(process.execPath, [RSCRIPT, '--ref', sha, '--repo-root', d], { encoding: 'utf8' });
    assert.equal(o.status, 0, o.stderr); assert.equal(JSON.parse(o.stdout).records[0].source, sha);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('a pinned sha labelled by the default is UNTRUSTED to the verifier, --source origin/main is trusted', () => {
  const c = buildPositive();
  const toFile = (r) => ({ file: r.file ?? `20261228T1100Z-${r['review-reviewer']}-${r.criterion}.md`, text: fm({ from: r['review-reviewer'], type: 'ANSWER', criterion: r.criterion, 'review-repo': r['review-repo'], 'review-verdict': r['review-verdict'], 'bound-head': r['review-head'], 'review-session': r['review-session'] }) });
  const files = c.reviews.map(toFile);
  const run1 = (source) => verifier.evaluate(c.manifest, { now: c.now, reviews: buildRecords(files, { source }).records, remoteHeads: c.remoteHeads, readEvidence: (x) => c.files[x] ?? null, manifestSha256: 'f'.repeat(64), c14Recheck: () => [] });
  assert.ok(run1('a'.repeat(40)).rows.some((r) => r.reasons.some((x) => x.code === 'UNTRUSTED_REVIEW_SOURCE')));
  assert.ok(!run1('origin/main').rows.some((r) => r.reasons.some((x) => x.code === 'UNTRUSTED_REVIEW_SOURCE')));
});

// ---- SEP-N7-H0 Option 2: the N7 C15-prerequisite review travels mailbox file -> producer -> evaluator (nothing passed through)
test('parseCriterion accepts N7 / n7 as the C15 prerequisite and nothing else of that shape', () => {
  assert.deepEqual(['N7', 'n7', ' N7 '].map(parseCriterion), ['N7', 'N7', 'N7']);
  for (const bad of ['N8', 'N 7', 'N07', 'NN7', 'N7x', 'C7N']) assert.equal(parseCriterion(bad), null, bad);
  assert.equal(parseCriterion('C7'), 7);
});
const n7Files = (c, tweak = (o) => o) => c.reviews.filter((r) => r.criterion === 'N7').map((r, i) => ({ file: `20261228T11${String(i).padStart(2, '0')}Z-n7-${i}.md`, text: fm(tweak({ from: r['review-reviewer'], type: 'ANSWER', criterion: 'N7', 'review-repo': r['review-repo'], 'review-verdict': r['review-verdict'], 'bound-head': r['review-head'], 'review-session': r['review-session'] }, r)) }));
const evalVia = (c, files) => {
  const reviews = [...c.reviews.filter((r) => r.criterion !== 'N7'), ...buildRecords(files, { source: c.manifest.policy.trustedReviewSource }).records];
  return verifier.evaluate(c.manifest, { now: c.now, reviews, remoteHeads: c.remoteHeads, readEvidence: (x) => c.files[x] ?? null, manifestSha256: 'f'.repeat(64), c14Recheck: () => [] });
};
test('N7 end to end: mailbox files -> producer -> evaluator reaches ELIGIBLE; the N7 prerequisite is MET', () => {
  const c = buildPositive();
  const rep = evalVia(c, n7Files(c));
  assert.equal(rep.c15Prerequisites[0].state, 'MET');
  assert.equal(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
});
test('N7 end to end negatives: wrong head, missing reviewer, missing session, wrong label and untrusted source keep C15 blocked', () => {
  const c = buildPositive();
  const bad = (tweak) => evalVia(c, n7Files(c, tweak));
  const wrongHead = bad((o) => ({ ...o, 'bound-head': 'c'.repeat(40) }));
  assert.ok(wrongHead.c15Prerequisites[0].reasons.some((x) => x.code === 'N7_REVIEW_NOT_VALID'));
  const noSession = bad((o) => { const { 'review-session': _s, ...rest } = o; return rest; });
  assert.ok(noSession.c15Prerequisites[0].reasons.some((x) => x.code === 'N7_NO_REVIEW_RECORD'));
  const noReviewer = bad((o) => { const { from: _f, ...rest } = o; return rest; });
  assert.ok(noReviewer.c15Prerequisites[0].reasons.some((x) => x.code === 'N7_NO_REVIEW_RECORD'));
  const wrongLabel = bad((o) => ({ ...o, criterion: 'N8' }));
  assert.ok(wrongLabel.c15Prerequisites[0].reasons.some((x) => x.code === 'N7_NO_REVIEW_RECORD'));
  const untrusted = verifier.evaluate(c.manifest, { now: c.now, reviews: [...c.reviews.filter((r) => r.criterion !== 'N7'), ...buildRecords(n7Files(c), { source: 'local-dir' }).records], remoteHeads: c.remoteHeads, readEvidence: (x) => c.files[x] ?? null, manifestSha256: 'f'.repeat(64), c14Recheck: () => [] });
  assert.ok(untrusted.c15Prerequisites[0].reasons.some((x) => x.code === 'N7_REVIEW_NOT_VALID'));
  for (const r of [wrongHead, noSession, noReviewer, wrongLabel, untrusted]) assert.notEqual(r.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
});
