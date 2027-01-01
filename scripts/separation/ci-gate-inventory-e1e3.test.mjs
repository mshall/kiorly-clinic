// E3 (empty merge commit accepted as a zero-path commit) and E1 (opt-in docs-only descendant of the candidate head) of the C14 collector.
// Fixture only: real temporary git repositories stand in for clones, a stub stands in for gh (no network). The 14 Dec rehearsal facts:
// backend-components b5eb7f2e is a 2-parent merge with an empty first-parent diff (REST lists zero files too).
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
const dirs = [];
const SLUG = M.GITHUB_REPOS.clinic;
const MANIFEST = '_docs/separation/ah-c2-manifest.json';
const manifestText = (extra = {}) => `${JSON.stringify({ candidate: { repos: { clinic: { sha: 'x'.repeat(40) } } }, rows: [{ id: 4, evidence: [] }], policy: { maxEvidenceAgeHours: 72 }, ...extra }, null, 2)}\n`;

/** Clinic-like clone: c1 (root, src + manifest), c2 = H0 (candidate). Returns helpers to add commits. */
function clinic() {
  const dir = tmp('c14-e1e3-'); dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  const write = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
  const commit = (files, m) => { for (const [f, t] of Object.entries(files)) write(f, t); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', m); return git(dir, 'rev-parse', 'HEAD'); };
  const c1 = commit({ 'src/a.ts': '1\n', [MANIFEST]: manifestText(), '_docs/agent-mailbox/m0.md': 'm0\n' }, 'c1');
  const h0 = commit({ 'src/b.ts': '2\n' }, 'h0');
  git(dir, 'remote', 'add', 'origin', `https://github.com/${SLUG}.git`);
  return { dir, c1, h0, commit, write };
}
const hex = (n) => n.toString(16).padStart(40, '0');

/** gh stub for one repo: compare lists `shas`; every commit is unattributed; REST commit replies come from `rest(sha)`; main is `main`. */
function stubRun({ main, shas, rest = () => ({ files: [{ f: 'src/q.ts' }] }), log = [] }) {
  return (c, args) => {
    const a = args.join(' '); log.push(a);
    if (a.endsWith('/commits/main --jq .sha')) return `${typeof main === 'function' ? main(a) : main}\n`;
    if (a.includes('/check-runs')) return '';
    if (a.includes('contents/.github/workflows?ref')) return '';
    if (a.includes('/compare/')) return `${shas.join('\n')}\n`;
    if (a.includes('graphql')) {
      const oids = [...args[args.length - 1].matchAll(/object\(oid:"([0-9a-f]{40})"\)/g)].map((m) => m[1]);
      return JSON.stringify({ data: { repository: Object.fromEntries(oids.map((o, j) => [`c${j}`, { associatedPullRequests: { nodes: [] } }])) } });
    }
    const m = /commits\/([0-9a-f]{40}) --jq/.exec(a);
    if (m) return JSON.stringify(rest(m[1]));
    throw new Error(`unexpected ${a}`);
  };
}

// =================================================================================================== E3 local git
function mergeRepo() {
  // c1, c2 on main; side branch with one commit; `-s ours` merge = 2 parents, empty first-parent diff; a normal merge = non-empty diff
  const dir = tmp('c14-e3-'); dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  const commit = (f, t, m) => { fs.writeFileSync(path.join(dir, f), t); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', m); return git(dir, 'rev-parse', 'HEAD'); };
  const c1 = commit('a.ts', '1\n', 'c1');
  git(dir, 'checkout', '-q', '-b', 'side'); const s1 = commit('side.ts', 's\n', 's1');
  git(dir, 'checkout', '-q', 'main'); const c2 = commit('b.ts', '2\n', 'c2');
  git(dir, 'merge', '-q', '--no-ff', '-s', 'ours', 'side', '-m', 'merge ours'); const emptyMerge = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'checkout', '-q', '-b', 'side2'); const s2 = commit('side2.ts', 's2\n', 's2');
  git(dir, 'checkout', '-q', 'main'); git(dir, 'merge', '-q', '--no-ff', 'side2', '-m', 'merge real'); const realMerge = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'empty non-merge'); const emptyCommit = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'remote', 'add', 'origin', `https://github.com/${M.GITHUB_REPOS['backend-components']}.git`);
  return { dir, c1, c2, s1, s2, emptyMerge, realMerge, emptyCommit };
}
const BC = 'backend-components';

