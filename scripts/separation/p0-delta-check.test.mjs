// Q-793: p0-delta-check classification and exit codes. Pure, stubbed git, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, parseNameStatus, summarize, run } from './p0-delta-check.mjs';

const A = 'a'.repeat(40); const B = 'b'.repeat(40);

test('direct-site runtime code, the issuer and the S11 harness are PROTECTED_SURFACE', () => {
  for (const p of ['apps/api/src/direct-site/direct-site.guard.ts', 'apps/api/prisma/direct-site-synth.seed.ts', 'apps/api/prisma/direct-site-synth.cli.ts', 'scripts/business-only/journey/s11-direct.mjs', 'scripts/business-only/journey/lib.mjs', 'scripts/business-only/journey/aws-test-journey.sh'])
    assert.equal(classify(p), 'PROTECTED_SURFACE', p);
});
test('issuer transport, flag readers, the seed contract, the stack and the demo workflow are PROTECTED_ADJACENT', () => {
  for (const p of ['apps/api/src/feature-flags/persisted-snapshot-readback.ts', 'infra/lambda/db-seed/seed-contract.mjs', 'infra/lambda/demo-seed/run.mjs', 'infra/src/kiorly-clinics-management-stack.ts', '.github/workflows/demo-direct-site.yml', 'scripts/demo-direct-site-run.mjs', 'apps/api/Dockerfile.seed'])
    assert.equal(classify(p), 'PROTECTED_ADJACENT', p);
});
test('tests keep the TEST class even under a protected prefix, docs are DOCS, the rest OTHER', () => {
  assert.equal(classify('apps/api/src/direct-site/q440-g5-issue.integration.test.ts'), 'TEST');
  assert.equal(classify('infra/lambda/demo-seed/run.test.mjs'), 'TEST');
  assert.equal(classify('scripts/separation/fixtures/provider-edge-plan/x.plan.json'), 'TEST');
  assert.equal(classify('_docs/x.md'), 'DOCS');
  assert.equal(classify('scripts/separation/s10-plan-check.mjs'), 'OTHER');
  assert.equal(classify('apps/api/src/migration-hub/migration-hub.service.ts'), 'OTHER');
});
test('parseNameStatus keeps the new path of a rename', () => {
  assert.deepEqual(parseNameStatus('M\ta.ts\nR100\told.ts\tnew.ts\n'), [{ status: 'M', path: 'a.ts' }, { status: 'R', path: 'new.ts' }]);
});
test('summarize counts and flags re-review only for protected classes', () => {
  const s = summarize([{ status: 'M', path: 'apps/api/prisma/direct-site-synth.seed.ts' }, { status: 'A', path: 'x/y.test.mjs' }]);
  assert.equal(s.reReviewRequired, true); assert.equal(s.protectedCount, 1); assert.equal(s.byClass.TEST, 1);
  assert.equal(summarize([{ status: 'A', path: 'scripts/separation/s10-plan-check.mjs' }]).reReviewRequired, false);
});
const stub = (diff, ancestor = true) => (args) => { if (args[0] === 'merge-base') { if (!ancestor) throw new Error('no'); return ''; } return diff; };
test('exit 2 when a protected path changed, exit 0 when none, exit 1 on bad input or non-ancestor', () => {
  const out = []; const w = (l) => out.push(l);
  assert.equal(run(['--base', A, '--head', B], stub('M\tapps/api/prisma/direct-site-synth.seed.ts\n'), w), 2);
  assert.match(out.at(-1), /RE-REVIEW REQUIRED/);
  assert.equal(run(['--base', A, '--head', B], stub('A\tscripts/separation/s10-plan-check.mjs\n'), w), 0);
  assert.match(out.at(-1), /NO PROTECTED PATH CHANGED/);
  assert.equal(run(['--base', 'abc', '--head', B], stub(''), w), 1);
  assert.equal(run(['--base', A, '--head', B], stub('', false), w), 1);
  assert.match(out.at(-1), /NOT_ANCESTOR/);
});
test('an empty delta is exit 0 and still prints the summary line', () => {
  const out = []; assert.equal(run(['--base', A, '--head', B], stub(''), (l) => out.push(l)), 0);
  assert.match(out[0], /paths=0 protected=0/);
});
