// W604 (V22.1 item 13): behaviour tests for scripts/ci/safe-merge.sh, safe-merge-lib.mjs and the pre-push main guard. They run the REAL scripts against
// fixtures: a throwaway Clinic-shaped repo with a bare origin (verdict records on origin/main), a fake `gh` on PATH that serves JSON files and records
// `gh pr merge` calls, and a real `git push` through the real hook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync, existsSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyPaths, pathsFromPrFiles, parseConcatenatedJson, authorIdsFromBranch, authorIdsFromCommits, authorIdsFromMailbox, isAuthorIdentity, isDocsPath, riskFromLabels, resolveRisk, parseFrontMatter, parseVerdictRecords, evaluateReviews, reviewKeyDuplicates, branchBelongsToAgent, prFacts,
} from './safe-merge-lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const REAL_HOOK = join(REPO_ROOT, '.githooks', 'pre-push');
const HOOK_PRESENT = existsSync(REAL_HOOK);
const H1 = 'a'.repeat(40);
const H2 = 'b'.repeat(40);
const REPO = 'mshall/kiorly-clinic';

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8' });
const tmp = () => mkdtempSync(join(tmpdir(), 'w604-'));

// ---------- pure logic ----------
test('docs-only paths are _docs/** and *.md; everything else is code (fail safe, empty list is not docs)', () => {
  assert.equal(isDocsPath('_docs/agent-mailbox/x.md'), true);
  assert.equal(isDocsPath('README.md'), true);
  assert.equal(isDocsPath('scripts/ci/safe-merge.sh'), false);
  assert.equal(isDocsPath('.githooks/pre-push'), false);
  assert.equal(isDocsPath('_docsx/a.ts'), false);
  assert.equal(classifyPaths(['_docs/a.md', 'b.md']).docsOnly, true);
  assert.equal(classifyPaths(['_docs/a.md', 'apps/api/x.ts']).docsOnly, false);
  assert.equal(classifyPaths([]).docsOnly, false);
});
test('risk comes from labels or an argument, the higher wins, missing is null', () => {
  assert.equal(riskFromLabels(['bug', 'risk-3']), 3);
  assert.equal(riskFromLabels(['risk:2', 'risk-4']), 4);
  assert.equal(riskFromLabels(['risk-9', 'enhancement']), null);
  assert.equal(resolveRisk(2, 3), 3);
  assert.equal(resolveRisk(4, 1), 4);
  assert.equal(resolveRisk(null, null), null);
});
test('front matter and verdict records parse; a file without a review-pr is not a record', () => {
  assert.deepEqual(parseFrontMatter('---\na: 1\nb-c: x y\n---\nbody'), { a: '1', 'b-c': 'x y' });
  assert.deepEqual(parseFrontMatter('no front matter'), {});
  assert.deepEqual(parseFrontMatter('---\na: 1\n'), {});
  const r = parseVerdictRecords([{ path: 'p', text: '---\ntype: ANSWER\nreview-pr: 7\nreview-head: ' + H1 + '\nreview-verdict: approve\nreview-reviewer: Kimi\nreview-session: S1\n---\n' }, { path: 'q', text: '---\ntype: ANSWER\n---\n' }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].verdict, 'APPROVE');
  assert.equal(r[0].reviewer, 'kimi');
});
test('branch ownership: <agent>/<task> and <family>/<agent>-<task> belong to the agent, a lookalike does not', () => {
  assert.equal(branchBelongsToAgent('w604/safe-merge', 'w604'), true);
  assert.equal(branchBelongsToAgent('claude/w604-docs', 'w604'), true);
  assert.equal(branchBelongsToAgent('claude/w6041-docs', 'w604'), false);
  assert.equal(branchBelongsToAgent('kimi/bk-04', 'w604'), false);
});
test('prFacts rejects a missing sha and odd branch names', () => {
  assert.throws(() => prFacts({ head: { sha: 'abc', ref: 'x' }, base: { ref: 'main' } }));
  assert.throws(() => prFacts({ head: { sha: H1, ref: 'x;rm -rf' }, base: { ref: 'main' } }));
});
const rec = (over = {}) => ({ path: '2026/a', repo: REPO, pr: 5, head: H1, verdict: 'APPROVE', reviewer: 'kimi', session: 'k1', independence: 'CROSS_FAMILY_INDEPENDENT', ...over });
const ev = (records, over = {}) => evaluateReviews({ records, repo: REPO, pr: 5, head: H1, risk: 2, agent: 'w604', ...over });
test('review evaluation: one approval for risk 2, none fails, stale head fails, self fails, same session counts once', () => {
  assert.equal(ev([rec()]).ok, true);
  assert.equal(ev([]).ok, false);
  assert.equal(ev([rec({ head: H2 })]).ok, false, 'approval for another head is void');
  assert.match(ev([rec({ head: H2 })]).problems.join(' '), /older head/);
  assert.equal(ev([rec({ reviewer: 'w604', session: 'w604' })]).ok, false, 'self review');
  assert.equal(ev([rec(), rec({ path: '2026/b', session: 'k2' })], { risk: 3 }).approvals.length, 1, 'two sessions of the SAME reviewer name are one voice');
  assert.equal(ev([rec(), rec({ path: '2026/b', reviewer: 'deepseek', session: 'd1' })], { risk: 3 }).ok, true);
  assert.equal(ev([rec(), rec({ path: '2026/b', reviewer: 'deepseek', session: 'd1' })], { risk: 4 }).ok, true);
  assert.equal(ev([rec()], { risk: 4 }).ok, true, 'ruling 31 Dec 2026: one review at risk 4');
  assert.equal(ev([rec()], { risk: null }).ok, false, 'no risk');
  assert.equal(ev([rec({ pr: 6 })]).ok, false, 'other PR');
  assert.equal(ev([rec({ repo: 'other/repo' })]).ok, false, 'other repo');
});
test('W626 (PR 726 Low): a record with an empty or missing review-repo counts for no repository', () => {
  const two = (over) => [rec(over), rec({ path: '2026/b', reviewer: 'deepseek', session: 'd1', ...over })];
  assert.equal(ev(two({ repo: '' }), { risk: 3 }).ok, false, 'empty repo, two reviewers');
  assert.equal(ev(two({ repo: undefined }), { risk: 3 }).ok, false, 'undefined repo');
  assert.equal(ev(two({ repo: '  ' }), { risk: 3 }).ok, false, 'blank repo');
  assert.equal(ev(two({ repo: REPO.toUpperCase() }), { risk: 3 }).ok, true, 'repo names compare case-insensitively');
  assert.equal(ev(two({ repo: '' }), { risk: 3, repo: '' }).ok, false, 'an empty record repo never matches an empty requested repo');
  assert.equal(ev(two({}), { risk: 3 }).ok, true, 'control');
  const recs = parseVerdictRecords([{ path: 'x', text: ['---', 'type: ANSWER', 'review-pr: 5', `review-head: ${H1}`, 'review-verdict: APPROVE', 'review-reviewer: kimi', 'review-session: k1', '---', ''].join('\n') }]);
  assert.equal(ev(recs).ok, false, 'a parsed record with no review-repo key is not evidence');
});
test('Q-119: a blocking record without review-repo still blocks when its review-pr and review-head match (never silently dropped)', () => {
  const two = [rec(), rec({ path: '2026/b', reviewer: 'deepseek', session: 'd1' })];
  const late = (over) => rec({ path: '2026/c', session: 'k2', repo: '', verdict: 'CHANGES_REQUESTED', ...over });
  assert.equal(ev(two, { risk: 3 }).ok, true, 'control');
  const cr = ev([...two, late()], { risk: 3 });
  assert.equal(cr.ok, false, 'CHANGES_REQUESTED with empty review-repo');
  assert.match(cr.problems.join(' '), /no review-repo/);
  assert.equal(ev([...two, late({ verdict: 'REJECT' })], { risk: 3 }).ok, false, 'REJECT with empty review-repo');
  assert.equal(ev([...two, late({ repo: undefined })], { risk: 3 }).ok, false, 'undefined review-repo');
  assert.equal(ev([...two, late({ repo: '  ' })], { risk: 3 }).ok, false, 'blank review-repo');
  assert.equal(ev([...two, late({ verdict: '' })], { risk: 3 }).ok, false, 'a missing verdict is not an approval');
  assert.equal(ev([...two, late({ reviewer: 'claude', session: 'c1' })], { risk: 3 }).ok, false, 'a third reviewer blocks');
  assert.equal(ev([...two, late(), rec({ path: '2026/d', session: 'k3', repo: '', verdict: 'APPROVE' })], { risk: 3 }).ok, false, 'a later approval without review-repo does not clear it');
  assert.equal(ev([late({ path: '2026/0' }), ...two], { risk: 3 }).ok, true, 'a later approval with review-repo from the same reviewer replaces it');
  assert.equal(ev([...two, late({ head: 'a'.repeat(39) + 'c' })], { risk: 3 }).ok, true, 'another head does not block (exact head only)');
  assert.equal(ev([...two, late({ pr: 6 })], { risk: 3 }).ok, true, 'another PR does not block');
  assert.equal(ev([...two, late({ repo: 'other/repo' })], { risk: 3 }).ok, true, 'a record naming another repository does not block');
  const parsed = parseVerdictRecords([{ path: '2026/z', text: ['---', 'type: ANSWER', 'review-pr: 5', `review-head: ${H1}`, 'review-verdict: REJECT', 'review-reviewer: claude', 'review-session: c1', '---', ''].join('\n') }]);
  assert.equal(ev([...two, ...parsed], { risk: 3 }).ok, false, 'a parsed REJECT with no review-repo key blocks');
});
test('a later changes-requested from one session blocks even with two approvals; a later approve by the same session replaces it', () => {
  const two = [rec(), rec({ path: '2026/b', reviewer: 'deepseek', session: 'd1' })];
  assert.equal(ev([...two, rec({ path: '2026/c', session: 'k1', verdict: 'CHANGES_REQUESTED' })], { risk: 3 }).ok, false);
  assert.equal(ev([rec({ path: '2026/a', verdict: 'CHANGES_REQUESTED' }), rec({ path: '2026/b', verdict: 'APPROVE' })]).ok, true);
});

// ---------- founder ruling 31 Dec 2026: ONE independent exact-head review at every risk level ----------
test('single-review ruling: risk 3 and risk 4 accept exactly one valid independent exact-head review; zero is refused', () => {
  for (const risk of [1, 2, 3, 4]) {
    assert.equal(ev([rec()], { risk }).ok, true, `risk ${risk}, one review`);
    assert.equal(ev([], { risk }).ok, false, `risk ${risk}, zero reviews`);
    assert.equal(ev([rec({ head: H2 })], { risk }).ok, false, `risk ${risk}, stale head`);
  }
  assert.match(ev([], { risk: 4 }).problems.join(' '), /needs 1 APPROVE/);
  assert.equal(ev([rec(), rec({ path: '2026/b', reviewer: 'deepseek', session: 'd1' })], { risk: 4 }).ok, true, 'two reviews still fine');
});
test('single-review ruling: self-approval closes (same name, session, claude-independent-reviewer-N as author, commit author) and fails the whole gate', () => {
  const good = rec({ reviewer: 'deepseek', session: 'd1' });
  for (const risk of [3, 4]) {
    const selfRec = rec({ path: '2026/b', reviewer: 'claude-independent-reviewer-250', session: 'cir250' });
    assert.equal(ev([good, selfRec], { risk, authors: ['claude-independent-reviewer-250'] }).ok, false, 'author is that reviewer identity');
    assert.equal(ev([good, rec({ path: '2026/b', reviewer: 'claude-independent-reviewer-9', session: 'cir250' })], { risk, authors: ['cir250'] }).ok, false, 'author session equals review session');
    assert.equal(ev([good, rec({ path: '2026/b', reviewer: 'claude-w604', session: 'x1' })], { risk }).ok, false, 'same worker token as invoking agent');
    assert.equal(ev([good, rec({ path: '2026/b', reviewer: 'deepseek', session: 'd9' })], { risk, authors: ['deepseek'] }).ok, false, 'same name as author');
    assert.equal(ev([selfRec], { risk, authors: ['claude-independent-reviewer-250'] }).ok, false, 'only a self review');
  }
  assert.equal(ev([good], { risk: 3, authors: ['claude-independent-reviewer-250'] }).ok, true, 'control: a different reviewer passes');
});
test('single-review ruling: reviewer pool is claude, deepseek, kimi, cursor only; ChatGPT, Codex, OpenAI and unlisted identities are refused', () => {
  for (const reviewer of ['chatgpt', 'codex', 'openai-reviewer', 'gpt-5', 'claude-codex', 'chatgpt-reviewer-1', 'gemini', 'someone', 'w999', 'human-reviewer', '']) {
    const r = ev([rec({ reviewer, session: 's1' })], { risk: 3 });
    assert.equal(r.ok, false, `reviewer "${reviewer}"`);
  }
  for (const reviewer of ['claude', 'claude-independent-reviewer-250', 'claude-review-worker-B', 'deepseek', 'deepseek-1', 'kimi', 'kimi-bk-04', 'cursor', 'Cursor (non-Claude, non-author)']) {
    assert.equal(ev([rec({ reviewer, session: 's1' })], { risk: 4 }).ok, true, `reviewer "${reviewer}"`);
  }
  assert.equal(ev([rec(), rec({ path: '2026/b', reviewer: 'chatgpt', session: 'g1' })], { risk: 3 }).ok, false, 'a pool-less record next to a good one still fails the gate (fail closed)');
});
test('single-review ruling: CHANGES_REQUESTED or REJECT at the live head still blocks; missing front matter is not evidence', () => {
  for (const risk of [3, 4]) {
    assert.equal(ev([rec(), rec({ path: '2026/b', reviewer: 'deepseek', session: 'd1', verdict: 'CHANGES_REQUESTED' })], { risk }).ok, false);
    assert.equal(ev([rec(), rec({ path: '2026/b', reviewer: 'cursor', session: 'c1', verdict: 'REJECT' })], { risk }).ok, false);
  }
  assert.equal(ev(parseVerdictRecords([{ path: 'x', text: 'type: ANSWER\nreview-pr: 5\n' }]), { risk: 3 }).ok, false, 'no front matter');
  assert.equal(ev([rec({ session: '' })], { risk: 3 }).ok, false, 'no review-session');
});