test('E3 local: a merge with an empty first-parent diff is recorded as a zero-path emptyMerge and counted', () => {
  const r = mergeRepo(); const counters = { local: 0, rest: 0 };
  const cs = M.collectCommits({ repo: BC, sha: r.emptyMerge, startCommit: r.c1, counters, gitPaths: M.localGitPaths(r.dir) }, stubRun({ main: r.emptyMerge, shas: [r.emptyMerge] }));
  assert.deepEqual(cs, [{ sha: r.emptyMerge, prNumbers: [], paths: [], emptyMerge: true }]);
  assert.deepEqual(counters, { local: 1, rest: 0, emptyMerge: 1 });
});
test('E3 local: a merge that changes paths against its first parent is NOT an emptyMerge', () => {
  const r = mergeRepo();
  const cs = M.collectCommits({ repo: BC, sha: r.realMerge, startCommit: r.c1, gitPaths: M.localGitPaths(r.dir) }, stubRun({ main: r.realMerge, shas: [r.realMerge] }));
  assert.deepEqual(cs, [{ sha: r.realMerge, prNumbers: [], paths: ['side2.ts'] }]);
});
test('E3 local: an empty NON-merge commit stays zero paths without the flag, and the data is then refused exactly as before', () => {
  const r = mergeRepo();
  const cs = M.collectCommits({ repo: BC, sha: r.emptyCommit, startCommit: r.c1, gitPaths: M.localGitPaths(r.dir) }, stubRun({ main: r.emptyCommit, shas: [r.emptyCommit] }));
  assert.deepEqual(cs, [{ sha: r.emptyCommit, prNumbers: [], paths: [] }]);
  assert.match(M.validateInput(...okInput({ commits: cs })).join('|'), /has no PR and no listed paths/);
});
test('E3 local: parentCount is 2 for the merge, 1 for a normal commit, null for an unseen sha', () => {
  const r = mergeRepo(); const f = M.localGitPaths(r.dir);
  assert.equal(f.parentCount(r.emptyMerge), null); // not asked yet
  f(r.emptyMerge); f(r.c2);
  assert.equal(f.parentCount(r.emptyMerge), 2); assert.equal(f.parentCount(r.c2), 1); assert.equal(f.parentCount(hex(9)), null);
});

// =================================================================================================== E3 REST
test('E3 REST: zero files and 2 parents is an emptyMerge; the jq asks for the parent count', () => {
  const log = [];
  const cs = M.collectCommits({ repo: BC, sha: hex(2), startCommit: hex(1), counters: { local: 0, rest: 0 } }, stubRun({ main: hex(2), shas: [hex(2)], rest: () => ({ files: [], parents: 2 }), log }));
  assert.deepEqual(cs, [{ sha: hex(2), prNumbers: [], paths: [], emptyMerge: true }]);
  assert.ok(log.some((a) => /commits\/[0-9a-f]{40} --jq .*parents/.test(a)));
});
test('E3 REST: zero files with 1 parent, or no parents field, or 0 parents is not accepted (unchanged)', () => {
  for (const reply of [{ files: [], parents: 1 }, { files: [] }, { files: [], parents: 0 }, { files: [], parents: '2' }, { files: [], parents: null }]) {
    const cs = M.collectCommits({ repo: BC, sha: hex(2), startCommit: hex(1) }, stubRun({ main: hex(2), shas: [hex(2)], rest: () => reply }));
    assert.deepEqual(cs, [{ sha: hex(2), prNumbers: [], paths: [] }], JSON.stringify(reply));
  }
});
test('E3 REST: the 300-file truncation guard still wins, also for a 2-parent commit; a merge with files is a normal path list', () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ f: `a${i}.ts` }));
  assert.throws(() => M.collectCommits({ repo: BC, sha: hex(2), startCommit: hex(1) }, stubRun({ main: hex(2), shas: [hex(2)], rest: () => ({ files: many, parents: 2 }) })), /truncated/);
  const cs = M.collectCommits({ repo: BC, sha: hex(2), startCommit: hex(1) }, stubRun({ main: hex(2), shas: [hex(2)], rest: () => ({ files: [{ f: 'src/x.ts' }], parents: 2 }) }));
  assert.deepEqual(cs, [{ sha: hex(2), prNumbers: [], paths: ['src/x.ts'] }]);
});
test('E3: a PR-attributed commit never reaches the REST or local path (no emptyMerge flag on it)', () => {
  const run = (c, args) => {
    const a = args.join(' ');
    if (a.includes('/compare/')) return `${hex(2)}\n`;
    if (a.includes('graphql')) return JSON.stringify({ data: { repository: { c0: { associatedPullRequests: { nodes: [{ number: 3, state: 'MERGED', baseRefName: 'main', mergeCommit: { oid: hex(2) } }] } } } } });
    throw new Error(`unexpected ${a}`);
  };
  assert.deepEqual(M.collectCommits({ repo: BC, sha: hex(2), startCommit: hex(1) }, run), [{ sha: hex(2), prNumbers: [3], paths: [] }]);
});

