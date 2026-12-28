// Q-476 R1 N2 (all-A mailbox rule) reviewer-suggested fixtures. FIXTURE_TESTED only: throwaway local git repos and injectable runners,
// no network, no gh, no push. Marks nothing MET.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, unlinkSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildChain, chainOk, R1_MAILBOX_REASON } from './ah-c2-registration-chain.mjs';
import { recordClosureRun } from './ah-c2-closure-run.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const COLLECTOR = join(HERE, 'ah-c2-reviews-from-mailbox.mjs');
const MANIFEST = '_docs/separation/ah-c2-manifest.json';
const R1M = 'R1_MAILBOX_RECORD_MUTATED';
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const git = (dir, ...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).trim();
const commitAll = (dir, msg = 'c') => { git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', msg); return git(dir, 'rev-parse', 'HEAD'); };
const put = (dir, p, c) => { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), c); };
const OLD_BODY = Array.from({ length: 30 }, (_, i) => `line ${i} of an existing mailbox record`).join('\n') + '\n';
function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'q476-n2-'));
  git(dir, 'init', '-q', '-b', 'main');
  put(dir, MANIFEST, JSON.stringify({ candidate: { repos: {} }, rows: [] }, null, 2));
  put(dir, '_docs/agent-mailbox/old.md', OLD_BODY);
  return { dir, h0: commitAll(dir, 'h0') };
}
// the real runner the CLI uses, rebuilt here because gitRunner is not exported
const realRunner = (dir) => (args) => { const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' }); return { status: r.status ?? 128, stdout: r.stdout ?? '' }; };
const run = (dir, h0, t, extra = {}) => recordClosureRun({ h0, ref: t, source: 'origin/main', reviewsText: '{"records":[]}\n', headsText: '{}\n', now: '2026-12-28T12:00:00Z', git: realRunner(dir), chainCheck: (a, b) => chainOk(buildChain({ repoDir: dir, h0: a, head: b, manifestPath: MANIFEST })), ...extra });
const cleanup = (dir) => rmSync(dir, { recursive: true, force: true });

// ---------------------------------------------------------------- (1) rename + edit
test('N2 (1): rename+edit of an existing mailbox record shows as D + A with --no-renames; chain and closure run both refuse (D)', () => {
  const { dir, h0 } = makeRepo();
  try {
    renameSync(join(dir, '_docs/agent-mailbox/old.md'), join(dir, '_docs/agent-mailbox/renamed.md'));
    writeFileSync(join(dir, '_docs/agent-mailbox/renamed.md'), OLD_BODY + 'one edited line\n');
    const t = commitAll(dir, 'rename+edit');
    const c = buildChain({ repoDir: dir, h0, head: t, manifestPath: MANIFEST });
    assert.deepEqual(c.changedEntries.map((e) => `${e.status} ${e.path}`).sort(), ['A _docs/agent-mailbox/renamed.md', 'D _docs/agent-mailbox/old.md']);
    const r = chainOk(c); assert.equal(r.ok, false); assert.equal(r.reasonCode, R1_MAILBOX_REASON); assert.equal(R1_MAILBOX_REASON, R1M); assert.match(r.message, /old\.md/);
    const cr = run(dir, h0, t); assert.equal(cr.valid, false); assert.equal(cr.reasonCode, R1M); assert.match(cr.message, /old\.md/);
    // what a naive diff (rename detection ON) would have shown instead: one R entry with two paths
    const naive = git(dir, 'diff', '--name-status', '-M', '-z', `${h0}..${t}`).split('\0').filter(Boolean);
    assert.match(naive[0], /^R\d+$/); assert.deepEqual(naive.slice(1), ['_docs/agent-mailbox/old.md', '_docs/agent-mailbox/renamed.md']);
  } finally { cleanup(dir); }
});
test('N2 (1): an R entry (three NUL fields) in the diff is refused by the closure run and by the chain', () => {
  const H0 = 'c'.repeat(40), T = 'a'.repeat(40);
  const rn = 'R090\0_docs/agent-mailbox/old.md\0_docs/agent-mailbox/renamed.md\0';
  for (const stdout of [rn, rn + 'A\0_docs/agent-mailbox/new.md\0', 'A\0_docs/agent-mailbox/new.md\0' + rn]) {
    const g = (args) => {
      if (args[0] === 'merge-base') return { status: 0, stdout: '' };
      if (args[0] === 'diff') return { status: 0, stdout };
      return { status: 128, stdout: '' };
    };
    const r = recordClosureRun({ h0: H0, ref: T, source: 'pinned-fixture', reviewsText: '', headsText: '', now: '2026-12-28T12:00:00Z', git: g });
    assert.equal(r.valid, false, JSON.stringify(stdout)); assert.equal(r.reasonCode, R1M, JSON.stringify(stdout));
  }
  for (const status of ['R', 'R090', 'R100', 'C075']) {
    const c = { version: 'ah-c2-registration-chain/1', repo: 'clinic', h0: H0, head: T, ancestor: true,
      changedPaths: ['_docs/agent-mailbox/renamed.md'], changedEntries: [{ status, path: '_docs/agent-mailbox/renamed.md' }],
      inputSet: { evidenceFiles: [], namedInputs: [] }, skeletonSha256: { h0: 'c'.repeat(64), head: 'c'.repeat(64) } };
    assert.equal(chainOk(c).reasonCode, R1M, status);
  }
});

// ---------------------------------------------------------------- (2) type change
test('N2 (2): a type change (file to symlink) of an existing mailbox record is T, refused by chain and closure run', () => {
  const { dir, h0 } = makeRepo();
  try {
    unlinkSync(join(dir, '_docs/agent-mailbox/old.md'));
    symlinkSync('../separation/ah-c2-manifest.json', join(dir, '_docs/agent-mailbox/old.md'));
    const t = commitAll(dir, 'typechange');
    const c = buildChain({ repoDir: dir, h0, head: t, manifestPath: MANIFEST });
    assert.deepEqual(c.changedEntries.filter((e) => e.path.endsWith('old.md')).map((e) => e.status), ['T']);
    assert.equal(chainOk(c).reasonCode, R1M);
    const cr = run(dir, h0, t); assert.equal(cr.valid, false); assert.equal(cr.reasonCode, R1M);
  } finally { cleanup(dir); }
});

// ---------------------------------------------------------------- (3) add then modify nets to A
test('N2 (3): add-then-modify of a NEW mailbox file within H0..T nets to A; accepted, and T sha + reviews sha256 pin the T-tree content', () => {
  const { dir, h0 } = makeRepo();
  const ans = (verdict) => `---\nfrom: kimi\ntype: ANSWER\ncriterion: C4\nreview-repo: mshall/kiorly-clinic\nreview-verdict: ${verdict}\nbound-head: ${'a'.repeat(40)}\nreview-session: S1\n---\n\nbody\n`;
  const FILE = '_docs/agent-mailbox/20261228T1100Z-kimi-to-claude-ANSWER-x.md';
  try {
    put(dir, FILE, ans('APPROVE')); const mid = commitAll(dir, 'add');
    put(dir, FILE, ans('CHANGES_REQUESTED')); const t = commitAll(dir, 'modify own new file');
    const c = buildChain({ repoDir: dir, h0, head: t, manifestPath: MANIFEST });
    assert.deepEqual(c.changedEntries.filter((e) => e.path === FILE).map((e) => e.status), ['A']);
    assert.equal(chainOk(c).ok, true, chainOk(c).message);
    // the collector reads the tree at the pinned ref, so it sees the T content (CHANGES_REQUESTED), not the intermediate APPROVE
    const collect = (ref) => spawnSync(process.execPath, [COLLECTOR, '--ref', ref, '--source', 'pinned-fixture', '--repo-root', dir], { encoding: 'utf8' });
    const atT = collect(t), atMid = collect(mid);
    assert.equal(atT.status, 0, atT.stderr); assert.equal(atMid.status, 0, atMid.stderr);
    assert.equal(JSON.parse(atT.stdout).records[0]['review-verdict'], 'CHANGES_REQUESTED');
    assert.equal(JSON.parse(atMid.stdout).records[0]['review-verdict'], 'APPROVE');
    git(dir, 'update-ref', 'refs/remotes/origin/main', t); // the recorder trusts only origin/main; T is on it here
    const r = run(dir, h0, t, { reviewsText: atT.stdout });
    assert.equal(r.valid, true, r.message); assert.equal(r.ref, t); assert.equal(r.reviewsSha256, sha256(atT.stdout));
    // a different T or different reviews JSON pins differently
    assert.notEqual(sha256(atT.stdout), sha256(atMid.stdout));
    assert.equal(run(dir, h0, mid, { reviewsText: atMid.stdout }).reviewsSha256, sha256(atMid.stdout));
    assert.notEqual(run(dir, h0, mid, { reviewsText: atMid.stdout }).ref, r.ref);
  } finally { cleanup(dir); }
});