test('independence label: review-independence is parsed and REQUIRED on every counted approval (SAME_FAMILY_INDEPENDENT or CROSS_FAMILY_INDEPENDENT)', () => {
  const recs = parseVerdictRecords([{ path: 'x', text: ['---', 'type: ANSWER', `review-repo: ${REPO}`, 'review-pr: 5', `review-head: ${H1}`, 'review-verdict: APPROVE', 'review-reviewer: kimi', 'review-session: k1', 'review-independence: same_family_independent', '---', ''].join('\n') }]);
  assert.equal(recs[0].independence, 'SAME_FAMILY_INDEPENDENT');
  for (const risk of [1, 3, 4]) {
    assert.equal(ev([rec({ independence: 'SAME_FAMILY_INDEPENDENT', reviewer: 'claude-independent-reviewer-250' })], { risk }).ok, true, 'same family label');
    assert.equal(ev([rec({ independence: 'CROSS_FAMILY_INDEPENDENT' })], { risk }).ok, true, 'cross family label');
    for (const bad of [undefined, '', 'INDEPENDENT', 'DIFFERENT_SESSION', 'SAME_FAMILY', 'NONE', 'true']) {
      assert.equal(ev([rec({ independence: bad })], { risk }).ok, false, `label ${JSON.stringify(bad)} refused at risk ${risk}`);
    }
  }
  assert.match(ev([rec({ independence: undefined })], { risk: 3 }).problems.join(' '), /review-independence/);
  assert.equal(ev([rec(), rec({ path: '2026/b', reviewer: 'deepseek', session: 'd1', independence: undefined })], { risk: 3 }).ok, false, 'one unlabeled approval next to a good one fails closed');
});
test('independence label cannot override self-review or lie about family', () => {
  for (const label of ['SAME_FAMILY_INDEPENDENT', 'CROSS_FAMILY_INDEPENDENT']) {
    assert.equal(ev([rec({ reviewer: 'w604', session: 'w604', independence: label })], { risk: 3 }).ok, false, 'invoking agent with label');
    assert.equal(ev([rec({ independence: label }), rec({ path: '2026/b', reviewer: 'claude-independent-reviewer-250', session: 'c250', independence: label })], { risk: 4, authors: ['claude-independent-reviewer-250'] }).ok, false, 'author identity with label fails the whole gate');
    assert.equal(ev([rec({ reviewer: 'deepseek', session: 'd1', independence: label })], { risk: 3, authors: ['d1'] }).ok, false, 'author session with label');
  }
  assert.equal(ev([rec({ reviewer: 'deepseek', session: 'd1', independence: 'CROSS_FAMILY_INDEPENDENT' })], { risk: 3, authors: ['deepseek-w700'] }).ok, false, 'CROSS_FAMILY label but reviewer is the same family as the author');
  assert.equal(ev([rec({ reviewer: 'deepseek-2', session: 'd2', independence: 'SAME_FAMILY_INDEPENDENT' })], { risk: 3, authors: ['deepseek-w700'] }).ok, true, 'honest same-family label, distinct identity');
  assert.equal(ev([rec({ reviewer: 'claude-independent-reviewer-250', session: 'c250', independence: 'CROSS_FAMILY_INDEPENDENT' })], { risk: 3, authors: ['claude-w700'] }).ok, false, 'claimed cross-family but author is Claude too');
  assert.equal(ev([rec({ reviewer: 'claude-independent-reviewer-250', session: 'c250', independence: 'SAME_FAMILY_INDEPENDENT' })], { risk: 3, authors: ['claude-w700'] }).ok, true, 'Claude reviewing Claude with an honest same-family label');
});

test('PR 1089 review fix 1: every non-pool identity and every excluded token is refused even with a SAME_FAMILY label and an author with no pool family', () => {
  const same = (reviewer) => ev([rec({ reviewer, session: 's1', independence: 'SAME_FAMILY_INDEPENDENT' })], { risk: 3 });
  for (const reviewer of ['chatgpt', 'chatgpt-5', 'codex', 'openai', 'openai-reviewer', 'gpt', 'gpt-5', 'gemini', 'someone', 'w999', 'human-reviewer', 'claudeish', 'deepseeker', 'kimi2', 'cursors']) {
    const r = same(reviewer);
    assert.equal(r.ok, false, `non-pool ${reviewer}`);
  }
  for (const reviewer of ['chatgpt', 'openai', 'gpt', 'codex']) {
    for (const fam of ['claude', 'deepseek', 'kimi', 'cursor']) {
      assert.equal(same(`${fam}-${reviewer}-1`).ok, false, `pool family ${fam} with embedded token ${reviewer}`);
      assert.match(same(`${fam}-${reviewer}-1`).problems.join(' '), /operational reviewer pool/, `${fam}-${reviewer}-1 refused by the pool check, not by something else`);
    }
  }
  assert.match(same('gemini').problems.join(' '), /operational reviewer pool/);
  assert.equal(same('kimi-openai-1').ok, false); assert.equal(same('cursor-gpt-2').ok, false); assert.equal(same('claude-chatgpt-3').ok, false);
  assert.equal(same('claude-independent-reviewer-250').ok, true, 'control');
});
test('PR 1089 review fix 2: the invoking broker agent counts in the cross-family check even when no author id is known', () => {
  const r = (over) => ev([rec({ reviewer: 'claude-independent-reviewer-250', session: 'c250', independence: 'CROSS_FAMILY_INDEPENDENT', ...over })], { risk: 3, agent: 'claude-w700', authors: [] });
  assert.equal(r().ok, false, 'CROSS label from the broker family is refused');
  assert.equal(r({ independence: 'SAME_FAMILY_INDEPENDENT' }).ok, true);
});
test('PR 1089 review fix 3 (documented limit): CROSS_FAMILY_INDEPENDENT cannot be verified when no author identity carries a pool family; it is accepted and the audit doc lists it as procedural', () => {
  assert.equal(ev([rec({ reviewer: 'deepseek', session: 'd1', independence: 'CROSS_FAMILY_INDEPENDENT' })], { risk: 4, agent: 'w604', authors: ['feature-x'] }).ok, true);
});
test('PR 1089 review fix 4: duplicate review-* front-matter keys make the record invalid and fail the whole gate (fail closed)', () => {
  const doc = (lines) => ['---', 'type: ANSWER', `review-repo: ${REPO}`, 'review-pr: 5', `review-head: ${H1}`, ...lines, 'review-reviewer: deepseek', 'review-session: d1', 'review-independence: CROSS_FAMILY_INDEPENDENT', '---', ''].join('\n');
  const good = parseVerdictRecords([{ path: 'a', text: doc(['review-verdict: APPROVE']) }]);
  assert.equal(ev(good, { risk: 3 }).ok, true, 'control');
  const dupVerdict = parseVerdictRecords([{ path: 'a', text: doc(['review-verdict: CHANGES_REQUESTED', 'review-verdict: APPROVE']) }]);
  assert.equal(ev(dupVerdict, { risk: 3 }).ok, false, 'last-wins APPROVE after a CHANGES_REQUESTED is refused');
  assert.match(ev(dupVerdict, { risk: 3 }).problems.join(' '), /duplicate/);
  assert.equal(ev([...good, ...dupVerdict.map((x) => ({ ...x, path: 'b', reviewer: 'kimi', session: 'k1' }))], { risk: 3 }).ok, false, 'a duplicate-key record next to a good one fails the gate');
  const dupHead = parseVerdictRecords([{ path: 'c', text: doc(['review-verdict: APPROVE', `review-head: ${H2}`]) }]);
  assert.equal(ev(dupHead, { risk: 3 }).ok, false, 'duplicate review-head');
  const dupPr = parseVerdictRecords([{ path: 'd', text: doc(['review-verdict: APPROVE', 'review-pr: 9']) }]);
  assert.equal(ev([...good, ...dupPr.map((x) => ({ ...x, path: 'd2', reviewer: 'kimi', session: 'k1' }))], { risk: 3 }).ok, false, 'duplicate review-pr naming this PR as the first value (last value names another PR)');
  const dupCase = parseVerdictRecords([{ path: 'f', text: doc(['review-verdict: CHANGES_REQUESTED', 'Review-Verdict: APPROVE']) }]);
  assert.equal(ev([...good, ...dupCase.map((x) => ({ ...x, path: 'f2', reviewer: 'kimi', session: 'k1' }))], { risk: 3 }).ok, false, 'keys differing only in case are duplicates');
  const dupOther = parseVerdictRecords([{ path: 'g', text: doc(['review-verdict: APPROVE']).replace('type: ANSWER', 'type: ANSWER\nfrom: x\nfrom: y') }]);
  assert.equal(ev(dupOther, { risk: 3 }).ok, true, 'a repeated NON-review key is tolerated');
  const inBody = parseVerdictRecords([{ path: 'h', text: doc(['review-verdict: APPROVE']) + 'review-verdict: CHANGES_REQUESTED\nreview-verdict: APPROVE\n' }]);
  assert.equal(ev(inBody, { risk: 3 }).ok, true, 'repeats after the closing --- line are body text, not front matter');
  assert.deepEqual(reviewKeyDuplicates('review-verdict: A\nreview-verdict: B\nreview-verdict: C\n'), { dups: [], prs: [] }, 'no front matter, no keys');
  const unrelated = parseVerdictRecords([{ path: 'e', text: doc(['review-verdict: APPROVE']).replace('review-pr: 5', 'review-pr: 6').replace('type: ANSWER', 'type: ANSWER\nfrom: x\nfrom: y') }]);
  assert.equal(ev([...good, ...unrelated], { risk: 3 }).ok, true, 'duplicate non-review keys and records for other PRs are not affected');
});

// ---------- the real wrapper against fixtures ----------
const GATE_PROBLEM_STUBS = {
  // CLI path imports a module that does not exist: exit non-zero with MODULE_NOT_FOUND (the W582 shape). Exports stay valid so the lib still loads.
  moduleNotFound: "export const commitsWithSkipToken = () => [];\nif (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) await import('./does-not-exist.mjs');\n",
  // Exits 0 without printing the OK line: must still be treated as failure.
  silentZero: "export const commitsWithSkipToken = () => [];\nif (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) process.exit(0);\n",
};

