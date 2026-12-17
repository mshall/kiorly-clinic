import test from 'node:test';
import assert from 'node:assert/strict';
import { pass, fail, unverified, blocked, weakest, STATUS } from '../lib/result.mjs';
import { runJourneys, GATED_FLAGS } from '../journeys.mjs';
import * as S from '../lib/engine-scenarios.mjs';

test('result model: PASS without evidence is a FAIL; weakest status wins; N/A never weakens', () => {
  assert.equal(pass('').status, STATUS.FAIL);
  assert.equal(pass(null).status, STATUS.FAIL);
  assert.equal(pass('file.ts :: test').status, STATUS.PASS);
  assert.equal(weakest(['PASS', 'NOT_APPLICABLE']), 'PASS');
  assert.equal(weakest(['PASS', 'UNVERIFIED']), 'UNVERIFIED');
  assert.equal(weakest(['UNVERIFIED', 'BLOCKED']), 'BLOCKED');
  assert.equal(weakest(['PASS', 'BLOCKED', 'FAIL']), 'FAIL');
  assert.ok(blocked('x', 'unblock').unblock);
});

test('harness invariants: a step passes only if every applicable layer passes; PASS always carries evidence; gated flags block, never pass', async () => {
  const run = await runJourneys({ hosted: null });
  assert.equal(run.journeys.length, 12);
  for (const j of run.journeys) for (const s of j.steps) {
    const layers = ['MODEL', 'ENGINE', 'PRODUCT', 'HOSTED', 'UI', 'DEVICE'].filter((k) => s[k]).map((k) => s[k]);
    for (const l of layers) if (l.status === STATUS.PASS) assert.ok(l.evidence, `${s.id} PASS without evidence`);
    if (s.status === STATUS.PASS) assert.ok(layers.every((l) => [STATUS.PASS, STATUS.NOT_APPLICABLE].includes(l.status)), s.id);
    if (layers.some((l) => l.status === STATUS.UNVERIFIED)) assert.notEqual(s.status, STATUS.PASS, `${s.id} unverified layer hidden`);
  }
  const claim = run.journeys.flatMap((j) => j.steps).find((s) => s.id === 'J02.claim');
  assert.equal(claim.PRODUCT.status, STATUS.BLOCKED);
  assert.match(claim.PRODUCT.unblock, /MFA step-up/);
  // every locale is represented and the device layer is never claimed
  assert.deepEqual(run.journeys.find((j) => j.id === 'J12').steps.map((s) => s.id), ['J12.ar', 'J12.en', 'J12.fr', 'J12.es']);
  for (const s of run.journeys.find((j) => j.id === 'J12').steps) assert.equal(s.DEVICE.status, STATUS.UNVERIFIED);
  assert.ok(GATED_FLAGS.some((g) => g.key === 'clinic.passport_portal_v1'));
});

test('engine journeys on the real engine: claim links once, wrong identity is neutral, refusal never links, revoke orders six surfaces', async () => {
  const claim = await S.scenarioClaimLink();
  assert.equal(claim.status, 'LINKED'); assert.equal(claim.links, 1); assert.equal(claim.notOwner, null);
  const wrong = await S.scenarioWrongIdentity();
  assert.ok(wrong.same); assert.equal(wrong.links, 0);
  const ref = await S.scenarioRefusal();
  assert.equal(ref.links, 0); assert.equal(ref.refused.linked, false);
  const rev = await S.scenarioRevoke();
  assert.equal(rev.order.surfaces.length, 6); assert.equal(rev.after, 0); assert.equal(rev.phi, false);
});

test('OBSERVATION F-02: re-submitting the same claim id throws CLAIM_ID_REUSED at engine level; the Clinic service never reuses ids', async () => {
  const r = await S.scenarioInterruptedRetry();
  assert.equal(r.second.error, 'CLAIM_ID_REUSED');
  assert.equal(r.links, 1);
});

test('20,000 synthetic records: zero activations, zero audiences, zero links, counts reconcile', async () => {
  const s = await S.scenarioScale20k();
  assert.equal(s.after.records - s.before.records, 20000);
  assert.deepEqual([s.rep.accountsActivated, s.rep.marketingAudiencesCreated, s.rep.personsLinked], [0, 0, 0]);
  assert.ok(s.rep.duplicateGroups > 0);
});
