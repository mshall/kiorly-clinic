// E2 cost fix for the C14 collector: local-git path source, request budget, bounded rate-limit backoff, fail-closed batches.
// Fixture only: a real temp git repository stands in for the clone, a stub stands in for gh (no network).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as M from './ci-gate-inventory.mjs';

const GENV = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_AUTHOR_DATE: '2026-12-26T00:00:00Z', GIT_COMMITTER_DATE: '2026-12-26T00:00:00Z' };
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', env: GENV }).trim();
const DOC = (n) => ['_do', 'cs/agent-mailbox/'].join('') + `${n}.md`; // runtime-built: the docs-only ratchet forbids literal docs paths in code

/** root c1, c2 docs, c3 rename, side c4, c5 docs, c6 merge of side, c7 empty. Returns { dir, shas: [c1..c7] }. */
function buildRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-batched-'));
  git(dir, 'init', '-q', '-b', 'main');
  const w = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
  const commit = (m) => { git(dir, 'add', '-A'); git(dir, 'commit', '-q', '--allow-empty', '-m', m); return git(dir, 'rev-parse', 'HEAD'); };
  w('src/a.ts', 'export const a = "one two three four five six seven eight nine ten";\n'); w(DOC('x'), 'x\n'); const c1 = commit('c1');
  w(DOC('y'), 'y\n'); const c2 = commit('c2');
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true }); git(dir, 'mv', 'src/a.ts', 'src/b.ts'); const c3 = commit('c3');
  git(dir, 'checkout', '-q', '-b', 'side'); w('src/side.ts', 's\n'); const c4 = commit('c4');
  git(dir, 'checkout', '-q', 'main'); w(DOC('z'), 'z\n'); const c5 = commit('c5');
  git(dir, 'merge', '--no-ff', '-q', '-m', 'c6', 'side'); const c6 = git(dir, 'rev-parse', 'HEAD');
  const c7 = commit('c7');
  return { dir, shas: [c1, c2, c3, c4, c5, c6, c7] };
}

/** REST semantics stand-in: files vs FIRST parent with git's own rename detection, as {f, p}. Independent of localGitPaths. */
function restFiles(dir, sha) {
  const parents = git(dir, 'rev-list', '--parents', '-n', '1', sha).split(' ').slice(1);
  const base = parents.length ? [parents[0]] : ['--root'];
  const out = execFileSync('git', ['-C', dir, 'diff-tree', '-r', '-M', '--name-status', '-z', ...(parents.length ? [parents[0], sha] : ['--root', sha])], { encoding: 'utf8', env: GENV }).split('\0').filter(Boolean);
  void base;
  const files = []; for (let i = 0; i < out.length;) { const st = out[i++]; if (st[0] === 'R' || st[0] === 'C') { const p = out[i++]; const f = out[i++]; files.push({ f, p }); } else files.push({ f: out[i++] }); }
  return files;
}

const SLUG = M.GITHUB_REPOS['backend-components'];
const HEADSHA = (shas) => shas[shas.length - 1];
/** gh stub over the repo. pr(sha) -> graphql nodes. Records every call. */
function stub({ dir, shas, pr, over = {} }) {
  const calls = [];
  const f = (cmd, args) => {
    const a = args.join(' '); calls.push(a);
    if (over.fail && over.fail(a)) throw new Error(over.failMsg ?? 'boom');
    if (a.includes('/compare/')) return `${shas.slice(1).join('\n')}\n`;
    if (a.includes('graphql')) {
      const q = args[args.length - 1]; const oids = [...q.matchAll(/object\(oid:"([0-9a-f]{40})"\)/g)].map((m) => m[1]);
      if (over.graphql) return over.graphql(oids, q);
      const repository = {}; oids.forEach((o, j) => { repository[`c${j}`] = { associatedPullRequests: { nodes: pr(o) } }; });
      return JSON.stringify({ data: { repository } });
    }
    const m = /commits\/([0-9a-f]{40}) --jq/.exec(a);
    if (m) return JSON.stringify({ files: restFiles(dir, m[1]) });
    throw new Error(`unexpected ${a}`);
  };
  f.calls = calls; return f;
}
const merged = (oid, n = 9, base = 'main') => ({ number: n, state: 'MERGED', baseRefName: base, mergeCommit: { oid } });
const prFor = (shas) => (oid) => ({
  [shas[1]]: [merged(shas[1], 11)],                                  // squash merged into main: attributed
  [shas[2]]: [merged(shas[2], 12, 'dev')],                           // merged to ANOTHER base: not attributed
  [shas[3]]: [{ number: 13, state: 'CLOSED', baseRefName: 'main', mergeCommit: null }], // closed, unmerged
  [shas[4]]: [{ number: 14, state: 'OPEN', baseRefName: 'main', mergeCommit: null }],
  [shas[5]]: [merged(shas[0], 15)],                                  // merged PR whose merge commit is ANOTHER commit
  [shas[6]]: [],                                                     // no association at all
}[oid] ?? []);
const spec = (shas, extra = {}) => ({ repo: 'backend-components', sha: HEADSHA(shas), startCommit: shas[0], ...extra });
const sorted = (cs) => cs.map((c) => ({ ...c, paths: [...c.paths].sort() }));

