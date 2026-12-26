// V22.3 workstream C: fixture-only tests (no network, no gh). Fail-safe property: an incomplete read is never OK.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPOS, summarizeRuns, readStatus, collect, totals, decide, exitCodeFor, parseArgs, main, EXIT } from './ci-admission.mjs';

const NOW = Date.parse('2026-12-27T12:00:00Z');
const runs = (n, createdAt = '2026-12-27T11:30:00Z') => JSON.stringify(Array.from({ length: n }, (_, i) => ({ databaseId: i + 1, createdAt })));
// fixture: {repo: {queued: n, in_progress: n}}; a string value simulates a gh failure
const fakeExec = (fx) => async (args) => {
  const repo = args[args.indexOf('--repo') + 1].replace('mshall/', '');
  const status = args[args.indexOf('--status') + 1];
  const v = fx[repo]?.[status] ?? 0;
  if (typeof v === 'string') { const e = new Error('gh failed'); e.stderr = v; throw e; }
  return runs(v);
};
const noSleep = async () => {};
const read = (fx, o = {}) => collect({ exec: fakeExec(fx), sleep: noSleep, now: NOW, ...o });

test('summarizeRuns counts, ages the oldest, flags a full page as truncated', () => {
  assert.deepEqual(summarizeRuns(runs(3), NOW), { count: 3, truncated: false, oldestAgeMin: 30 });
  assert.equal(summarizeRuns(runs(100), NOW).truncated, true);
  assert.deepEqual(summarizeRuns('[]', NOW), { count: 0, truncated: false, oldestAgeMin: null });
  assert.throws(() => summarizeRuns('{}'));
  assert.throws(() => summarizeRuns('not json'));
});

test('empty account: every class OK', async () => {
  const rows = await read({});
  for (const c of ['docs', 'pr', 'deploy', 'security']) assert.equal(decide(c, rows).decision, 'OK', c);
  assert.equal(decide('heavy', rows, { repo: 'kiorly-clinic' }).decision, 'OK');
});

test('standing rule: normal PR and heavy defer at 5 queued, pass at 4', async () => {
  let rows = await read({ 'kiorly-clinic': { queued: 4 } });
  assert.equal(decide('pr', rows, { repo: 'kiorly-clinic' }).decision, 'OK');
  rows = await read({ 'kiorly-clinic': { queued: 5 } });
  assert.equal(decide('pr', rows, { repo: 'kiorly-clinic' }).decision, 'DEFER');
  assert.equal(decide('heavy', rows, { repo: 'kiorly-clinic' }).decision, 'DEFER');
  assert.equal(decide('docs', rows).decision, 'OK', 'docs tolerate 5 queued');
});

test('heavy also defers on own-repo queue and on many in-progress runs', async () => {
  let rows = await read({ 'kiorly-lab': { queued: 2 } });
  assert.equal(decide('heavy', rows, { repo: 'kiorly-lab' }).decision, 'DEFER');
  assert.equal(decide('heavy', rows, { repo: 'kiorly-clinic' }).decision, 'OK');
  rows = await read({ 'kiorly-clinic': { in_progress: 6 }, 'kiorly-marketplace': { in_progress: 4 } });
  assert.equal(decide('heavy', rows, { repo: 'kiorly-account' }).decision, 'DEFER');
});

test('heavy without a target repo cannot be OK', async () => {
  assert.equal(decide('heavy', await read({})).decision, 'UNKNOWN');
});