// =================================================================================================== E3 validation and measure
function okInput({ commits, descendant } = {}) {
  const APP = 15368; const H = hex(0xaa);
  const declared = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: APP, exclusions: [], acceptedDirectPushes: [] }])),
    negativeControls: M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: 'x', workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })) };
  const observed = { collectedAtUtc: '2026-12-31T10:00:00Z', source: 'collect',
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: H, startCommit: hex(1), complete: true, checkRuns: [{ name: 'ci-required', conclusion: 'success', headSha: H, appId: APP }], exclusions: [],
      commits: commits ?? [{ sha: hex(3), prNumbers: [1], paths: [] }], ...(k === 'clinic' && descendant ? { descendant } : {}) }])),
    negativeControlRuns: M.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 10 + i, headSha: H, conclusion: 'failure', workflow: 'nc.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] })) };
  return [declared, observed];
}
const EM = { sha: hex(5), prNumbers: [], paths: [], emptyMerge: true };
test('E3 validate: emptyMerge true with no PR and no paths is accepted', () => assert.deepEqual(M.validateInput(...okInput({ commits: [EM] })), []));
test('E3 validate: emptyMerge is refused unless it is the literal true with no PR and no paths', () => {
  for (const c of [{ ...EM, paths: ['src/x.ts'] }, { ...EM, prNumbers: [4] }, { ...EM, emptyMerge: 'true' }, { ...EM, emptyMerge: 1 }, { ...EM, emptyMerge: false }]) {
    assert.match(M.validateInput(...okInput({ commits: [c] })).join('|'), /emptyMerge must be true/, JSON.stringify(c));
  }
});
test('E3 validate: false or absent emptyMerge on an empty commit is still the old refusal', () => {
  assert.match(M.validateInput(...okInput({ commits: [{ sha: hex(5), prNumbers: [], paths: [] }] })).join('|'), /has no PR and no listed paths/);
});
test('E3 measure: an emptyMerge commit counts as no direct code push and is listed in the evidence inputs', () => {
  const [d, o] = okInput({ commits: [EM, { sha: hex(6), prNumbers: [], paths: ['_docs/agent-mailbox/y.md'] }] });
  const r = M.measure({ declared: d, observed: o, now: new Date('2026-12-31T11:00:00Z'), environment: 'LOCAL' });
  assert.equal(r.evidence.measured.new_direct_code_pushes, 0);
  assert.deepEqual(r.evidence.inputs.emptyMergeCommits.clinic, [hex(5)]);
});
test('E3 measure: a code push next to an emptyMerge is still counted', () => {
  const [d, o] = okInput({ commits: [EM, { sha: hex(6), prNumbers: [], paths: ['src/x.ts'] }] });
  assert.equal(M.measure({ declared: d, observed: o, now: new Date('2026-12-31T11:00:00Z'), environment: 'LOCAL' }).evidence.measured.new_direct_code_pushes, 4); // the same commit list is used for each of the four repos
});

// =================================================================================================== E1 core
const desc = (r) => M.descendantAcceptor(r.dir);
const specFor = (r, main, over = {}) => ({ repo: 'clinic', sha: r.h0, startCommit: r.c1, gitPaths: M.localGitPaths(r.dir), acceptDescendant: desc(r), ...over });
const collectAt = (r, main, over, log = []) => M.collectRepo(specFor(r, main, over), stubRun({ main, shas: [r.h0], log }));

