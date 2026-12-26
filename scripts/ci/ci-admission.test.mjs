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
  assert.deepEqual(summarizeRuns(runs(3), NOW), { count: 3, truncated: false, oldestAgeMin: 30, oldestTs: Date.parse('2026-12-27T11:30:00Z') });
  assert.equal(summarizeRuns(runs(100), NOW).truncated, true);
  assert.deepEqual(summarizeRuns('[]', NOW), { count: 0, truncated: false, oldestAgeMin: null, oldestTs: null });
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

// ---- W884 review follow-up (C1, C2, C3 and low items) ----
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRepos, makeFileCache, mainSafe, worstCaseBudget } from './ci-admission.mjs';

const countingExec = (fx) => { const calls = []; const f = fakeExec(fx); const g = async (a) => { calls.push(a); return f(a); }; g.calls = calls; return g; };
const all403 = Object.fromEntries(REPOS.map((r) => [r, { queued: 'HTTP 403: API rate limit exceeded', in_progress: 'HTTP 403: API rate limit exceeded' }]));

test('C1 circuit breaker: a persistent 403 stops after the first exhausted read (3 calls, not 96) and the rest are UNKNOWN', async () => {
  const exec = countingExec(all403); const delays = [];
  const rows = await collect({ exec, sleep: async (ms) => delays.push(ms), now: NOW, maxRetries: 2, backoffMs: 2000 });
  assert.equal(exec.calls.length, 3, 'initial + 2 retries, then no more calls');
  assert.ok(exec.calls.length < 96 / 10);
  assert.deepEqual(delays, [2000, 8000]);
  assert.equal(rows.length, REPOS.length);
  assert.ok(rows.every((r) => !r.queued.ok && !r.running.ok));
  assert.ok(rows.slice(1).every((r) => /not retried/.test(r.queued.reason)));
  assert.equal(decide('pr', rows, { repo: 'kiorly-clinic' }).decision, 'UNKNOWN');
  assert.equal(decide('security', rows).decision, 'OK');
});

test('C1 a non-rate-limit error does not trip the breaker', async () => {
  const exec = countingExec({ 'kiorly-clinic': { queued: 'HTTP 404: Not Found' } });
  await collect({ exec, sleep: noSleep, now: NOW });
  assert.equal(exec.calls.length, REPOS.length * 2);
});

test('C1 the worst-case budget is bounded and reported', () => {
  assert.deepEqual(worstCaseBudget({ maxRetries: 2, backoffMs: 2000 }), { maxCalls: 3, maxSleepMs: 10000 });
  assert.throws(() => parseArgs(['--max-retries', '4']));
  assert.throws(() => parseArgs(['--backoff-ms', '20000']));
});

test('C2 --repos is validated against the constant list; unknown names and injection are rejected', () => {
  assert.deepEqual(parseRepos('kiorly-clinic,lab,kiorly-clinic'), ['kiorly-clinic', 'kiorly-lab']);
  for (const bad of ['', 'kiorly-nope', 'kiorly-clinic;rm -rf /', '../x', 'kiorly-clinic,,', '--json']) assert.throws(() => parseRepos(bad), bad);
  assert.throws(() => parseArgs(['--repo', 'evil/x']));
  assert.throws(() => parseArgs(['--repos', 'kiorly-lab', '--repo', 'kiorly-clinic']), '--repo must be inside --repos');
});

test('C2 --repos reads only those repositories, and a subset is never OK (unlisted repos not counted), but may DEFER', async () => {
  const exec = countingExec({ 'kiorly-clinic': { queued: 12 } });
  let out = ''; const w = process.stdout.write.bind(process.stdout); process.stdout.write = (s) => { out += s; return true; };
  let code, code2;
  try {
    code = await main(['--class', 'pr', '--repos', 'kiorly-clinic,kiorly-lab', '--repo', 'kiorly-lab'], { exec, sleep: noSleep, now: NOW });
    code2 = await main(['--class', 'pr', '--repos', 'kiorly-lab'], { exec: countingExec({}), sleep: noSleep, now: NOW });
  } finally { process.stdout.write = w; }
  assert.equal(exec.calls.length, 4);
  assert.equal(code, EXIT.DEFER, 'a lower bound already breaches');
  assert.equal(code2, EXIT.UNKNOWN, 'subset cannot prove OK');
});