function makeFixture({ gateStub, risk = 2, files = ['_docs/x.md'], headRef = 'claude/w900-task', head = H1, state = 'open', draft = false, labels, verdicts = [], mergeFail = false, checkConclusion = 'success', commitMessages = ['feat: x'], commitAuthor = { name: 'Fixture Bot', email: 'bot@example.invalid' }, extraMailbox = [] } = {}) {
  const dir = tmp();
  const origin = join(dir, 'origin.git');
  const work = join(dir, 'clinic');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['init', '-q', '-b', 'main', work]);
  mkdirSync(join(work, 'scripts', 'ci'), { recursive: true });
  mkdirSync(join(work, '_docs', 'agent-mailbox'), { recursive: true });
  for (const f of ['safe-merge.sh', 'safe-merge-lib.mjs', 'exact-head-gate.mjs']) copyFileSync(join(HERE, f), join(work, 'scripts', 'ci', f));
  chmodSync(join(work, 'scripts', 'ci', 'safe-merge.sh'), 0o755);
  if (gateStub) writeFileSync(join(work, 'scripts', 'ci', 'exact-head-gate.mjs'), GATE_PROBLEM_STUBS[gateStub]);
  writeFileSync(join(work, 'scripts', 'ci', 'package.json'), '{"type":"module"}\n'); // fixture-only, so .mjs resolves the same as in the repo
  for (const [i, v] of verdicts.entries()) {
    const body = ['---', 'from: ' + v.reviewer, 'to: all', 'type: ANSWER', `review-repo: ${v.repo ?? REPO}`, `review-pr: ${v.pr ?? 5}`, `review-head: ${v.head ?? head}`,
      `review-verdict: ${v.verdict ?? 'APPROVE'}`, `review-reviewer: ${v.reviewer}`, `review-session: ${v.session}`, ...(v.independence === null ? [] : [`review-independence: ${v.independence ?? 'CROSS_FAMILY_INDEPENDENT'}`]), '---', 'record', ''].join('\n');
    writeFileSync(join(work, '_docs', 'agent-mailbox', `2026122700${String(i).padStart(2, '0')}Z-${v.reviewer}-to-all-ANSWER-review.md`), body);
  }
  for (const m of extraMailbox) writeFileSync(join(work, '_docs', 'agent-mailbox', m.name), m.text);
  git(work, 'add', '-A'); git(work, 'commit', '-q', '-m', 'fixture [skip ci]');
  git(work, 'remote', 'add', 'origin', origin); git(work, 'push', '-q', 'origin', 'main');
  // a verdict that exists ONLY in the working tree (never on origin/main) must not count
  writeFileSync(join(work, '_docs', 'agent-mailbox', '20261227990ZZ-local-only-ANSWER.md'), ['---', 'type: ANSWER', 'review-pr: 5', `review-head: ${head}`, 'review-verdict: APPROVE', 'review-reviewer: ghost', 'review-session: g1', '---', ''].join('\n'));

  const fix = join(dir, 'fix'); mkdirSync(join(fix, 'bin'), { recursive: true });
  const prLabels = labels ?? (risk ? [{ name: `risk-${risk}` }] : []);
  writeFileSync(join(fix, 'pr.json'), JSON.stringify({ state, draft, head: { sha: head, ref: headRef }, base: { ref: 'main' }, labels: prLabels }));
  // `gh api --paginate` prints one JSON array per page, back to back: split the list over two pages to exercise that
  const entries = files.map((f) => (typeof f === 'string' ? { filename: f, status: 'modified' } : f));
  writeFileSync(join(fix, 'files.json'), JSON.stringify(entries.slice(0, 1)) + JSON.stringify(entries.slice(1)));
  writeFileSync(join(fix, 'checks.json'), JSON.stringify({ check_runs: [{ name: 'ci-required', head_sha: head, status: 'completed', conclusion: checkConclusion, completed_at: '2026-12-27T10:00:00Z' }] }));
  writeFileSync(join(fix, 'commits.json'), JSON.stringify(commitMessages.map((m) => ({ commit: { message: m, author: commitAuthor, committer: commitAuthor } }))));
  const gh = `#!/usr/bin/env bash
F="${fix}"
args="$*"
case "$args" in
  "pr merge"*) echo "$args" >> "$F/merge.log"; ${mergeFail ? 'exit 1' : 'exit 0'} ;;
  *"/files"*) cat "$F/files.json" ;;
  *"/check-runs"*) cat "$F/checks.json" ;;
  *"/pulls/"*"/commits"*) cat "$F/commits.json" ;;
  *"/pulls/"*) cat "$F/pr.json" ;;
  *) echo "unexpected gh call: $args" >&2; exit 9 ;;
esac
`;
  writeFileSync(join(fix, 'bin', 'gh'), gh); chmodSync(join(fix, 'bin', 'gh'), 0o755);
  return { dir, work, fix, mergeLog: () => (existsSync(join(fix, 'merge.log')) ? readFileSync(join(fix, 'merge.log'), 'utf8') : '') };
}
function runWrapper(fx, { agent = 'w604', verified = H1, subject = 'docs: x', extra = [], cwd } = {}) {
  const r = spawnSync('bash', [join(fx.work, 'scripts', 'ci', 'safe-merge.sh'), '5', '--verified-sha', verified, '--subject', subject, '--agent', agent, ...extra], {
    cwd: cwd ?? fx.work, encoding: 'utf8', env: { ...process.env, PATH: `${join(fx.fix, 'bin')}:${process.env.PATH}`, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' },
  });
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
}
const approve = (reviewer, session, over = {}) => ({ reviewer, session, ...over });
const CODE = ['apps/api/src/x.ts'];

test('wrapper: happy path (docs PR, risk 2, one exact-head approval) merges with --squash and --match-head-commit', () => {
  const fx = makeFixture({ verdicts: [approve('kimi', 'k1')] });
  const r = runWrapper(fx);
  assert.equal(r.code, 0, r.out);
  assert.match(fx.mergeLog(), new RegExp(`--squash --match-head-commit ${H1} --subject docs: x --body`));
});
test('wrapper: finds the gate from the script location even when run from an unrelated git repo (W582)', () => {
  const fx = makeFixture({ verdicts: [approve('kimi', 'k1')] });
  const other = join(fx.dir, 'other'); execFileSync('git', ['init', '-q', other]);
  const r = runWrapper(fx, { cwd: other });
  assert.equal(r.code, 0, r.out);
});
test('wrapper: a gate that dies with MODULE_NOT_FOUND fails the wrapper, never merges (W582, no pipe hides the exit)', () => {
  const fx = makeFixture({ gateStub: 'moduleNotFound', verdicts: [approve('kimi', 'k1')] });
  const r = runWrapper(fx);
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /exact-head-gate exited/);
  assert.equal(fx.mergeLog(), '');
});
test('wrapper: a gate that exits 0 without confirming the sha is treated as a failure', () => {
  const fx = makeFixture({ gateStub: 'silentZero', verdicts: [approve('kimi', 'k1')] });
  const r = runWrapper(fx);
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /did not confirm/);
  assert.equal(fx.mergeLog(), '');
});
test('wrapper: a failing ci-required on the exact head is refused', () => {
  const fx = makeFixture({ checkConclusion: 'failure', verdicts: [approve('kimi', 'k1')] });
  const r = runWrapper(fx);
  assert.notEqual(r.code, 0); assert.equal(fx.mergeLog(), '');
});
test('wrapper: head differs from the verified sha (new push) is refused', () => {
  const fx = makeFixture({ head: H2, verdicts: [approve('kimi', 'k1', { head: H2 })] });
  const r = runWrapper(fx, { verified: H1 });
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /not the verified sha/); assert.equal(fx.mergeLog(), '');
});
test('wrapper: an approval recorded for an older head is stale after a new head and is rejected', () => {
  const fx = makeFixture({ head: H2, verdicts: [approve('kimi', 'k1', { head: H1 })] });
  const r = runWrapper(fx, { verified: H2 });
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /older head/); assert.equal(fx.mergeLog(), '');
});
test('wrapper: self-approval (reviewer is the invoking agent) is rejected', () => {
  const fx = makeFixture({ verdicts: [approve('w604', 'w604s')] });
  const r = runWrapper(fx);
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /self-review/); assert.equal(fx.mergeLog(), '');
});
test('wrapper: a PR whose branch belongs to the invoking agent is rejected even with reviews', () => {
  const fx = makeFixture({ headRef: 'claude/w604-safe-merge', verdicts: [approve('kimi', 'k1')] });
  const r = runWrapper(fx, { agent: 'w604' });
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /never merges its own PR/); assert.equal(fx.mergeLog(), '');
});
test('wrapper: no review record at all is rejected; a verdict that exists only in the working tree does not count', () => {
  const fx = makeFixture({ verdicts: [] });
  const r = runWrapper(fx);
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /needs 1 APPROVE/); assert.equal(fx.mergeLog(), '');
});
test('wrapper: risk 3 needs ONE independent labelled exact-head approval (zero, unlabeled, pool-less and self refused; one merges); the PR label sets the risk', () => {
  const none = makeFixture({ risk: 3, files: CODE, verdicts: [] });
  assert.notEqual(runWrapper(none, { subject: 'feat: x' }).code, 0); assert.equal(none.mergeLog(), '');
  const unlabeled = makeFixture({ risk: 3, files: CODE, verdicts: [approve('kimi', 'k1', { independence: null })] });
  const ru = runWrapper(unlabeled, { subject: 'feat: x' });
  assert.notEqual(ru.code, 0, ru.out); assert.match(ru.out, /review-independence/); assert.equal(unlabeled.mergeLog(), '');
  const gpt = makeFixture({ risk: 4, files: CODE, verdicts: [approve('chatgpt', 'g1')] });
  assert.notEqual(runWrapper(gpt, { subject: 'feat: x' }).code, 0, 'ChatGPT is not a reviewer'); assert.equal(gpt.mergeLog(), '');
  const one = makeFixture({ risk: 3, files: CODE, verdicts: [approve('kimi', 'k1')] });
  const r1 = runWrapper(one, { subject: 'feat: x' });
  assert.equal(r1.code, 0, r1.out); assert.match(one.mergeLog(), /--squash --match-head-commit/);
  const four = makeFixture({ risk: 4, files: CODE, verdicts: [approve('deepseek', 'd1', { independence: 'SAME_FAMILY_INDEPENDENT' })] });
  assert.equal(runWrapper(four, { subject: 'feat: x' }).code, 0, 'risk 4, one review');
  const selfToo = makeFixture({ risk: 3, files: CODE, verdicts: [approve('kimi', 'k1'), approve('w604', 'w604')] });
  assert.notEqual(runWrapper(selfToo, { subject: 'feat: x' }).code, 0, 'a self-review record fails the whole gate'); assert.equal(selfToo.mergeLog(), '');
});
test('wrapper: the author cannot downgrade risk with --risk below the label', () => {
  const fx = makeFixture({ risk: 3, files: CODE, verdicts: [] });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '1'] });
  assert.notEqual(r.code, 0, r.out); assert.equal(fx.mergeLog(), '');
  assert.equal(resolveRisk(3, 1), 3, 'the higher risk still wins (deeper review is a procedural duty at risk 3-4)');
});
test('wrapper: --risk supplies the level when no label exists; with neither the wrapper refuses', () => {
  const none = makeFixture({ risk: null, verdicts: [approve('kimi', 'k1')] });
  const r0 = runWrapper(none);
  assert.notEqual(r0.code, 0, r0.out); assert.match(r0.out, /risk level missing/); assert.equal(none.mergeLog(), '');
  const arg = makeFixture({ risk: null, verdicts: [approve('kimi', 'k1')] });
  assert.equal(runWrapper(arg, { extra: ['--risk', '2'] }).code, 0);
});
test('wrapper: a skip token in the squash title is refused for a code PR and allowed for a docs-only PR', () => {
  const code = makeFixture({ files: CODE, verdicts: [approve('kimi', 'k1')] });
  const r = runWrapper(code, { subject: 'feat(x): thing [skip ci]' });
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /skip token/); assert.equal(code.mergeLog(), '');
  const ok = makeFixture({ files: CODE, verdicts: [approve('kimi', 'k1')] });
  assert.equal(runWrapper(ok, { subject: 'feat(x): thing' }).code, 0);
  const docs = makeFixture({ files: ['_docs/a.md', 'README.md'], verdicts: [approve('kimi', 'k1')] });
  assert.equal(runWrapper(docs, { subject: 'docs: x [skip ci]' }).code, 0);
  const mixed = makeFixture({ files: ['_docs/a.md', 'scripts/x.sh'], verdicts: [approve('kimi', 'k1')] });
  assert.notEqual(runWrapper(mixed, { subject: 'docs: x [skip ci]' }).code, 0, 'any code path makes the PR a code PR');
});
test('wrapper: draft, closed, bad args and a failing gh merge all refuse', () => {
  assert.notEqual(runWrapper(makeFixture({ draft: true, verdicts: [approve('kimi', 'k1')] })).code, 0);
  assert.notEqual(runWrapper(makeFixture({ state: 'closed', verdicts: [approve('kimi', 'k1')] })).code, 0);
  assert.notEqual(runWrapper(makeFixture({ verdicts: [approve('kimi', 'k1')] }), { verified: 'abc' }).code, 0);
  const fail = makeFixture({ mergeFail: true, verdicts: [approve('kimi', 'k1')] });
  const r = runWrapper(fail);
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /gh pr merge failed/);
});