test('E1 default: a head that is not the candidate throws, even a docs-only descendant (flag absent)', () => {
  const r = clinic(); const head = r.commit({ '_docs/agent-mailbox/m1.md': 'x\n' }, 'docs');
  assert.throws(() => collectAt(r, head, { acceptDescendant: undefined }), /is not the current main head/);
  assert.throws(() => M.collect({ heads: { clinic: r.h0, marketplace: r.h0, 'provider-services': r.h0, 'backend-components': r.h0 }, starts: {}, controls: [] }, stubRun({ main: head, shas: [] })), M.IncompleteData);
});
test('E1 flag: a mailbox-only descendant is accepted, the record names candidate, head and path count, checks are read at the CANDIDATE', () => {
  const r = clinic(); r.commit({ '_docs/agent-mailbox/m1.md': 'x\n' }, 'd1'); const head = r.commit({ '_docs/agent-mailbox/m2.md': 'y\n', '_docs/other/z.md': 'z\n' }, 'd2');
  const log = []; const out = collectAt(r, head, {}, log);
  assert.deepEqual(out.descendant, { candidateSha: r.h0, observedHead: head, descendantPaths: 3 });
  assert.equal(out.sha, r.h0); assert.equal(out.complete, true);
  assert.ok(log.some((a) => a.includes(`commits/${r.h0}/check-runs`))); assert.ok(!log.some((a) => a.includes(`commits/${head}/check-runs`)));
  assert.ok(log.some((a) => a.includes(`/compare/${r.c1}...${r.h0}`)), 'the window still ends at the candidate');
});
test('E1 flag: when main equals the candidate nothing is recorded as a descendant', () => {
  const r = clinic(); const out = collectAt(r, r.h0);
  assert.equal(out.descendant, undefined); assert.ok(!('descendant' in out));
});
test('E1 flag: any code path in candidate..head refuses (exit-3 class), even one among many docs', () => {
  for (const bad of ['src/new.ts', 'scripts/x.mjs', '.github/workflows/ci.yml', 'README.md', 'package.json', '_docs/../src/x.ts']) {
    const r = clinic(); r.commit({ '_docs/agent-mailbox/m1.md': 'x\n' }, 'd1'); const head = r.commit({ [bad.includes('..') ? 'src/x.ts' : bad]: 'c\n' }, 'code');
    assert.throws(() => collectAt(r, head), (e) => e instanceof M.IncompleteData && /not an accepted docs-only descendant/.test(e.message), bad);
  }
});
test('E1 flag: a _docs/separation path refuses (verifier inputs), including the manifest and a new evidence file', () => {
  for (const f of ['_docs/separation/ah-c2-c14-declared.json', '_docs/separation/evidence/new.json', '_docs/separation/NOTE.md', '_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md']) {
    const r = clinic(); const head = r.commit({ [f]: '{}\n' }, 'sep');
    assert.throws(() => collectAt(r, head), /not an accepted docs-only descendant/, f);
  }
});
test('E1 flag: a modified or deleted mailbox file refuses (additions only)', () => {
  const r = clinic(); const head = r.commit({ '_docs/agent-mailbox/m0.md': 'changed\n' }, 'mod');
  assert.throws(() => collectAt(r, head), /R1_MAILBOX_RECORD_MUTATED/);
});
test('E1 flag: a manifest skeleton change (policy edit) refuses; a registration-field-only change is the chain rule\'s call', () => {
  const r = clinic(); const head = r.commit({ [MANIFEST]: manifestText({ policy: { maxEvidenceAgeHours: 9999 } }) }, 'skel');
  assert.throws(() => collectAt(r, head), /not an accepted docs-only descendant/);
});
test('E1 flag: a head that is not a descendant (diverged) refuses', () => {
  const r = clinic(); git(r.dir, 'checkout', '-q', '-b', 'other', r.c1); const head = r.commit({ '_docs/agent-mailbox/other.md': 'o\n' }, 'diverged');
  assert.throws(() => collectAt(r, head), /not an ancestor/);
});
test('E1 flag: a head the clone does not have refuses with a descendant-check message, never accepted', () => {
  const r = clinic();
  assert.throws(() => collectAt(r, hex(0x77)), (e) => e instanceof M.IncompleteData && /descendant check could not run/.test(e.message));
});
test('E1 flag: other repos stay strict even when an acceptor is passed', () => {
  const r = clinic(); const head = r.commit({ '_docs/agent-mailbox/m1.md': 'x\n' }, 'docs');
  for (const repo of ['marketplace', 'provider-services', 'backend-components']) assert.throws(() => collectAt(r, head, { repo }), /is not the current main head/, repo);
});
test('E1 flag: an acceptor answering ok without an integer path count, or throwing, refuses', () => {
  const r = clinic(); const head = r.commit({ '_docs/agent-mailbox/m1.md': 'x\n' }, 'docs');
  assert.throws(() => collectAt(r, head, { acceptDescendant: () => ({ ok: true }) }), M.IncompleteData);
  assert.throws(() => collectAt(r, head, { acceptDescendant: () => ({ ok: 'yes', descendantPaths: 1 }) }), M.IncompleteData);
  assert.throws(() => collectAt(r, head, { acceptDescendant: () => { throw new Error('boom'); } }), /descendant check could not run/);
  assert.throws(() => collectAt(r, head, { acceptDescendant: () => undefined }), M.IncompleteData);
});
test('E1 acceptor uses the registration chain rule itself (same verdict as chainOk on the same clone)', async () => {
  const chainMod = await import('./ah-c2-registration-chain.mjs');
  const r = clinic(); const okHead = r.commit({ '_docs/agent-mailbox/m1.md': 'x\n' }, 'docs');
  const a = desc(r)(r.h0, okHead); const c = chainMod.chainOk(chainMod.buildChain({ repoDir: r.dir, h0: r.h0, head: okHead }));
  assert.equal(a.ok, c.ok); assert.equal(a.message, c.message);
  const badHead = r.commit({ 'src/z.ts': '1\n' }, 'code');
  const a2 = desc(r)(r.h0, badHead); const c2 = chainMod.chainOk(chainMod.buildChain({ repoDir: r.dir, h0: r.h0, head: badHead }));
  assert.equal(a2.ok, false); assert.equal(a2.message, c2.message);
  assert.equal(desc(r)('zz', okHead).ok, false);
});

// =================================================================================================== E1 validation, evidence
const DESC = { candidateSha: hex(0xaa), observedHead: hex(0xbb), descendantPaths: 2 };
test('E1 validate: a well-formed descendant record passes; a malformed one is refused', () => {
  assert.deepEqual(M.validateInput(...okInput({ descendant: DESC })), []);
  for (const bad of [{ ...DESC, candidateSha: hex(0xcc) }, { ...DESC, observedHead: DESC.candidateSha }, { ...DESC, descendantPaths: -1 }, { ...DESC, descendantPaths: '2' }, { ...DESC, observedHead: 'abc' }, 'x']) {
    assert.match(M.validateInput(...okInput({ descendant: bad })).join('|'), /observed\.descendant malformed/, JSON.stringify(bad));
  }
});
test('E1 measure: an accepted descendant is recorded in the evidence inputs and the shaSet stays the candidate', () => {
  const [d, o] = okInput({ descendant: DESC });
  const ev = M.measure({ declared: d, observed: o, now: new Date('2026-12-31T11:00:00Z'), environment: 'LOCAL' }).evidence;
  assert.deepEqual(ev.inputs.acceptedDescendants, { clinic: DESC }); assert.equal(ev.shaSet.clinic, hex(0xaa));
  const [d2, o2] = okInput();
  assert.deepEqual(M.measure({ declared: d2, observed: o2, now: new Date('2026-12-31T11:00:00Z'), environment: 'LOCAL' }).evidence.inputs.acceptedDescendants, {});
});