test('C2 cache: off by default, honoured within the TTL, ignored after it, never stores failures, tolerates corruption', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-adm-'));
  const file = join(dir, 'cache.json');
  let t = NOW;
  const mk = (ttl) => makeFileCache({ file, ttlMs: ttl, clock: () => t });
  const repos = ['kiorly-clinic', 'kiorly-lab'];
  const e1 = countingExec({ 'kiorly-clinic': { queued: 3 } });
  await collect({ repos, exec: e1, sleep: noSleep, now: t, cache: mk(60000) });
  assert.equal(e1.calls.length, 4);
  t += 30000;
  const e2 = countingExec({});
  const rows = await collect({ repos, exec: e2, sleep: noSleep, now: t, cache: mk(60000) });
  assert.equal(e2.calls.length, 0, 'served from cache');
  assert.equal(rows[0].queued.count, 3);
  assert.equal(rows[0].queued.oldestAgeMin, 31, 'oldest age advances with the cache age (30.5 min rounds to 31)');
  t += 40000;
  const e3 = countingExec({});
  await collect({ repos, exec: e3, sleep: noSleep, now: t, cache: mk(60000) });
  assert.equal(e3.calls.length, 4, 'expired');
  const e4 = countingExec({});
  await collect({ repos, exec: e4, sleep: noSleep, now: t, cache: mk(0) });
  assert.equal(e4.calls.length, 4, 'ttl 0 = off');
  // failures are never cached
  const f = join(dir, 'f.json');
  const bad = countingExec({ 'kiorly-clinic': { queued: 'HTTP 404' } });
  await collect({ repos: ['kiorly-clinic'], exec: bad, sleep: noSleep, now: t, cache: makeFileCache({ file: f, ttlMs: 60000, clock: () => t }) });
  const saved = JSON.parse(readFileSync(f, 'utf8'));
  assert.ok(!('kiorly-clinic|queued' in saved.entries));
  // corrupted file and malformed entries are ignored
  writeFileSync(file, '{not json');
  const e5 = countingExec({});
  await collect({ repos, exec: e5, sleep: noSleep, now: t, cache: mk(60000) });
  assert.equal(e5.calls.length, 4);
  writeFileSync(file, JSON.stringify({ entries: { 'kiorly-clinic|queued': { at: t, count: 'x' } } }));
  const e6 = countingExec({});
  await collect({ repos: ['kiorly-clinic'], exec: e6, sleep: noSleep, now: t, cache: mk(60000) });
  assert.equal(e6.calls.length, 2);
  assert.ok(existsSync(file));
});

test('C2 --cache-ttl is validated', () => {
  assert.equal(parseArgs([]).cacheTtl, 0);
  assert.equal(parseArgs(['--cache-ttl', '60']).cacheTtl, 60);
  for (const bad of ['-1', 'x', '100000']) assert.throws(() => parseArgs(['--cache-ttl', bad]), bad);
});

test('C3 zero rows is never OK', () => {
  for (const c of ['docs', 'pr', 'heavy', 'deploy']) assert.equal(decide(c, [], { repo: 'kiorly-clinic' }).decision, 'UNKNOWN', c);
  assert.equal(decide('security', []).decision, 'OK', 'security is never delayed');
  assert.equal(totals([]).complete, false);
});

test('a failed starvation-exempt read disables the exemption (partial read)', async () => {
  const rows = await read({ 'kiorly-clinic': { queued: 7 }, 'kiorly-lab': { in_progress: 'HTTP 500' } }, { maxRetries: 0 });
  assert.notEqual(decide('pr', rows, { repo: 'kiorly-dental' }).decision, 'OK');
  assert.equal(decide('pr', rows, { repo: 'kiorly-dental' }).numbers.starvationExempt, undefined);
});