// ---------- the real pre-push hook with a real git push ----------
function makeHookRepo() {
  const dir = tmp();
  const origin = join(dir, 'origin.git');
  const work = join(dir, 'work');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['init', '-q', '-b', 'main', work]);
  mkdirSync(join(work, '.githooks'), { recursive: true });
  // The guard lives in scripts/ci (CI checks out only scripts/ci). When the full repo is present the REAL hook is installed too, so the delegation is exercised.
  mkdirSync(join(work, 'scripts', 'ci'), { recursive: true });
  copyFileSync(join(HERE, 'main-push-guard.sh'), join(work, 'scripts', 'ci', 'main-push-guard.sh'));
  if (HOOK_PRESENT) copyFileSync(REAL_HOOK, join(work, '.githooks', 'pre-push'));
  else writeFileSync(join(work, '.githooks', 'pre-push'), '#!/usr/bin/env bash\nset -euo pipefail\nbash \"$(git rev-parse --show-toplevel)/scripts/ci/main-push-guard.sh\" \"$@\"\n');
  chmodSync(join(work, '.githooks', 'pre-push'), 0o755);
  mkdirSync(join(work, '_docs'), { recursive: true });
  writeFileSync(join(work, '_docs', 'a.md'), 'a\n');
  git(work, 'add', '-A'); git(work, 'commit', '-q', '-m', 'init');
  git(work, 'remote', 'add', 'origin', origin);
  execFileSync('git', ['-C', work, 'push', '-q', 'origin', 'main']); // hook not active yet (hooksPath=/dev/null is only set by `git` helper)
  git(work, 'config', 'core.hooksPath', '.githooks');
  return { dir, work, origin };
}
function push(work, refspec, env = {}) {
  const r = spawnSync('git', ['-C', work, '-c', 'core.hooksPath=.githooks', 'push', 'origin', refspec], { encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', ...env } });
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
}
const commitFile = (work, path, text = 'x\n') => { mkdirSync(dirname(join(work, path)), { recursive: true }); writeFileSync(join(work, path), text); git(work, 'add', '-A'); git(work, 'commit', '-q', '-m', `edit ${path}`); };
const remoteMain = (origin) => execFileSync('git', ['-C', origin, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();

test('hook: a code commit pushed directly to main from main is refused and origin main does not move', () => {
  const { work, origin } = makeHookRepo(); const before = remoteMain(origin);
  commitFile(work, 'apps/api/src/guard.ts');
  const r = push(work, 'main');
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /code commit/); assert.equal(remoteMain(origin), before);
});
test('hook: HEAD:main from a PR branch carrying code is refused (the W599 incident)', () => {
  const { work, origin } = makeHookRepo(); const before = remoteMain(origin);
  git(work, 'checkout', '-q', '-b', 'claude/w599-guard'); commitFile(work, 'scripts/ci/guard.mjs');
  const r = push(work, 'HEAD:main');
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /W599/); assert.equal(remoteMain(origin), before);
  const r2 = push(work, 'HEAD:refs/heads/main');
  assert.notEqual(r2.code, 0, r2.out);
});
test('hook: a code commit hidden under a later docs commit, or reverted, is still refused (per-commit paths, not the net diff)', () => {
  const { work, origin } = makeHookRepo(); const before = remoteMain(origin);
  commitFile(work, 'src/a.ts'); git(work, 'rm', '-q', 'src/a.ts'); git(work, 'commit', '-q', '-m', 'revert'); commitFile(work, '_docs/b.md');
  const r = push(work, 'main');
  assert.notEqual(r.code, 0, r.out); assert.equal(remoteMain(origin), before);
});
test('hook: a docs-only push passes from main and from a worktree branch (HEAD:main)', () => {
  const { work, origin } = makeHookRepo();
  commitFile(work, '_docs/agent-mailbox/m.md'); commitFile(work, 'README.md');
  const r = push(work, 'main');
  assert.equal(r.code, 0, r.out); assert.equal(remoteMain(origin), git(work, 'rev-parse', 'HEAD').trim());
  git(work, 'checkout', '-q', '-b', 'claude/docs'); commitFile(work, '_docs/c.md');
  const r2 = push(work, 'HEAD:main');
  assert.equal(r2.code, 0, r2.out); assert.match(r2.out, /docs-only push to main/);
});
test('hook: pushing a code commit to a non-main branch still works (PR flow), and deleting main is refused', () => {
  const { work, origin } = makeHookRepo();
  git(work, 'checkout', '-q', '-b', 'claude/feature'); commitFile(work, 'apps/api/src/y.ts');
  const r = push(work, 'claude/feature');
  assert.equal(r.code, 0, r.out);
  const d = push(work, ':main');
  assert.notEqual(d.code, 0, d.out); assert.match(d.out, /deleting main/); assert.ok(remoteMain(origin));
});
test('hook: existing behaviour is unchanged (default skip message, SKIP_CI_TEST) for non-main pushes', { skip: !HOOK_PRESENT && 'real .githooks/pre-push not in this sparse checkout' }, () => {
  const { work } = makeHookRepo();
  git(work, 'checkout', '-q', '-b', 'claude/f2'); commitFile(work, '_docs/z.md');
  const r = push(work, 'claude/f2');
  assert.equal(r.code, 0, r.out); assert.match(r.out, /skipping local ci:test/);
  const s = push(work, 'claude/f2', { SKIP_CI_TEST: '1' });
  assert.equal(s.code, 0, s.out); assert.match(s.out, /SKIP_CI_TEST=1/);
});
test('hook: --no-verify bypasses the client-side guard (documented limit, proves the guard is not server enforcement)', () => {
  const { work, origin } = makeHookRepo();
  commitFile(work, 'apps/x.ts');
  const r = spawnSync('git', ['-C', work, '-c', 'core.hooksPath=.githooks', 'push', '--no-verify', 'origin', 'main'], { encoding: 'utf8' });
  assert.equal(r.status, 0); assert.equal(remoteMain(origin), git(work, 'rev-parse', 'HEAD').trim());
  rmSync(origin, { recursive: true, force: true });
});
test('hook: the real pre-push delegates to the guard and fails closed when the guard is missing', { skip: !HOOK_PRESENT && 'real .githooks/pre-push not in this sparse checkout' }, () => {
  const { work } = makeHookRepo();
  git(work, 'checkout', '-q', '-b', 'claude/f3'); commitFile(work, 'x.ts');
  rmSync(join(work, 'scripts', 'ci', 'main-push-guard.sh'));
  const r = push(work, 'claude/f3');
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /main-push-guard\.sh is missing/);
});

// ---------- W616 review findings (red-first) ----------
test('HIGH: a review record by the PR author never counts (branch author, commit author, mailbox REQUEST author)', () => {
  // author from the branch name: kimi/task, kimi approves its own PR
  const branch = makeFixture({ headRef: 'kimi/task', verdicts: [approve('kimi', 'k1')] });
  const r = runWrapper(branch);
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /self-review/); assert.equal(branch.mergeLog(), '');
  // author from the commit author name: branch looks neutral, commits are deepseek's
  const commit = makeFixture({ commitAuthor: { name: 'DeepSeek', email: 'ds@example.invalid' }, verdicts: [approve('deepseek', 'd1')] });
  const r2 = runWrapper(commit);
  assert.notEqual(r2.code, 0, r2.out); assert.match(r2.out, /self-review/); assert.equal(commit.mergeLog(), '');
  // author from a Co-authored-by trailer
  const trailer = makeFixture({ commitMessages: ['feat: x\n\nCo-authored-by: Kimi <kimi@example.invalid>'], verdicts: [approve('kimi', 'k1')] });
  assert.notEqual(runWrapper(trailer).code, 0);
  // author from the mailbox: a REQUEST whose subject names the PR, sent by deepseek
  const mail = makeFixture({ verdicts: [approve('deepseek', 'd1')], extraMailbox: [{ name: '20261227T0100Z-deepseek-to-all-REQUEST-review.md', text: '---\nfrom: deepseek\nto: all\ntype: REQUEST\nsubject: please review PR 5\n---\nx\n' }] });
  const r4 = runWrapper(mail);
  assert.notEqual(r4.code, 0, r4.out); assert.match(r4.out, /self-review/); assert.equal(mail.mergeLog(), '');
  // a different reviewer still merges
  const ok = makeFixture({ headRef: 'kimi/task', verdicts: [approve('deepseek', 'd1')] });
  assert.equal(runWrapper(ok).code, 0);
});
test('HIGH: author identity matching is exact enough: another worker of the same family is a legitimate reviewer', () => {
  assert.deepEqual(authorIdsFromBranch('claude/w604-safe-merge'), ['claude-w604', 'w604']);
  assert.deepEqual(authorIdsFromBranch('kimi/bk-04'), ['kimi']);
  assert.deepEqual(authorIdsFromBranch('w604/safe-merge'), ['w604']);
  assert.equal(isAuthorIdentity('claude-w616', ['claude-w604', 'w604']), false);
  assert.equal(isAuthorIdentity('claude-w604', ['claude-w604', 'w604']), true);
  assert.equal(isAuthorIdentity('w604', ['claude-w604']), true);
  assert.equal(isAuthorIdentity('claude', ['claude-w604']), true, 'a bare family name cannot be told apart from the author: fail closed');
  assert.equal(isAuthorIdentity('kimi', ['kimi']), true);
  assert.equal(isAuthorIdentity('deepseek', ['kimi', 'claude-w604']), false);
  assert.deepEqual(authorIdsFromCommits([{ commit: { author: { name: 'Kimi Bot', email: 'k@x.invalid' }, committer: { name: 'Kimi Bot', email: 'k@x.invalid' }, message: 'm\n\nCo-authored-by: DeepSeek <d@x.invalid>' } }]).sort(), ['d', 'deepseek', 'k', 'kimi-bot']);
  assert.deepEqual(authorIdsFromMailbox([{ path: 'a', text: '---\nfrom: claude-w604\ntype: REQUEST\nsubject: Re-review of PR 726\n---\n' }, { path: 'b', text: '---\nfrom: kimi\ntype: ANSWER\nsubject: PR 726 verdict\n---\n' }, { path: 'c', text: '---\nfrom: x\ntype: REQUEST\nsubject: PR 7261\n---\n' }], 726), ['claude-w604']);
});
test('MEDIUM: one voice per reviewer NAME, not per session: a later CHANGES_REQUESTED by the same reviewer name in another session blocks', () => {
  const same = makeFixture({ risk: 3, files: CODE, verdicts: [approve('kimi', 'k1'), approve('kimi', 'k2', { verdict: 'CHANGES_REQUESTED' })] });
  const r = runWrapper(same, { subject: 'feat: x' });
  assert.notEqual(r.code, 0, r.out); assert.equal(same.mergeLog(), '');
  const two = makeFixture({ risk: 3, files: CODE, verdicts: [approve('kimi', 'k1'), approve('deepseek', 'd1')] });
  assert.equal(runWrapper(two, { subject: 'feat: x' }).code, 0);
});
test('MEDIUM: a renamed code file cannot pass as docs (the previous path counts), including across pages', () => {
  assert.deepEqual(pathsFromPrFiles([{ filename: '_docs/x.md', previous_filename: 'apps/api/x.ts', status: 'renamed' }, 'a.md']), ['_docs/x.md', 'apps/api/x.ts', 'a.md']);
  assert.equal(classifyPaths(pathsFromPrFiles([{ filename: '_docs/x.md', previous_filename: 'apps/api/x.ts' }])).docsOnly, false);
  assert.deepEqual(parseConcatenatedJson('[{"filename":"a]b"}][{"filename":"c"}]\n'), [{ filename: 'a]b' }, { filename: 'c' }]);
  assert.throws(() => parseConcatenatedJson('[{"filename":'));
  assert.throws(() => parseConcatenatedJson('garbage'));
  const renamed = makeFixture({ files: ['_docs/a.md', { filename: '_docs/moved.md', previous_filename: 'scripts/ci/gate.mjs', status: 'renamed' }], verdicts: [approve('kimi', 'k1')] });
  const r = runWrapper(renamed, { subject: 'docs: move [skip ci]' });
  assert.notEqual(r.code, 0, r.out); assert.match(r.out, /skip token/); assert.equal(renamed.mergeLog(), '');
  const plain = makeFixture({ files: ['_docs/a.md', { filename: '_docs/moved.md', previous_filename: '_docs/old.md', status: 'renamed' }], verdicts: [approve('kimi', 'k1')] });
  assert.equal(runWrapper(plain, { subject: 'docs: move [skip ci]' }).code, 0, 'docs renamed to docs stays docs');
});

// ORDER 20261230T0432Z (safe-merge author false positive): when a REQUEST has review-pr front matter, that field is authoritative;
// the subject match is only the fallback when review-pr is absent. review-repo (when present) must equal the merging repo.
const reqNote = (from, subject, extra = {}) => ['---', `from: ${from}`, 'to: all', 'type: REQUEST', `subject: ${subject}`, ...Object.entries(extra).map(([k, v]) => `${k}: ${v}`), '---', 'body', ''].join('\n');
test('ORDER 0432Z: a REQUEST for another PR whose subject mentions this PR does not make its author an author', () => {
  const files = [{ path: 'a', text: reqNote('deepseek', 'Review requested — BC PR 270 ... (slot 0.106.0 taken by Q-749 PR 269)', { 'review-pr': 270, 'review-repo': 'mshall/kiorly-backend-components' }) }];
  assert.deepEqual(authorIdsFromMailbox(files, 269, 'mshall/kiorly-backend-components'), []);
  assert.deepEqual(authorIdsFromMailbox(files, 270, 'mshall/kiorly-backend-components'), ['deepseek']);
});
test('ORDER 0432Z: review-pr matching makes the requester an author; a review-repo mismatch does not; subject is the fallback only without review-pr', () => {
  const files = [
    { path: 'a', text: reqNote('deepseek', 'Re-review of the fix', { 'review-pr': 269, 'review-repo': 'mshall/kiorly-backend-components' }) },
    { path: 'b', text: reqNote('kimi', 'Please review PR 269', { 'review-pr': 269, 'review-repo': 'mshall/kiorly-clinic' }) },
    { path: 'c', text: reqNote('claude', 'Please review PR 269') },
    { path: 'd', text: reqNote('cursor', 'Please review PR 269', { 'review-repo': 'mshall/kiorly-clinic' }) },
  ];
  // IR B1 remaining (0503Z): a clean review-repo naming only another known repo now excludes the requester on the subject fallback too
  // (cursor's note names mshall/kiorly-clinic, so it is not an author request for backend-components; for clinic it stays).
  assert.deepEqual(authorIdsFromMailbox(files, 269, 'mshall/kiorly-backend-components').sort(), ['claude', 'deepseek']);
  assert.deepEqual(authorIdsFromMailbox(files, 269, 'mshall/kiorly-clinic').sort(), ['claude', 'cursor', 'kimi']);
  // Fail closed: when the merging repo is unknown, a stated review-repo cannot prove another repo, so the requester stays an author.
  assert.deepEqual(authorIdsFromMailbox(files, 269).sort(), ['claude', 'cursor', 'deepseek', 'kimi'], 'a review-repo without a known merging repo keeps the requester as an author (fail closed)');
});
test('ORDER 0432Z wrapper: a REQUEST for another PR whose subject mentions this PR does not make its author an author', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-next.md', text: reqNote('deepseek', 'Review requested — BC PR 270 ... (slot 0.106.0 taken by Q-749 PR 5)', { 'review-pr': 6, 'review-repo': 'mshall/kiorly-backend-components' }) }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.equal(r.code, 0, r.out);
  assert.match(fx.mergeLog(), /--squash/);
});
test('ORDER 0432Z wrapper: a REQUEST whose review-pr is this PR makes its author an author even when the subject does not name the PR', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-next.md', text: reqNote('deepseek', 'Re-review requested of the fix', { 'review-pr': 5, 'review-repo': 'mshall/kiorly-clinic' }) }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.notEqual(r.code, 0, r.out);
  assert.equal(fx.mergeLog(), '');
});
test('ORDER 0432Z wrapper: a REQUEST for this PR number but another review-repo does not make its author an author', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-next.md', text: reqNote('deepseek', 'Re-review of PR 5', { 'review-pr': 5, 'review-repo': 'mshall/kiorly-backend-components' }) }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.equal(r.code, 0, r.out);
  assert.match(fx.mergeLog(), /--squash/);
});

// kimi ORDER 0432Z measured finding: a legacy REQUEST WITHOUT review-pr must use the FIRST PR reference in the subject (a later
// parenthesised cross-reference to another PR is not the request's subject PR). Reproduces the 0410Z note for BC 270 / Q-749 PR 269.
test('ORDER 0432Z fallback: without review-pr only the FIRST PR reference in the subject counts', () => {
  const crossRef = [{ path: 'a', text: reqNote('deepseek', 'Review requested — backend-components PR 270 (...); slot pending (0.106.0 taken by Q-749 PR 269)') }];
  assert.deepEqual(authorIdsFromMailbox(crossRef, 269, 'mshall/kiorly-backend-components'), []);
  assert.deepEqual(authorIdsFromMailbox(crossRef, 270, 'mshall/kiorly-backend-components'), ['deepseek']);
  const firstIsTarget = [{ path: 'a', text: reqNote('kimi', 'Re-review of PR 269 (earlier note about PR 270)') }];
  assert.deepEqual(authorIdsFromMailbox(firstIsTarget, 269, 'mshall/kiorly-clinic'), ['kimi']);
  assert.deepEqual(authorIdsFromMailbox(firstIsTarget, 270, 'mshall/kiorly-clinic'), []);
});
test('ORDER 0432Z wrapper (0410Z shape): a review REQUEST without review-pr whose first PR reference is the next PR does not make its author an author of this PR', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-review-bc-pr6.md', text: reqNote('deepseek', 'Review requested — backend-components PR 6 (...); slot pending (0.106.0 taken by Q-749 PR 5)') }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.equal(r.code, 0, r.out);
  assert.match(fx.mergeLog(), /--squash/);
});
test('ORDER 0432Z wrapper: a legacy review REQUEST whose first PR reference is this PR is still an author request', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-review-bc-pr5.md', text: reqNote('deepseek', 'Re-review of PR 5 (after PR 6 was handled)') }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.notEqual(r.code, 0, r.out);
  assert.equal(fx.mergeLog(), '');
});