// =================================================================================================== CLI
function cli(extraDeclared = {}) {
  const t = tmp('c14-e1e3-cli-'); dirs.push(t);
  const w = (n, o) => { const p = path.join(t, n); fs.writeFileSync(p, JSON.stringify(o)); return p; };
  const r = clinic();
  const heads = Object.fromEntries(M.REPO_KEYS.map((k) => [k, r.h0])); const starts = Object.fromEntries(M.REPO_KEYS.map((k) => [k, r.c1]));
  const [declared] = okInput();
  return { t, w, r, heads: w('heads.json', heads), starts: w('starts.json', starts), declared: w('declared.json', { ...declared, ...extraDeclared }), controls: w('controls.json', []) };
}
const mainWith = (c, extra, run) => {
  const out = []; const stderr = [];
  return M.main(['--collect', '--declared', c.declared, '--heads', c.heads, '--starts', c.starts, '--controls', c.controls, ...extra], { run, out: (s) => out.push(s), err: (s) => stderr.push(s) }).then((code) => ({ code, out, stderr: stderr.join('') }));
};
test('CLI: --allow-docs-only-descendant needs --git-dirs with a clinic entry (exit 2, gh never called)', async () => {
  const c = cli(); const nogh = () => { throw new Error('gh must not run'); };
  assert.equal((await mainWith(c, ['--allow-docs-only-descendant'], nogh)).code, 2);
  assert.equal((await mainWith(c, ['--allow-docs-only-descendant', '--git-dirs', c.w('g.json', { marketplace: c.r.dir })], nogh)).code, 2);
});
test('CLI: --allow-docs-only-descendant with --input is refused like the other collect-only flags', async () => {
  const c = cli(); const obs = c.w('obs.json', {});
  assert.equal(await M.main(['--declared', c.declared, '--input', obs, '--allow-docs-only-descendant'], { out: () => {}, err: () => {} }), 2);
});
test('CLI: without the flag a moved Clinic head exits 3; with it the descendant is accepted and printed, a code descendant exits 3', async () => {
  const c = cli(); const head = c.r.commit({ '_docs/agent-mailbox/m1.md': 'x\n' }, 'docs');
  const dirsJson = c.w('g.json', { clinic: c.r.dir });
  const onlyClinic = (h) => (a) => (a.includes('kiorly-clinic/') ? h : c.r.h0);
  const run = stubRun({ main: onlyClinic(head), shas: [c.r.h0], rest: () => ({ files: [{ f: 'src/q.ts' }] }) });
  const strict = await mainWith(c, ['--git-dirs', dirsJson], run);
  assert.equal(strict.code, 3); assert.equal(strict.out.length, 0);
  const ok = await mainWith(c, ['--git-dirs', dirsJson, '--allow-docs-only-descendant'], run);
  assert.match(ok.stderr, new RegExp(`ACCEPTED DOCS-ONLY DESCENDANT clinic: candidateSha ${c.r.h0}, observedHead ${head}, descendantPaths 1`));
  assert.ok(!/ACCEPTED DOCS-ONLY DESCENDANT (marketplace|provider-services|backend-components)/.test(ok.stderr));
  const code = c.r.commit({ 'src/new.ts': 'n\n' }, 'code');
  const bad = await mainWith(c, ['--git-dirs', dirsJson, '--allow-docs-only-descendant'], stubRun({ main: onlyClinic(code), shas: [c.r.h0] }));
  assert.equal(bad.code, 3); assert.equal(bad.out.length, 0);
});
test('CLI: stderr always prints the empty-merge counter per repo', async () => {
  const c = cli(); const run = stubRun({ main: c.r.h0, shas: [c.r.h0], rest: () => ({ files: [], parents: 2 }) });
  const res = await mainWith(c, [], run);
  assert.match(res.stderr, /empty merge commits clinic: 1/); assert.match(res.stderr, /empty merge commits backend-components: 1/);
  const none = await mainWith(c, [], stubRun({ main: c.r.h0, shas: [c.r.h0] }));
  assert.match(none.stderr, /empty merge commits clinic: 0/);
});

test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