test('low: --class all without --repo marks heavy NOT_EVALUATED and excludes it from the exit code', async () => {
  let out = ''; const w = process.stdout.write.bind(process.stdout); process.stdout.write = (s) => { out += s; return true; };
  let code;
  try { code = await main(['--json'], { exec: fakeExec({}), sleep: noSleep, now: NOW }); } finally { process.stdout.write = w; }
  assert.equal(code, EXIT.OK);
  assert.equal(JSON.parse(out).results.heavy.decision, 'NOT_EVALUATED');
});

test('low: threshold keys use an own-property allowlist (constructor, __proto__, toString rejected)', () => {
  for (const k of ['constructor', '__proto__', 'to-string', 'has-own-property']) assert.throws(() => parseArgs([`--th-${k}`, '1']), k);
  assert.equal(parseArgs(['--th-docs-queued', '30']).thresholds.docsQueued, 30);
});

test('low: an internal error exits 20 (UNKNOWN), never 1 and never OK', async () => {
  const w = process.stdout.write.bind(process.stdout); const e = process.stderr.write.bind(process.stderr);
  process.stdout.write = () => { throw new Error('boom'); }; process.stderr.write = () => true;
  let code; try { code = await mainSafe([], { exec: fakeExec({}), sleep: noSleep, now: NOW }); } finally { process.stdout.write = w; process.stderr.write = e; }
  assert.equal(code, EXIT.UNKNOWN);
});

test('low: missing gh through main is UNKNOWN with a single call', async () => {
  let calls = 0;
  const exec = async () => { calls++; const e = new Error('spawn gh ENOENT'); e.code = 'ENOENT'; throw e; };
  const w = process.stdout.write.bind(process.stdout); process.stdout.write = () => true;
  let code; try { code = await main(['--class', 'pr'], { exec, sleep: noSleep, now: NOW }); } finally { process.stdout.write = w; }
  assert.equal(code, EXIT.UNKNOWN);
  assert.equal(calls, 1, 'a missing gh trips the breaker at once');
});

// ---- W884 delta review: D1 cache hardening, D2 future-dated entry ----
import { symlinkSync, chmodSync, mkdirSync, statSync, lstatSync, readdirSync } from 'node:fs';

const freshDir = () => mkdtempSync(join(tmpdir(), 'ci-adm-h-'));
const goodEntry = (at, over = {}) => ({ at, count: 3, truncated: false, oldestTs: null, ...over });
const oneRead = async (cache, repos = ['kiorly-clinic']) => { const e = countingExec({}); await collect({ repos, exec: e, sleep: noSleep, now: NOW, cache }); return e.calls.length; };

test('D2 a future-dated cache entry is ignored (clock skew or forgery)', async () => {
  const dir = freshDir(); const file = join(dir, 'c.json');
  writeFileSync(file, JSON.stringify({ entries: { 'kiorly-clinic|queued': goodEntry(NOW + 60000), 'kiorly-clinic|in_progress': goodEntry(NOW + 1) } }), { mode: 0o600 });
  assert.equal(await oneRead(makeFileCache({ file, ttlMs: 600000, clock: () => NOW })), 2, 'both reads fetched live');
  writeFileSync(file, JSON.stringify({ entries: { 'kiorly-clinic|queued': goodEntry(NOW - 1000), 'kiorly-clinic|in_progress': goodEntry(NOW - 1000) } }), { mode: 0o600 });
  assert.equal(await oneRead(makeFileCache({ file, ttlMs: 600000, clock: () => NOW })), 0, 'a past entry inside the TTL is served');
});