// IR B1 on 4e080e57: a REQUEST with non-canonical review-repo / review-pr must NOT silently drop its author (fail open); only a clean
// "another PR" or "another repo" drops the requester. Short repo names, quotes and lists are normalised.
test('ORDER 0432Z/IR B1: non-canonical review-pr and review-repo forms are normalised (short repo names, quotes, lists, PR/# prefixes)', () => {
  const r = (rp, rr) => reqNote('deepseek', 'Review PR 269', { ...(rp !== undefined ? { 'review-pr': rp } : {}), ...(rr !== undefined ? { 'review-repo': rr } : {}) });
  const files = [
    { path: 'short', text: r('269', 'kiorly-clinic') },
    { path: 'shortest', text: r('269', 'clinic') },
    { path: 'quoted', text: r('"269"', '"mshall/kiorly-clinic"') },
    { path: 'hash', text: r('#269', 'mshall/kiorly-clinic') },
    { path: 'prword', text: r('PR 269', 'mshall/kiorly-clinic') },
    { path: 'note', text: r('269 # note', 'mshall/kiorly-clinic') },
    { path: 'list', text: r('269, 270', 'mshall/kiorly-clinic') },
    { path: 'list2', text: r('270, 269', 'mshall/kiorly-clinic, mshall/kiorly-marketplace') },
    { path: 'otherlist', text: reqNote('deepseek', 'Review requested of the listed PRs', { 'review-pr': '874, 240, 706', 'review-repo': 'mshall/kiorly-clinic' }) },
    { path: 'unparseable', text: r('TBD', 'mshall/kiorly-clinic') },
    { path: 'otherrepo', text: r('269', 'kiorly-marketplace') },
  ];
  for (const f of files) {
    const got = authorIdsFromMailbox([f], 269, 'mshall/kiorly-clinic');
    const expectAuthor = ['short', 'shortest', 'quoted', 'hash', 'prword', 'note', 'list', 'list2', 'unparseable'].includes(f.path);
    assert.deepEqual(got, expectAuthor ? ['deepseek'] : [], f.path);
  }
});
test('ORDER 0432Z/IR B1 wrapper: a REQUEST naming the PR with a short repo name still counts its author (self-approval refused)', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-review-pr5.md', text: reqNote('deepseek', 'Re-review of the fix', { 'review-pr': 5, 'review-repo': 'kiorly-clinic' }) }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.notEqual(r.code, 0, r.out);
  assert.equal(fx.mergeLog(), '');
});

// IR B1 remaining on b1938357 (20261230T0503Z): decorated review-repo tokens and non-number review-pr values must keep the
// requester as an author (fail closed), not drop them. Only a review-repo whose EVERY token is a known repo and none is the merging
// repo drops on repo; only a review-pr that is wholly a clean number list drops on PR.
const reqR = (rp, rr) => reqNote('deepseek', 'Review PR 269', { ...(rp !== undefined ? { 'review-pr': rp } : {}), ...(rr !== undefined ? { 'review-repo': rr } : {}) });
test('IR B1 remaining: decorated review-repo tokens that name the merging repo keep the requester as an author', () => {
  const keeps = [
    ['yaml1', '[clinic, backend-components]'],
    ['yaml2', '[mshall/kiorly-backend-components]'],
    ['backtick', '`mshall/kiorly-backend-components`'],
    ['dot', 'mshall/kiorly-backend-components.'],
    ['colon', 'mshall/kiorly-backend-components:'],
    ['git', 'mshall/kiorly-backend-components.git'],
    ['paren', '(backend-components)'],
    ['hash', 'mshall/kiorly-backend-components#269'],
    ['at', 'mshall/kiorly-backend-components@3dea55b5'],
    ['url', 'https://github.com/mshall/kiorly-backend-components/pull/269'],
  ];
  for (const [name, rr] of keeps) {
    assert.deepEqual(authorIdsFromMailbox([{ path: name, text: reqR('269', rr) }], 269, 'mshall/kiorly-backend-components'), ['deepseek'], name);
  }
});
test('IR B1 remaining: an unknown review-repo token keeps the requester as an author; a clean list of other known repos still drops', () => {
  for (const rr of ['backend', 'BC', 'all', 'backend_components', 'kiorly backend components', 'mshall/kiorly-unknown-repo']) {
    assert.deepEqual(authorIdsFromMailbox([{ path: 'u', text: reqR('269', rr) }], 269, 'mshall/kiorly-backend-components'), ['deepseek'], rr);
  }
  // merges the YAML-list case: a list that includes the merging repo keeps the author; a clean list of other known repos drops
  assert.deepEqual(authorIdsFromMailbox([{ path: 'y', text: reqR('269', '[clinic, marketplace]') }], 269, 'mshall/kiorly-backend-components'), [], 'clean list of other known repos drops');
  assert.deepEqual(authorIdsFromMailbox([{ path: 'y', text: reqR('269', '[clinic, backend-components]') }], 269, 'mshall/kiorly-backend-components'), ['deepseek'], 'YAML list including the merging repo keeps');
  assert.deepEqual(authorIdsFromMailbox([{ path: 'y', text: reqR('269', 'mshall/kiorly-clinic (Clinic)') }], 269, 'mshall/kiorly-clinic'), ['deepseek'], 'decorated same repo keeps');
  assert.deepEqual(authorIdsFromMailbox([{ path: 'y', text: reqR('269', 'mshall/kiorly-marketplace, mshall/kiorly-workspace') }], 269, 'mshall/kiorly-clinic'), [], 'clean list of other known repos drops');
});
test('IR B1 remaining: review-pr values that are not wholly a clean number list keep the requester as an author', () => {
  for (const rp of ['Q-749', 'see Q-749', 'TBD (risk 3)', '267-270', 'mshall/kiorly-account#148', '269-270']) {
    assert.deepEqual(authorIdsFromMailbox([{ path: 'rp', text: reqR(rp, 'mshall/kiorly-clinic') }], 269, 'mshall/kiorly-clinic'), ['deepseek'], rp);
  }
  // an unparseable review-pr keeps the author even when review-repo cleanly names another repo
  assert.deepEqual(authorIdsFromMailbox([{ path: 'rp2', text: reqR('Q-749', 'mshall/kiorly-marketplace') }], 269, 'mshall/kiorly-clinic'), ['deepseek'], 'unparseable review-pr keeps author');
  // clean decorated forms still parse
  for (const rp of ['[269, 270]', '"269"', '269 (Q-749)', '269 # note', 'PR 269', '(269)', '#269', '269, 270 # follow-up', '270 (Q-749), 271']) {
    assert.deepEqual(authorIdsFromMailbox([{ path: 'ok', text: reqR(rp, 'mshall/kiorly-clinic') }], 269, 'mshall/kiorly-clinic'), ['deepseek'], rp);
  }
  // a clean list that excludes this PR drops when the subject does not name it (a named PR would be unioned in)
  for (const rp of ['[270, 271]', 'PR 270 and PR 271']) {
    assert.deepEqual(authorIdsFromMailbox([{ path: 'no', text: reqNote('deepseek', 'Review requested of the listed PRs', { 'review-pr': rp, 'review-repo': 'mshall/kiorly-clinic' }) }], 269, 'mshall/kiorly-clinic'), [], rp);
  }
  // but if the subject names this PR, the union keeps the requester (fail closed) even when review-pr lists other PRs
  assert.deepEqual(authorIdsFromMailbox([{ path: 'no2', text: reqR('[270, 271]', 'mshall/kiorly-clinic') }], 269, 'mshall/kiorly-clinic'), ['deepseek'], 'subject PR 269 unioned with review-pr list');
});
test('IR B1 remaining: without review-pr, PRs chained to the first by and/comma/+ in the subject also count (and the 0410Z cross-reference stays out)', () => {
  const subj = (s) => [{ path: 's', text: reqNote('deepseek', s) }];
  assert.deepEqual(authorIdsFromMailbox(subj('Review requested — PR 184 (0.36.0) and PR 185'), 184, 'mshall/kiorly-clinic'), ['deepseek']);
  assert.deepEqual(authorIdsFromMailbox(subj('Review requested — PR 184 (0.36.0) and PR 185'), 185, 'mshall/kiorly-clinic'), ['deepseek']);
  assert.deepEqual(authorIdsFromMailbox(subj('Review requested — PR 184 (0.36.0) and PR 185'), 186, 'mshall/kiorly-clinic'), []);
  for (const n of [747, 753]) assert.deepEqual(authorIdsFromMailbox(subj('Review requested — Clinic PR 747, backend-components PR 184 and Clinic PR 753'), n, 'mshall/kiorly-clinic'), ['deepseek'], String(n));
  assert.deepEqual(authorIdsFromMailbox(subj('Review requested — Clinic PR 747, backend-components PR 184 and Clinic PR 753'), 184, 'mshall/kiorly-clinic'), [], 'PR 184 is qualified backend-components');
  assert.deepEqual(authorIdsFromMailbox(subj('Review requested — Clinic PR 747, backend-components PR 184 and Clinic PR 753'), 184, 'mshall/kiorly-backend-components'), ['deepseek']);
  assert.deepEqual(authorIdsFromMailbox(subj('Review requested — Clinic PR 747, backend-components PR 184 and Clinic PR 753'), 748, 'mshall/kiorly-clinic'), []);
  // the measured 0410Z cross-reference inside parentheses after a semicolon is not part of the chain
  const cross = subj('Review requested — backend-components PR 270 (...); slot pending (0.106.0 taken by Q-749 PR 269)');
  assert.deepEqual(authorIdsFromMailbox(cross, 270, 'mshall/kiorly-backend-components'), ['deepseek']);
  assert.deepEqual(authorIdsFromMailbox(cross, 269, 'mshall/kiorly-backend-components'), []);
});
test('IR B1 remaining wrapper: a YAML-list review-repo naming this repo still counts the requester (self-approval refused)', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-review-pr5.md', text: reqNote('deepseek', 'Re-review of the fix', { 'review-pr': 5, 'review-repo': '[clinic, backend-components]' }) }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.notEqual(r.code, 0, r.out);
  assert.equal(fx.mergeLog(), '');
});
test('IR B1 remaining wrapper: an unparseable review-pr (Q-5) still counts the requester; a clean other-PR list still does not', () => {
  const mk = (rpValue) => makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-review-pr5.md', text: reqNote('deepseek', 'Re-review of the fix', { 'review-pr': rpValue, 'review-repo': 'kiorly-clinic' }) }],
  });
  const bad = mk('Q-5');
  const rb = runWrapper(bad, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.notEqual(rb.code, 0, rb.out);
  assert.equal(bad.mergeLog(), '');
  const clean = mk('6, 7');
  const rc = runWrapper(clean, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.equal(rc.code, 0, rc.out);
  assert.match(clean.mergeLog(), /--squash/);
});

