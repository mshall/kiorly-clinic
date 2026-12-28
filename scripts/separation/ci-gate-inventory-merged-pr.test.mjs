// Q-094 (criterion 14 gap G8): one `ci-required` result per merged PR in the evidence range, read at the PR head.
// Separate file from ci-gate-inventory.test.mjs on purpose (that file is edited by an open PR); CI picks it up through the
// "scripts/separation/*.test.mjs" glob in ci-test-reusable.yml.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as M from './ci-gate-inventory.mjs';

const SHA = (c) => c.repeat(40);
const APP = 15368;
const NOW = new Date('2026-12-27T20:00:00Z');
const HEAD = { clinic: SHA('a'), marketplace: SHA('b'), 'provider-services': SHA('c'), 'backend-components': SHA('d') };
const STARTS = Object.fromEntries(M.REPO_KEYS.map((k) => [k, SHA('0')]));
const ok = (headSha, extra = {}) => ({ name: 'ci-required', conclusion: 'success', headSha, appId: APP, ...extra });

// four merged PRs in one repo: the acceptance cases
function data() {
  return {
    repos: {
      clinic: {
        startCommit: SHA('0'), sha: HEAD.clinic, complete: true,
        mergedPrs: [
          { number: 101, mergeCommit: SHA('1'), headSha: SHA('5'), checkRuns: [ok(SHA('5'))] },
          { number: 102, mergeCommit: SHA('2'), headSha: SHA('6'), checkRuns: [ok(SHA('6'), { conclusion: 'failure' })] },
          { number: 103, mergeCommit: SHA('3'), headSha: SHA('7'), checkRuns: [{ name: 'lint', conclusion: 'success', headSha: SHA('7'), appId: APP }] },
          { number: 104, mergeCommit: SHA('4'), headSha: SHA('8'), checkRuns: [ok(SHA('e'))] }, // success only on an earlier PR commit
        ],
      },
    },
  };
}
const reported = (r) => r.findings.map((f) => f.number).sort();

test('G8 red-first: the pure per-merged-PR check is exported', () => {
  assert.equal(typeof M.mergedPrCiRequired, 'function');
  assert.equal(typeof M.collectMergedPrs, 'function');
});

test('G8: a merge without a PR-head ci-required success is reported (failure, no run, earlier commit only)', () => {
  const r = M.mergedPrCiRequired(data());
  assert.deepEqual(reported(r), [102, 103, 104]);
  assert.equal(r.mergedPrs, 4); assert.equal(r.missing, 3);
  const byNo = Object.fromEntries(r.repos.clinic.prs.map((p) => [p.number, p]));
  assert.equal(byNo[101].result, 'success'); assert.equal(byNo[101].ok, true);
  assert.equal(byNo[102].result, 'failure');
  assert.equal(byNo[103].result, 'missing');
  assert.equal(byNo[104].result, 'missing');
  assert.equal(r.repos.clinic.prs.length, 4, 'one result per merged PR');
});

test('G8: PR with ci-required success at its head is not reported', () => {
  const d = data(); d.repos.clinic.mergedPrs = d.repos.clinic.mergedPrs.slice(0, 1);
  const r = M.mergedPrCiRequired(d);
  assert.deepEqual(r.findings, []); assert.equal(r.missing, 0);
});

for (const [name, mutate] of [
  ['in progress (null conclusion)', (p) => { p.checkRuns[0].conclusion = null; }],
  ['skipped', (p) => { p.checkRuns[0].conclusion = 'skipped'; }],
  ['neutral', (p) => { p.checkRuns[0].conclusion = 'neutral'; }],
  ['one success and one failure at the head', (p) => { p.checkRuns.push(ok(p.headSha, { conclusion: 'failure' })); }],
  ['posted by another app when the app id is declared', (p) => { p.checkRuns[0].appId = 999; }],
]) {
  test(`G8: ${name} is reported`, () => {
    const d = data(); d.repos.clinic.mergedPrs = d.repos.clinic.mergedPrs.slice(0, 1); mutate(d.repos.clinic.mergedPrs[0]);
    assert.deepEqual(reported(M.mergedPrCiRequired(d, { checkAppIds: { clinic: APP } })), [101]);
  });
}