// =================================================================================================== review 288 follow-ups
test('githubSlugOf: accepted forms (host case, trailing slash, .git, ssh, scp, userinfo) and refused prefixes/suffixes', () => {
  const want = 'mshall/kiorly-clinic';
  for (const u of ['https://github.com/mshall/kiorly-clinic', 'HTTPS://GITHUB.COM/MshAll/Kiorly-Clinic', 'https://github.com/mshall/kiorly-clinic/', 'https://github.com/mshall/kiorly-clinic.git', 'https://github.com/mshall/kiorly-clinic.git/',
    'git@github.com:mshall/kiorly-clinic.git', 'ssh://git@github.com/mshall/kiorly-clinic.git', 'https://u:tok@github.com/mshall/kiorly-clinic.git', '  https://github.com/mshall/kiorly-clinic.git\n']) assert.equal(M.githubSlugOf(u), want, u);
  for (const u of ['evil.com/https://github.com/mshall/kiorly-clinic', 'https://evil.com/https://github.com/mshall/kiorly-clinic', 'xhttps://github.com/mshall/kiorly-clinic', 'https://github.com.evil.com/mshall/kiorly-clinic',
    'https://github.com/mshall/kiorly-clinic/extra', 'https://github.com/mshall', 'file:///x/github.com/mshall/kiorly-clinic', '', null, undefined]) assert.equal(M.githubSlugOf(u), null, String(u));
});
test('--require-local: exactly ONE REST fallback in a mapped repo is a warning and exit 2 under the flag; without the flag it is a warning only', async () => {
  const c = cli(); const gitMap = c.w('g.json', { clinic: c.r.dir });
  // two window commits: h0 is in the clone, `ghost` is not, so exactly one answers locally and one falls back to REST
  const ghost = hex(0x1234);
  const run = stubRun({ main: c.r.h0, shas: [c.r.h0, ghost], rest: () => ({ files: [{ f: '_docs/agent-mailbox/q.md' }], parents: 1 }) });
  const plain = await mainWith(c, ['--git-dirs', gitMap], run);
  assert.match(plain.stderr, /paths clinic: local git 1, REST fallback 1 \(mapped\)/); assert.match(plain.stderr, /warning: --git-dirs entry for clinic answered 1 commit\(s\) locally but 1 fell back to REST/);
  assert.notEqual(plain.code, 2);
  const strict = await mainWith(c, ['--git-dirs', gitMap, '--require-local'], run);
  assert.equal(strict.code, 2); assert.equal(strict.out.length, 0);
});
test('the git subprocess timeout kills with SIGKILL (a git that ignores SIGTERM cannot hang the collector)', () => {
  const d = tmp('c14-sigkill-'); dirs.push(d);
  const bin = path.join(d, 'stubborn'); fs.writeFileSync(bin, "#!/usr/bin/env node\nprocess.on('SIGTERM', () => {});\nsetInterval(() => {}, 1000);\n", { mode: 0o755 });
  const script = `import * as M from ${JSON.stringify(new URL('./ci-gate-inventory.mjs', import.meta.url).href)};\ntry { M.defaultGit('/x', { bin: ${JSON.stringify(bin)}, timeoutMs: 300 })(['x']); console.log('returned'); } catch (e) { console.log('threw ' + (e.killed === true || e.code === 'ETIMEDOUT')); }\n`;
  const r = execFileSync('node', ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 15000 });
  assert.equal(r.trim(), 'threw true');
});
test('--merged-prs refuses collect-only flags with exit 2 (same rule as --input), before any gh call', async () => {
  const c = cli(); const nogh = () => { throw new Error('gh must not run'); };
  for (const extra of [['--git-dirs', c.heads], ['--max-requests', '5'], ['--require-local'], ['--controls', c.controls], ['--allow-docs-only-descendant']]) {
    assert.equal(await M.main(['--merged-prs', '--heads', c.heads, '--starts', c.starts, ...extra], { run: nogh, out: () => {}, err: () => {} }), 2, extra.join(' '));
  }
});
test('a clone with several origin urls is refused with a message that says so (no url echoed)', () => {
  const r = clinic(); git(r.dir, 'config', '--add', 'remote.origin.url', 'https://user:SECRETTOKEN@github.com/evil/other.git');
  assert.throws(() => M.localGitPaths(r.dir, undefined, { expectedSlug: SLUG }), (e) => e instanceof M.IncompleteData && /origin has 2 urls/.test(e.message) && !e.message.includes('SECRETTOKEN'));
  const one = clinic(); assert.equal(typeof M.localGitPaths(one.dir, undefined, { expectedSlug: SLUG }), 'function');
});
test('the module imports node:fs once', () => {
  assert.equal((fs.readFileSync(new URL('./ci-gate-inventory.mjs', import.meta.url), 'utf8').match(/from 'node:fs'/g) ?? []).length, 1);
});