// IR 0521Z on fbab43c5: subject PRs after removing balanced parentheses (B1), union with review-pr (B2), and ambiguous
// decorations that must keep the requester (B3). Real subject strings from the mailbox are replayed.
test('IR B1 0521Z: subject PR references are read after removing balanced parentheses (real multi-PR REQUEST subjects)', () => {
  const subj = (s) => [{ path: 's', text: reqNote('deepseek', s) }];
  const clinic = 'mshall/kiorly-clinic';
  const cases = [
    ['Delta re-review Clinic PR 945 new head c98c9d844 and PR 949 new head 27e6fc8a5 (WORK_QUEUE.md restored to origin/main)', 949],
    ['Exact-head RE-REVIEW REQUEST — Hub PR 26 at e7528a5 (F1) and PR 27 at 6205b4b (F2-F4 + F1 merged); Q-622 CHANGES_REQUESTED findings fixed', 27],
    ['Review PRs 268 and 269', 269],
    ['Review PR 268 (fix (x)) and PR 269', 269],
    ['Delta re-review P12-11d: Clinic PR 794 at head 0d40c2b9 (F1 fixes + addendum); bc PR 211 at 0ca8fd37', 211],
    ['Delta re-bind at new heads — backend-components PR 238 `3a27cb6f` (0.86.0, merged main 0.85.0 + conflicts resolved) and Marketplace PR 703 `3debe90d` (merged main, re-pinned eee8ec5 / 0.86.0); Q-040 / P12-30-F1', 703],
    ['Review requested — backend-components PR 270 (...); slot pending (0.106.0 taken by Q-749 PR 269)', 270],
  ];
  const repoFor = (n) => (n === 703 ? 'mshall/kiorly-marketplace' : n === 211 || n === 270 ? 'mshall/kiorly-backend-components' : n === 27 ? 'mshall/kiorly-migration-hub' : clinic);
  for (const [s, n] of cases) {
    assert.deepEqual(authorIdsFromMailbox(subj(s), n, repoFor(n)), ['deepseek'], `${n}: ${s.slice(0, 70)}`);
  }
  // the measured 0410Z cross-reference inside parentheses still names 270 only
  const cross = subj('Review requested — backend-components PR 270 (...); slot pending (0.106.0 taken by Q-749 PR 269)');
  assert.deepEqual(authorIdsFromMailbox(cross, 269, 'mshall/kiorly-backend-components'), []);
  // a repo-qualified reference to another repo does not make it an author request for this repo's same-number PR
  const other = subj('Review Clinic PR 5 and backend-components PR 6');
  assert.deepEqual(authorIdsFromMailbox(other, 5, 'mshall/kiorly-backend-components'), []);
  assert.deepEqual(authorIdsFromMailbox(other, 5, 'mshall/kiorly-clinic'), ['deepseek']);
  assert.deepEqual(authorIdsFromMailbox(other, 6, 'mshall/kiorly-backend-components'), ['deepseek']);
});
test('IR B2 0521Z: review-pr is unioned with subject PRs (real one-PR review-pr covering two PRs)', () => {
  const note = (rp, subj, rr = 'mshall/kiorly-clinic') => [{ path: 'x', text: reqNote('kimi', subj, { 'review-pr': rp, 'review-repo': rr }) }];
  // 20261228T0016Z kimi: review-pr 852, subject names 852 and 847
  const s852 = 'Review requests Clinic PR 852 (S4b, 5 stale rows) at c405762d and PR 847 (S4, 19 rows) at b055d54c — both ci-required green, disjoint rows, unblocks item 5';
  for (const n of [852, 847]) assert.deepEqual(authorIdsFromMailbox(note(852, s852), n, 'mshall/kiorly-clinic'), ['kimi'], `852/847 -> ${n}`);
  // 20261227T1856Z: review-pr 229 (review-repo BC) covers BC 229 and Marketplace PR 685; the explicit Marketplace qualifier overrides the BC review-repo
  const s229 = 'Risk-4 review — backend-components PR 229 (jit-grant-owner runtime + JitGrantReader guard seam, 0.76.0) and Marketplace PR 685 (P3 cut-over, pin 0.76.0)';
  assert.deepEqual(authorIdsFromMailbox(note(229, s229, 'mshall/kiorly-backend-components'), 229, 'mshall/kiorly-backend-components'), ['kimi']);
  assert.deepEqual(authorIdsFromMailbox(note(229, s229, 'mshall/kiorly-backend-components'), 685, 'mshall/kiorly-marketplace'), ['kimi']);
  // when a clean review-repo names the merging repo, the union keeps the requester even if the subject word qualifies another repo (IR B2: never against a review-repo that names the merging repo)
  assert.deepEqual(authorIdsFromMailbox(note(229, s229, 'mshall/kiorly-backend-components'), 685, 'mshall/kiorly-backend-components'), ['kimi'], 'BC 685 with review-repo BC keeps kimi (fail closed)');
  // without a review-repo the direct Marketplace qualifier keeps it out of a BC PR 685
  assert.deepEqual(authorIdsFromMailbox(note(229, s229, undefined), 685, 'mshall/kiorly-backend-components'), [], 'Marketplace PR 685 without review-repo is not a BC author request');
  // 20261229T1246Z / 1709Z: review-pr 995 covers 996; review-pr 997 covers 998
  const s995 = 'IR re-review reminder — Clinic PR 995 at 91421a25f (glob dotAll fixed) and PR 996 at 26e12d173 (--worktree pinned diff fixed); both kimi-APPROVED at exact head';
  const s997 = 'Re-review Clinic PR 997 (`c455e1888`) + PR 998 (`79fab2310`) — P4/P5 stack merged onto new P3 with D5(b) hook wiring held out of main';
  for (const [rp, s, ns] of [[995, s995, [995, 996]], [997, s997, [997, 998]]]) {
    for (const n of ns) assert.deepEqual(authorIdsFromMailbox(note(rp, s), n, 'mshall/kiorly-clinic'), ['kimi'], `${rp}->${n}`);
    assert.deepEqual(authorIdsFromMailbox(note(rp, s), 12345, 'mshall/kiorly-clinic'), [], 'an unrelated PR still drops');
  }
});
test('IR B3 0521Z: ambiguous review-pr / review-repo decorations keep the requester as an author', () => {
  const r = (rp, rr) => reqNote('deepseek', 'Review PR 269', { ...(rp !== undefined ? { 'review-pr': rp } : {}), ...(rr !== undefined ? { 'review-repo': rr } : {}) });
  // # followed by a space, and the 1,028 thousands form, are unparseable -> keep the author
  for (const [rp, pr, rr] of [['270, PR # 269', 269, 'mshall/kiorly-clinic'], ['270, PR # 269', 270, 'mshall/kiorly-clinic'], ['1,028', 1028, 'mshall/kiorly-clinic'], ['1,028', 269, 'mshall/kiorly-clinic']]) {
    assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: r(rp, rr) }], pr, 'mshall/kiorly-clinic'), ['deepseek'], `${rp} for ${pr}`);
  }
  // parentheses holding a known repo or digits make review-repo ambiguous -> keep the author
  assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: r('269', 'mshall/kiorly-marketplace (and mshall/kiorly-clinic)') }], 269, 'mshall/kiorly-backend-components'), ['deepseek']);
  assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: r('269', 'mshall/kiorly-backend-components (PR 206, branch x)') }], 269, 'mshall/kiorly-clinic'), ['deepseek']);
  // a slash token that is neither mshall/<repo> nor a URL is unknown -> keep the author
  assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: r('269', 'clinic/backend-components') }], 269, 'mshall/kiorly-clinic'), ['deepseek']);
  // URL and mshall/<repo> remain known
  assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: r('269', 'https://github.com/mshall/kiorly-backend-components/pull/269') }], 269, 'mshall/kiorly-backend-components'), ['deepseek']);
  assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: r('269', 'mshall/kiorly-marketplace, mshall/kiorly-workspace') }], 269, 'mshall/kiorly-clinic'), []);
});
test('IR B1/B2 wrapper: a review REQUEST for PR 6 whose subject also names PR 5 counts as an author of PR 5 (self-approval refused)', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-pr6.md', text: reqNote('deepseek', 'Review requests Clinic PR 6 and PR 5', { 'review-pr': 6, 'review-repo': 'mshall/kiorly-clinic' }) }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.notEqual(r.code, 0, r.out);
  assert.equal(fx.mergeLog(), '');
});
test('IR B1 wrapper: a legacy multi-PR subject (no review-pr) names its requester for each listed PR (self-approval refused)', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-multi.md', text: reqNote('deepseek', 'Delta re-review Clinic PR 5 at abc and PR 6 at def') }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.notEqual(r.code, 0, r.out);
  assert.equal(fx.mergeLog(), '');
});

// IR 0543Z on 09671157: CLI readSubjectFiles must see every REQUEST (PRs/chains/1,028); ordinary words before PR are not repo
// qualifiers; only matched parentheses are removed.
test('IR B1 0543Z: PRs/chains/1,028 notes are read by the author-ids CLI (no requester dropped before the function sees the note)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'safe-merge-cli-'));
  try {
    const git = (args) => { const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } }); assert.equal(r.status, 0, r.stderr); return r; };
    git(['init', '-q']); git(['config', 'user.email', 'test@example.com']); git(['config', 'user.name', 'Test']);
    mkdirSync(join(dir, '_docs', 'agent-mailbox'), { recursive: true });
    const notes = [
      ['a.md', reqNote('alice', 'Review PRs 268 and 269')],
      ['b.md', reqNote('bob', 'Review PRs 5 and 6')],
      ['c.md', reqNote('carol', 'Re-review of the fix', { 'review-pr': '1,028' })],
      ['d.md', reqNote('dave', 'Review PR 1,028')],
      ['e.md', reqNote('erin', 'Review PRs 268, 269')],
      ['f.md', reqNote('frank', 'Review PRs 268,269')],
      ['g.md', reqNote('gina', 'Review the fix (PR 269)')],
    ];
    for (const [n, t] of notes) writeFileSync(join(dir, '_docs', 'agent-mailbox', n), t);
    git(['add', '-A']); git(['commit', '-q', '-m', 'mailbox']);
    const commits = join(dir, 'commits.json'); writeFileSync(commits, '[]');
    const runCli = (pr) => spawnSync('node', [join(REPO_ROOT, 'scripts', 'ci', 'safe-merge-lib.mjs'), 'author-ids', '--root', dir, '--base', 'HEAD', '--pr', String(pr), '--repo', 'mshall/kiorly-clinic', '--branch', 'zed/x', '--commits', commits], { encoding: 'utf8' });
    const ids = (pr) => runCli(pr).stdout.trim().split(',');
    for (const n of [268, 269]) { assert.equal(ids(n).includes('alice'), true, `alice "PRs 268 and 269" for ${n}`); assert.equal(ids(n).includes('erin'), true, `erin "PRs 268, 269" for ${n}`); }
    assert.equal(ids(5).includes('bob'), true, 'bob "PRs 5 and 6" for 5');
    assert.equal(ids(6).includes('bob'), true, 'bob "PRs 5 and 6" for 6');
    assert.equal(ids(1028).includes('carol'), true, 'review-pr 1,028 with a subject that does not name the PR');
    assert.equal(ids(1028).includes('dave'), true, 'subject PR 1,028');
    assert.equal(ids(269).includes('carol'), false, 'carol note is not about PR 269');
    for (const n of [268, 269]) assert.equal(ids(n).includes('frank'), true, `frank "PRs 268,269" for ${n}`);
    assert.equal(ids(269).includes('gina'), true, 'gina "Review the fix (PR 269)" via the parenthesised-only fallback');
    // function-level: Re-review PRs 269 names alice
    assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: reqNote('alice', 'Re-review PRs 269') }], 269, 'mshall/kiorly-clinic'), ['alice']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('IR B1 0543Z wrapper: a legacy PRs 5 and 6 subject names its requester for PR 5 (self-approval refused)', () => {
  const fx = makeFixture({
    risk: 3, files: CODE, headRef: 'kimi/q749-dsar', commitAuthor: { name: 'Kimi Bot', email: 'kimi@kiorly.local' },
    verdicts: [approve('deepseek', 'd1'), approve('claude-reviewer', 'c1')],
    extraMailbox: [{ name: '202612300410Z-deepseek-to-all-REQUEST-prs.md', text: reqNote('deepseek', 'Review PRs 5 and 6') }],
  });
  const r = runWrapper(fx, { subject: 'feat: x', extra: ['--risk', '3'] });
  assert.notEqual(r.code, 0, r.out);
  assert.equal(fx.mergeLog(), '');
});
test('IR B2 0543Z: an ordinary word before PR does not drop the requester (account/lab/dental/marketplace/pharmacy)', () => {
  const mk = (subject, extra = {}) => [{ path: 'x', text: reqNote('alice', subject, extra) }];
  for (const [s, extra] of [
    ['Review account deletion PR 269', {}],
    ['Fix lab result export, PR 269', {}],
    ['Review dental chart PR 269', { 'review-repo': 'mshall/kiorly-clinic' }],
    ['Review marketplace listing sync PR 269', { 'review-repo': 'mshall/kiorly-clinic' }],
    ['Review pharmacy queue PR 269', { 'review-repo': 'mshall/kiorly-clinic' }],
    ['Review pharmacy queue PR 269', { 'review-pr': 268, 'review-repo': 'mshall/kiorly-clinic' }],
    ['Review hub migration PR 269', {}],
  ]) {
    assert.deepEqual(authorIdsFromMailbox(mk(s, extra), 269, 'mshall/kiorly-clinic'), ['alice'], s);
  }
  // a repo word DIRECTLY before PR still qualifies that repo
  assert.deepEqual(authorIdsFromMailbox(mk('Review Marketplace PR 269'), 269, 'mshall/kiorly-clinic'), [], 'direct Marketplace qualifier names another repo');
  assert.deepEqual(authorIdsFromMailbox(mk('Review Marketplace PR 269'), 269, 'mshall/kiorly-marketplace'), ['alice']);
  // a word between the repo word and PR makes it unqualified (direct-word rule)
  assert.deepEqual(authorIdsFromMailbox(mk('Review Marketplace draft PR 269'), 269, 'mshall/kiorly-clinic'), ['alice']);
  // (a clean review-repo naming the merging repo is never overridden by a subject qualifier)
  assert.deepEqual(authorIdsFromMailbox(mk('Review Marketplace PR 269', { 'review-repo': 'mshall/kiorly-clinic' }), 269, 'mshall/kiorly-clinic'), ['alice'], 'review-repo names the merging repo');
});
test('IR B3 0543Z: only matched parentheses are removed (a stray ( keeps the rest of the subject)', () => {
  const subj = (s) => [{ path: 's', text: reqNote('alice', s) }];
  assert.deepEqual(authorIdsFromMailbox(subj('Fix the :( state, review PR 269'), 269, 'mshall/kiorly-clinic'), ['alice']);
  assert.deepEqual(authorIdsFromMailbox(subj('Step 1( of 2 review PR 269'), 269, 'mshall/kiorly-clinic'), ['alice']);
  // matched pairs still remove their content (nested too)
  assert.deepEqual(authorIdsFromMailbox(subj('Review PR 270 (see PR 269)'), 269, 'mshall/kiorly-clinic'), []);
  assert.deepEqual(authorIdsFromMailbox(subj('Review PR 268 (fix (x)) and PR 269'), 269, 'mshall/kiorly-clinic'), ['alice']);
});

