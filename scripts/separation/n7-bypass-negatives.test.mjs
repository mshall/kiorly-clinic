// SEP-N7-H0 (A6): N7 cannot be bypassed. The merged prerequisite (Clinic PR 1109: manifest c15Prerequisites N7, evaluator N7_PREREQUISITE_UNMET, N7_APPLICABLE_REPOS) must keep C15 BLOCKED with
// no record, a stale record, a record bound to the wrong sha, or a future-dated record (the missing negative test named in PR 1109). FIXTURE_TESTED only: synthetic records; nothing here is evidence of N7.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as verifier from './ah-c2-verify.mjs';
import { buildPositive, evaluateFixture, rewriteN7, hex40 } from './ah-c2-verify.fixtures.mjs';

const NOW_MS = Date.parse('2026-12-28T12:00:00Z');
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const HOUR = 3_600_000;

function expectBlocked(rep, code) {
  const r15 = rep.rows.find((r) => r.id === 15);
  assert.equal(r15.state, 'BLOCKED', JSON.stringify(r15.reasons));
  assert.ok(r15.reasons.some((x) => x.code === 'N7_PREREQUISITE_UNMET'), JSON.stringify(r15.reasons));
  assert.equal(rep.c15Prerequisites[0].state, 'N7_PREREQUISITE_UNMET');
  assert.ok(rep.c15Prerequisites[0].reasons.some((x) => x.code === code), JSON.stringify(rep.c15Prerequisites[0].reasons));
  assert.equal(rep.verdict, 'NO_GO');
  assert.equal(rep.exitCode, 1);
  assert.notEqual(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  assert.equal(rep.summary.metOf14, 14, 'everything else is MET: only N7 blocks');
}

test('control: a valid, fresh, head-bound, independently verified record is eligible (the negatives below differ from this by one thing each)', () => {
  const rep = evaluateFixture(verifier, buildPositive());
  assert.equal(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  assert.equal(rep.c15Prerequisites[0].state, 'MET');
});

test('no record: C15 is BLOCKED with N7_PREREQUISITE_UNMET and N7_RECORD_MISSING', () => {
  const c = buildPositive();
  c.manifest.c15Prerequisites[0].evidence = [];
  expectBlocked(evaluateFixture(verifier, c), 'N7_RECORD_MISSING');
});

test('a manifest reference whose file is absent is the same as no record', () => {
  const c = buildPositive();
  delete c.files[c.manifest.c15Prerequisites[0].evidence[0].file];
  expectBlocked(evaluateFixture(verifier, c), 'N7_RECORD_MISSING');
});

test('stale record: executed more than the policy age ago, although validUntil still lies ahead, is N7_EXPIRED', () => {
  const c = buildPositive();
  const maxAge = c.manifest.policy.maxEvidenceAgeHours;
  rewriteN7(c, (e) => { e.executedAtUtc = iso(NOW_MS - (maxAge + 1) * HOUR); e.validUntilUtc = iso(NOW_MS + 24 * HOUR); return e; });
  expectBlocked(evaluateFixture(verifier, c), 'N7_EXPIRED');
});

test('stale record: validUntil already passed is N7_EXPIRED', () => {
  const c = buildPositive();
  rewriteN7(c, (e) => { e.validUntilUtc = iso(NOW_MS - HOUR); return e; });
  expectBlocked(evaluateFixture(verifier, c), 'N7_EXPIRED');
});

test('record for the wrong sha: any one of the four candidate repos differing is N7_STALE_HEAD (C15 stays blocked)', () => {
  for (const repo of verifier.N7_APPLICABLE_REPOS) {
    const c = buildPositive();
    rewriteN7(c, (e) => { e.shaSet[repo] = hex40(`wrong-${repo}`); return e; });
    expectBlocked(evaluateFixture(verifier, c), 'N7_STALE_HEAD');
  }
});

test('record bound to the old head after the candidate moved (the head moved, the record did not) is N7_STALE_HEAD', () => {
  const c = buildPositive();
  c.manifest.candidate.repos.clinic.sha = hex40('clinic-moved-after-the-record');
  c.remoteHeads.clinic = c.manifest.candidate.repos.clinic.sha;
  const rep = evaluateFixture(verifier, c);
  assert.ok(rep.c15Prerequisites[0].reasons.some((x) => x.code === 'N7_STALE_HEAD'), JSON.stringify(rep.c15Prerequisites[0].reasons));
  assert.notEqual(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  assert.equal(rep.rows.find((r) => r.id === 15).state === 'MET', false);
});

test('future-dated record: executedAtUtc after the evaluation time is N7_FUTURE_TIMESTAMP', () => {
  const c = buildPositive();
  rewriteN7(c, (e) => { e.executedAtUtc = iso(NOW_MS + 6 * HOUR); e.validUntilUtc = iso(NOW_MS + 96 * HOUR); return e; });
  expectBlocked(evaluateFixture(verifier, c), 'N7_FUTURE_TIMESTAMP');
});

test('future-dated record: one second ahead is already refused (no clock slack)', () => {
  const c = buildPositive();
  rewriteN7(c, (e) => { e.executedAtUtc = iso(NOW_MS + 1000); return e; });
  expectBlocked(evaluateFixture(verifier, c), 'N7_FUTURE_TIMESTAMP');
});

test('unreadable timestamps are refused too (never read as "now")', () => {
  const c = buildPositive();
  rewriteN7(c, (e) => { e.executedAtUtc = 'tomorrow'; return e; });
  expectBlocked(evaluateFixture(verifier, c), 'N7_BAD_TIMESTAMP');
});

test('the prerequisite itself cannot be removed or narrowed to bypass it (fail closed, exit 2 INVALID)', () => {
  for (const mutate of [
    (c) => { delete c.manifest.c15Prerequisites; },
    (c) => { c.manifest.c15Prerequisites = []; },
    (c) => { c.manifest.c15Prerequisites[0].applicableRepos = ['clinic']; },
    (c) => { c.manifest.c15Prerequisites[0].requiredChecks.pop(); },
  ]) {
    const c = buildPositive(); mutate(c);
    const rep = evaluateFixture(verifier, c);
    assert.equal(rep.exitCode, 2);
    assert.notEqual(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  }
});