test('G8: without a declared app id the app is not filtered, and the report says so', () => {
  const d = data(); d.repos.clinic.mergedPrs = d.repos.clinic.mergedPrs.slice(0, 1); d.repos.clinic.mergedPrs[0].checkRuns[0].appId = 999;
  const r = M.mergedPrCiRequired(d);
  assert.deepEqual(r.findings, []); assert.equal(r.repos.clinic.appIdChecked, null);
  assert.equal(M.mergedPrCiRequired(d, { checkAppIds: { clinic: APP } }).repos.clinic.appIdChecked, APP);
});

for (const [name, mutate] of [
  ['no repos', (d) => { d.repos = {}; }],
  ['unknown repo key', (d) => { d.repos.other = d.repos.clinic; }],
  ['collector did not mark complete', (d) => { d.repos.clinic.complete = false; }],
  ['mergedPrs missing', (d) => { delete d.repos.clinic.mergedPrs; }],
  ['head sha not 40 hex', (d) => { d.repos.clinic.mergedPrs[0].headSha = 'abc'; }],
  ['checkRuns missing', (d) => { delete d.repos.clinic.mergedPrs[0].checkRuns; }],
  ['PR number not an integer', (d) => { d.repos.clinic.mergedPrs[0].number = '101'; }],
  ['duplicate PR', (d) => { d.repos.clinic.mergedPrs[1].number = 101; }],
]) {
  test(`G8 fail closed: ${name}`, () => { const d = data(); mutate(d); assert.throws(() => M.mergedPrCiRequired(d), M.IncompleteData); });
}

test('G8: measure() contract is unchanged (a mergedPrs section in observed does not alter the evidence)', () => {
  const declared = {
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: APP }])),
    negativeControls: M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: 'x', workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })),
  };
  const observed = {
    collectedAtUtc: '2026-12-27T19:00:00Z', source: 'collect',
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: HEAD[k], startCommit: SHA('0'), complete: true, checkRuns: [ok(HEAD[k])], exclusions: [], commits: [] }])),
    negativeControlRuns: M.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: i + 1, headSha: HEAD[k], conclusion: 'failure', workflow: 'nc.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] })),
  };
  const before = M.measure({ declared, observed, now: NOW, environment: 'LOCAL' });
  const after = M.measure({ declared, observed: { ...observed, mergedPrs: data() }, now: NOW, environment: 'LOCAL' });
  assert.deepEqual(after, before);
  assert.deepEqual(Object.keys(before.evidence.measured), ['required_checks_failing', 'undeclared_exclusions', 'new_direct_code_pushes', 'negative_controls_not_red']);
});