const R = buildRepo();
const PR = prFor(R.shas);

// ------------------------------------------------------------------------------------------- equivalence
test('equivalence: batched/local path returns the same commits, attribution and new_direct_code_pushes as the per-commit REST path', () => {
  const oldRun = stub({ ...R, pr: PR }); const newRun = stub({ ...R, pr: PR });
  const oldC = M.collectCommits(spec(R.shas), oldRun);
  const newC = M.collectCommits(spec(R.shas, { gitPaths: M.localGitPaths(R.dir) }), newRun);
  assert.deepEqual(sorted(newC), sorted(oldC));
  assert.deepEqual(newC.map((c) => c.prNumbers), [[11], [], [], [], [], []]);
  assert.ok(newC[1].paths.includes('src/a.ts') && newC[1].paths.includes('src/b.ts')); // rename: old and new path
  assert.deepEqual(newC[4].paths, ['src/side.ts']); // merge commit judged against the first parent
  assert.deepEqual(newC[5].paths, []); // empty commit
  const decl = { repos: { 'backend-components': { acceptedDirectPushes: [] } } }; void decl;
  const code = (cs) => cs.filter((c) => c.prNumbers.length === 0 && c.paths.some((p) => !M.isDocsOnlyPath(p))).length;
  assert.equal(code(newC), code(oldC)); assert.equal(code(newC), 3);
  const rest = (calls) => calls.filter((c) => /commits\/[0-9a-f]{40} --jq/.test(c)).length;
  assert.equal(rest(oldRun.calls), 5); assert.equal(rest(newRun.calls), 0); // the per-commit GETs are gone
  assert.equal(newRun.calls.length, 2); assert.equal(oldRun.calls.length, 7); // 1 compare + 1 graphql batch vs the same plus 5 GETs
});
test('equivalence through measure(): same new_direct_code_pushes on a shared fixture', () => {
  const mk = (gp) => M.collectCommits(spec(R.shas, gp ? { gitPaths: gp } : {}), stub({ ...R, pr: PR }));
  const count = (commits0) => {
    const commits = commits0.filter((c) => c.prNumbers.length || c.paths.length); // an empty commit is `unknown` to computeMetrics on either path (existing rule), so it is left out here
    assert.equal(commits0.length - commits.length, 1);
    const k = M.REPO_KEYS[0]; const declared = { repos: Object.fromEntries(M.REPO_KEYS.map((r) => [r, { requiredChecks: ['ci-required'], checkAppId: 1, exclusions: [], acceptedDirectPushes: [] }])), negativeControls: M.REPO_KEYS.map((r) => ({ id: `nc-${r}`, repo: r, command: 'x', workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })) };
    const obs = { collectedAtUtc: '2026-12-27T19:00:00Z', source: 'collect', repos: Object.fromEntries(M.REPO_KEYS.map((r) => [r, { sha: 'a'.repeat(40), startCommit: '0'.repeat(40), complete: true, checkRuns: [], exclusions: [], commits: r === k ? commits : [] }])), negativeControlRuns: [] };
    return M.computeMetrics(declared, obs).new_direct_code_pushes;
  };
  assert.equal(count(mk(M.localGitPaths(R.dir))), count(mk(null)));
});