test('starvation guard: an idle small repo may push a normal PR below 10 even when the account is busy', async () => {
  const rows = await read({ 'kiorly-clinic': { queued: 7 } });
  const small = decide('pr', rows, { repo: 'kiorly-dental' });
  assert.equal(small.decision, 'OK'); assert.equal(small.numbers.starvationExempt, true);
  assert.equal(decide('pr', rows, { repo: 'kiorly-clinic' }).decision, 'DEFER', 'the busy repo gets no exemption');
  assert.equal(decide('pr', rows).decision, 'DEFER', 'no repo given, no exemption');
  const deep = await read({ 'kiorly-clinic': { queued: 10 } });
  assert.equal(decide('pr', deep, { repo: 'kiorly-dental' }).decision, 'DEFER', 'exemption ends at 10');
  const busyOwn = await read({ 'kiorly-clinic': { queued: 7 }, 'kiorly-dental': { in_progress: 1 } });
  assert.equal(decide('pr', busyOwn, { repo: 'kiorly-dental' }).decision, 'DEFER', 'a repo with its own running run is not starved');
});

test('the starvation exemption never applies to heavy suites', async () => {
  const rows = await read({ 'kiorly-clinic': { queued: 7 } });
  assert.equal(decide('heavy', rows, { repo: 'kiorly-dental' }).decision, 'DEFER');
});

test('deploy-relevant main defers only on a deep queue; docs only on a very deep one', async () => {
  let rows = await read({ 'kiorly-clinic': { queued: 9 } });
  assert.equal(decide('deploy', rows, { repo: 'kiorly-clinic' }).decision, 'OK');
  rows = await read({ 'kiorly-clinic': { queued: 10 } });
  assert.equal(decide('deploy', rows).decision, 'DEFER');
  assert.equal(decide('docs', rows).decision, 'OK');
  rows = await read({ 'kiorly-clinic': { queued: 20 } });
  assert.equal(decide('docs', rows).decision, 'DEFER');
});

test('security is never delayed: deep queue, rate limit, everything', async () => {
  const deep = await read({ 'kiorly-clinic': { queued: 60 } });
  assert.equal(decide('security', deep).decision, 'OK');
  const limited = await read({ 'kiorly-clinic': { queued: 'HTTP 403: API rate limit exceeded' } }, { maxRetries: 0 });
  assert.equal(decide('security', limited).decision, 'OK');
  assert.equal(exitCodeFor('OK'), 0);
});

test('HTTP 403 rate limit: backs off with growing delays, then reports UNKNOWN (never OK)', async () => {
  const delays = [];
  const rows = await collect({ repos: ['kiorly-clinic'], exec: fakeExec({ 'kiorly-clinic': { queued: 'HTTP 403: API rate limit exceeded' } }), sleep: async (ms) => delays.push(ms), now: NOW, maxRetries: 2, backoffMs: 100 });
  assert.deepEqual(delays, [100, 400], 'two retries, exponential');
  assert.equal(rows[0].queued.ok, false);
  assert.match(rows[0].queued.reason, /rate limit/);
  for (const c of ['docs', 'pr', 'deploy']) assert.equal(decide(c, rows, { repo: 'kiorly-clinic' }).decision, 'UNKNOWN', c);
  assert.equal(decide('heavy', rows, { repo: 'kiorly-clinic' }).decision, 'UNKNOWN');
});

test('a transient 403 that clears on retry is read normally', async () => {
  let n = 0;
  const exec = async () => { if (n++ < 1) { const e = new Error('x'); e.stderr = 'HTTP 403 rate limit'; throw e; } return runs(2); };
  const r = await readStatus({ repo: 'kiorly-clinic', status: 'queued', exec, sleep: noSleep, now: NOW });
  assert.equal(r.ok, true); assert.equal(r.count, 2);
});

test('non-rate-limit errors are not retried and are UNKNOWN; missing gh is UNKNOWN', async () => {
  let calls = 0;
  const r = await readStatus({ repo: 'kiorly-clinic', status: 'queued', exec: async () => { calls++; const e = new Error('x'); e.stderr = 'HTTP 404: Not Found'; throw e; }, sleep: noSleep, now: NOW });
  assert.equal(r.ok, false); assert.equal(calls, 1);
  const g = await readStatus({ repo: 'kiorly-clinic', status: 'queued', exec: async () => { const e = new Error('spawn gh ENOENT'); e.code = 'ENOENT'; throw e; }, sleep: noSleep, now: NOW });
  assert.equal(g.ok, false); assert.match(g.reason, /gh CLI not found/);
});

