// Q-383 G1: M_blocking classifier (pure, no network). Red first: the module does not exist yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyPr, evaluate, run, M_PATH_RULES } from './h0-m-blocking.mjs';
import { INPUT_EXACT, DEFAULT_MANIFEST_PATH } from './ah-c2-registration-chain.mjs';

const f = (filename, status = 'modified', previous_filename) => ({ filename, status, ...(previous_filename ? { previous_filename } : {}) });

test('any open PR to a non-Clinic key is in M (draft or not)', () => {
  for (const repo of ['marketplace', 'provider-services', 'backend-components']) {
    assert.equal(classifyPr({ repo, number: 1, isDraft: true, files: [] }).inM, true, repo);
  }
});
test('Clinic: a path outside _docs/ puts the PR in M', () => {
  const r = classifyPr({ repo: 'clinic', number: 2, files: [f('_docs/x.md', 'added'), f('scripts/a.mjs')] });
  assert.equal(r.inM, true); assert.match(r.reasons.join(' '), /outside _docs\/.*scripts\/a\.mjs/);
});
test('Clinic: ANY change under _docs/separation/ is in M, added files too (B3: only manifest-registered evidence is exempt)', () => {
  assert.equal(classifyPr({ repo: 'clinic', number: 3, files: [f('_docs/separation/new-note.md', 'added')] }).inM, true);
  assert.equal(classifyPr({ repo: 'clinic', number: 3, files: [f('_docs/separation/old.md', 'modified')] }).inM, true);
});
test('Clinic: the pinned C4 claim file and a rename out of _docs/separation/ are in M', () => {
  assert.equal(classifyPr({ repo: 'clinic', number: 4, files: [f('_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md')] }).inM, true);
  assert.equal(classifyPr({ repo: 'clinic', number: 4, files: [f('_docs/other/x.md', 'renamed', '_docs/separation/y.md')] }).inM, true);
});
test('Clinic: a new evidence file named by the head manifest is exempt, a changed existing evidence file is not', () => {
  const extra = { evidenceFiles: ['_docs/separation/evidence/old.json'], namedInputs: [], addedEvidenceFiles: ['_docs/separation/evidence/new.json'] };
  assert.equal(classifyPr({ repo: 'clinic', number: 5, files: [f('_docs/separation/evidence/new.json', 'added')] }, extra).inM, false);
  assert.equal(classifyPr({ repo: 'clinic', number: 5, files: [f('_docs/separation/evidence/old.json')] }, extra).inM, true);
});
test('Clinic: mailbox additions are not in M, modifying or deleting an existing mailbox file is (R1_MAILBOX_RECORD_MUTATED)', () => {
  assert.equal(classifyPr({ repo: 'clinic', number: 6, files: [f('_docs/agent-mailbox/a.md', 'added')] }).inM, false);
  assert.equal(classifyPr({ repo: 'clinic', number: 6, files: [f('_docs/agent-mailbox/a.md', 'modified')] }).inM, true);
  assert.equal(classifyPr({ repo: 'clinic', number: 6, files: [f('_docs/agent-mailbox/a.md', 'removed')] }).inM, true);
});
test('Clinic: docs outside _docs/separation/ and the mailbox are not in M', () => {
  assert.equal(classifyPr({ repo: 'clinic', number: 7, files: [f('_docs/agent-queue/WORK_QUEUE.md'), f('_docs/LLM_HANDOFF.md')] }).inM, false);
});
test('a Clinic PR with no file list is fail-closed (in M)', () => {
  const r = classifyPr({ repo: 'clinic', number: 8, files: undefined });
  assert.equal(r.inM, true); assert.match(r.reasons.join(' '), /no file list/);
});
test('unknown repo key is fail-closed (in M)', () => {
  assert.equal(classifyPr({ repo: 'workspace', number: 9, files: [] }).inM, true);
});
test('evaluate: deferred PRs leave M_blocking, a deferral for another repo with the same number does not', () => {
  const prs = [{ repo: 'marketplace', number: 748 }, { repo: 'clinic', number: 748, files: [f('apps/x.ts')] }, { repo: 'clinic', number: 10, files: [f('_docs/a.md')] }];
  const e = evaluate(prs, { deferred: ['marketplace#748'] });
  assert.deepEqual(e.blocking.map((b) => `${b.repo}#${b.number}`), ['clinic#748']);
  assert.equal(e.inM.length, 2);
});
test('evaluate: a deferral bound to a head SHA only counts for that head', () => {
  const sha = 'a'.repeat(40); const other = 'b'.repeat(40);
  const prs = [{ repo: 'marketplace', number: 5, headRefOid: other }];
  assert.equal(evaluate(prs, { deferred: [`marketplace#5@${sha}`] }).blocking.length, 1);
  assert.equal(evaluate([{ repo: 'marketplace', number: 5, headRefOid: sha }], { deferred: [`marketplace#5@${sha}`] }).blocking.length, 0);
});
test('run: exit 1 and prints the count when M_blocking is non-empty, exit 0 when empty, exit 2 on bad input', () => {
  const out = []; const w = (l) => out.push(l);
  const list = () => [{ repo: 'marketplace', number: 1, headRefOid: 'c'.repeat(40) }];
  assert.equal(run([], list, w), 1); assert.match(out.at(-1), /M_blocking count: 1/);
  assert.equal(run(['--deferred', 'marketplace#1'], list, w), 0); assert.match(out.at(-1), /M_blocking count: 0/);
  assert.equal(run(['--deferred', 'nonsense'], list, w), 2);
});