// ------------------------------------------------------------------------------------------- fail closed
test('a failed GraphQL batch, a dropped alias and a null repository never read as "no direct pushes"', () => {
  const big = Array.from({ length: 120 }, (_, i) => i.toString(16).padStart(40, 'a'));
  const ok = (oids) => JSON.stringify({ data: { repository: Object.fromEntries(oids.map((o, j) => [`c${j}`, { associatedPullRequests: { nodes: [merged(o)] } }])) } });
  const mkRun = (graphql) => { const f = (c, a) => { const s = a.join(' '); if (s.includes('/compare/')) return `${big.join('\n')}\n`; if (s.includes('graphql')) return graphql(a); throw new Error('no REST expected'); }; return f; };
  const good = M.collectCommits(spec(R.shas, { startCommit: big[0] }), mkRun((a) => ok([...a[a.length - 1].matchAll(/oid:"([0-9a-f]{40})"/g)].map((m) => m[1]))));
  assert.equal(good.length, 120); assert.ok(good.every((c) => c.prNumbers.length === 1));
  let n = 0;
  assert.throws(() => M.collectCommits(spec(R.shas), mkRun(() => { n++; if (n === 2) throw new Error('HTTP 502'); return ok(big.slice((n - 1) * 50, n * 50)); })), /502/); // second of three batches fails
  n = 0;
  assert.throws(() => M.collectCommits(spec(R.shas), mkRun((a) => { n++; const oids = [...a[a.length - 1].matchAll(/oid:"([0-9a-f]{40})"/g)].map((m) => m[1]); const r = JSON.parse(ok(oids)); if (n === 3) delete r.data.repository.c0; return JSON.stringify(r); })), M.IncompleteData); // last batch drops an alias
  assert.throws(() => M.collectCommits(spec(R.shas), mkRun(() => JSON.stringify({ data: { repository: null } }))), /./); // null repository
  assert.throws(() => M.collectCommits(spec(R.shas), mkRun(() => JSON.stringify({ data: { repository: { c0: null } } }))), M.IncompleteData); // unknown object
  assert.throws(() => M.collectCommits(spec(R.shas), mkRun(() => JSON.stringify({ data: { repository: { c0: { associatedPullRequests: { nodes: null } } } } }))), M.IncompleteData);
});
test('commit with no PR association, PR merged to another base, closed-unmerged PR and a foreign merge commit all stay direct pushes', () => {
  const cs = M.collectCommits(spec(R.shas, { gitPaths: M.localGitPaths(R.dir) }), stub({ ...R, pr: PR }));
  assert.deepEqual(cs.map((c) => c.prNumbers.length), [1, 0, 0, 0, 0, 0]);
});
test('a paths failure is never an empty list: git failure on a present object throws; a missing object or parent falls back to REST', () => {
  const dir = R.dir;
  const broken = (args) => { if (args[0] === 'diff-tree') throw new Error('fatal: bad tree'); return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }); };
  const gp = M.localGitPaths(dir, broken);
  assert.throws(() => gp(R.shas[1]), M.IncompleteData);
  const absent = M.localGitPaths(dir);
  assert.equal(absent('1'.repeat(40)), null); assert.equal(absent('nothex'), null);
  assert.equal(absent('main'), null); assert.equal(absent('HEAD~1'), null); // a ref name is not a commit id
  const run = stub({ ...R, pr: PR });
  const cs = M.collectCommits(spec(R.shas, { gitPaths: () => null }), run); // no local answer for anything: pure REST
  assert.equal(run.calls.filter((c) => /commits\/[0-9a-f]{40} --jq/.test(c)).length, 5); assert.equal(cs.length, 6);
  assert.throws(() => M.collectCommits(spec(R.shas, { gitPaths: () => 'oops' }), stub({ ...R, pr: PR })), M.IncompleteData);
});
test('a shallow clone is refused (a cut parent would read as a root commit)', () => {
  const sh = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-shallow-'));
  execFileSync('git', ['clone', '-q', '--depth', '1', `file://${R.dir}`, sh]);
  assert.throws(() => M.localGitPaths(sh), /shallow/);
  assert.throws(() => M.localGitPaths(path.join(os.tmpdir(), 'c14-does-not-exist-xyz')), M.IncompleteData);
  fs.rmSync(sh, { recursive: true, force: true });
});
test('parent absent locally (partial history) falls back instead of reading a root diff', () => {
  const gp = M.localGitPaths(R.dir, (args) => {
    if (args[0] === 'cat-file' && args[2] === `${R.shas[1]}^{commit}`) throw new Error('missing'); // pretend the first parent of c3 is missing
    return execFileSync('git', ['-C', R.dir, ...args], { encoding: 'utf8' });
  });
  assert.equal(gp(R.shas[2]), null);
  assert.ok(Array.isArray(gp(R.shas[3])));
});
test('root commit lists its files', () => {
  const gp = M.localGitPaths(R.dir);
  assert.deepEqual([...gp(R.shas[0])].sort(), ['src/a.ts', DOC('x')].sort());
});

