// End-to-end flow against REAL git repositories created in a temp dir (no network, no GitHub, no real repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sh, git } from '../lib/util.mjs';
import { Queue } from '../lib/queue.mjs';
import { enroll, readEvidence, readRegistry, verifySignature, verifyChecksums, evidencePath } from '../lib/evidence.mjs';
import { runJob, prepareWorktree, mergeTreeOf, changedFiles } from '../lib/runner.mjs';
import { configVersion } from '../lib/config.mjs';
import { decide } from '../lib/gate.mjs';
import { select } from '../lib/affected.mjs';

const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kci-flow-')));
function world() {
  const root = tmp(); const remote = path.join(root, 'remote.git'); const clone = path.join(root, 'clone');
  sh('git', ['init', '-q', '--bare', '-b', 'main', remote]); sh('git', ['clone', '-q', remote, clone]);
  const g = (...a) => { const r = git(clone, a); assert.equal(r.status, 0, `${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  g('config', 'user.email', 't@example.invalid'); g('config', 'user.name', 't');
  fs.writeFileSync(path.join(clone, 'a.txt'), '1\n'); fs.writeFileSync(path.join(clone, 'check.mjs'), "import fs from 'node:fs';\nconsole.log(fs.existsSync('MARK_FAIL') ? 'fail' : 'ok'); process.exit(fs.existsSync('MARK_FAIL') ? 1 : 0);\n");
  g('add', '.'); g('commit', '-qm', 'base'); g('push', '-q', 'origin', 'main');
  const baseSha = g('rev-parse', 'HEAD');
  g('checkout', '-qb', 'feature'); fs.writeFileSync(path.join(clone, 'b.txt'), '2\n'); g('add', '.'); g('commit', '-qm', 'feat'); g('push', '-q', 'origin', 'feature');
  const headSha = g('rev-parse', 'HEAD');
  const h = path.join(root, 'home'); const { id } = enroll({ h, label: 'test' });
  const profile = { localClone: clone, required: ['FAST_PR_VALIDATION'], trustedAuthors: ['me'], areas: [{ name: 'all', paths: ['**'], classes: ['FAST_PR_VALIDATION'] }],
    classes: { FAST_PR_VALIDATION: { steps: [{ name: 'slow-last', argv: ['node', 'check.mjs'], cost: 5 }, { name: 'cheap-first', argv: ['node', '-e', 'process.exit(0)'], cost: 1 }] } } };
  return { root, remote, clone, g, baseSha, headSha, h, id, profile, wt: path.join(root, 'wt') };
}
const lease = (q, w, head, base) => { q.enqueue({ repo: 'o/pilot', kind: 'pr', pr: 7, head, base, author: 'me' }); return q.lease('w1', 60000); };
const run = (w, q, job, profile = w.profile) => runJob({ job, profile, queue: q, owner: 'w1', h: w.h, wtRoot: w.wt, deviceId: w.id, ttlMs: 4000 });

test('exact-SHA checkout: detached HEAD equals the SHA, branch names and short refs are refused, worktree is removed afterwards', async () => {
  const w = world(); const wt = prepareWorktree({ clone: w.clone, wtRoot: w.wt, repoName: 'pilot', sha: w.headSha });
  assert.equal(git(wt, ['rev-parse', 'HEAD']).stdout.trim(), w.headSha); assert.equal(git(wt, ['symbolic-ref', '-q', 'HEAD']).status, 1, 'detached');
  assert.throws(() => prepareWorktree({ clone: w.clone, wtRoot: w.wt, repoName: 'pilot', sha: 'feature' }), /non-SHA/);
  assert.throws(() => prepareWorktree({ clone: w.clone, wtRoot: w.wt, repoName: 'pilot', sha: w.headSha.slice(0, 10) }), /non-SHA/);
  const q = new Queue(); const res = await run(w, q, lease(q, w, w.headSha, w.baseSha));
  assert.equal(res.state, 'PASSED'); assert.equal(fs.existsSync(path.join(w.wt, 'pilot', `localci-${w.headSha.slice(0, 12)}`)), false, 'job worktree removed');
});
test('qualification writes signed evidence bound to head, base, merge tree, config, toolchain; steps run cheap-first; gate ALLOWS then goes stale', async () => {
  const w = world(); const q = new Queue(); const res = await run(w, q, lease(q, w, w.headSha, w.baseSha));
  assert.equal(res.state, 'PASSED');
  const rec = readEvidence('o/pilot', w.headSha, 'FAST_PR_VALIDATION', w.h);
  assert.deepEqual(verifySignature(rec, readRegistry(w.h)), []);
  assert.equal(rec.head, w.headSha); assert.equal(rec.base, w.baseSha); assert.equal(rec.mergeTree, mergeTreeOf(w.clone, w.baseSha, w.headSha)); assert.equal(rec.configVersion, configVersion(w.profile)); assert.ok(rec.toolchain.node); assert.equal(rec.treeClean, true);
  assert.deepEqual(rec.steps.map((s) => s.name), ['cheap-first', 'slow-last']);
  const mk = (over = {}) => decide({ repo: 'o/pilot', live: { state: 'open', head: w.headSha, baseSha: w.baseSha, author: 'me', sameRepo: true }, required: select(changedFiles(w.clone, w.baseSha, w.headSha), w.profile).classes,
    readEvidence: (c) => readEvidence('o/pilot', w.headSha, c, w.h), registry: readRegistry(w.h), configVersion: configVersion(w.profile), mergeTreeNow: mergeTreeOf(w.clone, w.baseSha, w.headSha), trustedAuthors: ['me'],
    checksumProblems: (r) => verifyChecksums(r, path.dirname(evidencePath('o/pilot', r.head, r.class, w.h))), ...over });
  assert.equal(mk().allow, true);
  // stale result rejection: the base branch moves, so the merge tree differs and the old evidence no longer qualifies
  git(w.clone, ['checkout', '-q', 'main']); fs.writeFileSync(path.join(w.clone, 'a.txt'), 'changed\n'); git(w.clone, ['commit', '-qam', 'main moved']);
  const newBase = git(w.clone, ['rev-parse', 'HEAD']).stdout.trim();
  const stale = mk({ live: { state: 'open', head: w.headSha, baseSha: newBase, author: 'me', sameRepo: true }, mergeTreeNow: mergeTreeOf(w.clone, newBase, w.headSha) });
  assert.equal(stale.allow, false); assert.match(stale.problems.join(), /STALE_BASE/);
  // tampering with a stored log is caught by the checksums
  const art = path.join(path.dirname(evidencePath('o/pilot', w.headSha, 'FAST_PR_VALIDATION', w.h)), 'FAST_PR_VALIDATION', 'slow_last.log'); fs.appendFileSync(art, 'tampered');
  assert.match(mk().problems.join(), /CHECKSUM_MISMATCH/);
});
test('a failing check yields signed FAILED evidence that the gate denies', async () => {
  const w = world(); git(w.clone, ['checkout', '-q', 'feature']); fs.writeFileSync(path.join(w.clone, 'MARK_FAIL'), 'x'); git(w.clone, ['add', '.']); git(w.clone, ['commit', '-qm', 'bad']); git(w.clone, ['push', '-q', 'origin', 'feature']);
  const bad = git(w.clone, ['rev-parse', 'HEAD']).stdout.trim(); const q = new Queue(); const res = await run(w, q, lease(q, w, bad, w.baseSha));
  assert.equal(res.state, 'FAILED'); const rec = readEvidence('o/pilot', bad, 'FAST_PR_VALIDATION', w.h); assert.equal(rec.result, 'FAILED');
  assert.equal(decide({ repo: 'o/pilot', live: { state: 'open', head: bad, baseSha: w.baseSha, author: 'me', sameRepo: true }, required: ['FAST_PR_VALIDATION'], readEvidence: () => rec, registry: readRegistry(w.h), configVersion: configVersion(w.profile), mergeTreeNow: rec.mergeTree, trustedAuthors: ['me'] }).allow, false);
});
test('cancel: a superseded PR head aborts the running job, kills the process group, removes the worktree, writes no PASSED evidence', async () => {
  const w = world(); const q = new Queue(); const slow = { ...w.profile, classes: { FAST_PR_VALIDATION: { steps: [{ name: 'sleepy', argv: ['node', '-e', 'setTimeout(()=>{},60000)'], cost: 1 }] } } };
  const job = lease(q, w, w.headSha, w.baseSha); const t0 = Date.now(); const p = run(w, q, job, slow);
  setTimeout(() => q.cancelSuperseded('o/pilot', 7, 'f'.repeat(40)), 1500);
  const res = await p; assert.equal(res.state, 'CANCELLED'); assert.ok(Date.now() - t0 < 20000, 'aborted promptly');
  assert.equal(readEvidence('o/pilot', w.headSha, 'FAST_PR_VALIDATION', w.h), null); assert.equal(q.get(job.id).state, 'CANCELLED');
  assert.equal(fs.existsSync(path.join(w.wt, 'pilot', `localci-${w.headSha.slice(0, 12)}`)), false);
});
test('crash recovery: a leased job whose worker died is re-queued and completes under a new owner', async () => {
  const w = world(); const q = new Queue(); q.enqueue({ repo: 'o/pilot', kind: 'pr', pr: 7, head: w.headSha, base: w.baseSha, author: 'me' });
  assert.ok(q.lease('dead-worker', 10, 0)); const j = q.lease('w1', 60000, 100000); assert.equal(j.lease_owner, 'w1'); assert.equal(j.attempts, 2);
  assert.equal((await run(w, q, j)).state, 'PASSED');
});
test('timeout: a step over its limit is killed and the job FAILS', async () => {
  const w = world(); const q = new Queue(); const p = { ...w.profile, classes: { FAST_PR_VALIDATION: { steps: [{ name: 'hang', argv: ['node', '-e', 'setTimeout(()=>{},60000)'], timeoutSec: 1 }] } } };
  const res = await run(w, q, lease(q, w, w.headSha, w.baseSha), p); assert.equal(res.state, 'FAILED');
  assert.equal(readEvidence('o/pilot', w.headSha, 'FAST_PR_VALIDATION', w.h).steps[0].status, 'TIMEOUT');
});
test('scrubbed environment: the job sees no token variables from the worker process', async () => {
  const w = world(); process.env.GH_TOKEN = 'must-not-leak'; process.env.KCI_STATUS_TOKEN = 'must-not-leak'; const q = new Queue();
  const p = { ...w.profile, classes: { FAST_PR_VALIDATION: { steps: [{ name: 'env', argv: ['node', '-e', "const bad=Object.keys(process.env).filter(k=>/TOKEN|SECRET|AWS_|GH_/.test(k)); process.exit(bad.length?3:0)"] }] } } };
  try { assert.equal((await run(w, q, lease(q, w, w.headSha, w.baseSha), p)).state, 'PASSED'); } finally { delete process.env.GH_TOKEN; delete process.env.KCI_STATUS_TOKEN; }
});