// ---------------------------------------------------------------- collection with a fake gh (no network)
// Per repo: compare start...head lists commits 1..4. Commit 1 and 2 are merge commits of merged PRs 201/202 (heads 5/6);
// commit 3 has an open PR only; commit 4 has a merged PR whose merge commit is another commit (not attribution).
const PR_NODES = {
  [SHA('1')]: [{ number: 201, state: 'MERGED', baseRefName: 'main', mergeCommit: { oid: SHA('1') }, headRefOid: SHA('5') }],
  [SHA('2')]: [{ number: 202, state: 'MERGED', baseRefName: 'main', mergeCommit: { oid: SHA('2') }, headRefOid: SHA('6') }],
  [SHA('3')]: [{ number: 203, state: 'OPEN', baseRefName: 'main', mergeCommit: null, headRefOid: SHA('7') }],
  [SHA('4')]: [{ number: 204, state: 'MERGED', baseRefName: 'main', mergeCommit: { oid: SHA('f') }, headRefOid: SHA('8') }],
};
function fakeGh(over = {}) {
  const calls = [];
  const f = (cmd, args) => {
    calls.push({ cmd, args: [...args] }); const a = args.join(' ');
    if (cmd !== 'gh') throw new Error(`unexpected command ${cmd}`);
    if (over.fail && over.fail(a, calls)) throw new Error('gh: HTTP 502 (fake transient failure)');
    const slug = a.match(/repos\/([^/]+\/[^/?]+)/)?.[1]; const k = Object.keys(M.GITHUB_REPOS).find((x) => M.GITHUB_REPOS[x] === slug);
    if (a.endsWith('/commits/main --jq .sha')) return `${HEAD[k]}\n`;
    if (a.includes('/check-runs')) {
      const at = a.match(/commits\/([0-9a-f]{40})\/check-runs/)[1];
      if (at === SHA('6')) return over.pr202 ?? `${JSON.stringify(ok(at, { conclusion: 'failure' }))}\n`;
      return `${JSON.stringify(ok(at, over.appId ? { appId: over.appId } : {}))}\n`;
    }
    if (a.includes('contents/.github/workflows?ref')) return 'ci.yml\n';
    if (a.includes('contents/.github/workflows/ci.yml')) return 'on: push\njobs:\n  x:\n    steps:\n      - run: npm test\n';
    if (a.includes('/compare/')) return `${SHA('1')}\n${SHA('2')}\n${SHA('3')}\n${SHA('4')}\n`;
    if (a.includes('graphql')) {
      const oids = [...a.matchAll(/c(\d+): object\(oid:"([0-9a-f]{40})"\)/g)];
      return JSON.stringify({ data: { repository: Object.fromEntries(oids.map(([, j, oid]) => [`c${j}`, { associatedPullRequests: { nodes: (over.nodes ?? PR_NODES)[oid] ?? [] } }])) } });
    }
    if (/commits\/[0-9a-f]{40} --jq/.test(a)) return JSON.stringify({ files: [{ f: 'src/x.ts' }] });
    if (a.includes('/jobs')) return '["ci-required"]';
    if (a.includes('/actions/runs/')) return JSON.stringify({ headSha: HEAD[k], conclusion: 'failure', path: '.github/workflows/nc.yml', event: 'workflow_dispatch' });
    throw new Error(`unexpected call ${a}`);
  };
  f.calls = calls; return f;
}

test('G8 collect: merged PRs in the range are attributed by merge commit and read at their head sha', () => {
  const run = fakeGh();
  const o = M.collectMergedPrs({ repo: 'clinic', sha: HEAD.clinic, startCommit: SHA('0') }, run);
  assert.equal(o.complete, true); assert.equal(o.sha, HEAD.clinic); assert.equal(o.startCommit, SHA('0'));
  assert.deepEqual(o.mergedPrs.map((p) => [p.number, p.mergeCommit, p.headSha]), [[201, SHA('1'), SHA('5')], [202, SHA('2'), SHA('6')]]);
  const read = run.calls.map((c) => c.args.join(' ')).filter((a) => a.includes('/check-runs'));
  assert.deepEqual(read.map((a) => a.match(/commits\/([0-9a-f]{40})/)[1]), [SHA('5'), SHA('6')]);
  const r = M.mergedPrCiRequired({ repos: { clinic: o } }, { checkAppIds: { clinic: APP } });
  assert.deepEqual(r.findings.map((f) => [f.number, f.headSha]), [[202, SHA('6')]]);
});

test('G8 collect: a merged PR with no PR-head ci-required run is reported end to end', () => {
  const o = M.collectMergedPrs({ repo: 'clinic', sha: HEAD.clinic, startCommit: SHA('0') }, fakeGh({ pr202: '' }));
  assert.deepEqual(M.mergedPrCiRequired({ repos: { clinic: o } }).findings.map((f) => [f.number, f.why]), [[202, 'no ci-required run at the PR head']]);
});

test('G8 collect: a merged PR without a head sha, or a commit without association data, fails closed', () => {
  const noHead = { ...PR_NODES, [SHA('1')]: [{ ...PR_NODES[SHA('1')][0], headRefOid: null }] };
  assert.throws(() => M.collectMergedPrs({ repo: 'clinic', sha: HEAD.clinic, startCommit: SHA('0') }, fakeGh({ nodes: noHead })), M.IncompleteData);
  const run = (cmd, args) => (args.join(' ').includes('graphql') ? JSON.stringify({ data: { repository: {} } }) : fakeGh()(cmd, args));
  assert.throws(() => M.collectMergedPrs({ repo: 'clinic', sha: HEAD.clinic, startCommit: SHA('0') }, run), M.IncompleteData);
});