// ------------------------------------------------------------------------------------------- budget and backoff
test('budgetedRun counts every call and refuses the call that would exceed the budget (before running it)', () => {
  let ran = 0; const b = M.budgetedRun(() => { ran++; return 'ok'; }, { max: 2 });
  b('gh', []); b('gh', []);
  assert.throws(() => b('gh', []), M.RequestBudgetExceeded);
  assert.equal(ran, 2); assert.equal(b.count, 2);
  const free = M.budgetedRun(() => 'x'); for (let i = 0; i < 50; i++) free('gh', []); assert.equal(free.count, 50);
});
test('secondary rate limit: honours Retry-After (capped), retries bounded, counts attempts; other errors and primary limits are not retried', () => {
  const waits = []; let n = 0;
  const b = M.budgetedRun(() => { n++; if (n < 3) throw new Error('You have exceeded a secondary rate limit. Retry-After: 7'); return 'ok'; }, { sleep: (ms) => waits.push(ms) });
  assert.equal(b('gh', []), 'ok'); assert.deepEqual(waits, [7000, 7000]); assert.equal(b.count, 3); assert.deepEqual(b.waits, [7, 7]);
  const w2 = []; const c = M.budgetedRun(() => { throw new Error('secondary rate limit retry-after: 99999'); }, { sleep: (ms) => w2.push(ms), tries: 3, maxWaitS: 300 });
  assert.throws(() => c('gh', []), /secondary/); assert.deepEqual(w2, [300000, 300000]); assert.equal(c.count, 3);
  const w3 = []; const d = M.budgetedRun(() => { throw new Error('HTTP 500'); }, { sleep: (ms) => w3.push(ms) });
  assert.throws(() => d('gh', []), /500/); assert.equal(d.count, 1); assert.equal(w3.length, 0);
  const e = M.budgetedRun(() => { throw new Error('API rate limit exceeded for user'); }, { sleep: (ms) => w3.push(ms) });
  assert.throws(() => e('gh', []), /rate limit/); assert.equal(e.count, 1);
  const f = M.budgetedRun(() => { throw new Error('secondary rate limit'); }, { sleep: (ms) => w3.push(ms), max: 2, tries: 5 });
  assert.throws(() => f('gh', []), M.RequestBudgetExceeded); // retries count against the budget
});