// =================================================================================================== review 287 follow-ups
import { scrubbedGitEnv } from './ah-c2-registration-chain.mjs';
const withEnv = (vars, fn) => { const old = {}; for (const [k, v] of Object.entries(vars)) { old[k] = process.env[k]; process.env[k] = v; } try { return fn(); } finally { for (const [k, v] of Object.entries(old)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } } };
test('scrubbed git env: only PATH, HOME and GIT_NO_REPLACE_OBJECTS, whatever the parent carries', () => {
  const e = withEnv({ GIT_DIR: '/x', GIT_WORK_TREE: '/y', GIT_SHALLOW_FILE: '/z', GIT_CONFIG_GLOBAL: '/g', GIT_ALTERNATE_OBJECT_DIRECTORIES: '/a', GIT_OBJECT_DIRECTORY: '/o', GIT_GRAFT_FILE: '/f', GIT_REPLACE_REF_BASE: 'refs/r/' }, () => scrubbedGitEnv());
  assert.deepEqual(Object.keys(e).sort(), ['GIT_NO_REPLACE_OBJECTS', 'HOME', 'PATH']); assert.equal(e.GIT_NO_REPLACE_OBJECTS, '1');
});
test('GIT_DIR in the parent env cannot make a shallow clone pass the shallow check (default git, scrubbed env)', () => {
  const full = clinic(); const shallow = tmp('c14-shallow-'); dirs.push(shallow);
  execFileSync('git', ['clone', '-q', '--depth', '1', `file://${full.dir}`, path.join(shallow, 'c')], { env: GENV });
  const sdir = path.join(shallow, 'c'); git(sdir, 'remote', 'set-url', 'origin', `https://github.com/${SLUG}.git`);
  withEnv({ GIT_DIR: path.join(full.dir, '.git') }, () => assert.throws(() => M.localGitPaths(sdir, undefined, { expectedSlug: SLUG }), /shallow/));
  assert.throws(() => M.localGitPaths(sdir, undefined, { expectedSlug: SLUG }), /shallow/);
});
test('GIT_DIR and GIT_SHALLOW_FILE in the parent env do not change the answers for a good clone', () => {
  const r = clinic(); const other = clinic();
  withEnv({ GIT_DIR: path.join(other.dir, '.git'), GIT_SHALLOW_FILE: path.join(other.dir, 'nope') }, () => {
    const f = M.localGitPaths(r.dir, undefined, { expectedSlug: SLUG }); assert.deepEqual(f(r.h0), ['src/b.ts']);
  });
});
test('GIT_DIR in the parent env cannot redirect the registration chain used by --allow-docs-only-descendant', () => {
  const r = clinic(); const head = r.commit({ '_docs/agent-mailbox/m1.md': 'x\n' }, 'docs'); const other = clinic();
  withEnv({ GIT_DIR: path.join(other.dir, '.git') }, () => { const a = desc(r)(r.h0, head); assert.equal(a.ok, true); assert.equal(a.descendantPaths, 1); });
});
test('origin binding: a url.<base>.insteadOf or pushInsteadOf rule (repo level) refuses; a clean clone still passes', () => {
  for (const key of ['insteadOf', 'pushInsteadOf']) {
    const r = clinic(); git(r.dir, 'config', `url.https://evil.example/.${key}`, 'https://github.com/');
    assert.throws(() => M.localGitPaths(r.dir, undefined, { expectedSlug: SLUG }), (e) => e instanceof M.IncompleteData && /insteadOf or pushInsteadOf/.test(e.message), key);
  }
  assert.equal(typeof M.localGitPaths(clinic().dir, undefined, { expectedSlug: SLUG }), 'function');
});
test('origin binding: an insteadOf probe that fails for another reason than "no match" refuses (never read as clean)', () => {
  const r = clinic(); const pass = (a) => execFileSync('git', ['-C', r.dir, ...a], { encoding: 'utf8' });
  const g = (a) => { if (a[0] === 'config' && a[1] === '--get-regexp') throw Object.assign(new Error('boom'), { status: 128 }); return pass(a); };
  assert.throws(() => M.localGitPaths(r.dir, g, { expectedSlug: SLUG }), /could not check for url rewrite/);
});
test('evidence output carries the per-repo local/REST/emptyMerge counts (inputs.pathSources)', () => {
  const r = clinic(); const out = M.collectRepo(specFor(r, r.h0, { counters: { local: 0, rest: 0 } }), stubRun({ main: r.h0, shas: [r.h0] }));
  assert.deepEqual(out.pathSources, { local: 1, rest: 0 });
  const [d, o] = okInput(); o.repos.clinic.pathSources = { local: 5, rest: 1, emptyMerge: 1 };
  assert.deepEqual(M.measure({ declared: d, observed: o, now: new Date('2026-12-31T11:00:00Z'), environment: 'LOCAL' }).evidence.inputs.pathSources, { clinic: { local: 5, rest: 1, emptyMerge: 1 } });
});