test('G8 collect: collect() keeps its old shape unless the merged-PR section is asked for', () => {
  const base = { heads: HEAD, starts: STARTS, controls: [], now: NOW };
  assert.equal(M.collect(base, fakeGh()).mergedPrs, undefined);
  const o = M.collect({ ...base, mergedPrs: true }, fakeGh());
  assert.deepEqual(Object.keys(o.mergedPrs.repos), M.REPO_KEYS);
  assert.equal(o.mergedPrs.repos.marketplace.mergedPrs.length, 2);
});

// Read-only proof: every gh call the --collect path makes is an HTTP GET. `gh api` switches to POST when given -f/-F/--input,
// so REST calls must carry no field flags; the only POST is GraphQL, and that must be a `query` (never a `mutation`).
const FIELD_FLAGS = new Set(['-f', '-F', '--field', '--raw-field', '--input']);
function assertReadOnly(calls) {
  assert.ok(calls.length > 0);
  for (const { cmd, args } of calls) {
    const a = args.join(' ');
    assert.equal(cmd, 'gh', a); assert.equal(args[0], 'api', a);
    for (let i = 0; i < args.length; i++) {
      const m = /^(?:-X|--method=?)(.*)$/.exec(args[i]);
      if (m) assert.equal(String(m[1] || args[i + 1]).toUpperCase(), 'GET', a);
    }
    if (args[1] === 'graphql') {
      const q = args.filter((x, i) => FIELD_FLAGS.has(args[i - 1]));
      assert.ok(q.length === 1 && /^query=\s*query\s*\{/.test(q[0]) && !/mutation/i.test(q[0]), a);
    } else assert.ok(!args.some((x) => FIELD_FLAGS.has(x)), `REST call with a field flag would be a POST: ${a}`);
  }
}

test('G8 read-only: --collect (with the merged-PR step) issues only GET calls and graphql queries', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-g8-')); const w = (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const declared = {
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: APP }])),
    negativeControls: M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: 'x', workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })),
  };
  const run = fakeGh(); const out = []; const err = [];
  const code = await M.main(['--collect', '--declared', w('d.json', declared), '--heads', w('h.json', HEAD), '--starts', w('s.json', STARTS),
    '--controls', w('c.json', [{ id: 'nc-clinic', repo: 'clinic', runId: 77 }])], { run, out: (s) => out.push(s), err: (s) => err.push(s) });
  assert.ok([0, 1].includes(code), `exit ${code} ${err.join('')}`);
  assertReadOnly(run.calls);
  const prHeadReads = run.calls.map((c) => c.args.join(' ')).filter((a) => a.includes(`commits/${SHA('6')}/check-runs`));
  assert.equal(prHeadReads.length, M.REPO_KEYS.length, 'the --collect path reads ci-required at each merged PR head');
  // evidence on stdout is unchanged JSON; the per-merge block goes to stderr, never into the evidence
  const ev = JSON.parse(out.join(''));
  assert.equal(ev.criterion, 14); assert.equal(JSON.stringify(ev).includes('mergedPr'), false);
  const block = err.join('');
  for (const k of M.REPO_KEYS) { assert.match(block, new RegExp(`${k} #201 success`)); assert.match(block, new RegExp(`${k} #202 failure`)); }
  assert.match(block, /8 merged PRs, 4 without a PR-head ci-required success/);
});

test('G8 read-only: the assertion itself catches a write-shaped call', () => {
  for (const args of [['api', '-X', 'POST', 'repos/x/y/issues'], ['api', '-XDELETE', 'repos/x/y'], ['api', '--method=PUT', 'repos/x/y'], ['api', 'repos/x/y/issues', '-f', 'title=t'],
    ['api', 'graphql', '-f', 'query=mutation { x }'], ['api', '--method', 'PATCH', 'repos/x/y']]) {
    assert.throws(() => assertReadOnly([{ cmd: 'gh', args }]), assert.AssertionError, args.join(' '));
  }
});