// ---- Review -159 fixes: hermetic gh stub (no network), fail-closed, paging, state, repo list, drafts ----
import { listOpenPrs, REPOS, KEYS, PR_LIMIT } from './h0-m-blocking.mjs';

const sha = (c) => c.repeat(40);
const pr = (number, extra = {}) => ({ number, isDraft: false, headRefOid: sha('d'), state: 'OPEN', changedFiles: 1, ...extra });
// stub: lists = { repoSlug: [prs] }, files = { number: [pages] }; records every call.
function stub({ lists = {}, files = {}, fail = () => false, raw = {}, contents = {} } = {}) {
  const calls = [];
  const gh = (args) => {
    calls.push(args);
    if (fail(args)) throw new Error('HTTP 403: API rate limit exceeded');
    if (args[0] === 'pr') { const slug = args[args.indexOf('-R') + 1]; return raw[slug] ?? JSON.stringify(lists[slug] ?? []); }
    const c = /\/contents\/([^?]+)\?ref=main$/.exec(args.at(-1));
    if (c) { if (c[1] in contents) return contents[c[1]]; if (c[1].endsWith('ah-c2-manifest.json')) return JSON.stringify({ rows: [] }); throw new Error('HTTP 404: Not Found'); }
    const m = /pulls\/(\d+)\/files$/.exec(args.at(-1));
    return raw[`files${m[1]}`] ?? JSON.stringify(files[m[1]] ?? [[]]);
  };
  return { gh, calls };
}