test('malformed gh output is UNKNOWN, not zero', async () => {
  const r = await readStatus({ repo: 'kiorly-clinic', status: 'queued', exec: async () => 'garbage', sleep: noSleep, now: NOW });
  assert.equal(r.ok, false);
});

test('a partial read is a lower bound: DEFER is allowed, OK is not', async () => {
  const rows = await read({ 'kiorly-clinic': { queued: 6 }, 'kiorly-lab': { queued: 'HTTP 429' } }, { maxRetries: 0 });
  const d = decide('pr', rows, { repo: 'kiorly-dental' });
  assert.equal(d.decision, 'DEFER'); assert.match(d.reason, /lower bound/);
  const ok = await read({ 'kiorly-lab': { queued: 'HTTP 429' } }, { maxRetries: 0 });
  assert.equal(decide('pr', ok, { repo: 'kiorly-dental' }).decision, 'UNKNOWN');
});

test('a full page (100) counts as a lower bound and defers', async () => {
  const rows = await read({ 'kiorly-clinic': { queued: 100 } });
  assert.equal(decide('pr', rows, { repo: 'kiorly-clinic' }).decision, 'DEFER');
  assert.equal(totals(rows).truncated, true);
});

test('exit codes are distinct', () => {
  assert.deepEqual([exitCodeFor('OK'), exitCodeFor('DEFER'), exitCodeFor('UNKNOWN'), exitCodeFor('???')], [0, 10, 20, 20]);
  assert.equal(new Set(Object.values(EXIT)).size, 4);
});

test('thresholds are overridable and arguments are validated', () => {
  assert.equal(parseArgs(['--class', 'pr', '--th-pr-queued', '3']).thresholds.prQueued, 3);
  for (const bad of [['--class', 'nope'], ['--th-bogus', '1'], ['--th-pr-queued', 'x'], ['--repo'], ['--wat'], ['--max-retries', '-1']]) assert.throws(() => parseArgs(bad), bad.join(' '));
});

test('main: exit code per class, JSON output, security always 0, all = most restrictive non-security', async () => {
  const capture = async (argv, fx, extra = {}) => {
    let out = ''; const w = process.stdout.write.bind(process.stdout); process.stdout.write = (s) => { out += s; return true; };
    try { const code = await main(argv, { exec: fakeExec(fx), sleep: noSleep, now: NOW, ...extra }); return { code, out }; } finally { process.stdout.write = w; }
  };
  assert.equal((await capture(['--class', 'pr', '--repo', 'kiorly-clinic'], {})).code, EXIT.OK);
  assert.equal((await capture(['--class', 'pr', '--repo', 'kiorly-clinic'], { 'kiorly-clinic': { queued: 5 } })).code, EXIT.DEFER);
  assert.equal((await capture(['--class', 'pr', '--max-retries', '0'], { 'kiorly-clinic': { queued: 'HTTP 403' } })).code, EXIT.UNKNOWN);
  assert.equal((await capture(['--class', 'security', '--max-retries', '0'], { 'kiorly-clinic': { queued: 'HTTP 403' } })).code, EXIT.OK);
  const all = await capture(['--repo', 'kiorly-clinic', '--json'], { 'kiorly-clinic': { queued: 5 } });
  assert.equal(all.code, EXIT.DEFER);
  assert.equal(JSON.parse(all.out).results.security.decision, 'OK');
  assert.equal((await capture(['--class', 'zzz'], {})).code, EXIT.USAGE);
});

test('the repository list is the 16 public Actions-enabled Kiorly repositories, all prefixed', () => {
  assert.equal(REPOS.length, 16); assert.equal(new Set(REPOS).size, 16);
  assert.ok(REPOS.every((r) => /^kiorly-[a-z-]+$/.test(r)));
});