test('G8 CLI: --merged-prs lists one result per merged PR for the chosen repo, exit 1 when any lacks a PR-head success', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-g8-')); const w = (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const out = []; const run = fakeGh();
  const code = await M.main(['--merged-prs', '--repo', 'clinic', '--heads', w('h.json', { clinic: HEAD.clinic }), '--starts', w('s.json', { clinic: SHA('0') })], { run, out: (s) => out.push(s), err: () => {} });
  assert.equal(code, 1);
  const rep = JSON.parse(out.join(''));
  assert.deepEqual(rep.repos.clinic.prs.map((p) => [p.number, p.result]), [[201, 'success'], [202, 'failure']]);
  assert.equal(rep.missing, 1); assert.equal(rep.criterion, undefined, 'not criterion evidence');
  assertReadOnly(run.calls);
  const okOut = [];
  assert.equal(await M.main(['--merged-prs', '--repo', 'clinic', '--heads', w('h.json', { clinic: HEAD.clinic }), '--starts', w('s.json', { clinic: SHA('0') })],
    { run: fakeGh({ pr202: `${JSON.stringify(ok(SHA('6')))}\n` }), out: (s) => okOut.push(s), err: () => {} }), 0);
  const errs = console.error; console.error = () => {};
  try {
    assert.equal(await M.main(['--merged-prs', '--repo', 'nope', '--heads', w('h.json', {}), '--starts', w('s.json', {})], { run, out: () => {}, err: () => {} }), 2);
    assert.equal(await M.main(['--merged-prs', '--repo', 'clinic', '--heads', w('h.json', { clinic: HEAD.clinic }), '--starts', w('s.json', { clinic: SHA('0') })],
      { run: fakeGh({ nodes: { [SHA('1')]: [{ ...PR_NODES[SHA('1')][0], headRefOid: null }] } }), out: () => {}, err: () => {} }), 3);
  } finally { console.error = errs; }
});

// ---------------------------------------------------------------- F1 (DeepSeek review of a747baa3b): the G8 listing is isolated
// An all-zero four-metric collection. Whatever happens in the G8 listing, --collect must emit the same evidence and exit code as
// the unchanged collect() + measure() path, and report a listing failure on stderr only.
const writer = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-g8-')); return (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; }; };
const zeroDeclared = () => ({
  repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: APP,
    acceptedDirectPushes: [SHA('3'), SHA('4')].map((sha) => ({ sha, ruling: 'fixture ruling' })) }])),
  negativeControls: M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: 'x', workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })),
});
const zeroControls = M.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 100 + i }));
const stable = (s) => s.replace(/"(executedAtUtc|validUntilUtc)": "[^"]+"/g, '"$1": "<t>"');
async function runCollect(over = {}) {
  const w = writer(); const declared = zeroDeclared(); const declaredPath = w('d.json', declared);
  const out = []; const err = []; const errs = console.error; const logged = []; console.error = (m) => logged.push(String(m));
  try {
    const code = await M.main(['--collect', '--declared', declaredPath, '--heads', w('h.json', HEAD), '--starts', w('s.json', STARTS), '--controls', w('c.json', zeroControls)],
      { run: fakeGh(over), out: (s) => out.push(s), err: (s) => err.push(s) });
    const base = M.measure({ declared, observed: M.collect({ heads: HEAD, starts: STARTS, controls: zeroControls, declared, now: new Date() }, fakeGh()), now: new Date(), environment: 'LOCAL', command: `node scripts/separation/ci-gate-inventory.mjs --collect --declared ${declaredPath}` });
    return { code, out: out.join(''), err: err.join('') + logged.join('\n'), base: `${JSON.stringify(base.evidence, null, 2)}\n`, baseOk: base.ok };
  } finally { console.error = errs; }
}
const compareCount = (calls) => calls.filter((c) => c.args.join(' ').includes('/compare/')).length;

test('F1 baseline: an all-zero --collect exits 0 with the base evidence, even when the listing reports misses', async () => {
  const r = await runCollect();
  assert.equal(r.baseOk, true); assert.equal(r.code, 0);
  assert.equal(stable(r.out), stable(r.base));
  assert.match(r.err, /8 merged PRs, 4 without a PR-head ci-required success/);
});