test('D1 a symlink at the cache path is never read and never written through', async () => {
  const dir = freshDir(); const victim = join(dir, 'victim.txt'); const file = join(dir, 'c.json');
  writeFileSync(victim, 'DO NOT TOUCH', { mode: 0o600 });
  symlinkSync(victim, file);
  const cache = makeFileCache({ file, ttlMs: 60000, clock: () => NOW });
  assert.equal(await oneRead(cache), 2);
  assert.equal(readFileSync(victim, 'utf8'), 'DO NOT TOUCH', 'victim untouched');
  assert.equal(lstatSync(file).isSymbolicLink(), false, 'the symlink was replaced by a regular file via rename');
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(dir).filter((n) => n.endsWith('.tmp')), [], 'no temp file left behind');
  // a symlink holding valid-looking entries is not served
  const dir2 = freshDir(); const real = join(dir2, 'real.json'); const link = join(dir2, 'c.json');
  writeFileSync(real, JSON.stringify({ entries: { 'kiorly-clinic|queued': goodEntry(NOW), 'kiorly-clinic|in_progress': goodEntry(NOW) } }), { mode: 0o600 });
  symlinkSync(real, link);
  assert.equal(await oneRead(makeFileCache({ file: link, ttlMs: 60000, clock: () => NOW })), 2);
});

test('D1 a group/world-writable cache file is ignored; a group/world-writable directory disables the cache', async () => {
  const dir = freshDir(); const file = join(dir, 'c.json');
  const body = JSON.stringify({ entries: { 'kiorly-clinic|queued': goodEntry(NOW), 'kiorly-clinic|in_progress': goodEntry(NOW) } });
  writeFileSync(file, body, { mode: 0o600 }); chmodSync(file, 0o660);
  assert.equal(await oneRead(makeFileCache({ file, ttlMs: 60000, clock: () => NOW })), 2, 'group-writable file ignored');
  chmodSync(file, 0o602);
  assert.equal(await oneRead(makeFileCache({ file, ttlMs: 60000, clock: () => NOW })), 2, 'world-writable file ignored');
  chmodSync(file, 0o600);
  assert.equal(await oneRead(makeFileCache({ file, ttlMs: 60000, clock: () => NOW })), 0, 'control: a private file is served');
  chmodSync(dir, 0o770);
  assert.equal(makeFileCache({ file, ttlMs: 60000, clock: () => NOW }), undefined, 'group-writable directory: no cache at all');
  chmodSync(dir, 0o700);
});

test('D1 a file that is not a regular file, a directory symlink, or a missing directory yields no unsafe cache', () => {
  const dir = freshDir(); const file = join(dir, 'c.json');
  mkdirSync(file); // a directory where the file should be: read ignored, write fails quietly
  const c = makeFileCache({ file, ttlMs: 60000, clock: () => NOW });
  c.set('k|queued', { count: 1, truncated: false, oldestTs: null }); c.save();
  assert.equal(lstatSync(file).isDirectory(), true);
  const realDir = freshDir(); const link = join(freshDir(), 'sub'); symlinkSync(realDir, link);
  assert.equal(makeFileCache({ file: join(link, 'c.json'), ttlMs: 60000, clock: () => NOW }), undefined, 'a symlinked directory is rejected');
  assert.equal(makeFileCache({ file: join(dir, 'nope', 'c.json'), ttlMs: 60000, clock: () => NOW }), undefined, 'missing dir without createDir');
});

test('D1 createDir makes a private 0700 directory and the saved file is 0600', async () => {
  const base = freshDir(); const file = join(base, 'u', 'cache.json');
  const c = makeFileCache({ file, ttlMs: 60000, clock: () => NOW, createDir: true });
  assert.ok(c);
  assert.equal(statSync(join(base, 'u')).mode & 0o077, 0);
  await oneRead(c);
  assert.equal(statSync(file).mode & 0o777, 0o600);
});

test('D1 the security class never reads or writes the cache', async () => {
  const dir = freshDir(); const file = join(dir, 'c.json');
  writeFileSync(file, JSON.stringify({ entries: {} }), { mode: 0o600 });
  const before = readFileSync(file, 'utf8');
  const exec = countingExec({}); const w = process.stdout.write.bind(process.stdout); process.stdout.write = () => true;
  let code; try { code = await main(['--class', 'security', '--cache-ttl', '60', '--cache-file', file], { exec, sleep: noSleep, now: NOW }); } finally { process.stdout.write = w; }
  assert.equal(code, EXIT.OK);
  assert.equal(readFileSync(file, 'utf8'), before, 'cache file untouched');
});
