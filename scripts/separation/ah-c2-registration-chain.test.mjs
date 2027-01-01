// Q-476 R1 (coordinator rulings batch 28 Dec 2026): head registration rule. Written first (red).
// FIXTURE_TESTED only: a throwaway local git repository and synthetic fixtures, no network, no gh, no push.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as verifier from './ah-c2-verify.mjs';
import * as chainMod from './ah-c2-registration-chain.mjs';
import { buildPositive, evaluateFixture, hex40 } from './ah-c2-verify.fixtures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHAIN_SCRIPT = join(HERE, 'ah-c2-registration-chain.mjs');
const MANIFEST_PATH = '_docs/separation/ah-c2-manifest.json';
const codes = (row) => row.reasons.map((r) => r.code);
const real = () => JSON.parse(readFileSync(join(HERE, '..', '..', MANIFEST_PATH), 'utf8'));

// ---------------------------------------------------------------- pure skeleton hash
test('skeleton hash ignores candidate.repos.*.sha and rows[*].evidence only', () => {
  const a = real();
  const b = real();
  for (const r of Object.values(b.candidate.repos)) r.sha = 'a'.repeat(40);
  for (const row of b.rows) row.evidence = [{ file: 'evidence/x.json', sha256: 'b'.repeat(64) }];
  assert.equal(chainMod.skeletonSha256(a), chainMod.skeletonSha256(b));
});

test('skeleton hash changes with a threshold, kind, environment, repo list, verifier requirement, founder gate or policy', () => {
  const base = chainMod.skeletonSha256(real());
  const muts = [
    (m) => { m.rows[0].threshold.checks[0].value += 1; },
    (m) => { m.rows[0].requiredEvidenceKinds.push('MOCK'); },
    (m) => { m.rows[8].allowedEnvironments.push('TEST_SNAPSHOT'); },
    (m) => { m.rows[0].applicableRepos.pop(); },
    (m) => { m.rows[0].verifierRequirement.minVerifiers = 0; },
    (m) => { m.rows[0].founderGate = !m.rows[0].founderGate; },
    (m) => { m.policy.maxEvidenceAgeHours += 1; },
    (m) => { m.rows[0].blocker = 'x'; },
    (m) => { m.rows[0].verifiers.push({ agent: 'a', session: 's' }); },
  ];
  for (const [i, mut] of muts.entries()) {
    const m = real(); mut(m);
    assert.notEqual(chainMod.skeletonSha256(m), base, `mutation ${i} must change the skeleton hash`);
  }
});

test('skeleton hash is key-order independent (canonical JSON)', () => {
  const m = real();
  const rev = (v) => (Array.isArray(v) ? v.map(rev) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().reverse().map((k) => [k, rev(v[k])])) : v);
  const reordered = rev(m);
  assert.notEqual(JSON.stringify(reordered), JSON.stringify(m));
  assert.equal(chainMod.skeletonSha256(reordered), chainMod.skeletonSha256(m));
});

// ---------------------------------------------------------------- path rule
test('path rule: only paths under _docs/ pass, traversal and look-alike prefixes do not', () => {
  const ok = ['_docs/a.md', '_docs/separation/ah-c2-manifest.json', '_docs/agent-mailbox/x.md'];
  const bad = ['scripts/separation/x.mjs', 'apps/api/prisma/schema.prisma', '.github/workflows/a.yml', 'package.json', 'package-lock.json',
    '_docs2/a.md', '_docsx', 'docs/a.md', '/_docs/a.md', '_docs/../scripts/a.mjs', '_docs/./../apps/a', '', 'a/_docs/x.md', '_docs\\..\\scripts\\a'];
  for (const p of ok) assert.equal(chainMod.isDocsPath(p), true, p);
  for (const p of bad) assert.equal(chainMod.isDocsPath(p), false, JSON.stringify(p));
});

