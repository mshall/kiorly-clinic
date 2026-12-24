import test from 'node:test';
import assert from 'node:assert/strict';
import { observeProbe, pickMainCiRun } from '../tools/collect-facts.mjs';

// W262: the mainCi probe must not read a run that concurrency cancelled for a newer run as a failure, and must still
// treat a cancelled run with no successor as not green.
const A = 'a'.repeat(40), B = 'b'.repeat(40), C = 'c'.repeat(40);
const run = (sha, status, conclusion, at) => ({ status, conclusion, head_sha: sha, html_url: `https://github.com/x/y/actions/runs/${sha.slice(0, 4)}`, created_at: at });
const probe = { id: 'mainCi:r', level: 'CI_VERIFIED', type: 'mainCi', repo: 'r', workflow: 'ci.yml' };
const ctxFor = (runs, head) => ({ heads: { r: head }, gh: (args) => (args[1].includes('/compare/') ? '1' : JSON.stringify(runs)) });

test('pickMainCiRun: a cancelled run superseded by a newer in-progress run is skipped; the older green run decides', () => {
  const r = pickMainCiRun([run(B, 'in_progress', null, '2026-12-24T10:05:00Z'), run(C, 'completed', 'cancelled', '2026-12-24T10:00:00Z'), run(A, 'completed', 'success', '2026-12-24T09:00:00Z')]);
  assert.equal(r.run.head_sha, A); assert.equal(r.supersededCancelled, 1); assert.equal(r.newerPending, 1);
});
test('pickMainCiRun: a cancelled run superseded by a newer completed run is skipped, the newer run decides (red stays red)', () => {
  const r = pickMainCiRun([run(B, 'completed', 'failure', '2026-12-24T10:05:00Z'), run(C, 'completed', 'cancelled', '2026-12-24T10:00:00Z'), run(A, 'completed', 'success', '2026-12-24T09:00:00Z')]);
  assert.equal(r.run.head_sha, B); assert.equal(r.run.conclusion, 'failure'); assert.equal(r.supersededCancelled, 0);
});
test('pickMainCiRun: the newest run cancelled with no successor is a real cancellation and decides', () => {
  const r = pickMainCiRun([run(C, 'completed', 'cancelled', '2026-12-24T10:00:00Z'), run(A, 'completed', 'success', '2026-12-24T09:00:00Z')]);
  assert.equal(r.run.head_sha, C); assert.equal(r.run.conclusion, 'cancelled');
});
test('pickMainCiRun: input order does not matter (sorted by creation time)', () => {
  const r = pickMainCiRun([run(A, 'completed', 'success', '2026-12-24T09:00:00Z'), run(C, 'completed', 'cancelled', '2026-12-24T10:00:00Z'), run(B, 'queued', null, '2026-12-24T10:05:00Z')]);
  assert.equal(r.run.head_sha, A);
});
test('mainCi probe: superseded cancel no longer turns evidence red; the success is observed with the supersession recorded', () => {
  const o = observeProbe(probe, ctxFor([run(B, 'in_progress', null, '2026-12-24T10:05:00Z'), run(C, 'completed', 'cancelled', '2026-12-24T10:00:00Z'), run(A, 'completed', 'success', '2026-12-24T09:00:00Z')], B));
  assert.equal(o.ok, true); assert.equal(o.observed.runSha, A); assert.equal(o.observed.supersededCancelled, 1); assert.equal(o.observed.headBehindRunBy, 1, 'staleness stays visible');
});
test('mainCi probe: cancelled without a successor is still not green (never greener than reality)', () => {
  const o = observeProbe(probe, ctxFor([run(C, 'completed', 'cancelled', '2026-12-24T10:00:00Z'), run(A, 'completed', 'success', '2026-12-24T09:00:00Z')], C));
  assert.equal(o.ok, false); assert.equal(o.observed.conclusion, 'cancelled');
});
test('mainCi probe: a failure is still red, and a real failure is never masked by an older green run', () => {
  const o = observeProbe(probe, ctxFor([run(C, 'completed', 'failure', '2026-12-24T10:00:00Z'), run(A, 'completed', 'success', '2026-12-24T09:00:00Z')], C));
  assert.equal(o.ok, false); assert.equal(o.observed.conclusion, 'failure');
});
test('mainCi probe: only superseded cancelled runs in the window is unobserved (null), never green and never a measured failure', () => {
  const o = observeProbe(probe, ctxFor([run(B, 'in_progress', null, '2026-12-24T10:05:00Z'), run(C, 'completed', 'cancelled', '2026-12-24T10:00:00Z')], B));
  assert.equal(o.ok, null); assert.match(o.error, /superseded/);
});
test('mainCi probe: an empty or unreadable run list is unobserved', () => {
  assert.equal(observeProbe(probe, { heads: { r: A }, gh: () => null }).ok, null);
  assert.equal(observeProbe(probe, ctxFor([], A)).ok, null);
});