for (const [name, over, reason] of [
  ['merged PR with a null headRefOid', { nodes: { ...PR_NODES, [SHA('1')]: [{ ...PR_NODES[SHA('1')][0], headRefOid: null }] } }, /merged PR 201 has no head sha/],
  ['gh failure on the G8 compare call', { fail: (a, calls) => a.includes('/compare/') && compareCount(calls) > M.REPO_KEYS.length }, /HTTP 502/],
  ['gh failure on the G8 graphql call', { fail: (a) => a.includes('graphql') && a.includes('headRefOid') }, /HTTP 502/],
  ['gh failure on a G8 PR-head check-runs call', { fail: (a) => a.includes('check_name=') }, /HTTP 502/],
]) {
  test(`F1: ${name} leaves --collect exit code and evidence bytes as on base; stderr notes the listing is unavailable`, async () => {
    const r = await runCollect(over);
    assert.equal(r.code, 0, r.err);
    assert.ok(r.out.length > 0, 'evidence emitted');
    assert.equal(stable(r.out), stable(r.base));
    assert.match(r.err, /merged-pr listing unavailable: /); assert.match(r.err, reason);
  });
}

test('F1: --input with a malformed mergedPrs section still emits the evidence and its exit code', async () => {
  const w = writer(); const declared = zeroDeclared();
  const observed = M.collect({ heads: HEAD, starts: STARTS, controls: zeroControls, declared, now: new Date() }, fakeGh());
  const plain = []; const withBad = []; const err = [];
  assert.equal(await M.main(['--declared', w('d.json', declared), '--input', w('o.json', observed)], { out: (s) => plain.push(s), err: () => {} }), 0);
  assert.equal(await M.main(['--declared', w('d.json', declared), '--input', w('o2.json', { ...observed, mergedPrs: { repos: { clinic: { complete: false } } } })], { out: (s) => withBad.push(s), err: (s) => err.push(s) }), 0);
  assert.equal(stable(withBad.join('')), stable(plain.join('')));
  assert.match(err.join(''), /merged-pr listing unavailable: .*not marked complete/);
});

// ---------------------------------------------------------------- F2: --merged-prs --declared is validated, never silently dropped
async function mergedPrsCli(extra, over = {}) {
  const w = writer(); const out = []; const run = fakeGh(over); const errs = console.error; const logged = []; console.error = (m) => logged.push(String(m));
  try {
    const code = await M.main(['--merged-prs', '--heads', w('h.json', HEAD), '--starts', w('s.json', STARTS), ...extra(w)], { run, out: (s) => out.push(s), err: () => {} });
    return { code, out: out.join(''), logged: logged.join('\n'), calls: run.calls };
  } finally { console.error = errs; }
}
const declaredWith = (clinic) => ({ repos: { clinic } });

test('F2: --merged-prs --declared enforces the app id: a success posted by another app is reported missing', async () => {
  const r = await mergedPrsCli((w) => ['--repo', 'clinic', '--declared', w('d.json', declaredWith({ checkAppId: APP }))], { appId: 999, pr202: `${JSON.stringify(ok(SHA('6'), { appId: 999 }))}\n` });
  assert.equal(r.code, 1);
  const rep = JSON.parse(r.out);
  assert.equal(rep.repos.clinic.appIdChecked, APP);
  assert.deepEqual(rep.repos.clinic.prs.map((p) => p.result), ['missing', 'missing']);
});
for (const [name, extra] of [
  ['string checkAppId', (w) => ['--repo', 'clinic', '--declared', w('d.json', declaredWith({ checkAppId: String(APP) }))]],
  ['checkAppId missing for the requested repo', (w) => ['--repo', 'clinic', '--declared', w('d.json', { repos: { marketplace: { checkAppId: APP } } })]],
  ['--declared without a value', () => ['--repo', 'clinic', '--declared']],
  ['--repo without a value', () => ['--repo']],
]) {
  test(`F2: --merged-prs refuses ${name} with exit 2 and makes no gh call`, async () => {
    const r = await mergedPrsCli(extra);
    assert.equal(r.code, 2, r.logged); assert.equal(r.out, ''); assert.equal(r.calls.length, 0);
  });
}