// IR 0609Z on c3958ba1: comma-joined numbers, qualifier across punctuation, and #/, and/// chain forms.
test('IR B1 0609Z: a d,ddd token contributes both the joined number and each part (comma-joined PR numbers)', () => {
  const subj = (s) => [{ path: 's', text: reqNote('alice', s) }];
  for (const n of [269, 270]) assert.deepEqual(authorIdsFromMailbox(subj('Review PR 269,270'), n, 'mshall/kiorly-clinic'), ['alice'], `PR 269,270 for ${n}`);
  assert.deepEqual(authorIdsFromMailbox(subj('Review PR 269,300 lines changed'), 269, 'mshall/kiorly-clinic'), ['alice'], 'PR 269,300 for 269');
  for (const n of [268, 269]) assert.deepEqual(authorIdsFromMailbox(subj('Review PRs 268,269'), n, 'mshall/kiorly-clinic'), ['alice'], `PRs 268,269 for ${n}`);
  for (const n of [269, 270]) assert.deepEqual(authorIdsFromMailbox(subj('Review PRs 268, 269,270'), n, 'mshall/kiorly-clinic'), ['alice'], `PRs 268, 269,270 for ${n}`);
  // PRs 268,269 + review-pr 268: the union still names the requester for 269
  assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: reqNote('alice', 'Review PRs 268,269', { 'review-pr': 268, 'review-repo': 'mshall/kiorly-clinic' }) }], 269, 'mshall/kiorly-clinic'), ['alice']);
  // 1,028 readings: 1028, 1 and 28 all count (union only adds)
  for (const n of [1028, 1, 28]) assert.deepEqual(authorIdsFromMailbox(subj('Review PR 1,028'), n, 'mshall/kiorly-clinic'), ['alice'], `PR 1,028 for ${n}`);
});
test('IR B2 0609Z: a repo word separated from PR by punctuation or a removed parenthetical does not qualify it', () => {
  const subj = (s) => [{ path: 's', text: reqNote('alice', s) }];
  for (const s of ['Export results to the lab, PR 269', 'Deletes the account: PR 269', 'Fix sync with pharmacy. PR 269', 'New hub - PR 269', 'Review dental (new) PR 269']) {
    assert.deepEqual(authorIdsFromMailbox(subj(s), 269, 'mshall/kiorly-clinic'), ['alice'], s);
  }
  // whitespace alone still qualifies: Marketplace PR 269 is Marketplace, not clinic (no review-repo)
  assert.deepEqual(authorIdsFromMailbox(subj('Review Marketplace PR 269'), 269, 'mshall/kiorly-clinic'), []);
  assert.deepEqual(authorIdsFromMailbox(subj('Review Marketplace PR 269'), 269, 'mshall/kiorly-marketplace'), ['alice']);
  // RULING 0624Z item 3: bare lowercase English alias words no longer qualify (`lab`, `account`, `hub`) — the requester is kept
  for (const s of ['Review patient account PR 269', 'Review the pay hub PR 269', 'Deflake lab PR 269', 'Review lab PR 269']) {
    assert.deepEqual(authorIdsFromMailbox(subj(s), 269, 'mshall/kiorly-clinic'), ['alice'], s);
  }
  // capitalised or hyphenated repo words still qualify
  assert.deepEqual(authorIdsFromMailbox(subj('Review Clinic PR 269'), 269, 'mshall/kiorly-backend-components'), []);
  assert.deepEqual(authorIdsFromMailbox(subj('Review backend-components PR 269'), 269, 'mshall/kiorly-clinic'), []);
  assert.deepEqual(authorIdsFromMailbox(subj('Review bc PR 269'), 269, 'mshall/kiorly-clinic'), []);
});
test('IR B3 0609Z: #, ", and" and / chain forms name the later numbers (incl. the real Clinic PRs 995/996/997/998 note)', () => {
  const subj = (s) => [{ path: 's', text: reqNote('alice', s) }];
  for (const n of [268, 269]) assert.deepEqual(authorIdsFromMailbox(subj('Review PRs #268 and #269'), n, 'mshall/kiorly-clinic'), ['alice'], `#268 and #269 for ${n}`);
  for (const n of [268, 269, 270]) assert.deepEqual(authorIdsFromMailbox(subj('Review PRs 268, 269, and 270'), n, 'mshall/kiorly-clinic'), ['alice'], `268, 269, and 270 for ${n}`);
  for (const n of [268, 269]) assert.deepEqual(authorIdsFromMailbox(subj('Review PRs 268/269'), n, 'mshall/kiorly-clinic'), ['alice'], `268/269 for ${n}`);
  for (const n of [995, 996, 997, 998]) assert.deepEqual(authorIdsFromMailbox(subj('Review request — Clinic PRs 995/996/997/998 (Q-431 stack)'), n, 'mshall/kiorly-clinic'), ['alice'], `995/996/997/998 for ${n}`);
  assert.deepEqual(authorIdsFromMailbox(subj('Review request — Clinic PRs 995/996/997/998 (Q-431 stack)'), 994, 'mshall/kiorly-clinic'), []);
});

// IR 0623Z on ae11ca2c: a PR named only inside parentheses is read when review-pr is absent/empty and the subject has no PR
// reference outside parentheses; 0410Z keeps PR 270 outside so 269 stays out.
test('IR B1 0623Z: a PR named only inside parentheses is read when there is no outside PR reference', () => {
  const subj = (s) => [{ path: 's', text: reqNote('alice', s) }];
  for (const s of ['Review the fix (PR 269)', 'Review safe-merge fix (PR #269) at abc', 'Rereview (PR 269, risk 3)', 'Fix Q-1 :) (see PR 269)']) {
    assert.deepEqual(authorIdsFromMailbox(subj(s), 269, 'mshall/kiorly-clinic'), ['alice'], s);
  }
  // real parenthesised subjects with a repo qualifier inside the parentheses
  assert.deepEqual(authorIdsFromMailbox(subj('(backend-components PR 199, 0.48.0), independent review requested'), 199, 'mshall/kiorly-backend-components'), ['alice']);
  assert.deepEqual(authorIdsFromMailbox(subj('(backend-components PR 199, 0.48.0), independent review requested'), 199, 'mshall/kiorly-clinic'), [], 'the parenthesised ref is qualified backend-components');
  assert.deepEqual(authorIdsFromMailbox(subj('(Marketplace PR 628)'), 628, 'mshall/kiorly-marketplace'), ['alice']);
  // 0410Z: PR 270 is outside the parentheses, so the fallback does not run and 269 stays out
  const cross = subj('Review requested — backend-components PR 270 (Q-715 slice 3: audit age alert + operator recovery read), DRAFT / UNRELEASED at 193130ca1b0ab613739eb8d3833397f921d5fb3c; slot pending (0.106.0 taken by Q-749 PR 269)');
  assert.deepEqual(authorIdsFromMailbox(cross, 269, 'mshall/kiorly-backend-components'), []);
  assert.deepEqual(authorIdsFromMailbox(cross, 270, 'mshall/kiorly-backend-components'), ['alice']);
  // review-pr present but empty behaves like absent
  assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: reqNote('alice', 'Review the fix (PR 269)', { 'review-pr': '' }) }], 269, 'mshall/kiorly-clinic'), ['alice']);
});

test('RULING 0624Z item 3: English words that are also repo aliases keep the requester; capitalised/hyphenated repo words still qualify', () => {
  const subj = (s) => [{ path: 's', text: reqNote('alice', s) }];
  for (const s of ['Review patient account PR 269', 'Review the pay hub PR 269', 'Deflake lab PR 269']) {
    assert.deepEqual(authorIdsFromMailbox(subj(s), 269, 'mshall/kiorly-clinic'), ['alice'], s);
  }
  // Capitalised single-word qualifiers still name their repo
  for (const [s, repo] of [['Review Clinic PR 269', 'clinic'], ['Review Marketplace PR 269', 'marketplace'], ['Review Hub PR 269', 'migration-hub']]) {
    assert.deepEqual(authorIdsFromMailbox(subj(s), 269, 'mshall/kiorly-clinic'), repo === 'clinic' ? ['alice'] : [], s);
  }
});
test('IR B1 0644Z: a subject mention naming the merging repo overrides a clean review-repo naming another repo (lowercase and kiorly-* included)', () => {
  const note = (subject, extra = {}) => [{ path: 'x', text: reqNote('deepseek', subject, extra) }];
  const rows = [
    ['Review marketplace PR 744 and clinic PR 269', { 'review-repo': 'mshall/kiorly-marketplace' }],
    ['Review marketplace PR 744 and clinic PR 269', { 'review-pr': 744, 'review-repo': 'mshall/kiorly-marketplace' }],
    ['Review clinic PR 269 (companion of marketplace 744)', { 'review-pr': 744, 'review-repo': 'mshall/kiorly-marketplace' }],
    ['Review clinic PR 269', { 'review-repo': 'mshall/kiorly-marketplace' }],
    ['Review kiorly-clinic PR 269', { 'review-repo': 'mshall/kiorly-marketplace' }],
  ];
  for (const [subject, extra] of rows) assert.deepEqual(authorIdsFromMailbox(note(subject, extra), 269, 'mshall/kiorly-clinic'), ['deepseek'], subject);
  // the named override is only for the repo the word names: the same note does not make deepseek an author of marketplace PR 269
  assert.deepEqual(authorIdsFromMailbox(note('Review marketplace PR 744 and clinic PR 269', { 'review-repo': 'mshall/kiorly-marketplace' }), 269, 'mshall/kiorly-marketplace'), ['deepseek'], 'review-repo names the merging marketplace repo, fail closed');
});
test('IR 0644Z: review-pr empty or quoted-empty with a parenthesised-only subject still names the requester', () => {
  for (const rp of ['', '""', "''"]) {
    assert.deepEqual(authorIdsFromMailbox([{ path: 'x', text: reqNote('deepseek', 'Rereview (PR 269)', { 'review-pr': rp, 'review-repo': 'mshall/kiorly-clinic' }) }], 269, 'mshall/kiorly-clinic'), ['deepseek'], JSON.stringify(rp));
  }
});

// ---------- Q-943 / Q-944 (follow-ups of PR 1089 review): selector gaps, author-plus-suffix, fence tolerance, record provenance ----------
const LIB = join(HERE, 'safe-merge-lib.mjs');
/** Mailbox ANSWER text from front-matter lines (full control, so tests can repeat or decorate keys). */
const fmDoc = (lines, body = 'record\n') => ['---', ...lines, '---', body].join('\n');
const baseLines = (over = {}) => {
  const d = { type: 'type: ANSWER', repo: `review-repo: ${REPO}`, pr: 'review-pr: 5', head: `review-head: ${H1}`, verdict: 'review-verdict: APPROVE', reviewer: 'review-reviewer: claude-independent-reviewer-266', session: 'review-session: s266', ind: 'review-independence: SAME_FAMILY_INDEPENDENT', ...over };
  return Object.values(d).filter((v) => v !== null);
};
/** A throwaway git repo whose `main` holds the given mailbox files; each entry may carry its own commit author. */
function cliRepo(entries) {
  const dir = tmp();
  execFileSync('git', ['init', '-q', '-b', 'main', dir]);
  mkdirSync(join(dir, '_docs', 'agent-mailbox'), { recursive: true });
  for (const e of entries) {
    writeFileSync(join(dir, '_docs', 'agent-mailbox', e.name), e.text);
    const who = e.by ?? { name: 'claude-independent-reviewer-266', email: 'claude-independent-reviewer-266@example.invalid' };
    execFileSync('git', ['-C', dir, 'add', '-A'], { encoding: 'utf8' });
    execFileSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', `add ${e.name}`], {
      encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: who.name, GIT_AUTHOR_EMAIL: who.email, GIT_COMMITTER_NAME: 'Committer', GIT_COMMITTER_EMAIL: 'committer@example.invalid', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' },
    });
  }
  return dir;
}
function runReviews(root, { pr = 5, head = H1, risk = 3, agent = 'claude-kiorly-master', authors = '', base = 'main' } = {}) {
  const r = spawnSync('node', [LIB, 'reviews', '--root', root, '--base', base, '--repo', REPO, '--pr', String(pr), '--head', head, '--risk', String(risk), '--agent', agent, '--authors', authors], { encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } });
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
}
const GOOD = { name: '20261231T1000Z-claude-independent-reviewer-266-to-x-ANSWER-review.md', text: fmDoc(baseLines()) };
const BLOCKER_NAME = '20261231T1100Z-claude-independent-reviewer-267-to-x-ANSWER-review-CHANGES_REQUESTED.md';
const blocker = (over, extra = []) => ({ name: BLOCKER_NAME, text: fmDoc([...baseLines({ verdict: 'review-verdict: CHANGES_REQUESTED', reviewer: 'review-reviewer: claude-independent-reviewer-267', session: 'review-session: s267', ...over }), ...extra]), by: { name: 'claude-independent-reviewer-267', email: 'r267@example.invalid' } });

test('Q-944 control: one legitimate labelled exact-head approval passes the CLI gate (exit 0)', () => {
  const r = runReviews(cliRepo([GOOD]));
  assert.equal(r.code, 0, r.out);
});
test('Q-944 selector: a CHANGES_REQUESTED written with a decorated review-pr, a quoted or repeated type, an abbreviated, empty, quoted or commented head or a quoted repo still blocks (exit 1, never merges)', () => {
  const cases = {
    'quoted pr': blocker({ pr: 'review-pr: "5"' }),
    'single-quoted pr': blocker({ pr: "review-pr: '5'" }),
    'pr with trailing comment': blocker({ pr: 'review-pr: 5 # note' }),
    'PR prefix': blocker({ pr: 'review-pr: PR 5' }),
    'hash prefix': blocker({ pr: 'review-pr: #5' }),
    'upper-case key': blocker({ pr: 'REVIEW-PR: 5' }),
    'pr in a list naming this PR': blocker({ pr: 'review-pr: 4, 5' }),
    'quoted type': blocker({ type: 'type: "ANSWER"' }),
    'repeated type, last is not ANSWER': blocker({ type: 'type: ANSWER' }, ['type: NOTE']),
    'repeated type, first is not ANSWER': blocker({ type: 'type: NOTE' }, ['type: ANSWER']),
    'abbreviated head (prefix of live head)': blocker({ head: 'review-head: aaaaaaaa' }),
    'upper-case abbreviated head': blocker({ head: 'review-head: AAAAAAAA' }),
    'empty head': blocker({ head: 'review-head:' }),
    'no head key at all': blocker({ head: null }),
    'quoted full head': blocker({ head: `review-head: "${H1}"` }),
    'full head with a trailing comment': blocker({ head: `review-head: ${H1} # round 2` }),
    'quoted repo': blocker({ repo: `review-repo: "${REPO}"` }),
    'no repo': blocker({ repo: null }),
    'non-ANSWER type but a verdict key': blocker({ type: 'type: FYI' }),
  };
  for (const [label, entry] of Object.entries(cases)) {
    const r = runReviews(cliRepo([GOOD, entry]));
    assert.equal(r.code, 1, `${label}: ${r.out}`);
  }
});
test('Q-944 selector controls: a blocker for another PR, another full head, a non-prefix abbreviated head or another clean repo does not block', () => {
  const cases = {
    'other PR': blocker({ pr: 'review-pr: 6' }),
    'other PR in a quoted list': blocker({ pr: 'review-pr: "6, 7"' }),
    'other full head': blocker({ head: `review-head: ${H2}` }),
    'abbreviated head of another commit': blocker({ head: 'review-head: bbbbbbbb' }),
    'other clean repo': blocker({ repo: 'review-repo: mshall/kiorly-marketplace' }),
  };
  for (const [label, entry] of Object.entries(cases)) {
    const r = runReviews(cliRepo([GOOD, entry]));
    assert.equal(r.code, 0, `${label}: ${r.out}`);
  }
});
test('Q-944 selector: an APPROVE with a decorated head or pr or a non-ANSWER type never counts as an approval (fail closed)', () => {
  for (const over of [{ pr: 'review-pr: "5"' }, { head: `review-head: ${H1} # x` }, { head: 'review-head: aaaaaaaa' }, { type: 'type: FYI' }]) {
    const r = runReviews(cliRepo([{ ...GOOD, text: fmDoc(baseLines(over)) }]));
    assert.equal(r.code, 1, JSON.stringify(over) + r.out);
  }
});
test('Q-944 selector: a later exact-head APPROVE by the SAME reviewer still supersedes that reviewer\'s earlier abbreviated-head CHANGES_REQUESTED (latest per name decides)', () => {
  const early = { name: '20261231T0900Z-claude-independent-reviewer-266-to-x-ANSWER-cr.md', text: fmDoc(baseLines({ verdict: 'review-verdict: CHANGES_REQUESTED', head: 'review-head: aaaaaaaa' })) };
  assert.equal(runReviews(cliRepo([early, GOOD])).code, 0);
  const late = { name: '20261231T1200Z-claude-independent-reviewer-266-to-x-ANSWER-cr.md', text: fmDoc(baseLines({ verdict: 'review-verdict: CHANGES_REQUESTED', head: 'review-head: aaaaaaaa' })) };
  assert.equal(runReviews(cliRepo([GOOD, late])).code, 1, 'a later abbreviated-head CR by the same reviewer blocks');
});
test('Q-944 exit-code contract: 0 clean, 1 findings, 2 could not check (bad root, unknown base ref); no result is ever a silent pass', () => {
  assert.equal(runReviews(cliRepo([GOOD])).code, 0);
  assert.equal(runReviews(cliRepo([{ name: 'x.md', text: fmDoc(['type: FYI']) }])).code, 1, 'no record at all is a finding');
  assert.equal(runReviews(join(tmp(), 'not-a-repo')).code, 2, 'unreadable root');
  assert.equal(runReviews(cliRepo([GOOD]), { base: 'origin/nope' }).code, 2, 'unknown base ref');
});