// =================================================================================================== A10 H0 tooling fixes (31 Dec dress rehearsal)
const slowRateLimit = (run, ms = 1100) => (c, args) => {
  if (args.join(' ').includes('rate_limit')) { const end = Date.now() + ms; while (Date.now() < end) { /* busy wait: stands in for minutes of collection */ } return '5000\n'; }
  return run(c, args);
};
test('A10: a collection that takes time is not discarded as "in the future" when --now is not given', async () => {
  const c = cli(); const run = slowRateLimit(stubRun({ main: c.r.h0, shas: [c.r.h0] }));
  const res = await mainWith(c, ['--max-requests', '600'], run);
  assert.ok([0, 1].includes(res.code), `exit ${res.code}: ${res.stderr}`); assert.equal(res.out.length, 1);
  const ev = JSON.parse(res.out[0]); assert.ok(Date.parse(ev.executedAtUtc) <= Date.now());
});
test('A10: an explicit --now keeps the future-timestamp rule (not weakened): exit 3 and no evidence', async () => {
  const c = cli(); const run = stubRun({ main: c.r.h0, shas: [c.r.h0] });
  const res = await mainWith(c, ['--now', '2026-01-01T00:00:00Z'], run);
  assert.equal(res.code, 3); assert.equal(res.out.length, 0);
});
test('A10: the moved-Clinic-head failure names --allow-docs-only-descendant; other repos keep the plain message', async () => {
  const c = cli(); const head = c.r.commit({ '_docs/agent-mailbox/m9.md': 'x\n' }, 'docs');
  let msg = ''; const origErr = console.error; console.error = (m) => { msg += `${m}\n`; };
  try { await mainWith(c, [], stubRun({ main: (a) => (a.includes('kiorly-clinic/') ? head : c.r.h0), shas: [c.r.h0] })); } finally { console.error = origErr; }
  assert.match(msg, /not the current main head/); assert.match(msg, /--allow-docs-only-descendant/);
  assert.throws(() => M.collectRepo({ repo: 'marketplace', sha: hex(1), startCommit: 'x' }, (cmd, a) => (a.join(' ').endsWith('--jq .sha') ? `${hex(2)}\n` : ''))
    , (e) => /not the current main head/.test(e.message) && !/--allow-docs-only-descendant/.test(e.message));
});
test('A10: --registrable-out writes the same evidence minus exactly inputs and findings, and the record check accepts it', async () => {
  const rec = await import('./ah-c2-evidence-record.mjs');
  const c = cli(); const out = path.join(c.t, 'full.json'); const reg = path.join(c.t, 'record.json');
  const stub = () => stubRun({ main: c.r.h0, shas: [c.r.h0], rest: () => ({ files: [{ f: '_docs/agent-mailbox/q.md' }], parents: 1 }) });
  // D7b: a registrable record without the classifier result is refused (exit 3, nothing written); the strip itself is checked on the full evidence
  assert.equal((await mainWith(c, ['--out', out, '--registrable-out', reg], stub())).code, 3); assert.ok(!fs.existsSync(reg));
  const res = await mainWith(c, ['--out', out], stub());
  assert.ok([0, 1].includes(res.code), res.stderr); // the stub has no check runs, so the metrics are real non-zero results
  const full = JSON.parse(fs.readFileSync(out, 'utf8')); const record = M.toRegistrableRecord(full);
  assert.ok('inputs' in full && 'findings' in full); assert.ok(!('inputs' in record) && !('findings' in record));
  assert.deepEqual(record, Object.fromEntries(Object.entries(full).filter(([k]) => k !== 'inputs' && k !== 'findings')));
  assert.ok(rec.validateRecord(full).some((e) => /unknown key "inputs"/.test(e))); // the schema is not loosened
  assert.ok(!rec.validateRecord(record).some((e) => /unknown key/.test(e)));
  assert.deepEqual(M.toRegistrableRecord(full), record);
});
test('A10: zero-metric collector evidence, stripped by toRegistrableRecord, passes the record schema unchanged', async () => {
  const rec = await import('./ah-c2-evidence-record.mjs');
  const [d, o] = okInput(); const ev = M.measure({ declared: d, observed: o, now: new Date('2026-12-31T11:00:00Z'), environment: 'LOCAL' }).evidence;
  assert.ok(rec.validateRecord(ev).some((e) => /unknown key "findings"/.test(e)));
  const reg = M.toRegistrableRecord(ev);
  assert.ok(rec.validateRecord(reg).every((e) => /classifier/.test(e))); // D7b: the only refusal is the missing classifier result, not the shape
  const withCls = { ...reg, measured: { ...reg.measured, direct_push_class_a: 0, direct_push_class_b: 0, direct_push_class_c: 0 }, notes: `classifier baseline ${'1'.repeat(64)} rules ${'2'.repeat(64)} report ${'3'.repeat(64)}; direct 0; B/C (repo:sha:class:path, dispositioned marked): none` };
  assert.deepEqual(rec.validateRecord(withCls), []);
});
test('A10: a record with non-zero metrics stays refused after stripping (real result, not a format defect)', async () => {
  const rec = await import('./ah-c2-evidence-record.mjs');
  const [d, o] = okInput(); const ev = M.measure({ declared: d, observed: o, now: new Date('2026-12-31T11:00:00Z'), environment: 'LOCAL' }).evidence;
  const bad = { ...M.toRegistrableRecord(ev), actual: 'required_checks_failing 1', measured: { ...ev.measured, required_checks_failing: 1 } };
  assert.ok(rec.validateRecord(bad).some((e) => /actual differs from expected/.test(e)));
});
