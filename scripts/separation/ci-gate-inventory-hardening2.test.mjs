// Follow-up hardening of the C14 collector local-git path (reviews 281 and 282 of Clinic PR 1101): grafts and replace refs refused,
// origin url check, git timeout, per-repo local/REST counters, REST 300-file guard, batch boundaries, budget exit code, flag refusal.
// Fixture only: real temporary git repositories stand in for clones, a stub stands in for gh (no network).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as M from './ci-gate-inventory.mjs';

const GENV = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_AUTHOR_DATE: '2026-12-26T00:00:00Z', GIT_COMMITTER_DATE: '2026-12-26T00:00:00Z' };
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', env: GENV }).trim();
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const SLUG = M.GITHUB_REPOS['backend-components'];
const dirs = [];

/** three commits c1 (root), c2, c3 on main; origin set to `origin` unless null. */
function repo(origin = `https://github.com/${SLUG}.git`) {
  const dir = tmp('c14-h2-'); dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  const commit = (f, t, m) => { fs.writeFileSync(path.join(dir, f), t); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', m); return git(dir, 'rev-parse', 'HEAD'); };
  const c1 = commit('a.ts', '1\n', 'c1'); const c2 = commit('b.ts', '2\n', 'c2'); const c3 = commit('c.ts', '3\n', 'c3');
  if (origin !== null) git(dir, 'remote', 'add', 'origin', origin);
  return { dir, shas: [c1, c2, c3] };
}
const passthrough = (dir) => (args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' });

// ------------------------------------------------------------------------------------------- N2 grafts and replace refs
test('a clone with refs/replace/* is refused (it rewrites objects)', () => {
  const r = repo(); git(r.dir, 'replace', r.shas[1], r.shas[0]);
  assert.throws(() => M.localGitPaths(r.dir), /replace/);
  assert.throws(() => M.localGitPaths(r.dir, undefined, { expectedSlug: SLUG }), M.IncompleteData);
});
test('a clone with info/grafts is refused (it rewrites parents)', () => {
  const r = repo(); fs.mkdirSync(path.join(r.dir, '.git', 'info'), { recursive: true });
  fs.writeFileSync(path.join(r.dir, '.git', 'info', 'grafts'), `${r.shas[2]}\n`);
  assert.throws(() => M.localGitPaths(r.dir), /grafts/);
});
test('a clean clone passes both checks; a replace-ref check that cannot run is a refusal, not a pass', () => {
  const r = repo(); assert.equal(typeof M.localGitPaths(r.dir), 'function');
  const broken = (args) => { if (args[0] === 'for-each-ref') throw new Error('boom'); return passthrough(r.dir)(args); };
  assert.throws(() => M.localGitPaths(r.dir, broken), M.IncompleteData);
  const nograft = (args) => { if (args[0] === 'rev-parse' && args[1] === '--git-path') throw new Error('boom'); return passthrough(r.dir)(args); };
  assert.throws(() => M.localGitPaths(r.dir, nograft), M.IncompleteData);
});
test('anything but a literal "false" from the shallow probe is refused (unreadable, empty, an echoed flag)', () => {
  const r = repo();
  for (const v of ['', 'true', '--is-shallow-repository', 'maybe']) {
    assert.throws(() => M.localGitPaths(r.dir, (args) => (args[0] === 'rev-parse' && args[1] === '--is-shallow-repository' ? `${v}\n` : passthrough(r.dir)(args))), /shallow/, JSON.stringify(v));
  }
});
test('the default git runs with replace refs off, the replace env set, and raw bytes', () => {
  const bin = path.join(tmp('c14-h2-bin-'), 'fakegit'); dirs.push(path.dirname(bin));
  const log = `${bin}.log`;
  fs.writeFileSync(bin, `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\nprintf 'ENV=%s\\n' "$GIT_NO_REPLACE_OBJECTS" >> '${log}'\nprintf 'false\\n'\n`, { mode: 0o755 });
  const g = M.defaultGit('/some/dir', { bin });
  const out = g(['rev-parse', '--is-shallow-repository']);
  assert.ok(Buffer.isBuffer(out)); assert.equal(out.toString().trim(), 'false');
  const text = fs.readFileSync(log, 'utf8');
  assert.match(text, /-c core\.useReplaceRefs=false -C \/some\/dir rev-parse --is-shallow-repository/); assert.match(text, /ENV=1/);
});
test('a real clone through the default git sees the same answers as the passthrough (default invoker is functional)', () => {
  const r = repo(); const gp = M.localGitPaths(r.dir, undefined, { expectedSlug: SLUG });
  assert.deepEqual(gp(r.shas[1]), ['b.ts']); assert.deepEqual(gp(r.shas[0]), ['a.ts']);
});

// ------------------------------------------------------------------------------------------- timeout
test('a hung git is killed at the timeout and refused, never read as data', () => {
  const bin = path.join(tmp('c14-h2-slow-'), 'slowgit'); dirs.push(path.dirname(bin));
  fs.writeFileSync(bin, '#!/bin/sh\nsleep 4\necho false\n', { mode: 0o755 });
  const t0 = Date.now();
  assert.throws(() => M.localGitPaths('/x', M.defaultGit('/x', { bin, timeoutMs: 200 })), M.IncompleteData);
  assert.ok(Date.now() - t0 < 3000, 'killed well before the script would finish');
});
test('a timeout on a present object is a refusal, not "object absent" (which would fall back silently)', () => {
  const r = repo(); const t = Object.assign(new Error('spawnSync git ETIMEDOUT'), { code: 'ETIMEDOUT' });
  const gp = M.localGitPaths(r.dir, (args) => { if (args[0] === 'cat-file') throw t; return passthrough(r.dir)(args); });
  assert.throws(() => gp(r.shas[1]), M.IncompleteData);
  const gp2 = M.localGitPaths(r.dir, (args) => { if (args[0] === 'cat-file' && args[2].startsWith(r.shas[1])) throw t; return passthrough(r.dir)(args); });
  assert.throws(() => gp2(r.shas[2]), M.IncompleteData); // the parent probe times out
});

// ------------------------------------------------------------------------------------------- N4 survivors: rev-list, origin, REST cap
test('a rev-list failure throws and never falls back to a full-tree listing', () => {
  const r = repo(); const calls = [];
  const gp = M.localGitPaths(r.dir, (args) => { calls.push(args[0]); if (args[0] === 'rev-list') throw new Error('fatal'); return passthrough(r.dir)(args); });
  assert.throws(() => gp(r.shas[2]), M.IncompleteData);
  assert.ok(!calls.includes('diff-tree'));
  const odd = M.localGitPaths(r.dir, (args) => (args[0] === 'rev-list' ? '\n' : passthrough(r.dir)(args)));
  assert.throws(() => odd(r.shas[2]), M.IncompleteData); // empty output must not read as "no parents"
  const other = M.localGitPaths(r.dir, (args) => (args[0] === 'rev-list' ? `${'f'.repeat(40)}\n` : passthrough(r.dir)(args)));
  assert.throws(() => other(r.shas[2]), M.IncompleteData);
});
test('origin url must be the mapped repository (https, ssh and scp forms), else refused with exit-3 class and no secret echoed', () => {
  for (const u of [`https://github.com/${SLUG}`, `https://github.com/${SLUG}.git`, `git@github.com:${SLUG}.git`, `ssh://git@github.com/${SLUG}.git`, `https://x:tok@github.com/${SLUG}.git`, `https://github.com/${SLUG.toUpperCase()}.git`]) {
    const r = repo(u); assert.equal(typeof M.localGitPaths(r.dir, undefined, { expectedSlug: SLUG }), 'function', u);
  }
  for (const u of [`https://github.com/${M.GITHUB_REPOS.clinic}.git`, `https://github.com/${SLUG}-evil.git`, `https://gitlab.com/${SLUG}.git`, `/local/path/${SLUG}`, `https://github.com/evil/${SLUG}.git`]) {
    const r = repo(u); assert.throws(() => M.localGitPaths(r.dir, undefined, { expectedSlug: SLUG }), M.IncompleteData, u);
  }
  const none = repo(null); assert.throws(() => M.localGitPaths(none.dir, undefined, { expectedSlug: SLUG }), /origin/);
  const secret = repo('https://user:SUPERSECRETTOKEN@github.com/evil/other.git');
  try { M.localGitPaths(secret.dir, undefined, { expectedSlug: SLUG }); assert.fail('must throw'); } catch (e) { assert.ok(!String(e.message).includes('SUPERSECRETTOKEN')); }
  assert.equal(M.githubSlugOf('git@github.com:A/B.git'), 'a/b'); assert.equal(M.githubSlugOf('nonsense'), null);
});
test('CLI: one (clinic) clone mapped to every repo key is rejected by the origin check, exit 3, before any gh call', async () => {
  const world = cliWorld(); const r = repo(`https://github.com/${M.GITHUB_REPOS.clinic}.git`);
  const map = world.w('map.json', Object.fromEntries(M.REPO_KEYS.map((k) => [k, r.dir])));
  let ghCalls = 0; const res = await mainRun(world, ['--git-dirs', map], () => { ghCalls++; throw new Error('gh must not be called'); });
  assert.equal(res.code, 3); assert.equal(res.out.length, 0); assert.equal(ghCalls, 0);
  const only = world.w('map2.json', { clinic: r.dir }); // the right key passes construction (then collection starts and the stub stops it)
  const ok = await mainRun(world, ['--git-dirs', only], () => { throw new Error('stop'); });
  assert.equal(ok.code, 3); assert.equal(ok.out.length, 0);
});
test('REST commit file list at the 300 cap is incomplete data (a truncated list is never read as complete); 299 passes', () => {
  const sha = 'b'.repeat(40);
  const mk = (n) => (c, args) => {
    const a = args.join(' ');
    if (a.includes('/compare/')) return `${sha}\n`;
    if (a.includes('graphql')) return JSON.stringify({ data: { repository: { c0: { associatedPullRequests: { nodes: [] } } } } });
    return JSON.stringify({ files: Array.from({ length: n }, (_, i) => ({ f: `src/f${i}.ts` })) });
  };
  const spec = { repo: 'backend-components', sha, startCommit: 'a'.repeat(40) };
  assert.throws(() => M.collectCommits(spec, mk(300)), M.IncompleteData);
  assert.throws(() => M.collectCommits(spec, mk(301)), /truncated/);
  const ok = M.collectCommits(spec, mk(299)); assert.equal(ok[0].paths.length, 299);
});

// ------------------------------------------------------------------------------------------- non-UTF8 paths
test('non-UTF8 path bytes decode to U+FFFD (documented replacement), the path stays a code path, and Buffers and strings both work', () => {
  const r = repo();
  const bytes = Buffer.concat([Buffer.from('src/bad-'), Buffer.from([0xff, 0xfe]), Buffer.from('.ts\0_d'), Buffer.from('ocs/ok.md\0')]);
  const gp = M.localGitPaths(r.dir, (args) => (args[0] === 'diff-tree' ? bytes : passthrough(r.dir)(args)));
  const paths = gp(r.shas[1]);
  assert.deepEqual(paths, ['src/bad-\uFFFD\uFFFD.ts', ['_do', 'cs/ok.md'].join('')]);
  assert.ok(!M.isDocsOnlyPath(paths[0]));
  const asString = M.localGitPaths(r.dir, (args) => (args[0] === 'diff-tree' ? 'x/y.ts\0' : passthrough(r.dir)(args)));
  assert.deepEqual(asString(r.shas[1]), ['x/y.ts']);
});

// ------------------------------------------------------------------------------------------- 282: batch boundaries
const hex = (i) => i.toString(16).padStart(40, 'a');
function batchRun(n, nodesFor = (o) => [{ number: 7, state: 'MERGED', baseRefName: 'main', mergeCommit: { oid: o } }]) {
  const shas = Array.from({ length: n }, (_, i) => hex(i + 1)); const gq = [];
  const run = (c, args) => {
    const a = args.join(' ');
    if (a.includes('/compare/')) return `${shas.join('\n')}\n`;
    if (a.includes('graphql')) {
      const oids = [...args[args.length - 1].matchAll(/object\(oid:"([0-9a-f]{40})"\)/g)].map((m) => m[1]); gq.push(oids.length);
      return JSON.stringify({ data: { repository: Object.fromEntries(oids.map((o, j) => [`c${j}`, { associatedPullRequests: { nodes: nodesFor(o) } }])) } });
    }
    throw new Error(`unexpected ${a}`);
  };
  return { shas, gq, run };
}
test('batch boundaries: 49, 50, 51, 100, 101, 150, 151 commits are all queried, none dropped, last batch sized right', () => {
  const want = { 49: [49], 50: [50], 51: [50, 1], 100: [50, 50], 101: [50, 50, 1], 150: [50, 50, 50], 151: [50, 50, 50, 1] };
  for (const [n, sizes] of Object.entries(want)) {
    const b = batchRun(Number(n)); const cs = M.collectCommits({ repo: 'backend-components', sha: b.shas.at(-1), startCommit: 'a'.repeat(40) }, b.run);
    assert.equal(cs.length, Number(n), `n=${n}`); assert.deepEqual(b.gq, sizes, `n=${n}`);
    assert.ok(cs.every((c) => c.prNumbers.length === 1), `n=${n} every commit attributed`);
  }
});
test('a repeated or unattributed commit in the final single-commit batch is still judged (101st commit is a direct push)', () => {
  const b = batchRun(101, (o) => (o === hex(101) ? [] : [{ number: 7, state: 'MERGED', baseRefName: 'main', mergeCommit: { oid: o } }]));
  const run = (c, args) => (args.join(' ').includes('/commits/') ? JSON.stringify({ files: [{ f: 'src/x.ts' }] }) : b.run(c, args));
  const cs = M.collectCommits({ repo: 'backend-components', sha: hex(101), startCommit: 'a'.repeat(40) }, run);
  assert.deepEqual(cs[100], { sha: hex(101), prNumbers: [], paths: ['src/x.ts'] }); assert.equal(cs.filter((c) => c.prNumbers.length === 0).length, 1);
});

// ------------------------------------------------------------------------------------------- 282 F1: budget exit code
test('budget exhaustion inside the negative-control reader is not wrapped into incomplete data', () => {
  const declared = { negativeControls: [{ id: 'nc-1', repo: 'clinic', workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' }], repos: { clinic: { checkAppId: 1 } } };
  const heads = { clinic: 'a'.repeat(40) };
  assert.throws(() => M.collectDeclaredControlRuns(declared, heads, () => { throw new M.RequestBudgetExceeded(5); }), M.RequestBudgetExceeded);
  assert.throws(() => M.collectDeclaredControlRuns(declared, heads, () => { throw new Error('HTTP 500'); }), M.IncompleteData); // other reader failures still exit 3
});
test('CLI: the budget running out during the negative-control read exits 2 with no evidence', async () => {
  const w = cliWorld({ withControl: true }); const world = collectWorld();
  const run = (c, args) => { const a = args.join(' '); if (a.includes('check_name=')) throw new M.RequestBudgetExceeded(99); return world.run(c, args); };
  const res = await mainRun(w, [], run);
  assert.equal(res.code, 2); assert.equal(res.out.length, 0);
});

// ------------------------------------------------------------------------------------------- N3 counters
function collectWorld() {
  const r = repo(); const head = r.shas[2];
  const rest = []; // REST commit GETs
  const run = (c, args) => {
    const a = args.join(' ');
    if (a.endsWith('/commits/main --jq .sha')) return `${head}\n`;
    if (a.includes('/check-runs')) return '';
    if (a.includes('contents/.github/workflows?ref')) return '';
    if (a.includes('/compare/')) return `${r.shas.slice(1).join('\n')}\n`;
    if (a.includes('graphql')) {
      const oids = [...args[args.length - 1].matchAll(/object\(oid:"([0-9a-f]{40})"\)/g)].map((m) => m[1]);
      return JSON.stringify({ data: { repository: Object.fromEntries(oids.map((o, j) => [`c${j}`, { associatedPullRequests: { nodes: [] } }])) } });
    }
    if (/commits\/[0-9a-f]{40} --jq/.test(a)) { rest.push(a); return JSON.stringify({ files: [{ f: 'src/q.ts' }] }); }
    throw new Error(`unexpected ${a}`);
  };
  return { r, head, run, rest };
}
function cliWorld({ withControl = false } = {}) {
  const t = tmp('c14-h2-cli-'); dirs.push(t);
  const w = (n, o) => { const p = path.join(t, n); fs.writeFileSync(p, JSON.stringify(o)); return p; };
  const base = collectWorld();
  const heads = Object.fromEntries(M.REPO_KEYS.map((k) => [k, base.head])); const starts = Object.fromEntries(M.REPO_KEYS.map((k) => [k, base.r.shas[0]]));
  const declared = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: 1, exclusions: [], acceptedDirectPushes: [] }])), negativeControls: withControl ? [{ id: 'nc-1', repo: 'clinic', workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' }] : [] };
  return { t, w, heads: w('heads.json', heads), starts: w('starts.json', starts), declared: w('declared.json', declared), controls: w('controls.json', []), withControl };
}
const mainRun = (world, extra, run) => {
  const out = []; const stderr = [];
  const argv = ['--collect', '--declared', world.declared, '--heads', world.heads, '--starts', world.starts, ...(world.withControl ? [] : ['--controls', world.controls]), ...extra];
  return M.main(argv, { run, out: (s) => out.push(s), err: (s) => stderr.push(s) }).then((code) => ({ code, out, stderr }));
};
test('collectCommits counts local vs REST answers; PR-attributed commits are counted in neither', () => {
  const w = collectWorld(); const counters = { local: 0, rest: 0 };
  const spec = { repo: 'backend-components', sha: w.head, startCommit: w.r.shas[0], counters, gitPaths: M.localGitPaths(w.r.dir) };
  M.collectCommits(spec, w.run); assert.deepEqual(counters, { local: 2, rest: 0 });
  const c2 = { local: 0, rest: 0 }; M.collectCommits({ ...spec, counters: c2, gitPaths: () => null }, w.run); assert.deepEqual(c2, { local: 0, rest: 2 });
  const c3 = { local: 0, rest: 0 }; M.collectCommits({ ...spec, counters: c3, gitPaths: (s) => (s === w.r.shas[1] ? ['a'] : null) }, w.run); assert.deepEqual(c3, { local: 1, rest: 1 });
});
test('collect() fills per-repo stats', () => {
  const w = collectWorld(); const stats = {};
  const heads = Object.fromEntries(M.REPO_KEYS.map((k) => [k, w.head])); const starts = Object.fromEntries(M.REPO_KEYS.map((k) => [k, w.r.shas[0]]));
  M.collect({ heads, starts, controls: [], now: new Date('2026-12-27T20:00:00Z'), gitPaths: { clinic: M.localGitPaths(w.r.dir) }, stats }, w.run);
  assert.deepEqual(stats.clinic, { local: 2, rest: 0 }); for (const k of M.REPO_KEYS.slice(1)) assert.deepEqual(stats[k], { local: 0, rest: 2 });
});
test('CLI: stderr states per repo how many paths came from local git vs REST; a mapped repo that fell back is warned about', async () => {
  const world = cliWorld(); const cw = collectWorld();
  const ok = await mainRun(world, ['--git-dirs', world.w('good.json', { 'backend-components': cw.r.dir })], cw.run);
  assert.notEqual(ok.code, 2); // (the fixture declares no negative controls, so measure() itself ends 3 after the counters are printed)
  const e = ok.stderr.join('');
  assert.match(e, /paths backend-components: local git 2, REST fallback 0 \(mapped\)/); assert.match(e, /paths clinic: local git 0, REST fallback 2 \(no --git-dirs entry\)/);
  assert.ok(!/warning: --git-dirs entry/.test(e));
  // a stale or wrong clone: right origin, but none of the shas exist in it
  const stale = repo(); fs.writeFileSync(path.join(stale.dir, 'z.ts'), 'z\n'); git(stale.dir, 'commit', '-q', '--amend', '-am', 'other', '--no-edit', '--date=2020-01-01T00:00:00Z');
  const cw2 = collectWorld(); const other = tmp('c14-h2-other-'); dirs.push(other); git(other, 'init', '-q', '-b', 'main'); fs.writeFileSync(path.join(other, 'only.ts'), 'o\n'); git(other, 'add', '-A'); git(other, 'commit', '-q', '-m', 'unrelated'); git(other, 'remote', 'add', 'origin', `https://github.com/${SLUG}.git`);
  const bad = await mainRun(world, ['--git-dirs', world.w('stale.json', { 'backend-components': other })], cw2.run);
  assert.notEqual(bad.code, 2); const be = bad.stderr.join('');
  assert.match(be, /warning: --git-dirs entry for backend-components answered 0 commit\(s\) locally but 2 fell back to REST/);
  assert.match(be, /paths backend-components: local git 0, REST fallback 2 \(mapped\)/);
  void stale;
});
test('CLI: --require-local exits 2 with no evidence on any fallback of a mapped repo, passes when all are local, and needs --git-dirs', async () => {
  const world = cliWorld(); const cw = collectWorld();
  const other = tmp('c14-h2-other2-'); dirs.push(other); git(other, 'init', '-q', '-b', 'main'); fs.writeFileSync(path.join(other, 'only.ts'), 'o\n'); git(other, 'add', '-A'); git(other, 'commit', '-q', '-m', 'unrelated'); git(other, 'remote', 'add', 'origin', `https://github.com/${SLUG}.git`);
  const bad = await mainRun(world, ['--git-dirs', world.w('stale2.json', { 'backend-components': other }), '--require-local'], cw.run);
  assert.equal(bad.code, 2); assert.equal(bad.out.length, 0);
  const good = await mainRun(world, ['--git-dirs', world.w('good2.json', { 'backend-components': cw.r.dir }), '--require-local'], cw.run);
  assert.notEqual(good.code, 2);
  const bare = await mainRun(world, ['--require-local'], () => { throw new Error('gh must not be called'); });
  assert.equal(bare.code, 2);
});

// ------------------------------------------------------------------------------------------- 282 F5: flags ignored in --input mode
test('CLI: collect-only flags with --input exit 2 instead of being silently ignored', async () => {
  const world = cliWorld(); const t = world.t;
  const observed = path.join(t, 'obs.json'); fs.writeFileSync(observed, '{}');
  const base = ['--declared', world.declared, '--input', observed];
  for (const extra of [['--git-dirs', world.heads], ['--max-requests', '5'], ['--require-local'], ['--heads', world.heads], ['--starts', world.starts], ['--controls', world.controls]]) {
    const errs = []; const code = await M.main([...base, ...extra], { out: () => {}, err: () => {} });
    void errs; assert.equal(code, 2, extra.join(' '));
  }
  assert.notEqual(await M.main(base, { out: () => {}, err: () => {} }), 2); // without them the input path is unchanged (here: incomplete observed data, 3)
});

test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