// ---------------------------------------------------------------- real git: the script derives the chain
function git(dir, ...args) { return execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' }).trim(); }
function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'q476-chain-'));
  git(dir, 'init', '-q', '-b', 'main');
  mkdirSync(join(dir, '_docs', 'separation'), { recursive: true });
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  writeFileSync(join(dir, MANIFEST_PATH), JSON.stringify(real(), null, 2));
  writeFileSync(join(dir, 'scripts', 'a.mjs'), '// a\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'h0');
  return { dir, h0: git(dir, 'rev-parse', 'HEAD') };
}
function commit(dir, files) {
  for (const [p, c] of Object.entries(files)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), c); }
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'c');
  return git(dir, 'rev-parse', 'HEAD');
}
const manifestWith = (fn) => { const m = real(); fn(m); return JSON.stringify(m, null, 2); };
const registerShas = (m) => { for (const [k, r] of Object.entries(m.candidate.repos)) r.sha = hex40(k); for (const row of m.rows) row.evidence = [{ file: 'evidence/e.json', sha256: 'c'.repeat(64) }]; };
const derive = (dir, h0, head) => chainMod.buildChain({ repoDir: dir, h0, head, manifestPath: MANIFEST_PATH });

test('docs-only descendant that only registers shas and evidence: chain ok', () => {
  const { dir, h0 } = makeRepo();
  try {
    const t = commit(dir, { [MANIFEST_PATH]: manifestWith(registerShas), '_docs/agent-mailbox/n.md': 'x' });
    const chain = derive(dir, h0, t);
    assert.equal(chain.version, 'ah-c2-registration-chain/1');
    assert.equal(chain.repo, 'clinic');
    assert.equal(chain.h0, h0); assert.equal(chain.head, t);
    assert.equal(chain.ancestor, true);
    assert.deepEqual([...chain.changedPaths].sort(), ['_docs/agent-mailbox/n.md', MANIFEST_PATH]);
    assert.equal(chain.skeletonSha256.h0, chain.skeletonSha256.head);
    assert.equal(chainMod.chainOk(chain).ok, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('descendant with a scripts/ diff stays refused', () => {
  const { dir, h0 } = makeRepo();
  try {
    const t = commit(dir, { 'scripts/a.mjs': '// changed\n', '_docs/n.md': 'x' });
    const r = chainMod.chainOk(derive(dir, h0, t));
    assert.equal(r.ok, false); assert.match(r.message, /scripts\/a\.mjs/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('descendant with an apps/api/prisma diff stays refused', () => {
  const { dir, h0 } = makeRepo();
  try {
    const t = commit(dir, { 'apps/api/prisma/schema.prisma': 'model A {}\n' });
    assert.equal(chainMod.chainOk(derive(dir, h0, t)).ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('descendant with a changed threshold stays refused (skeleton differs)', () => {
  const { dir, h0 } = makeRepo();
  try {
    const t = commit(dir, { [MANIFEST_PATH]: manifestWith((m) => { registerShas(m); m.rows[0].threshold.checks[0].value += 1; }) });
    const chain = derive(dir, h0, t);
    assert.notEqual(chain.skeletonSha256.h0, chain.skeletonSha256.head);
    const r = chainOk(chain); assert.equal(r.ok, false); assert.match(r.message, /skeleton/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('descendant that widens allowedEnvironments stays refused', () => {
  const { dir, h0 } = makeRepo();
  try {
    const t = commit(dir, { [MANIFEST_PATH]: manifestWith((m) => { m.rows[8].allowedEnvironments.push('TEST_SNAPSHOT'); }) });
    assert.equal(chainMod.chainOk(derive(dir, h0, t)).ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('non-ancestor head (sibling branch) stays refused', () => {
  const { dir, h0 } = makeRepo();
  try {
    const side = commit(dir, { '_docs/side.md': 's' });
    git(dir, 'checkout', '-q', '-b', 'other', h0);
    const t = commit(dir, { '_docs/other.md': 'o' });
    assert.notEqual(side, t);
    const chain = derive(dir, side, t);
    assert.equal(chain.ancestor, false);
    assert.equal(chainMod.chainOk(chain).ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('head equal to h0 is an ancestor of itself and accepted with no changed paths', () => {
  const { dir, h0 } = makeRepo();
  try {
    const chain = derive(dir, h0, h0);
    assert.deepEqual(chain.changedPaths, []);
    assert.equal(chainMod.chainOk(chain).ok, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('paths with spaces or newlines survive derivation (NUL separated), a hostile name outside _docs is still refused', () => {
  const { dir, h0 } = makeRepo();
  try {
    const t = commit(dir, { '_docs/a b.md': 'x', 'weird\nname.mjs': 'x' });
    const chain = derive(dir, h0, t);
    assert.ok(chain.changedPaths.includes('_docs/a b.md'));
    assert.ok(chain.changedPaths.includes('weird\nname.mjs'));
    assert.equal(chainMod.chainOk(chain).ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('rename out of _docs/ is refused (both sides listed)', () => {
  const { dir, h0 } = makeRepo();
  try {
    mkdirSync(join(dir, '_docs'), { recursive: true });
    const mid = commit(dir, { '_docs/mv.md': 'x' });
    git(dir, 'mv', '_docs/mv.md', 'scripts/mv.md'); git(dir, 'commit', '-q', '-m', 'mv');
    const t = git(dir, 'rev-parse', 'HEAD');
    assert.equal(chainMod.chainOk(derive(dir, h0, t)).ok, false);
    void mid;
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('CLI writes the chain to stdout, exits 0 when the rule holds and 1 when it does not', () => {
  const { dir, h0 } = makeRepo();
  try {
    const good = commit(dir, { [MANIFEST_PATH]: manifestWith(registerShas) });
    const a = spawnSync(process.execPath, [CHAIN_SCRIPT, '--repo-dir', dir, '--h0', h0, '--head', good], { encoding: 'utf8' });
    assert.equal(a.status, 0, a.stderr);
    assert.equal(JSON.parse(a.stdout).head, good);
    const bad = commit(dir, { 'scripts/a.mjs': '// x\n' });
    const b = spawnSync(process.execPath, [CHAIN_SCRIPT, '--repo-dir', dir, '--h0', h0, '--head', bad], { encoding: 'utf8' });
    assert.equal(b.status, 1);
    assert.equal(JSON.parse(b.stdout).head, bad); // the facts are still printed so a reviewer can read them
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('CLI --verify re-derives a chain file and refuses a doctored one', () => {
  const { dir, h0 } = makeRepo();
  try {
    const good = commit(dir, { [MANIFEST_PATH]: manifestWith(registerShas) });
    const chain = derive(dir, h0, good);
    const f = join(dir, 'chain.json');
    writeFileSync(f, JSON.stringify(chain));
    assert.equal(spawnSync(process.execPath, [CHAIN_SCRIPT, '--repo-dir', dir, '--verify', f], { encoding: 'utf8' }).status, 0);
    writeFileSync(f, JSON.stringify({ ...chain, changedPaths: [] , ancestor: true }));
    const bad = commit(dir, { 'scripts/a.mjs': '// x\n' });
    writeFileSync(f, JSON.stringify({ ...chain, head: bad }));
    assert.equal(spawnSync(process.execPath, [CHAIN_SCRIPT, '--repo-dir', dir, '--verify', f], { encoding: 'utf8' }).status, 1);
    writeFileSync(f, JSON.stringify({ ...chain, changedPaths: ['_docs/only.md'] }));
    assert.equal(spawnSync(process.execPath, [CHAIN_SCRIPT, '--repo-dir', dir, '--verify', f], { encoding: 'utf8' }).status, 1, 'doctored changedPaths must not verify');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

function chainOk(c) { return chainMod.chainOk(c); }

// ---------------------------------------------------------------- the offline verifier reads the chain
const T = hex40('clinic-descendant');
const goodChain = (ctx, over = {}) => ({
  version: 'ah-c2-registration-chain/1', repo: 'clinic', h0: ctx.manifest.candidate.repos.clinic.sha, head: T, ancestor: true,
  changedPaths: ['_docs/separation/ah-c2-manifest.json', '_docs/agent-mailbox/x.md'],
  changedEntries: [{ status: 'M', path: '_docs/separation/ah-c2-manifest.json' }, { status: 'A', path: '_docs/agent-mailbox/x.md' }],
  inputSet: { evidenceFiles: [], namedInputs: [] },
  skeletonSha256: { h0: chainMod.skeletonSha256(ctx.manifest), head: chainMod.skeletonSha256(ctx.manifest) }, ...over,
});
const run = (ctx, chain) => verifier.evaluate(ctx.manifest, {
  now: ctx.now, reviews: ctx.reviews, remoteHeads: ctx.remoteHeads, registrationChain: chain,
  readEvidence: (f) => (f in ctx.files ? ctx.files[f] : null), manifestSha256: 'f'.repeat(64), c14Recheck: () => [],
});
function moved(rep) { return rep.rows.filter((r) => codes(r).includes('MOVED_REMOTE')).map((r) => r.id); }

test('verifier baseline: a moved clinic head without a chain is MOVED_REMOTE on the clinic rows', () => {
  const ctx = buildPositive(); ctx.remoteHeads.clinic = T;
  const rep = evaluateFixture(verifier, ctx);
  assert.ok(moved(rep).length > 0, 'at least one row applies to clinic');
  assert.ok(rep.summary.metOf14 < 14);
});

test('verifier accepts a registration-only clinic descendant with a valid chain (no MOVED_REMOTE, 14 of 14 MET)', () => {
  const ctx = buildPositive(); ctx.remoteHeads.clinic = T;
  const rep = run(ctx, goodChain(ctx));
  assert.deepEqual(moved(rep), []);
  assert.equal(rep.summary.metOf14, 14, JSON.stringify(rep.rows.filter((r) => r.state !== 'MET').map((r) => [r.id, codes(r)])));
});

const REFUSED = {
  'no chain': () => undefined,
  'null chain': () => null,
  'scripts path': (c) => goodChain(c, { changedPaths: ['scripts/separation/ah-c2-verify.mjs', '_docs/a.md'] }),
  'prisma path': (c) => goodChain(c, { changedPaths: ['apps/api/prisma/schema.prisma'] }),
  'workflow path': (c) => goodChain(c, { changedPaths: ['.github/workflows/ci-test.yml'] }),
  'package json': (c) => goodChain(c, { changedPaths: ['package.json'] }),
  'traversal path': (c) => goodChain(c, { changedPaths: ['_docs/../scripts/x.mjs'] }),
  'not ancestor': (c) => goodChain(c, { ancestor: false }),
  'ancestor not boolean true': (c) => goodChain(c, { ancestor: 'true' }),
  'chain h0 is not the candidate': (c) => goodChain(c, { h0: hex40('other') }),
  'chain head is not the remote head': (c) => goodChain(c, { head: hex40('elsewhere') }),
  'skeleton differs between h0 and head': (c) => goodChain(c, { skeletonSha256: { h0: chainMod.skeletonSha256(c.manifest), head: 'd'.repeat(64) } }),
  'skeleton h0 is not the manifest in use': (c) => goodChain(c, { skeletonSha256: { h0: 'd'.repeat(64), head: 'd'.repeat(64) } }),
  'wrong repo': (c) => goodChain(c, { repo: 'marketplace' }),
  'wrong version': (c) => goodChain(c, { version: 'x' }),
  'changedPaths missing': (c) => { const g = goodChain(c); delete g.changedPaths; return g; },
  'changedPaths not array': (c) => goodChain(c, { changedPaths: '_docs/a.md' }),
  'path not string': (c) => goodChain(c, { changedPaths: [1] }),
};
for (const [name, mk] of Object.entries(REFUSED)) {
  test(`verifier keeps MOVED_REMOTE for a clinic descendant: ${name}`, () => {
    const ctx = buildPositive(); ctx.remoteHeads.clinic = T;
    const rep = run(ctx, mk(ctx));
    assert.ok(moved(rep).length > 0, `want MOVED_REMOTE, got ${JSON.stringify(rep.rows.map((r) => codes(r)))}`);
    assert.ok(rep.summary.metOf14 < 14);
    assert.notEqual(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  });
}

test('a threshold change in the manifest in use refuses the chain (its skeleton no longer equals the chain skeleton)', () => {
  const ctx = buildPositive(); ctx.remoteHeads.clinic = T;
  const chain = goodChain(ctx);
  ctx.manifest.rows[0].threshold.checks[0].value += 0; // same value: still accepted
  assert.deepEqual(moved(run(ctx, chain)), []);
  ctx.manifest.rows[0].verifierRequirement.minVerifiers += 1; // a gate change after the chain was derived
  assert.ok(moved(run(ctx, chain)).length > 0);
});

test('the three other repos stay strict even with a valid clinic chain', () => {
  for (const repo of ['marketplace', 'provider-services', 'backend-components']) {
    const ctx = buildPositive(); ctx.remoteHeads.clinic = T; ctx.remoteHeads[repo] = hex40(`${repo}-moved`);
    const rep = run(ctx, goodChain(ctx));
    assert.ok(moved(rep).length > 0, repo);
  }
});

test('a chain naming another repo as descendant does not loosen that repo', () => {
  const ctx = buildPositive(); ctx.remoteHeads.marketplace = T;
  const rep = run(ctx, goodChain(ctx, { repo: 'marketplace', h0: ctx.manifest.candidate.repos.marketplace.sha }));
  assert.ok(moved(rep).length > 0);
});

test('STALE_HEAD stays strict: evidence bound to the descendant instead of the candidate is refused even with a chain', () => {
  const ctx = buildPositive(); ctx.remoteHeads.clinic = T;
  for (const row of ctx.manifest.rows) {
    if (!row.applicableRepos.includes('clinic')) continue;
    const f = row.evidence[0].file; const e = JSON.parse(ctx.files[f]); e.shaSet.clinic = T;
    ctx.files[f] = JSON.stringify(e); row.evidence[0].sha256 = verifier.sha256Hex(ctx.files[f]);
  }
  const rep = run(ctx, goodChain(ctx));
  assert.ok(rep.rows.some((r) => codes(r).includes('STALE_HEAD')));
});

test('the chain is not consulted when the remote head equals the candidate (no loosening in the equal case, no failure either)', () => {
  const ctx = buildPositive();
  const rep = run(ctx, { garbage: true });
  assert.equal(rep.summary.metOf14, 14);
});

test('CLI --registration-chain feeds the verifier and a bad file is a clean error (exit 2)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'q476-cli-'));
  try {
    const f = join(dir, 'chain.json'); writeFileSync(f, '{not json');
    const r = spawnSync(process.execPath, [join(HERE, 'ah-c2-verify.mjs'), '--registration-chain', f, '--quiet'], { encoding: 'utf8' });
    assert.equal(r.status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- R1 point 2(d): verifier input set (Q-476 gap, written first)
const R1 = 'R1_INPUT_PATH_CHANGED';
const EV = '_docs/separation/evidence';
function makeRepoWithEvidence(records) {
  const dir = mkdtempSync(join(tmpdir(), 'q476-r1-'));
  git(dir, 'init', '-q', '-b', 'main');
  mkdirSync(join(dir, '_docs', 'separation', 'evidence'), { recursive: true });
  const m = real();
  const refs = [];
  for (const [name, rec] of Object.entries(records)) {
    const body = JSON.stringify(rec);
    writeFileSync(join(dir, EV, name), body);
    refs.push({ file: `evidence/${name}`, sha256: 'd'.repeat(64) });
  }
  m.rows[0].evidence = refs;
  writeFileSync(join(dir, MANIFEST_PATH), JSON.stringify(m, null, 2));
  for (const p of ['_docs/separation/tools/a.mjs', '_docs/notes/named.md', '_docs/notes/other.md', '_docs/agent-mailbox/old.md', '_docs/separation/ah-c2-c14-declared.json']) {
    mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), 'v0\n');
  }
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'h0');
  return { dir, h0: git(dir, 'rev-parse', 'HEAD') };
}
const rec = { criterion: 1, command: 'node x.mjs --claimed _docs/notes/named.md', inputs: ['_docs/notes/in.md'] };
const refused = (dir, h0, t) => { const c = derive(dir, h0, t); const r = chainMod.chainOk(c); return { c, r }; };

for (const [name, files] of Object.entries({
  'a tools script edit': { '_docs/separation/tools/a.mjs': 'v1\n' },
  'a NEW non-script file under tools (extension agnostic)': { '_docs/separation/tools/fixture.txt': 'x\n' },
  'a new .sh under _docs/separation': { '_docs/separation/anything/run.sh': 'x\n' },
  'a new .js under _docs/separation': { '_docs/separation/anything/a.js': 'x\n' },
  'a new .cjs under _docs/separation': { '_docs/separation/anything/a.cjs': 'x\n' },
  'a new .ts under _docs/separation': { '_docs/separation/anything/a.ts': 'x\n' },
  'a new .mjs under _docs/separation': { '_docs/separation/anything/a.mjs': 'x\n' },
  'the C14 declared file': { '_docs/separation/ah-c2-c14-declared.json': '{}\n' },
  'the C14 declared guards file': { '_docs/separation/ah-c2-c14-declared-guards.json': '{}\n' },
  'the candidate head set doc': { '_docs/separation/AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md': 'x\n' },
  'the C4 claimed table': { '_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md': 'x\n' },
  'a criteria remeasure record': { '_docs/separation/AH_C2_15_CRITERIA_RECHECK.md': 'x\n' },
  'an existing evidence file (H0 manifest reference)': { [`${EV}/e1.json`]: '{"changed":true}\n' },
  'a doc named by an evidence command': { '_docs/notes/named.md': 'v1\n' },
  'a doc named by an evidence inputs field': { '_docs/notes/in.md': 'v1\n' },
})) {
  test(`R1 input set: ${name} refuses with ${R1}`, () => {
    const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
    try {
      const { c, r } = refused(dir, h0, commit(dir, files));
      assert.equal(chainMod.isDocsPath(c.changedPaths[0]), true, 'the diff is docs-only, so only the input rule can refuse');
      assert.equal(r.ok, false); assert.equal(r.reasonCode, R1); assert.match(r.message, new RegExp(R1));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test('R1 input set: deleting a tools file or a named doc refuses too', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    git(dir, 'rm', '-q', '_docs/separation/tools/a.mjs'); git(dir, 'commit', '-q', '-m', 'rm');
    assert.equal(chainMod.chainOk(derive(dir, h0, git(dir, 'rev-parse', 'HEAD'))).reasonCode, R1);
    git(dir, 'reset', '-q', '--hard', h0);
    git(dir, 'rm', '-q', '_docs/notes/named.md'); git(dir, 'commit', '-q', '-m', 'rm2');
    assert.equal(chainMod.chainOk(derive(dir, h0, git(dir, 'rev-parse', 'HEAD'))).reasonCode, R1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R1 input set: rename of a tools file into another _docs folder refuses (both sides listed)', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    git(dir, 'mv', '_docs/separation/tools/a.mjs', '_docs/notes/a.txt'); git(dir, 'commit', '-q', '-m', 'mv');
    assert.equal(chainMod.chainOk(derive(dir, h0, git(dir, 'rev-parse', 'HEAD'))).reasonCode, R1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R1 input set: registration-only changes still pass (manifest sha+evidence fields, other docs, new mailbox file, new evidence file)', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const t = commit(dir, {
      [MANIFEST_PATH]: manifestWith((m) => { registerShas(m); m.rows[0].evidence.push({ file: 'evidence/e2.json', sha256: 'e'.repeat(64) }); }),
      [`${EV}/e2.json`]: '{"new":true}\n', '_docs/agent-mailbox/new.md': 'x', '_docs/notes/other.md': 'v1\n',
    });
    const { c, r } = refused(dir, h0, t);
    assert.equal(r.ok, true, r.message); assert.equal(c.ancestor, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R1 input set: a modified mailbox file named by an evidence record refuses, an unnamed new one does not', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': { ...rec, inputs: ['_docs/agent-mailbox/old.md'] } });
  try {
    assert.equal(chainMod.chainOk(derive(dir, h0, commit(dir, { '_docs/agent-mailbox/old.md': 'edited\n' }))).reasonCode, R1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R1 input set: a doctored chain that hides the input path is caught offline and by --verify', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const t = commit(dir, { '_docs/separation/tools/a.mjs': 'v1\n' });
    const chain = derive(dir, h0, t);
    assert.equal(chainMod.chainOk(chain).reasonCode, R1);
    const hidden = { ...chain, changedPaths: ['_docs/notes/other.md'], changedEntries: [{ status: 'M', path: '_docs/notes/other.md' }] };
    const f = join(dir, 'chain.json'); writeFileSync(f, JSON.stringify(hidden));
    const v = spawnSync(process.execPath, [CHAIN_SCRIPT, '--repo-dir', dir, '--verify', f], { encoding: 'utf8' });
    assert.notEqual(v.status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R1 input set: a chain without the input facts fails closed', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const c = derive(dir, h0, h0);
    for (const k of ['changedEntries', 'inputSet']) {
      const o = { ...c }; delete o[k];
      const r = chainMod.chainOk(o); assert.equal(r.ok, false, k); assert.equal(r.reasonCode, R1, k);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R1 input set: CLI exits non-zero and names the reason code, facts still printed', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const t = commit(dir, { '_docs/separation/tools/a.mjs': 'v1\n' });
    const a = spawnSync(process.execPath, [CHAIN_SCRIPT, '--repo-dir', dir, '--h0', h0, '--head', t], { encoding: 'utf8' });
    assert.notEqual(a.status, 0); assert.match(a.stderr, new RegExp(R1)); assert.equal(JSON.parse(a.stdout).head, t);
    const f = join(dir, 'chain.json'); writeFileSync(f, a.stdout);
    const v = spawnSync(process.execPath, [CHAIN_SCRIPT, '--repo-dir', dir, '--verify', f], { encoding: 'utf8' });
    assert.notEqual(v.status, 0); assert.match(v.stdout, new RegExp(R1));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R1 input set: the verifier keeps MOVED_REMOTE when the chain touches an input path', () => {
  const ctx = buildPositive(); ctx.remoteHeads.clinic = T;
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const t = commit(dir, { '_docs/separation/tools/a.mjs': 'v1\n' });
    const c = derive(dir, h0, t);
    const chain = { ...c, h0: ctx.manifest.candidate.repos.clinic.sha, head: T, skeletonSha256: { h0: chainMod.skeletonSha256(ctx.manifest), head: chainMod.skeletonSha256(ctx.manifest) } };
    const rep = run(ctx, chain);
    assert.ok(moved(rep).length > 0); assert.match(JSON.stringify(rep), new RegExp(R1));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- R1 note N2: existing mailbox files are immutable between H0 and T
const R1M = 'R1_MAILBOX_RECORD_MUTATED';
test('R1 N2: modifying an existing mailbox file refuses with R1_MAILBOX_RECORD_MUTATED', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const c = derive(dir, h0, commit(dir, { '_docs/agent-mailbox/old.md': 'edited\n' }));
    const r = chainMod.chainOk(c);
    assert.equal(r.ok, false); assert.equal(r.reasonCode, R1M); assert.match(r.message, /old\.md/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('R1 N2: deleting an existing mailbox file refuses with R1_MAILBOX_RECORD_MUTATED', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    rmSync(join(dir, '_docs/agent-mailbox/old.md'));
    git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'del');
    const c = derive(dir, h0, git(dir, 'rev-parse', 'HEAD'));
    assert.deepEqual(c.changedEntries.filter((e) => e.path.endsWith('old.md')).map((e) => e.status), ['D']);
    assert.equal(chainMod.chainOk(c).reasonCode, R1M);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('R1 N2: adding a new mailbox file is still allowed', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const r = chainMod.chainOk(derive(dir, h0, commit(dir, { '_docs/agent-mailbox/brand-new.md': 'x\n' })));
    assert.equal(r.ok, true, r.message);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('R1 N2: a doctored chain that relabels M as A is caught by --verify re-derivation; offline chainOk refuses M and D entries', () => {
  for (const status of ['M', 'D', 'T']) {
    const c = { version: 'ah-c2-registration-chain/1', repo: 'clinic', h0: 'a'.repeat(40), head: 'b'.repeat(40), ancestor: true,
      changedPaths: ['_docs/agent-mailbox/x.md'], changedEntries: [{ status, path: '_docs/agent-mailbox/x.md' }],
      inputSet: { evidenceFiles: [], namedInputs: [] }, skeletonSha256: { h0: 'c'.repeat(64), head: 'c'.repeat(64) } };
    assert.equal(chainMod.chainOk(c).reasonCode, R1M, status);
  }
});
test('R1 N2: the CLI exits non-zero and names the reason code', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const t = commit(dir, { '_docs/agent-mailbox/old.md': 'edited\n' });
    const a = spawnSync(process.execPath, [CHAIN_SCRIPT, '--repo-dir', dir, '--h0', h0, '--head', t], { encoding: 'utf8' });
    assert.notEqual(a.status, 0); assert.match(a.stderr, new RegExp(R1M));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- R1 2(d) catch-all over _docs/separation/** (reviewer BLOCKER 2, written first)
for (const [name, files] of Object.entries({
  'a changed _docs/separation/random.md': { '_docs/separation/random.md': 'v1\n' },
  'a changed _docs/separation/x.json': { '_docs/separation/x.json': '{"a":1}\n' },
  'a new nested _docs/separation/sub/dir/file.txt': { '_docs/separation/sub/dir/file.txt': 'x\n' },
})) {
  test(`R1 catch-all: ${name} refuses with R1_INPUT_PATH_CHANGED`, () => {
    const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
    try {
      const { r } = refused(dir, h0, commit(dir, files));
      assert.equal(r.ok, false); assert.equal(r.reasonCode, R1);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
test('R1 catch-all: mailbox-only addition and a runbooks docs file stay accepted; the manifest is still governed by 2(c)', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const { r } = refused(dir, h0, commit(dir, { '_docs/agent-mailbox/new2.md': 'x', [['_do', 'cs/runbooks/x.md'].join('')]: 'x\n', [MANIFEST_PATH]: manifestWith(registerShas) }));
    assert.equal(r.ok, true, r.message);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('R1 catch-all: a NEW unreferenced file under _docs/separation/evidence refuses (only a head-manifest-referenced new evidence file is allowed)', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const { r } = refused(dir, h0, commit(dir, { [`${EV}/stray.json`]: '{}\n' }));
    assert.equal(r.ok, false); assert.equal(r.reasonCode, R1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- closure-run recorder applies the chain to T (note N4), real git
import { recordClosureRun } from './ah-c2-closure-run.mjs';
test('N4 end to end: recorder with the chain function refuses a T that changed _docs/separation/random.md, accepts a registration-only T', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const gitRun = (args) => { try { return { status: 0, stdout: execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }) }; } catch { return { status: 1, stdout: '' }; } };
    const chainCheck = (a, b) => chainMod.chainOk(chainMod.buildChain({ repoDir: dir, h0: a, head: b, manifestPath: MANIFEST_PATH }));
    git(dir, 'update-ref', 'refs/remotes/origin/main', h0);
    const run = (t) => { git(dir, 'update-ref', 'refs/remotes/origin/main', t); return recordClosureRun({ h0, ref: t, source: 'origin/main', reviewsText: '{}', headsText: '{}', now: '2026-12-28T12:00:00Z', git: gitRun, chainCheck }); };
    const good = run(commit(dir, { [MANIFEST_PATH]: manifestWith(registerShas), '_docs/agent-mailbox/n3.md': 'x' }));
    assert.equal(good.valid, true, good.message);
    const bad = run(commit(dir, { '_docs/separation/random.md': 'v1\n' }));
    assert.equal(bad.valid, false); assert.equal(bad.reasonCode, R1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R1 narrowing: a script-extension file under a _docs folder OUTSIDE _docs/separation (and not named by evidence) no longer refuses by extension', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const { r } = refused(dir, h0, commit(dir, { '_docs/anything/run.sh': 'x\n', '_docs/anything/a.mjs': 'x\n' }));
    assert.equal(r.ok, true, r.message);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('N4 deepseek probe: T changes a script, raises a manifest threshold and adds a mailbox file -> recorder refuses (real git)', () => {
  const { dir, h0 } = makeRepoWithEvidence({ 'e1.json': rec });
  try {
    const gitRun = (args) => { try { return { status: 0, stdout: execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }) }; } catch { return { status: 1, stdout: '' }; } };
    const t = commit(dir, { 'scripts/a.mjs': '// changed\n', [MANIFEST_PATH]: manifestWith((m) => { m.rows[0].threshold.checks[0].value += 1; }), '_docs/agent-mailbox/probe.md': 'x' });
    git(dir, 'update-ref', 'refs/remotes/origin/main', t);
    const r = recordClosureRun({ h0, ref: t, source: 'origin/main', reviewsText: '{}', headsText: '{}', now: '2026-12-28T12:00:00Z', git: gitRun,
      chainCheck: (a, b) => chainMod.chainOk(chainMod.buildChain({ repoDir: dir, h0: a, head: b, manifestPath: MANIFEST_PATH })) });
    assert.equal(r.valid, false); assert.ok(r.reasonCode);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