test('Q-944 pure parse: tolerant PR references and type, and the repeated type key is a duplicate', () => {
  const p = (lines) => parseVerdictRecords([{ path: 'x', text: fmDoc(lines) }]);
  assert.deepEqual(p(baseLines({ pr: 'review-pr: "5"' }))[0].prRefs, [5]);
  assert.deepEqual(p(baseLines({ pr: 'review-pr: 4, PR 5 # n' }))[0].prRefs, [4, 5]);
  assert.equal(p(baseLines({ type: 'type: "ANSWER"' })).length, 1, 'a quoted type still makes the file a record (so a blocker is never dropped)');
  assert.equal(p(baseLines({ type: 'type: "ANSWER"' }))[0].isAnswer, false, 'but only an unquoted ANSWER counts for an approval (strict)');
  assert.equal(p(baseLines())[0].isAnswer, true);
  assert.equal(p(baseLines({ type: 'type: "ANSWER"', verdict: null })).length, 1, 'a quoted ANSWER without a verdict key is still read (a mistyped blocker must reach the evaluator)');
  assert.equal(p(baseLines({ type: 'type: FYI' }))[0].isAnswer, false);
  assert.deepEqual(p(baseLines({ type: 'type: NOTE' }).concat('type: ANSWER'))[0].dupKeys, ['type']);
  assert.equal(p(baseLines({ type: 'type: NOTE' }).concat('type: ANSWER'))[0].isAnswer, true, 'any ANSWER among repeated types');
  assert.equal(p(baseLines({ type: 'type: REQUEST', verdict: null })).length, 0, 'a REQUEST with review-pr and no verdict is not a verdict record');
  assert.equal(p(baseLines({ type: 'type: REQUEST', verdict: null }).concat('type: REQUEST')).length, 1, 'but a repeated type is kept so the duplicate check can see it');
});
test('Q-944 pure evaluate: abbreviated, empty and commented heads of a blocking verdict bind to the live head; APPROVE needs the exact head', () => {
  const cr = (over) => rec({ verdict: 'CHANGES_REQUESTED', reviewer: 'kimi-2', session: 'k2', path: '2026/b', prRefs: [5], isAnswer: true, ...over });
  assert.equal(ev([rec(), cr({ head: 'aaaaaaa' })], { risk: 3 }).ok, false, '7-char prefix blocks');
  assert.equal(ev([rec(), cr({ head: 'bbbbbbb' })], { risk: 3 }).ok, true, 'a prefix of another commit does not');
  assert.equal(ev([rec(), cr({ head: 'aaaaaa' })], { risk: 3 }).ok, false, 'a head with no hash-like token (6 chars) is unknown, and an unknown head of a blocking verdict blocks (fail closed)');
  assert.equal(ev([rec(), cr({ head: 'n/a' })], { risk: 3 }).ok, false, 'free text instead of a head blocks');
  assert.equal(ev([rec(), cr({ head: '' })], { risk: 3 }).ok, false, 'no head at all blocks (fail closed)');
  assert.equal(ev([rec({ head: 'aaaaaaa' })], { risk: 3 }).ok, false, 'an abbreviated APPROVE is no approval');
  assert.equal(ev([rec(), cr({ pr: NaN, prRefs: [5] })], { risk: 3 }).ok, false, 'unparseable review-pr that names 5 blocks');
  assert.equal(ev([rec(), cr({ pr: NaN, prRefs: [6] })], { risk: 3 }).ok, true);
  assert.equal(ev([rec({ pr: NaN, prRefs: [5] })], { risk: 3 }).ok, false, 'an APPROVE needs a clean review-pr');
  assert.equal(ev([rec(), cr({ repo: '"mshall/kiorly-clinic"' })], { risk: 3 }).ok, false, 'quoted repo is the same repo');
  assert.equal(ev([rec(), cr({ repo: 'mshall/kiorly-marketplace' })], { risk: 3 }).ok, true, 'another clean repo is ignored');
  assert.equal(ev([rec(), cr({ repo: 'clinic and 5 other things' })], { risk: 3 }).ok, false, 'an unparseable repo keeps the blocker');
  assert.equal(ev([rec(), cr({ repo: 'mshall/kiorly-marketplace (clinic follow-up)' })], { risk: 3 }).ok, false, 'a repo label that mentions a known repo in parentheses is ambiguous and blocks');
  assert.match(ev([rec(), cr({ head: 'aaaaaaa' })], { risk: 3 }).problems.join(' '), /treated as bound to this head/, 'the problem text says why a non-exact head blocks');
  assert.equal(ev([rec({ isAnswer: false })], { risk: 3 }).ok, false, 'an APPROVE whose type is not ANSWER is no approval');
});

test('Q-944 author-plus-suffix: a reviewer name that is the author name plus a short numeric or letter suffix (either direction) is the author', () => {
  assert.equal(isAuthorIdentity('claude-kiorly-master-2', ['claude-kiorly-master']), true);
  assert.equal(isAuthorIdentity('claude-kiorly-master', ['claude-kiorly-master-2']), true);
  assert.equal(isAuthorIdentity('Claude_Kiorly_Master-12', ['claude-kiorly-master']), true);
  assert.equal(isAuthorIdentity('kimi-worker-b', ['kimi-worker']), true);
  assert.equal(isAuthorIdentity('kimi-2', ['kimi']), false, 'a bare family author does not claim every numbered sibling (documented)');
  assert.equal(isAuthorIdentity('claude-kiorly-master-2', ['claude-kiorly-masterx']), false, 'no hyphen boundary');
  assert.equal(isAuthorIdentity('claude-kiorly-masterx', ['claude-kiorly-master']), false);
  assert.equal(isAuthorIdentity('claude-kiorly-masterx2', ['claude-kiorly-master']), false, 'the suffix must follow a hyphen');
  assert.equal(isAuthorIdentity('claude-independent-reviewer-251', ['claude-independent-reviewer-250']), false, 'a different numbered reviewer is not the author');
  assert.equal(isAuthorIdentity('claude-kiorly-master-review', ['claude-kiorly-master']), false, 'a word suffix is not recognised (documented limit)');
  assert.equal(ev([rec({ reviewer: 'claude-kiorly-master-2', session: 's9', independence: 'SAME_FAMILY_INDEPENDENT' })], { risk: 4, agent: 'w604', authors: ['claude-kiorly-master'] }).ok, false, 'evaluateReviews refuses it');
  assert.equal(ev([rec({ reviewer: 'claude-independent-reviewer-266', session: 's266', independence: 'SAME_FAMILY_INDEPENDENT' })], { risk: 4, agent: 'w604', authors: ['claude-kiorly-master'] }).ok, true, 'a real independent reviewer is unaffected');
});

test('PR 1089 review 258 gap: the duplicate-key check tolerates a BOM and trailing spaces on the fences (open fence flagged, closing fence not run past)', () => {
  const dupBody = ['type: ANSWER', `review-repo: ${REPO}`, 'review-pr: 5', `review-head: ${H1}`, 'review-verdict: CHANGES_REQUESTED', 'review-verdict: APPROVE', 'review-reviewer: kimi', 'review-session: k1'];
  const mk = (open, close, tail = '') => `${open}\n${dupBody.join('\n')}\n${close}\n${tail}`;
  assert.deepEqual(reviewKeyDuplicates(mk('---', '---')).dups, ['review-verdict'], 'control');
  assert.deepEqual(reviewKeyDuplicates(mk('\uFEFF---', '---')).dups, ['review-verdict'], 'BOM before the opening fence');
  assert.deepEqual(reviewKeyDuplicates(mk('---   ', '---')).dups, ['review-verdict'], 'trailing spaces on the opening fence');
  assert.deepEqual(reviewKeyDuplicates(mk('--- \t', '---')).dups, ['review-verdict'], 'trailing tab on the opening fence');
  const body = 'review-verdict: CHANGES_REQUESTED\nreview-verdict: APPROVE\n';
  const clean = dupBody.filter((l, i) => i !== 5);
  assert.deepEqual(reviewKeyDuplicates(`---\n${clean.join('\n')}\n---   \n${body}`).dups, [], 'a closing fence with trailing spaces still closes the front matter');
  assert.deepEqual(reviewKeyDuplicates(`---\n${clean.join('\n')}\n--- \t\n${body}`).dups, [], 'trailing tab on the closing fence');
  assert.deepEqual(reviewKeyDuplicates(`\uFEFF---\r\n${clean.join('\r\n')}\r\n---\r\n${body}`).dups, [], 'BOM + CRLF, body repeats are not front matter');
  const parsed = parseVerdictRecords([{ path: 'b', text: mk('\uFEFF---', '---') }]);
  assert.equal(ev(parsed, { risk: 3 }).ok, false, 'the BOM-fenced duplicate record fails the whole gate through the parser');
  assert.match(ev(parsed, { risk: 3 }).problems.join(' '), /duplicate/);
});

// Q-943: provenance of a counting APPROVE record (who committed it on the trusted base)
test('Q-943 pure: an APPROVE whose record was added or edited by a PR author identity is refused; a reviewer-authored or unrelated-author record passes', () => {
  const r = (touchedBy) => ev([rec({ reviewer: 'claude-independent-reviewer-266', session: 's266', independence: 'SAME_FAMILY_INDEPENDENT', touchedBy })], { risk: 3, agent: 'w604', authors: ['claude-kiorly-master', 'claude'] });
  assert.equal(r(['claude-independent-reviewer-266']).ok, true);
  assert.equal(r(['claude-independent-reviewer-266', 'claude-independent-reviewer-266-example-invalid']).ok, true);
  assert.equal(r(['claude-kiorly-master']).ok, false, 'added by the PR author');
  assert.equal(r(['claude-independent-reviewer-266', 'claude-kiorly-master']).ok, false, 'edited later by the PR author');
  assert.equal(r(['claude-kiorly-master-2']).ok, false, 'author plus suffix');
  assert.equal(r(['claude']).ok, false, 'bare author family');
  assert.match(r(['claude-kiorly-master']).problems.join(' '), /committed .* PR author/);
  assert.equal(r(['deepseek']).ok, true, 'relayed by an unrelated agent identity is allowed (documented limit)');
  assert.equal(r(undefined).ok, true, 'no provenance supplied (pure callers) means no provenance check; the CLI always supplies it');
});
test('Q-943 CLI: the git author that added or edited the record is read from the trusted base and a PR-author identity is refused', () => {
  const asReviewer = runReviews(cliRepo([GOOD]), { authors: 'claude-kiorly-master' });
  assert.equal(asReviewer.code, 0, asReviewer.out);
  const byAuthor = runReviews(cliRepo([{ ...GOOD, by: { name: 'claude-kiorly-master', email: 'noreply@anthropic.com' } }]), { authors: 'claude-kiorly-master' });
  assert.equal(byAuthor.code, 1, byAuthor.out); assert.match(byAuthor.out, /PR author/);
  const byEmail = runReviews(cliRepo([{ ...GOOD, by: { name: 'Someone', email: 'claude-kiorly-master@users.noreply.github.com' } }]), { authors: 'claude-kiorly-master' });
  assert.equal(byEmail.code, 1, 'identity matched through the e-mail local part');
  const genericMail = runReviews(cliRepo([{ ...GOOD, by: { name: 'claude-independent-reviewer-266', email: 'noreply@anthropic.com' } }]), { authors: 'claude-kiorly-master,noreply' });
  assert.equal(genericMail.code, 0, 'a generic e-mail local part (noreply, shared by every Claude commit) is not an identity: ' + genericMail.out);
  const relayed = runReviews(cliRepo([{ ...GOOD, by: { name: 'claude-kiorly-master', email: 'noreply@anthropic.com' } }]), { authors: 'w736' });
  assert.equal(relayed.code, 0, 'the coordinator may relay a record when it is not an author of the PR');
  const edited = cliRepo([GOOD, { name: GOOD.name, text: GOOD.text.replace('record', 'record edited'), by: { name: 'claude-kiorly-master', email: 'noreply@anthropic.com' } }]);
  assert.equal(runReviews(edited, { authors: 'claude-kiorly-master' }).code, 1, 'an author edit of an existing reviewer record is refused');
});