test('repo list is one declared constant covering all four repos (S5)', () => {
  assert.deepEqual({ ...REPOS }, { clinic: 'mshall/kiorly-clinic', marketplace: 'mshall/kiorly-marketplace', 'provider-services': 'mshall/kiorly-provider-services', 'backend-components': 'mshall/kiorly-backend-components' });
  assert.deepEqual([...KEYS], Object.keys(REPOS));
  const { gh, calls } = stub();
  listOpenPrs(gh);
  const queried = calls.filter((c) => c[0] === 'pr').map((c) => c[c.indexOf('-R') + 1]);
  assert.deepEqual(queried, Object.values(REPOS));
});
test('listOpenPrs requests state open explicitly and a limit, and verifies items are OPEN (S2, S4)', () => {
  const { gh, calls } = stub();
  listOpenPrs(gh);
  for (const c of calls.filter((x) => x[0] === 'pr')) {
    assert.equal(c[c.indexOf('--state') + 1], 'open');
    assert.equal(c[c.indexOf('--limit') + 1], String(PR_LIMIT));
  }
  const { gh: g2 } = stub({ lists: { 'mshall/kiorly-marketplace': [pr(1, { state: 'MERGED' })] } });
  assert.throws(() => listOpenPrs(g2), /want state OPEN/);
});
test('a pr list at or over the limit is truncated, so it errors (S2)', () => {
  const many = Array.from({ length: PR_LIMIT }, (_, i) => pr(i + 1));
  const { gh } = stub({ lists: { 'mshall/kiorly-marketplace': many } });
  assert.throws(() => listOpenPrs(gh), /possibly truncated/);
  const { gh: ok } = stub({ lists: { 'mshall/kiorly-marketplace': many.slice(1) } });
  assert.equal(listOpenPrs(ok).length, PR_LIMIT - 1);
});
test('files are fetched with --paginate --slurp and pages are merged (S3)', () => {
  const { gh, calls } = stub({ lists: { 'mshall/kiorly-clinic': [pr(7, { changedFiles: 2 })] }, files: { 7: [[{ filename: 'a.md' }], [{ filename: 'b.md' }]] } });
  const r = listOpenPrs(gh);
  const c = calls.find((x) => x[0] === 'api' && /pulls\/7\/files$/.test(x.at(-1)));
  assert.ok(c.includes('--paginate') && c.includes('--slurp'));
  assert.deepEqual(r.find((x) => x.repo === 'clinic').files.map((x) => x.filename), ['a.md', 'b.md']);
});
test('a failing gh pr list or gh api never yields "no blockers": throws, and run() exits 3 with ERROR (S1)', () => {
  for (const fail of [(a) => a[0] === 'pr', (a) => a[0] === 'api']) {
    const { gh } = stub({ lists: { 'mshall/kiorly-clinic': [pr(7)] }, fail });
    assert.throws(() => listOpenPrs(gh), /gh failed/);
    const out = [];
    assert.equal(run([], () => listOpenPrs(gh), (l) => out.push(l)), 3);
    assert.match(out.join('\n'), /^ERROR:/m);
    assert.doesNotMatch(out.join('\n'), /M_blocking count: 0/);
  }
});
test('non-JSON, non-array, malformed and capped results fail closed', () => {
  const clinic = 'mshall/kiorly-clinic';
  const cases = [
    { raw: { [clinic]: 'rate limited <html>' }, re: /not JSON/ },
    { raw: { [clinic]: '{"message":"API rate limit exceeded"}' }, re: /not an array/ },
    { lists: { [clinic]: [pr(7)] }, raw: { files7: 'Bad gateway' }, re: /not JSON/ },
    { lists: { [clinic]: [pr(7)] }, raw: { files7: '{"message":"x"}' }, re: /not an array/ },
    { lists: { [clinic]: [pr(7)] }, raw: { files7: '[[{"nofilename":1}]]' }, re: /malformed file entry/ },
    { lists: { [clinic]: [pr(7)] }, raw: { files7: JSON.stringify([Array.from({ length: 3000 }, (_, i) => ({ filename: `f${i}` }))]) }, re: /API cap/ },
  ];
  for (const { re, ...s } of cases) assert.throws(() => listOpenPrs(stub(s).gh), re);
});
test('drafts are not exempt: evaluate counts a draft like any other PR (documented rule) (S6)', () => {
  const docsOnly = [{ repo: 'clinic', number: 1, isDraft: true, files: [f('_docs/LLM_HANDOFF.md')] }];
  assert.equal(evaluate(docsOnly).inM.length, 0);
  for (const repo of ['marketplace', 'provider-services', 'backend-components']) {
    assert.equal(evaluate([{ repo, number: 2, isDraft: true }]).blocking.length, 1, repo);
  }
  const code = [{ repo: 'clinic', number: 3, isDraft: true, files: [f('apps/x.ts')] }];
  assert.equal(evaluate(code).blocking.length, 1);
  assert.equal(evaluate(code, { deferred: ['clinic#3'] }).blocking.length, 0);
  const out = []; run([], () => [{ repo: 'marketplace', number: 2, isDraft: true }], (l) => out.push(l));
  assert.match(out[0], /marketplace#2 \(draft\)/);
});

// Review B1 (kimi, deepseek at c2ba3ee2): the manifest is exempt from inputPathHits (skeleton hash governs it) but a PR touching it must still be in M.
const DOC = readFileSync(new URL('../../_docs/separation/Q383_C04_FREEZE_DECISION_AND_CANDIDATE_MANIFEST_2026-12-30.md', import.meta.url), 'utf8');
test('B1: a Clinic PR touching only ah-c2-manifest.json is in M for every status (added, modified, removed, renamed from/to)', () => {
  for (const status of ['added', 'modified', 'removed']) {
    const r = classifyPr({ repo: 'clinic', number: 9, files: [f('_docs/separation/ah-c2-manifest.json', status)] });
    assert.equal(r.inM, true, status); assert.match(r.reasons.join(' '), /ah-c2-manifest\.json/, status);
  }
  assert.equal(classifyPr({ repo: 'clinic', number: 9, files: [f('_docs/other/m.json', 'renamed', '_docs/separation/ah-c2-manifest.json')] }).inM, true);
  assert.equal(classifyPr({ repo: 'clinic', number: 9, files: [f('_docs/separation/ah-c2-manifest.json', 'renamed', '_docs/other/m.json')] }).inM, true);
});
test('B1: every path in the ONE declared M_PATH_RULES.exact list puts a PR in M, and the doc names each of them', () => {
  assert.ok(M_PATH_RULES.exact.includes(DEFAULT_MANIFEST_PATH));
  for (const x of INPUT_EXACT) assert.ok(M_PATH_RULES.exact.includes(x), `INPUT_EXACT ${x} missing from M_PATH_RULES.exact`);
  for (const p of M_PATH_RULES.exact) {
    assert.equal(classifyPr({ repo: 'clinic', number: 10, files: [f(p)] }).inM, true, p);
    assert.ok(DOC.includes(p) || DOC.includes(p.split('/').pop()), `doc does not name ${p}`);
  }
  for (const pre of M_PATH_RULES.prefixes) assert.ok(DOC.includes(pre), `doc does not name prefix ${pre}`);
  assert.ok(DOC.includes(M_PATH_RULES.mailboxPrefix));
});
test('B2: the doc states the true test count and the full exit-code contract', () => {
  const n = readFileSync(new URL('./h0-m-blocking.test.mjs', import.meta.url), 'utf8').match(/^test\(/gm).length;
  assert.match(DOC, new RegExp(`\\b${n} unit tests\\b`), `doc must say "${n} unit tests"`);
  assert.doesNotMatch(DOC, /\b12 unit tests\b/);
  assert.match(DOC, /exit 0[^\n]*exit 1[^\n]*exit 2[^\n]*exit 3/s);
  assert.match(DOC, /ERROR/);
});

// ---- Q-383 follow-ups (reviews -172/-173): fail closed on unknown file lists, rename into the mailbox, evidence facts ----
const MB = '_docs/agent-mailbox/x.md';
const c1 = 'mshall/kiorly-clinic';
const isWrite = (a) => a.some((x, i) => /^(-X|--method|-f|-F|--field|--raw-field|--input)$/.test(x) || (x === '--method' && a[i + 1] !== 'GET'));
test('FO1: a Clinic PR with an EMPTY file list but changed_files > 0 is UNKNOWN_FILES, in M, never silently clean', () => {
  const r = classifyPr({ repo: 'clinic', number: 20, changedFiles: 3, files: [] });
  assert.equal(r.inM, true); assert.match(r.reasons.join(' '), /UNKNOWN_FILES/);
  const e = evaluate([{ repo: 'clinic', number: 20, changedFiles: 3, files: [] }]);
  assert.equal(e.blocking.length, 1);
  assert.equal(classifyPr({ repo: 'clinic', number: 21, changedFiles: 0, files: [] }).inM, false); // a genuinely empty PR stays clean
});
test('FO1: through listOpenPrs an empty listing (API glitch) for changed_files > 0 makes run() non-OK with UNKNOWN_FILES', () => {
  const { gh } = stub({ lists: { [c1]: [pr(7, { changedFiles: 4 })] }, files: { 7: [[]] } });
  const out = []; const code = run([], () => listOpenPrs(gh), (l) => out.push(l));
  assert.notEqual(code, 0); assert.match(out.join('\n'), /UNKNOWN_FILES/); assert.doesNotMatch(out.join('\n'), /M_blocking count: 0/);
});
test('FO1: a listing whose length disagrees with changed_files (short or long) is UNKNOWN_FILES', () => {
  for (const [n, listed] of [[5, 2], [1, 3]]) {
    const { gh } = stub({ lists: { [c1]: [pr(7, { changedFiles: n })] }, files: { 7: [Array.from({ length: listed }, (_, i) => ({ filename: `_docs/a${i}.md`, status: 'added' }))] } });
    const out = []; assert.notEqual(run([], () => listOpenPrs(gh), (l) => out.push(l)), 0, `${n}/${listed}`); assert.match(out.join('\n'), /UNKNOWN_FILES/);
  }
});
test('FO1: a missing or non-integer changed_files in the pr list is UNKNOWN_FILES (fail closed)', () => {
  for (const bad of [undefined, null, '2', -1]) {
    const { gh } = stub({ lists: { [c1]: [pr(7, { changedFiles: bad })] }, files: { 7: [[{ filename: '_docs/a.md', status: 'added' }]] } });
    const out = []; assert.notEqual(run([], () => listOpenPrs(gh), (l) => out.push(l)), 0, String(bad)); assert.match(out.join('\n'), /UNKNOWN_FILES/);
  }
});
test('FO1: a listing at the API cap stays an ERROR (exit 3), and the matching count is accepted', () => {
  const big = Array.from({ length: 3000 }, (_, i) => ({ filename: `f${i}`, status: 'added' }));
  const { gh } = stub({ lists: { [c1]: [pr(7, { changedFiles: 3000 })] }, files: { 7: [big] } });
  const out = []; assert.equal(run([], () => listOpenPrs(gh), (l) => out.push(l)), 3); assert.match(out.join('\n'), /API cap/);
  const { gh: ok } = stub({ lists: { [c1]: [pr(7, { changedFiles: 1 })] }, files: { 7: [[{ filename: '_docs/ok.md', status: 'added' }]] } });
  assert.equal(run([], () => listOpenPrs(ok), () => {}), 0);
});
test('FO3: a rename INTO the mailbox is judged by the chain rule (--no-renames: new path ADDED, old path REMOVED)', () => {
  // old path is a non-separation docs file: the new mailbox file is an addition, nothing existing in the mailbox is mutated => not in M
  assert.equal(classifyPr({ repo: 'clinic', number: 30, changedFiles: 1, files: [f(MB, 'renamed', '_docs/other/x.md')] }).inM, false);
  // old path was an EXISTING mailbox file: that is a deletion of a mailbox record => R1_MAILBOX_RECORD_MUTATED
  const r = classifyPr({ repo: 'clinic', number: 30, changedFiles: 1, files: [f(MB, 'renamed', '_docs/agent-mailbox/old.md')] });
  assert.equal(r.inM, true); assert.match(r.reasons.join(' '), /R1_MAILBOX_RECORD_MUTATED.*old\.md/);
  // rename OUT of the mailbox deletes the old record
  assert.equal(classifyPr({ repo: 'clinic', number: 30, changedFiles: 1, files: [f('_docs/other/y.md', 'renamed', MB)] }).inM, true);
  // old path outside _docs/ or inside _docs/separation/ is still caught by the other rules
  assert.equal(classifyPr({ repo: 'clinic', number: 30, changedFiles: 1, files: [f(MB, 'renamed', 'scripts/a.mjs')] }).inM, true);
  assert.equal(classifyPr({ repo: 'clinic', number: 30, changedFiles: 1, files: [f(MB, 'renamed', '_docs/separation/a.md')] }).inM, true);
  // a copy into the mailbox is an addition; a plain modification is still a mutation
  assert.equal(classifyPr({ repo: 'clinic', number: 30, changedFiles: 1, files: [f(MB, 'copied', '_docs/other/x.md')] }).inM, false);
  assert.equal(classifyPr({ repo: 'clinic', number: 30, changedFiles: 1, files: [f(MB, 'modified')] }).inM, true);
});
test('FO2: named-input and evidence facts are loaded from the main manifest and its evidence records, so a named input puts a PR in M', () => {
  const manifest = JSON.stringify({ rows: [{ evidence: [{ file: 'evidence/a.json' }, { file: 'evidence/gone.json' }, { file: 'evidence/bad.json' }] }] });
  const rec = JSON.stringify({ command: 'node x.mjs _docs/guides/named-input.md', inputs: ['_docs/guides/second.md'] });
  const contents = { '_docs/separation/ah-c2-manifest.json': manifest, '_docs/separation/evidence/a.json': rec, '_docs/separation/evidence/bad.json': 'not json' };
  const { gh, calls } = stub({ lists: { [c1]: [pr(7, { changedFiles: 1 }), pr(8, { changedFiles: 1 })] }, files: { 7: [[{ filename: '_docs/guides/named-input.md', status: 'modified' }]], 8: [[{ filename: '_docs/guides/other.md', status: 'modified' }]] }, contents });
  const prs = listOpenPrs(gh);
  const e = evaluate(prs);
  assert.deepEqual(e.blocking.map((b) => b.number), [7]);
  assert.match(e.blocking[0].reasons.join(' '), /R1_INPUT_PATH_CHANGED.*named-input\.md/);
  assert.ok(prs.find((p) => p.number === 7).inputSet.evidenceFiles.includes('_docs/separation/evidence/a.json'));
  assert.equal(calls.filter((a) => /ah-c2-manifest\.json/.test(a.at(-1))).length, 1, 'manifest is read once, not per PR');
  assert.ok(calls.every((a) => !isWrite(a)), 'every gh argv is read-only');
});
test('FO2: an unreadable manifest or evidence file (not a 404) fails closed with ERROR; a 404 evidence file is skipped like the chain does', () => {
  const lists = { [c1]: [pr(7, { changedFiles: 1 })] }; const files = { 7: [[{ filename: '_docs/a.md', status: 'added' }]] };
  const ev = JSON.stringify({ rows: [{ evidence: [{ file: 'evidence/a.json' }] }] });
  assert.throws(() => listOpenPrs(stub({ lists, files, contents: { '_docs/separation/ah-c2-manifest.json': 'not json' } }).gh), /manifest.*not JSON/);
  assert.throws(() => listOpenPrs(stub({ lists, files, fail: (a) => /ah-c2-manifest/.test(a.at(-1)) }).gh), /gh failed/);
  assert.throws(() => listOpenPrs(stub({ lists, files, fail: (a) => /evidence\/a\.json/.test(a.at(-1)), contents: { '_docs/separation/ah-c2-manifest.json': ev } }).gh), /gh failed/);
  assert.doesNotThrow(() => listOpenPrs(stub({ lists, files, contents: { '_docs/separation/ah-c2-manifest.json': ev } }).gh)); // 404 evidence file skipped
});
test('FO: the doc names UNKNOWN_FILES, the fail-closed file-list rule and the rename rule', () => {
  assert.match(DOC, /UNKNOWN_FILES/); assert.match(DOC, /changed_files/); assert.match(DOC, /rename/i);
});
