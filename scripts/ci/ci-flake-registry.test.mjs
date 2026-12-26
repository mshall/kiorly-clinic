import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRegistry, matchSignature, MAX_QUARANTINE_DAYS } from './ci-flake-registry.mjs';

const NOW = Date.parse('2026-12-27T00:00:00Z');
const ok = () => ({
  id: 'mp-two-service-shard10-teardown', repo: 'kiorly-marketplace', job: 'two-service shard 10/10',
  test: 'test-two-service/lab-correction-wallet.int.spec.ts', owner: 'marketplace-test-infra',
  signature: "Cannot read properties of undefined (reading 'Socket')", evidenceRun: '51954744062',
  createdAt: '2026-12-26T00:00:00Z', expires: '2027-01-05T00:00:00Z',
});
const reg = (...e) => ({ entries: e });

test('a complete entry is valid', () => assert.deepEqual(validateRegistry(reg(ok()), NOW), []));
test('missing owner, signature or evidence is refused', () => {
  for (const k of ['owner', 'signature', 'evidenceRun', 'test', 'job']) {
    const e = ok(); delete e[k];
    assert.ok(validateRegistry(reg(e), NOW).length >= 1, k);
  }
});
test('a catch-all or short signature is refused', () => {
  for (const s of ['.*', '', 'fail', 'Error']) assert.ok(validateRegistry(reg({ ...ok(), signature: s }), NOW).length >= 1, s);
});
test('expired and over-long quarantines are refused', () => {
  assert.match(validateRegistry(reg({ ...ok(), expires: '2026-12-26T12:00:00Z' }), NOW).join(), /expired/);
  assert.match(validateRegistry(reg({ ...ok(), expires: '2027-02-01T00:00:00Z' }), NOW).join(), new RegExp(`${MAX_QUARANTINE_DAYS} days`));
  assert.ok(validateRegistry(reg({ ...ok(), expires: 'soon' }), NOW).length >= 1);
});
test('skipping, removing from ci-required or counting as pass is refused', () => {
  for (const f of ['removesFromRequired', 'skip', 'countsAsPass']) {
    assert.ok(validateRegistry(reg({ ...ok(), [f]: true }), NOW).length >= 1, f);
  }
});
test('duplicate ids and a malformed registry are refused', () => {
  assert.match(validateRegistry(reg(ok(), ok()), NOW).join(), /duplicate/);
  assert.deepEqual(validateRegistry({}, NOW), ['registry must have an "entries" array']);
});
test('matching labels a failure by signature and ignores expired entries', () => {
  const log = "TypeError: Cannot read properties of undefined (reading 'Socket') at pg/lib/stream.js:23";
  assert.deepEqual(matchSignature(log, reg(ok()), NOW), ['mp-two-service-shard10-teardown']);
  assert.deepEqual(matchSignature(log, reg(ok()), Date.parse('2027-02-01T00:00:00Z')), []);
  assert.deepEqual(matchSignature('different failure', reg(ok()), NOW), []);
});