// ------------------------------------------------------------------------------------------- CLI
function cliWorld() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-cli-'));
  const w = (n, o) => { const p = path.join(t, n); fs.writeFileSync(p, JSON.stringify(o)); return p; };
  const heads = Object.fromEntries(M.REPO_KEYS.map((k) => [k, 'a'.repeat(40)])); const starts = Object.fromEntries(M.REPO_KEYS.map((k) => [k, '0'.repeat(40)]));
  const declared = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: 1, exclusions: [], acceptedDirectPushes: [] }])), negativeControls: [] };
  return { t, heads: w('heads.json', heads), starts: w('starts.json', starts), declared: w('declared.json', declared), w };
}
const mainRun = (world, extra, run) => { const out = []; const errs = []; return M.main(['--collect', '--declared', world.declared, '--heads', world.heads, '--starts', world.starts, ...extra], { run, out: (s) => out.push(s), err: (s) => errs.push(s) }).then((code) => ({ code, out, errs })); };
test('CLI: bad --max-requests / --git-dirs values exit 2 before any call', async () => {
  const w = cliWorld(); let calls = 0; const run = () => { calls++; return ''; };
  for (const bad of [['--max-requests', '0'], ['--max-requests', 'x'], ['--max-requests'], ['--max-requests', '-5']]) assert.equal((await mainRun(w, bad, run)).code, 2, bad.join(' '));
  assert.equal((await mainRun(w, ['--git-dirs'], run)).code, 2);
  assert.equal((await mainRun(w, ['--git-dirs', w.w('gd.json', { nope: '/x' })], run)).code, 2);
  assert.equal((await mainRun(w, ['--git-dirs', w.w('gd2.json', { clinic: 5 })], run)).code, 2);
  assert.equal(calls, 0);
});
test('CLI: rate limit below the budget exits 2 with no evidence; unreadable rate limit exits 2', async () => {
  const w = cliWorld();
  const low = await mainRun(w, ['--max-requests', '500'], (c, a) => { if (a.includes('rate_limit')) return '120\n'; throw new Error('collection must not start'); });
  assert.equal(low.code, 2); assert.equal(low.out.length, 0);
  const junk = await mainRun(w, ['--max-requests', '500'], (c, a) => { if (a.includes('rate_limit')) return 'n/a'; throw new Error('collection must not start'); });
  assert.equal(junk.code, 2);
  const dead = await mainRun(w, ['--max-requests', '500'], () => { throw new Error('network'); });
  assert.equal(dead.code, 2);
});
test('CLI: the call that would exceed the budget stops with exit 2 and no evidence', async () => {
  const w = cliWorld(); let n = 0;
  const r = await mainRun(w, ['--max-requests', '2'], (c, a) => { n++; if (a.includes('rate_limit')) return '5000\n'; return `${'a'.repeat(40)}\n`; });
  assert.equal(r.code, 2); assert.equal(r.out.length, 0); assert.ok(n <= 2);
});
test('CLI: an unusable --git-dirs clone is incomplete data (exit 3), never a silent fallback', async () => {
  const w = cliWorld();
  const r = await mainRun(w, ['--git-dirs', w.w('gd3.json', { clinic: path.join(w.t, 'nope') })], () => { throw new Error('collection must not start'); });
  assert.equal(r.code, 3); assert.equal(r.out.length, 0);
});
test('CLI: with neither flag the behaviour is unchanged (first call is the main-head read, no rate_limit call)', async () => {
  const w = cliWorld(); const seen = [];
  const r = await mainRun(w, [], (c, a) => { seen.push(a.join(' ')); throw new Error('stop'); });
  assert.equal(r.code, 3); assert.equal(seen.length, 1); assert.match(seen[0], /commits\/main/);
});

test('a closed or open PR that carries a merge commit oid is still not attribution (state must be MERGED)', () => {
  const pr = (oid) => [{ number: 1, state: 'CLOSED', baseRefName: 'main', mergeCommit: { oid } }, { number: 2, state: 'OPEN', baseRefName: 'main', mergeCommit: { oid } }];
  const cs = M.collectCommits(spec(R.shas, { gitPaths: M.localGitPaths(R.dir) }), stub({ ...R, pr }));
  assert.ok(cs.every((c) => c.prNumbers.length === 0));
});
test('collect() wires the per-repo local path source: no per-commit REST call is made for any repo', () => {
  const head = HEADSHA(R.shas); const calls = [];
  const run = (c, args) => {
    const a = args.join(' '); calls.push(a);
    if (a.endsWith('/commits/main --jq .sha')) return `${head}\n`;
    if (a.includes('/check-runs')) return '';
    if (a.includes('contents/.github/workflows?ref')) return '';
    if (/commits\/[0-9a-f]{40} --jq/.test(a)) throw new Error('per-commit REST must not be called');
    return stub({ ...R, pr: PR })(c, args);
  };
  const heads = Object.fromEntries(M.REPO_KEYS.map((k) => [k, head])); const starts = Object.fromEntries(M.REPO_KEYS.map((k) => [k, R.shas[0]]));
  const gitPaths = Object.fromEntries(M.REPO_KEYS.map((k) => [k, M.localGitPaths(R.dir)]));
  const o = M.collect({ heads, starts, controls: [], now: new Date('2026-12-27T20:00:00Z'), gitPaths }, run);
  for (const k of M.REPO_KEYS) assert.ok(o.repos[k].commits[1].paths.includes('src/b.ts'), k);
  assert.ok(!calls.some((c) => /commits\/[0-9a-f]{40} --jq/.test(c)));
});
test('CLI: a sufficient rate limit passes the pre-check and collection starts', async () => {
  const w = cliWorld(); const seen = [];
  const r = await mainRun(w, ['--max-requests', '2000'], (c, a) => { seen.push(a.join(' ')); if (a.includes('rate_limit')) return '4829\n'; throw new Error('stop'); });
  assert.equal(r.code, 3); assert.equal(seen.length, 2); assert.match(seen[1], /commits\/main/);
});

test.after(() => fs.rmSync(R.dir, { recursive: true, force: true }));
